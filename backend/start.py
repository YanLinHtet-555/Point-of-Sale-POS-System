"""Docker entrypoint: migrate → seed → start uvicorn.

If the database is unavailable after retries the server still starts.
DB-dependent endpoints will return 503 until the DB comes back;
the /api/v1/health endpoint always responds and reports DB status.
"""
import os
import time
import subprocess
import psycopg2


def wait_for_db(url: str, retries: int = 30) -> bool:
    for i in range(1, retries + 1):
        try:
            conn = psycopg2.connect(url)
            conn.close()
            print("Database is ready.")
            return True
        except Exception as e:
            print(f"[{i}/{retries}] Waiting for database... {e}")
            time.sleep(1)
    print("WARNING: Database did not become ready — starting server in degraded mode.")
    return False


if __name__ == "__main__":
    db_url = os.environ.get("DATABASE_URL")

    if not db_url:
        print("WARNING: DATABASE_URL is not set — starting without database.")
    else:
        db_ready = wait_for_db(db_url)
        if db_ready:
            print("Running Alembic migrations (includes default tenant + users)...")
            result = subprocess.run(["alembic", "upgrade", "head"])
            if result.returncode != 0:
                print("WARNING: Migration failed — continuing with existing schema.")

    print("Starting uvicorn...")
    os.execvp("uvicorn", [
        "uvicorn", "app.main:app",
        "--host", "0.0.0.0",
        "--port", "8001",
    ])
