from datetime import datetime, timedelta
import math
from typing import Dict, Any, List, Optional, Tuple
from sqlalchemy.orm import Session
from app.models import Sensor, SensorReading, Field
from app.schemas import SensorReadingCreate
from app.config import settings

class ValidationResult:
    def __init__(
        self,
        is_valid: bool,
        is_duplicate: bool = False,
        is_stale: bool = False,
        errors: Optional[List[str]] = None,
        warnings: Optional[List[str]] = None,
        cleaned_data: Optional[Dict[str, Any]] = None,
        device_status: str = "ONLINE"
    ):
        self.is_valid = is_valid
        self.is_duplicate = is_duplicate
        self.is_stale = is_stale
        self.errors = errors or []
        self.warnings = warnings or []
        self.cleaned_data = cleaned_data or {}
        self.device_status = device_status

    def to_dict(self) -> Dict[str, Any]:
        return {
            "is_valid": self.is_valid,
            "is_duplicate": self.is_duplicate,
            "is_stale": self.is_stale,
            "errors": self.errors,
            "warnings": self.warnings,
            "device_status": self.device_status
        }


class SensorValidator:
    """
    Validates IoT sensor readings, enforces physical agronomic boundaries,
    and detects duplicate, stale, missing, or corrupt telemetry.
    """

    # Physical Agronomic Thresholds
    MIN_MOISTURE = 0.0
    MAX_MOISTURE = 100.0
    MIN_TEMP_C = -20.0
    MAX_TEMP_C = 65.0
    MIN_HUMIDITY = 0.0
    MAX_HUMIDITY = 100.0
    MIN_BATTERY = 0.0
    MAX_BATTERY = 100.0

    @classmethod
    def validate_reading(
        cls,
        payload: SensorReadingCreate,
        db: Session,
        sensor: Optional[Sensor] = None
    ) -> ValidationResult:
        errors = []
        warnings = []
        is_duplicate = False
        is_stale = False
        device_status = payload.device_status or "ONLINE"

        # 1. Soil Moisture Physical Bound Validation
        moisture = payload.soil_moisture_pct
        if moisture is None or (isinstance(moisture, float) and math.isnan(moisture)):
            errors.append("Soil moisture percentage is required and cannot be NaN.")
        elif moisture < cls.MIN_MOISTURE or moisture > cls.MAX_MOISTURE:
            errors.append(
                f"Soil moisture {moisture}% is physically invalid. Expected range: [{cls.MIN_MOISTURE}, {cls.MAX_MOISTURE}]%."
            )

        # 2. Temperature Physical Bound Validation
        soil_temp = payload.soil_temp_c if payload.soil_temp_c is not None else 24.5
        if soil_temp < cls.MIN_TEMP_C or soil_temp > cls.MAX_TEMP_C:
            errors.append(
                f"Soil temperature {soil_temp}°C exceeds physical bounds [{cls.MIN_TEMP_C}, {cls.MAX_TEMP_C}]°C."
            )

        air_temp = payload.air_temp_c if payload.air_temp_c is not None else 28.0
        if air_temp < cls.MIN_TEMP_C or air_temp > cls.MAX_TEMP_C:
            errors.append(
                f"Air temperature {air_temp}°C exceeds physical bounds [{cls.MIN_TEMP_C}, {cls.MAX_TEMP_C}]°C."
            )

        # 3. Humidity Physical Bound Validation
        humidity = payload.air_humidity_pct if payload.air_humidity_pct is not None else 60.0
        if humidity < cls.MIN_HUMIDITY or humidity > cls.MAX_HUMIDITY:
            errors.append(
                f"Relative humidity {humidity}% exceeds physical bounds [{cls.MIN_HUMIDITY}, {cls.MAX_HUMIDITY}]%."
            )

        # 4. Battery Level Validation
        battery = payload.battery_level if payload.battery_level is not None else 95.0
        if battery < cls.MIN_BATTERY or battery > cls.MAX_BATTERY:
            warnings.append(f"Battery level {battery}% out of range. Clamping to [0, 100]%.")
            battery = max(cls.MIN_BATTERY, min(cls.MAX_BATTERY, battery))

        if battery < 20.0:
            device_status = "LOW_BATTERY"
            warnings.append(f"Sensor battery critically low: {battery}%.")

        # 5. Timestamp & Staleness Detection
        record_time = payload.recorded_at or datetime.utcnow()
        now = datetime.utcnow()

        # Future timestamp check
        if record_time > now + timedelta(minutes=5):
            warnings.append(f"Sensor timestamp is in the future: {record_time.isoformat()}. Adjusting to current UTC.")
            record_time = now

        # Stale reading check (packet timestamp older than threshold)
        if record_time < now - timedelta(hours=24):
            is_stale = True
            device_status = "STALE"
            warnings.append(f"Reading timestamp {record_time.isoformat()} is older than 24 hours (stale data packet).")

        # 6. Duplicate Packet Detection
        sensor_id = sensor.id if sensor else None
        if sensor_id or payload.field_id:
            # Query recent reading from the same sensor in the last 15 seconds
            query = db.query(SensorReading).filter(
                SensorReading.field_id == payload.field_id
            )
            if sensor_id:
                query = query.filter(SensorReading.sensor_id == sensor_id)

            recent = query.order_by(SensorReading.recorded_at.desc()).first()
            if recent:
                time_diff = abs((recent.recorded_at - record_time).total_seconds())
                is_identical_val = (
                    abs(recent.soil_moisture_pct - float(moisture or 0)) < 0.05 and
                    abs(recent.soil_temp_c - float(soil_temp)) < 0.1
                )
                if time_diff < 10.0 and is_identical_val:
                    is_duplicate = True
                    errors.append(
                        f"Duplicate sensor reading detected for field {payload.field_id} "
                        f"(recorded {time_diff:.1f}s ago with identical telemetry)."
                    )

        is_valid = len(errors) == 0

        cleaned_data = {
            "soil_moisture_pct": round(float(moisture), 1) if moisture is not None and not math.isnan(moisture) else 0.0,
            "soil_temp_c": round(float(soil_temp), 1),
            "air_temp_c": round(float(air_temp), 1),
            "air_humidity_pct": round(float(humidity), 1),
            "battery_level": round(float(battery), 1),
            "recorded_at": record_time,
            "device_status": device_status
        }

        return ValidationResult(
            is_valid=is_valid,
            is_duplicate=is_duplicate,
            is_stale=is_stale,
            errors=errors,
            warnings=warnings,
            cleaned_data=cleaned_data,
            device_status=device_status
        )

    @classmethod
    def check_sensor_staleness(
        cls,
        db: Session,
        sensor_id: int,
        threshold_minutes: Optional[int] = None
    ) -> Dict[str, Any]:
        """
        Evaluates whether a sensor has stopped reporting and marks its status STALE / OFFLINE.
        """
        threshold = threshold_minutes or settings.SENSOR_STALE_THRESHOLD_MINUTES
        sensor = db.query(Sensor).filter(Sensor.id == sensor_id).first()
        if not sensor:
            return {"error": "Sensor not found", "is_stale": True}

        now = datetime.utcnow()
        last_seen = sensor.last_heartbeat or sensor.created_at
        minutes_inactive = (now - last_seen).total_seconds() / 60.0

        is_stale = minutes_inactive > threshold

        if is_stale and sensor.status == "ONLINE":
            sensor.status = "STALE"
            db.commit()
        elif not is_stale and sensor.status == "STALE":
            sensor.status = "ONLINE"
            db.commit()

        return {
            "sensor_id": sensor.id,
            "device_identifier": sensor.device_identifier,
            "status": sensor.status,
            "last_heartbeat": last_seen.isoformat(),
            "minutes_inactive": round(minutes_inactive, 1),
            "is_stale": is_stale,
            "threshold_minutes": threshold
        }

    @classmethod
    def detect_reading_gaps(
        cls,
        db: Session,
        field_id: int,
        expected_interval_minutes: int = 30,
        lookback_hours: int = 24
    ) -> Dict[str, Any]:
        """
        Scans time-series telemetry to detect missing readings and telemetry dropout intervals.
        """
        since_time = datetime.utcnow() - timedelta(hours=lookback_hours)
        readings = db.query(SensorReading).filter(
            SensorReading.field_id == field_id,
            SensorReading.recorded_at >= since_time
        ).order_by(SensorReading.recorded_at.asc()).all()

        gaps = []
        gap_threshold_seconds = expected_interval_minutes * 60 * 1.8  # 1.8x interval tolerance

        for i in range(1, len(readings)):
            prev_t = readings[i - 1].recorded_at
            curr_t = readings[i].recorded_at
            diff_seconds = (curr_t - prev_t).total_seconds()

            if diff_seconds > gap_threshold_seconds:
                gaps.append({
                    "gap_start": prev_t.isoformat(),
                    "gap_end": curr_t.isoformat(),
                    "duration_minutes": round(diff_seconds / 60.0, 1),
                    "missed_packets_est": int(diff_seconds // (expected_interval_minutes * 60))
                })

        expected_total = int((lookback_hours * 60) / expected_interval_minutes)
        received_total = len(readings)
        reliability_pct = round(min(100.0, (received_total / max(1, expected_total)) * 100), 1)

        return {
            "field_id": field_id,
            "lookback_hours": lookback_hours,
            "expected_interval_minutes": expected_interval_minutes,
            "total_readings_received": received_total,
            "estimated_readings_expected": expected_total,
            "reliability_percentage": reliability_pct,
            "gaps_detected_count": len(gaps),
            "gaps": gaps
        }

    @staticmethod
    def format_relative_time(dt: Optional[datetime]) -> str:
        """
        Formats a datetime into friendly relative elapsed time.
        """
        if not dt:
            return "No readings yet"
        
        diff = (datetime.utcnow() - dt).total_seconds()
        if diff < 60:
            return "Just now"
        elif diff < 3600:
            mins = int(diff // 60)
            return f"{mins} min{'s' if mins != 1 else ''} ago"
        elif diff < 86400:
            hours = int(diff // 3600)
            return f"{hours} hour{'s' if hours != 1 else ''} ago"
        else:
            days = int(diff // 86400)
            return f"{days} day{'s' if days != 1 else ''} ago"
