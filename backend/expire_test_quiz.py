import sqlite3
import sys
from datetime import datetime, timedelta, timezone

quiz_id = sys.argv[1].strip()
past_time = (datetime.now(timezone.utc) - timedelta(minutes=5)).isoformat()

conn = sqlite3.connect("learnmate_users.db")
cursor = conn.execute(
    """
    UPDATE quiz_sessions
    SET expires_at = ?
    WHERE id = ? AND submitted_at IS NULL
    """,
    (past_time, quiz_id)
)

conn.commit()

print("Rows updated:", cursor.rowcount)
print("New expiry:", past_time)

conn.close()
