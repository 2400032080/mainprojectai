import sqlite3
import sys

quiz_id = sys.argv[1].strip()

conn = sqlite3.connect("learnmate_users.db")
row = conn.execute(
    "SELECT expires_at, submitted_at FROM quiz_sessions WHERE id = ?",
    (quiz_id,)
).fetchone()

if row:
    print("Expiry value:", row[0])
    print("Expiry data type:", type(row[0]).__name__)
    print("Submitted at:", row[1])
else:
    print("Quiz not found.")

conn.close()
