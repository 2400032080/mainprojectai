import pytest
from fastapi.testclient import TestClient

import main


@pytest.fixture
def client(tmp_path, monkeypatch):
    test_db = tmp_path / "learnmate_test.db"
    monkeypatch.setattr(main, "DATABASE_PATH", str(test_db))
    monkeypatch.setattr(main, "COOKIE_SECURE", False)

    main.initialize_database()

    with TestClient(main.app) as test_client:
        yield test_client


def test_complete_security_regression(client):
    origin = {"Origin": "http://localhost:5173"}

    # 1. Unauthenticated access
    assert client.get("/auth/me").status_code == 401
    assert client.get("/planner").status_code == 401

    # 2. Reject untrusted origin
    response = client.post(
        "/auth/register",
        json={
            "name": "Test User",
            "email": "security-test@example.com",
            "password": "SecureTest123!"
        },
        headers={"Origin": "https://untrusted.example"}
    )
    assert response.status_code == 403

    # 3. Registration
    response = client.post(
        "/auth/register",
        json={
            "name": "Test User",
            "email": "security-test@example.com",
            "password": "SecureTest123!"
        },
        headers=origin
    )
    assert response.status_code == 201

    # 4. Duplicate registration
    response = client.post(
        "/auth/register",
        json={
            "name": "Test User",
            "email": "security-test@example.com",
            "password": "SecureTest123!"
        },
        headers=origin
    )
    assert response.status_code == 409

    # 5. Invalid login
    response = client.post(
        "/auth/login",
        json={
            "email": "security-test@example.com",
            "password": "WrongPassword123!"
        },
        headers=origin
    )
    assert response.status_code == 401

    # 6. Valid login
    response = client.post(
        "/auth/login",
        json={
            "email": "security-test@example.com",
            "password": "SecureTest123!"
        },
        headers=origin
    )
    assert response.status_code == 200
    assert "access_token" not in response.json()
    assert "httponly" in response.headers.get("set-cookie", "").lower()

    # 7. Authenticated profile
    response = client.get("/auth/me")
    assert response.status_code == 200
    profile = response.json()
    assert profile.get("user", profile).get("email") == "security-test@example.com"

    # 8. Reject cookie-authenticated unsafe request without origin
    response = client.put(
        "/planner/goal",
        json={"goal": 4}
    )
    assert response.status_code == 403

    # 9. Trusted-origin planner update
    response = client.put(
        "/planner/goal",
        json={"goal": 4},
        headers=origin
    )
    assert response.status_code < 400

    # 10. Create planner task
    response = client.post(
        "/planner/tasks",
        json={"title": "Security testing", "day": 1},
        headers=origin
    )
    assert response.status_code < 400

    task = response.json()
    task_id = task.get("id") or task.get("task", {}).get("id")
    assert task_id is not None

    # 11. Update planner task
    response = client.patch(
        f"/planner/tasks/{task_id}",
        json={"done": True},
        headers=origin
    )
    assert response.status_code < 400

    # 12. Delete planner task
    response = client.delete(
        f"/planner/tasks/{task_id}",
        headers=origin
    )
    assert response.status_code < 400

    # 13. Logout
    response = client.post("/auth/logout", headers=origin)
    assert response.status_code == 200

    # 14. Revoked session
    response = client.get("/auth/me")
    assert response.status_code == 401
