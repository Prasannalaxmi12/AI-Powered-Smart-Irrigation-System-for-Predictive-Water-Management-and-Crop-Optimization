import sqlite3
import os

db_path = "smart_irrigation.db"
if os.path.exists(db_path):
    conn = sqlite3.connect(db_path)
    cur = conn.cursor()
    cur.execute("PRAGMA table_info(sensor_readings)")
    cols = [col[1] for col in cur.fetchall()]

    if "device_status" not in cols:
        cur.execute("ALTER TABLE sensor_readings ADD COLUMN device_status VARCHAR(30) DEFAULT 'ONLINE'")
        print("Column device_status added.")

    cur.execute("PRAGMA table_info(alerts)")
    alert_cols = [col[1] for col in cur.fetchall()]

    if "is_resolved" not in alert_cols:
        cur.execute("ALTER TABLE alerts ADD COLUMN is_resolved BOOLEAN DEFAULT 0")
        print("Column is_resolved added to alerts.")
    if "resolved_at" not in alert_cols:
        cur.execute("ALTER TABLE alerts ADD COLUMN resolved_at DATETIME")
        print("Column resolved_at added to alerts.")
    if "resolved_by" not in alert_cols:
        cur.execute("ALTER TABLE alerts ADD COLUMN resolved_by VARCHAR(50)")
        print("Column resolved_by added to alerts.")
    if "delivery_status" not in alert_cols:
        cur.execute("ALTER TABLE alerts ADD COLUMN delivery_status TEXT")
        print("Column delivery_status added to alerts.")

    # Remove any test rows with future timestamps
    cur.execute("DELETE FROM sensor_readings WHERE recorded_at > datetime('now', '+1 minute')")
    print("Cleaned up future test rows:", cur.rowcount)
    conn.commit()
    conn.close()
