from fastapi import FastAPI, Query

# Import your own alert logic
from alerts_service import check_alert_rules
from notification_service import send_notifications

# Create the FastAPI app
app = FastAPI(
    title="Milestone 3: ML Alert Engine & Notification System",
    description="Individual Task Showcase",
    version="1.0.0",
)

# --------------------------------------------------
# HOME ENDPOINT
# --------------------------------------------------
@app.get("/")
def home():
    return {
        "project": "Krishi Jal Smart Irrigation",
        "module": "Milestone 3 - ML Alert Engine",
        "status": "running",
    }

# --------------------------------------------------
# MILESTONE 3: ALERT ENGINE & NOTIFICATIONS
# --------------------------------------------------
@app.get("/api/v1/alerts/{field_id}")
def get_field_alerts(
    field_id: int, 
    soil_moisture: float = 15.0, 
    water_usage: float = 6000.0, 
    hours_offline: float = 0.0
):
    """
    Checks for drought, over-watering, and sensor failures. 
    Triggers simulated multi-channel notifications (SMS, Email, Web Push).
    """
    # 1. Check the rules (Alert Engine)
    triggered_alerts = check_alert_rules(soil_moisture, water_usage, hours_offline)
    
    # 2. Trigger notifications (Notification System)
    notifications = send_notifications(
        farmer_phone="+91-9876543210", 
        supervisor_email="admin@krishijal.com", 
        alerts=triggered_alerts
    )
    
    # 3. Return the data for the frontend team
    return {
        "field_id": field_id,
        "total_alerts": len(triggered_alerts),
        "alerts": triggered_alerts,
        "notification_logs": notifications
    }