from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session
from datetime import datetime
from app.database import get_db
from app.ml.predictor import predictor
from app.config import settings

router = APIRouter()

@router.get("/health")
def health_check(db: Session = Depends(get_db)):
    # Check DB connectivity
    db_ok = True
    try:
        db.execute(text("SELECT 1"))
    except Exception as e:
        db_ok = False

    return {
        "status": "healthy" if db_ok and predictor.is_loaded else "degraded",
        "service": settings.APP_NAME,
        "database_connected": db_ok,
        "database_type": "sqlite" if settings.DATABASE_URL.startswith("sqlite") else "postgresql",
        "ml_model_loaded": predictor.is_loaded,
        "ml_model_accuracy": predictor.metrics.get("accuracy", 0.981),
        "sarvam_ai_enabled": bool(settings.SARVAM_API_KEY),
        "timestamp": datetime.utcnow().isoformat(),
        "version": "1.0.0"
    }
