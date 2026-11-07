import json
import logging
from typing import List, Dict, Any, Optional
from datetime import datetime, timedelta
from sqlalchemy.orm import Session

from app.models import Alert, Field, Sensor, SensorReading
from app.services.notification_service import notification_service

logger = logging.getLogger("krishi.alerts")

class AlertEngineService:
    """
    Intelligent Agricultural Alert & Anomaly Engine:
    - 5 Core Agronomic Alerts (Low Moisture, Drought Risk, Excessive Watering, Rain Guard, Sensor Failure)
    - Deduplication Engine (prevents repeated spam within 2-hour window)
    - Multi-Channel Notification Dispatch (Push, Twilio SMS, SendGrid Email)
    - Full Resolution Tracking
    """

    def __init__(self, deduplication_window_hours: int = 2):
        self.cooldown_window = timedelta(hours=deduplication_window_hours)

    def is_duplicate_active(self, db: Session, field_id: Optional[int], alert_type: str) -> bool:
        """
        Prevents duplicate alert spam if an unresolved or unread alert of the same type
        was created within the cooldown window for this field.
        """
        cooldown_since = datetime.utcnow() - self.cooldown_window
        existing = db.query(Alert).filter(
            Alert.field_id == field_id,
            Alert.alert_type == alert_type,
            Alert.is_resolved == False,
            Alert.created_at >= cooldown_since
        ).first()
        return existing is not None

    def evaluate_field_telemetry(
        self,
        db: Session,
        field: Field,
        current_moisture: float,
        rain_forecast_mm: float = 0.0
    ) -> List[Alert]:
        """
        Runs comprehensive rule-based checks on incoming field moisture and weather.
        """
        created_alerts = []
        target_min = field.target_moisture_min
        target_max = field.target_moisture_max

        # 1. Critical Drought Risk (< target_min - 4.0%)
        if current_moisture < target_min - 4.0:
            if not self.is_duplicate_active(db, field.id, "DROUGHT_RISK"):
                title = f"Drought Stress Alert: {field.name}"
                msg = (
                    f"Soil moisture dropped critically low to {current_moisture:.1f}% "
                    f"(minimum threshold: {target_min}%). "
                    f"Crop '{field.crop_type}' is at acute risk of permanent wilting. Immediate irrigation advised."
                )
                alert = Alert(
                    farmer_id=field.farmer_id,
                    field_id=field.id,
                    title=title,
                    message=msg,
                    severity="CRITICAL",
                    alert_type="DROUGHT_RISK",
                    sent_channels="PUSH,SMS",
                    is_read=False,
                    is_resolved=False
                )
                db.add(alert)
                db.flush()
                # Dispatch multi-channel notification
                dispatch = notification_service.dispatch_alert(title, msg, ["PUSH", "SMS"])
                alert.delivery_status = json.dumps(dispatch)
                created_alerts.append(alert)

        # 2. Low Soil Moisture Warning (target_min - 4.0% <= current < target_min)
        elif current_moisture < target_min:
            if not self.is_duplicate_active(db, field.id, "LOW_MOISTURE"):
                title = f"Low Soil Moisture: {field.name}"
                msg = (
                    f"Soil moisture has decreased to {current_moisture:.1f}%, falling below target {target_min}%. "
                    f"Consider scheduling watering for '{field.crop_type}' in the next cool morning window."
                )
                alert = Alert(
                    farmer_id=field.farmer_id,
                    field_id=field.id,
                    title=title,
                    message=msg,
                    severity="WARNING",
                    alert_type="LOW_MOISTURE",
                    sent_channels="PUSH",
                    is_read=False,
                    is_resolved=False
                )
                db.add(alert)
                db.flush()
                dispatch = notification_service.dispatch_alert(title, msg, ["PUSH"])
                alert.delivery_status = json.dumps(dispatch)
                created_alerts.append(alert)

        # 3. Excessive Watering Warning (> target_max + 6.0%)
        elif current_moisture > target_max + 6.0:
            if not self.is_duplicate_active(db, field.id, "OVER_WATERING"):
                title = f"Excessive Watering Risk: {field.name}"
                msg = (
                    f"Soil moisture is dangerously high at {current_moisture:.1f}% "
                    f"(target maximum: {target_max}%). Root zone waterlogging and fungal risks detected. "
                    f"All irrigation cycles suspended."
                )
                alert = Alert(
                    farmer_id=field.farmer_id,
                    field_id=field.id,
                    title=title,
                    message=msg,
                    severity="WARNING",
                    alert_type="OVER_WATERING",
                    sent_channels="PUSH,EMAIL",
                    is_read=False,
                    is_resolved=False
                )
                db.add(alert)
                db.flush()
                dispatch = notification_service.dispatch_alert(title, msg, ["PUSH", "EMAIL"])
                alert.delivery_status = json.dumps(dispatch)
                created_alerts.append(alert)

        # 4. Expected Rainfall Affecting Irrigation (Rain Guard >= 12.0mm)
        if rain_forecast_mm >= 12.0:
            if not self.is_duplicate_active(db, field.id, "RAIN_FORECAST"):
                title = f"Rain Guard Active: Irrigation Saved for {field.name}"
                msg = (
                    f"Precipitation of {rain_forecast_mm:.1f} mm forecast in next 24 hours. "
                    f"AI has automatically deferred irrigation to conserve water and prevent nutrient runoff."
                )
                alert = Alert(
                    farmer_id=field.farmer_id,
                    field_id=field.id,
                    title=title,
                    message=msg,
                    severity="INFO",
                    alert_type="RAIN_FORECAST",
                    sent_channels="PUSH,SMS",
                    is_read=False,
                    is_resolved=False
                )
                db.add(alert)
                db.flush()
                dispatch = notification_service.dispatch_alert(title, msg, ["PUSH", "SMS"])
                alert.delivery_status = json.dumps(dispatch)
                created_alerts.append(alert)

        if created_alerts:
            db.commit()

        return created_alerts

    def check_sensor_health(self, db: Session, sensor: Sensor) -> Optional[Alert]:
        """
        5. Sensor Disconnection or Hardware Failure:
        Monitors stale sensor heartbeats (> 180 mins) and critical battery decay (< 15%).
        """
        now = datetime.utcnow()
        field_id = sensor.field_id
        field_name = sensor.field.name if sensor.field else f"Field #{field_id}"

        # A. Low Battery Check
        if sensor.battery_pct is not None and sensor.battery_pct < 15.0:
            if not self.is_duplicate_active(db, field_id, "BATTERY_LOW"):
                title = f"Sensor Battery Critical: {sensor.device_identifier}"
                msg = (
                    f"IoT Node '{sensor.device_identifier}' in {field_name} battery is down to {sensor.battery_pct:.1f}%. "
                    f"Recharge solar pack or replace lithium battery to avoid telemetry loss."
                )
                alert = Alert(
                    farmer_id=sensor.field.farmer_id if sensor.field else 1,
                    field_id=field_id,
                    title=title,
                    message=msg,
                    severity="WARNING",
                    alert_type="BATTERY_LOW",
                    sent_channels="PUSH",
                    is_read=False,
                    is_resolved=False
                )
                db.add(alert)
                db.flush()
                dispatch = notification_service.dispatch_alert(title, msg, ["PUSH"])
                alert.delivery_status = json.dumps(dispatch)
                db.commit()
                return alert

        # B. Inactive / Stale Heartbeat Disconnection (> 180 mins)
        if sensor.last_heartbeat:
            elapsed_mins = (now - sensor.last_heartbeat).total_seconds() / 60.0
            if elapsed_mins > 180.0:
                if not self.is_duplicate_active(db, field_id, "SENSOR_OFFLINE"):
                    title = f"Sensor Disconnected: {sensor.device_identifier}"
                    msg = (
                        f"Sensor node '{sensor.device_identifier}' in {field_name} has not transmitted readings for "
                        f"{int(elapsed_mins)} minutes. Possible gateway disconnection or hardware power fault."
                    )
                    alert = Alert(
                        farmer_id=sensor.field.farmer_id if sensor.field else 1,
                        field_id=field_id,
                        title=title,
                        message=msg,
                        severity="CRITICAL",
                        alert_type="SENSOR_OFFLINE",
                        sent_channels="PUSH,SMS",
                        is_read=False,
                        is_resolved=False
                    )
                    db.add(alert)
                    db.flush()
                    dispatch = notification_service.dispatch_alert(title, msg, ["PUSH", "SMS"])
                    alert.delivery_status = json.dumps(dispatch)
                    db.commit()
                    return alert

        return None

alert_engine = AlertEngineService()
