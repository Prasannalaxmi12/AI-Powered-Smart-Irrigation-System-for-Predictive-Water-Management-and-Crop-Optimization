import json
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from typing import List, Optional, Dict, Any
from datetime import datetime

from app.database import get_db
from app.models import Alert, Field, Sensor
from app.schemas import AlertResponse, AlertResolveRequest, ThresholdConfigUpdate, PushSubscriptionPayload
from app.services.notification_service import notification_service
from app.services.alert_service import alert_engine

router = APIRouter()

@router.get("", response_model=List[AlertResponse])
def get_alerts(
    status_filter: str = "all",
    unread_only: bool = False,
    field_id: Optional[int] = None,
    severity: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """
    Retrieves farm alerts with support for active vs resolved history and field filters.
    """
    # Safe handling if invoked directly in tests with Query default objects
    status_val = status_filter.default if hasattr(status_filter, "default") else status_filter
    unread_val = unread_only.default if hasattr(unread_only, "default") else unread_only
    field_val = field_id.default if hasattr(field_id, "default") else field_id
    sev_val = severity.default if hasattr(severity, "default") else severity

    query = db.query(Alert)

    if status_val == "active":
        query = query.filter(Alert.is_resolved == False)
    elif status_val == "resolved":
        query = query.filter(Alert.is_resolved == True)

    if unread_val:
        query = query.filter(Alert.is_read == False)

    if field_val:
        query = query.filter(Alert.field_id == field_val)

    if sev_val:
        query = query.filter(Alert.severity == str(sev_val).upper())

    alerts = query.order_by(Alert.created_at.desc()).all()
    result = []
    for a in alerts:
        field = a.field
        result.append({
            "id": a.id,
            "farmer_id": a.farmer_id,
            "field_id": a.field_id,
            "field_name": field.name if field else "General Farm",
            "title": a.title,
            "message": a.message,
            "severity": a.severity,
            "alert_type": a.alert_type,
            "is_read": a.is_read,
            "is_resolved": bool(a.is_resolved),
            "resolved_at": a.resolved_at,
            "resolved_by": a.resolved_by,
            "sent_channels": a.sent_channels,
            "delivery_status": a.delivery_status,
            "created_at": a.created_at
        })
    return result

@router.put("/{alert_id}/read")
def mark_alert_read(alert_id: int, db: Session = Depends(get_db)):
    """Marks an alert as read by the farmer."""
    alert = db.query(Alert).filter(Alert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    alert.is_read = True
    db.commit()
    return {"status": "success", "alert_id": alert.id, "is_read": True}

@router.put("/{alert_id}/resolve")
def resolve_alert(
    alert_id: int,
    payload: AlertResolveRequest = AlertResolveRequest(),
    db: Session = Depends(get_db)
):
    """
    Marks an alert as resolved with timestamp and resolver attribution.
    """
    alert = db.query(Alert).filter(Alert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")

    alert.is_resolved = True
    alert.resolved_at = datetime.utcnow()
    alert.resolved_by = payload.resolved_by or "Farmer"
    alert.is_read = True
    db.commit()

    return {
        "status": "success",
        "alert_id": alert.id,
        "is_resolved": True,
        "resolved_at": alert.resolved_at.isoformat(),
        "resolved_by": alert.resolved_by
    }

@router.put("/fields/{field_id}/thresholds")
def update_field_thresholds(
    field_id: int,
    payload: ThresholdConfigUpdate,
    db: Session = Depends(get_db)
):
    """
    Configures agronomic alert thresholds (minimum and maximum target soil moisture) for a field.
    """
    field = db.query(Field).filter(Field.id == field_id).first()
    if not field:
        raise HTTPException(status_code=404, detail="Field not found")

    if payload.target_moisture_min >= payload.target_moisture_max:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="target_moisture_min must be less than target_moisture_max"
        )

    field.target_moisture_min = payload.target_moisture_min
    field.target_moisture_max = payload.target_moisture_max
    db.commit()

    return {
        "status": "success",
        "field_id": field.id,
        "field_name": field.name,
        "target_moisture_min": field.target_moisture_min,
        "target_moisture_max": field.target_moisture_max,
        "message": "Field agronomic moisture thresholds updated successfully."
    }

@router.post("/subscribe-push")
def subscribe_browser_push(payload: PushSubscriptionPayload):
    """
    Registers a browser Web Push subscription for PWA alerts.
    """
    res = notification_service.subscribe_push(payload.dict())
    return res

@router.post("/test-trigger")
def trigger_test_alert(db: Session = Depends(get_db)):
    """
    Creates a real test alert demonstrating multi-channel delivery (Web Push, Twilio SMS, SendGrid Email).
    """
    field = db.query(Field).first()
    title = "Test Agronomic Alert: Microclimate Evapotranspiration Spike"
    msg = "Afternoon temperature reached 36°C with 15% humidity. Soil moisture drying faster than normal. Early evening irrigation recommended."

    dispatch = notification_service.dispatch_alert(
        alert_title=title,
        alert_message=msg,
        channels=["PUSH", "SMS", "EMAIL"]
    )

    alert = Alert(
        farmer_id=field.farmer_id if field else 1,
        field_id=field.id if field else None,
        title=title,
        message=msg,
        severity="WARNING",
        alert_type="WEATHER_HEAT_STRESS",
        sent_channels="PUSH,SMS,EMAIL",
        delivery_status=json.dumps(dispatch),
        is_read=False,
        is_resolved=False
    )
    db.add(alert)
    db.commit()
    db.refresh(alert)

    return {
        "status": "alert_dispatched",
        "alert_id": alert.id,
        "channels_notified": dispatch
    }
