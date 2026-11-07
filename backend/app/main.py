import sys
import os
import warnings

# Suppress harmless Pydantic v1->v2 compatibility warnings
warnings.filterwarnings("ignore", category=UserWarning, module="pydantic")

# Ensure backend directory is in Python path for root-level execution
_backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if _backend_dir not in sys.path:
    sys.path.insert(0, _backend_dir)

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
app.include_router(voice_assistant.router, prefix="/api/voice", tags=["AI Voice Assistant (Sarvam)"])
app.include_router(alerts.router, prefix="/api/alerts", tags=["Alerts & Notifications"])
app.include_router(reports.router, prefix="/api/reports", tags=["Analytics & Reports"])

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
            "weather": "/api/weather",
            "ml_prediction": "/api/ml/predict",
            "voice_assistant": "/api/voice/query",
            "alerts": "/api/alerts",
            "reports_csv": "/api/reports/csv",
            "reports_pdf": "/api/reports/pdf"
        }
    }
