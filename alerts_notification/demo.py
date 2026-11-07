"""
Individual Task Showcase: ML Alert Engine & Multi-Channel Notification System
"""
from fastapi import FastAPI
from alerts_notification.alerts_service import check_alert_rules
from notification_service import send_notifications

app = FastAPI(title="Milestone 3: Alert Engine Showcase")

@app.get("/api/v1/alerts/{field_id}")
def get_field_alerts(
    field_id: int, 
    soil_moisture: float = 15.0, 
    water_usage: float = 6000.0, 
    hours_offline: float = 0.0
):
    # 1. Check the rules (Alert Engine)
    triggered_alerts = check_alert_rules(soil_moisture, water_usage, hours_offline)
    
    # 2. Trigger notifications (Notification Service)
    notifications = send_notifications(
        farmer_phone="+91-9876543210", 
        supervisor_email="admin@krishijal.com", 
        alerts=triggered_alerts
    )
    
    # 3. Return the data
    return {
        "field_id": field_id,
        "total_alerts": len(triggered_alerts),
        "alerts": triggered_alerts,
        "notification_logs": notifications
    }