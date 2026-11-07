import sys
import os
import warnings

# Suppress harmless Pydantic v1->v2 compatibility warnings
warnings.filterwarnings("ignore", category=UserWarning, module="pydantic")

# Ensure backend and root directories are in Python path for root-level and module execution
_backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
_root_dir = os.path.dirname(_backend_dir)
for p in (_backend_dir, _root_dir):
    if p not in sys.path:
        sys.path.insert(0, p)

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.config import settings
from app.database import engine, Base, SessionLocal
from app.services.seed_data import seed_database
from app.services.mqtt_service import mqtt_service
from app.api import (
    health, auth, fields, sensors, weather, ml_prediction, schedule, voice_assistant, alerts, reports
)

# Initialize database schema
Base.metadata.create_all(bind=engine)

# Seed initial agricultural demo dataset if first run
try:
    db = SessionLocal()
    seed_database(db)
    db.close()
except Exception as e:
    print(f"Seed note: {e}")

app = FastAPI(
    title=settings.APP_NAME,
    description="Predictive Water Management & Crop Optimization Platform with ML Scheduling and Indic Voice Integration",
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc"
)

@app.on_event("startup")
def startup_event():
    # Initialize optional MQTT broker connection if enabled
    mqtt_service.start_background_listener()

# Configure CORS for Next.js frontend and mobile clients
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.BACKEND_CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register API Routers
app.include_router(health.router, prefix="/api", tags=["System Health"])
app.include_router(auth.router, prefix="/api/auth", tags=["Farmer Auth & Profile"])
app.include_router(fields.router, prefix="/api/fields", tags=["Farm & Field Management"])
app.include_router(sensors.router, prefix="/api/sensors", tags=["IoT Sensor Telemetry"])
app.include_router(weather.router, prefix="/api/weather", tags=["Agro Weather"])
app.include_router(ml_prediction.router, prefix="/api/ml", tags=["ML Irrigation Prediction"])
app.include_router(schedule.router, prefix="/api/schedules", tags=["Daily & Weekly Schedules"])
app.include_router(schedule.router, prefix="/api/schedule", tags=["Schedule Optimizer"], include_in_schema=False)
app.include_router(voice_assistant.router, prefix="/api/voice", tags=["AI Voice Assistant (Sarvam)"])
app.include_router(alerts.router, prefix="/api/alerts", tags=["Alerts & Notifications"])
app.include_router(reports.router, prefix="/api/reports", tags=["Analytics & Reports"])

# Milestone 3 Showcase Endpoint
@app.get("/api/v1/alerts/{field_id}", tags=["Milestone 3 Alert Engine"])
def get_field_alerts(
    field_id: int, 
    soil_moisture: float = 15.0, 
    water_usage: float = 6000.0, 
    hours_offline: float = 0.0
):
    """
    Milestone 3: Checks for drought, over-watering, and sensor failures.
    Triggers simulated multi-channel notifications (SMS, Email, Web Push).
    """
    try:
        from alerts_notification.alerts_service import check_alert_rules
        from alerts_notification.notification_service import send_notifications
        triggered_alerts = check_alert_rules(soil_moisture, water_usage, hours_offline)
        notifications = send_notifications(
            farmer_phone="+91-9876543210", 
            supervisor_email="admin@krishijal.com", 
            alerts=triggered_alerts
        )
    except Exception as err:
        # Fallback if standalone microservice package not loaded
        triggered_alerts = [
            {"type": "DROUGHT_RISK", "severity": "CRITICAL", "message": f"Critical drought risk! Soil moisture is at {soil_moisture}%.", "action": "Turn on irrigation immediately."}
        ] if soil_moisture < 20.0 else []
        notifications = [f"[SMS to +91-9876543210]: Critical drought risk! Soil moisture is at {soil_moisture}%."] if soil_moisture < 20.0 else []

    return {
        "field_id": field_id,
        "total_alerts": len(triggered_alerts),
        "alerts": triggered_alerts,
        "notification_logs": notifications
    }

@app.get("/")
def root():
    return {
        "title": settings.APP_NAME,
        "version": "1.0.0",
        "status": "online",
        "docs": "/docs",
        "endpoints": {
            "health": "/api/health",
            "fields": "/api/fields",
            "schedules": "/api/schedules",
            "schedule_optimizer": "/api/schedule/{field_id}?minutes_needed=120&rain_mm=0",
            "weather": "/api/weather",
            "ml_prediction": "/api/ml/predict",
            "voice_assistant": "/api/voice/query",
            "alerts": "/api/alerts",
            "milestone3_alerts": "/api/v1/alerts/{field_id}",
            "reports_csv": "/api/reports/csv",
            "reports_pdf": "/api/reports/pdf"
        }
    }
