from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List, Optional, Dict, Any
from datetime import datetime, timedelta
import random

from app.database import get_db
from app.models import Sensor, SensorReading, Field
from app.schemas import SensorReadingCreate, SensorReadingResponse
from app.services.sensor_validator import SensorValidator
from app.services.mqtt_service import mqtt_service
from app.services.alert_service import alert_engine

router = APIRouter()

def clean_and_normalize_reading(payload: SensorReadingCreate) -> Dict[str, Any]:
    """
    Normalizes and bounds raw telemetry readings into safe agronomic physiological ranges.
    """
    moist = max(0.0, min(100.0, float(payload.soil_moisture_pct)))
    soil_temp = max(-20.0, min(65.0, float(payload.soil_temp_c))) if payload.soil_temp_c is not None else None
    air_temp = max(-20.0, min(65.0, float(payload.air_temp_c))) if payload.air_temp_c is not None else None
    humidity = max(0.0, min(100.0, float(payload.air_humidity_pct))) if payload.air_humidity_pct is not None else None
    battery = max(0.0, min(100.0, float(payload.battery_level))) if payload.battery_level is not None else 100.0

    return {
        "soil_moisture_pct": moist,
        "soil_temp_c": soil_temp,
        "air_temp_c": air_temp,
        "air_humidity_pct": humidity,
        "battery_level": battery
    }

@router.post("/ingest", response_model=SensorReadingResponse, status_code=status.HTTP_201_CREATED)
def ingest_sensor_reading(payload: SensorReadingCreate, db: Session = Depends(get_db)):
    """
    Ingests a single soil moisture and environmental reading through REST API.
    Enforces validation, duplicates detection, and device staleness tracking.
    """
    field = db.query(Field).filter(Field.id == payload.field_id).first()
    if not field:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Field with ID {payload.field_id} does not exist"
        )

    # Resolve or auto-register sensor
    sensor = None
    if payload.sensor_identifier:
        sensor = db.query(Sensor).filter(Sensor.device_identifier == payload.sensor_identifier).first()
        if not sensor:
            sensor = Sensor(
                field_id=field.id,
                device_identifier=payload.sensor_identifier,
                sensor_type="Soil Moisture & Temp IoT Node",
                battery_pct=payload.battery_level or 95.0,
                status=payload.device_status or "ONLINE",
                last_heartbeat=datetime.utcnow()
            )
            db.add(sensor)
            db.commit()
            db.refresh(sensor)
        else:
            sensor.battery_pct = payload.battery_level or sensor.battery_pct
            sensor.last_heartbeat = datetime.utcnow()
            sensor.status = payload.device_status or "ONLINE"
            db.commit()
    elif payload.sensor_id:
        sensor = db.query(Sensor).filter(Sensor.id == payload.sensor_id).first()

    # Validate reading
    validation = SensorValidator.validate_reading(payload, db, sensor)

    if not validation.is_valid:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "message": "Invalid sensor reading rejected",
                "errors": validation.errors,
                "warnings": validation.warnings
            }
        )

    cleaned = validation.cleaned_data

    reading = SensorReading(
        sensor_id=sensor.id if sensor else (field.sensors[0].id if field.sensors else None),
        field_id=field.id,
        soil_moisture_pct=cleaned["soil_moisture_pct"],
        soil_temp_c=cleaned["soil_temp_c"],
        air_temp_c=cleaned["air_temp_c"],
        air_humidity_pct=cleaned["air_humidity_pct"],
        battery_level=cleaned["battery_level"],
        device_status=cleaned["device_status"],
        is_simulated=payload.is_simulated or False,
        recorded_at=cleaned["recorded_at"]
    )
    db.add(reading)
    db.commit()
    db.refresh(reading)

    # Evaluate automatic agronomic alert rules
    alert_engine.evaluate_field_telemetry(db, field, cleaned["soil_moisture_pct"])

    return reading

@router.post("/batch", status_code=status.HTTP_201_CREATED)
def ingest_batch_sensor_readings(readings: List[SensorReadingCreate], db: Session = Depends(get_db)):
    """
    Ingests multiple sensor readings in a single atomic or multi-packet transaction.
    """
    accepted = []
    rejected = []

    for idx, item in enumerate(readings):
        field = db.query(Field).filter(Field.id == item.field_id).first()
        if not field:
            rejected.append({"index": idx, "field_id": item.field_id, "error": "Field not found"})
            continue

        sensor = None
        if item.sensor_identifier:
            sensor = db.query(Sensor).filter(Sensor.device_identifier == item.sensor_identifier).first()

        validation = SensorValidator.validate_reading(item, db, sensor)
        if not validation.is_valid:
            rejected.append({"index": idx, "errors": validation.errors})
            continue

        cleaned = validation.cleaned_data
        r = SensorReading(
            sensor_id=sensor.id if sensor else (field.sensors[0].id if field.sensors else None),
            field_id=field.id,
            soil_moisture_pct=cleaned["soil_moisture_pct"],
            soil_temp_c=cleaned["soil_temp_c"],
            air_temp_c=cleaned["air_temp_c"],
            air_humidity_pct=cleaned["air_humidity_pct"],
            battery_level=cleaned["battery_level"],
            device_status=cleaned["device_status"],
            is_simulated=item.is_simulated or False,
            recorded_at=cleaned["recorded_at"]
        )
        db.add(r)
        accepted.append({
            "index": idx,
            "field_id": item.field_id,
            "moisture": cleaned["soil_moisture_pct"],
            "status": cleaned["device_status"]
        })

    db.commit()

    return {
        "status": "success",
        "total_submitted": len(readings),
        "total_accepted": len(accepted),
        "total_rejected": len(rejected),
        "accepted": accepted,
        "rejected": rejected
    }

@router.post("/mqtt/packet")
def ingest_mqtt_telemetry_packet(payload: Dict[str, Any], db: Session = Depends(get_db)):
    """
    Simulates or delivers an MQTT telemetry packet into the MQTT pipeline.
    """
    topic = payload.get("topic", f"krishi/fields/{payload.get('field_id', 1)}/telemetry")
    result = mqtt_service.process_telemetry_packet(topic, payload, db)

    if not result.get("success"):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=result
        )

    return result

@router.get("/latest/{field_id}")
def get_latest_sensor_reading(field_id: int, db: Session = Depends(get_db)):
    """
    Retrieves the most recent sensor reading for a field, including relative time and device status.
    """
    field = db.query(Field).filter(Field.id == field_id).first()
    if not field:
        raise HTTPException(status_code=404, detail="Field not found")

    latest = db.query(SensorReading).filter(
        SensorReading.field_id == field_id
    ).order_by(SensorReading.recorded_at.desc()).first()

    if not latest:
        return {
            "field_id": field_id,
            "has_readings": False,
            "message": "No sensor readings recorded for this field yet"
        }

    relative_time = SensorValidator.format_relative_time(latest.recorded_at)

    return {
        "field_id": field_id,
        "field_name": field.name,
        "has_readings": True,
        "reading_id": latest.id,
        "soil_moisture_pct": latest.soil_moisture_pct,
        "soil_temp_c": latest.soil_temp_c,
        "air_temp_c": latest.air_temp_c,
        "air_humidity_pct": latest.air_humidity_pct,
        "battery_level": latest.battery_level,
        "device_status": latest.device_status,
        "is_simulated": latest.is_simulated,
        "recorded_at": latest.recorded_at.isoformat(),
        "recorded_at_relative": relative_time,
        "relative_time": relative_time,
        "sensor_identifier": latest.sensor.device_identifier if latest.sensor else None
    }

@router.get("/status/{field_id}")
def get_sensor_health_and_diagnostics(field_id: int, db: Session = Depends(get_db)):
    """
    Diagnoses sensor health, staleness, battery levels, and telemetry gaps for a field.
    """
    field = db.query(Field).filter(Field.id == field_id).first()
    if not field:
        raise HTTPException(status_code=404, detail="Field not found")

    sensor_diagnostics = []
    for s in field.sensors:
        stale_check = SensorValidator.check_sensor_staleness(db, s.id)
        sensor_diagnostics.append(stale_check)

    gap_analysis = SensorValidator.detect_reading_gaps(db, field_id, expected_interval_minutes=30, lookback_hours=24)

    latest_reading = db.query(SensorReading).filter(
        SensorReading.field_id == field_id
    ).order_by(SensorReading.recorded_at.desc()).first()

    return {
        "field_id": field.id,
        "field_name": field.name,
        "sensors_count": len(field.sensors),
        "sensors": sensor_diagnostics,
        "last_reading_time": latest_reading.recorded_at.isoformat() if latest_reading else None,
        "last_reading_relative": SensorValidator.format_relative_time(latest_reading.recorded_at) if latest_reading else "Never",
        "is_hardware_connected": any(not r.is_simulated for r in (latest_reading, ) if r),
        "gap_analysis": gap_analysis
    }

@router.get("/history/{field_id}")
def get_sensor_history(field_id: int, days: int = 7, db: Session = Depends(get_db)):
    """
    Returns time-series sensor history for plotting Recharts graphs.
    """
    field = db.query(Field).filter(Field.id == field_id).first()
    if not field:
        raise HTTPException(status_code=404, detail="Field not found")

    since_date = datetime.utcnow() - timedelta(days=days)
    readings = db.query(SensorReading).filter(
        SensorReading.field_id == field_id,
        SensorReading.recorded_at >= since_date
    ).order_by(SensorReading.recorded_at.asc()).all()

    points = []
    for r in readings:
        points.append({
            "timestamp": r.recorded_at.strftime("%b %d, %H:%M"),
            "soil_moisture": r.soil_moisture_pct,
            "soil_temp": r.soil_temp_c,
            "air_temp": r.air_temp_c,
            "humidity": r.air_humidity_pct,
            "battery_level": r.battery_level,
            "device_status": r.device_status,
            "min_threshold": field.target_moisture_min,
            "max_threshold": field.target_moisture_max,
            "is_simulated": r.is_simulated
        })

    return {
        "field_id": field.id,
        "field_name": field.name,
        "crop_type": field.crop_type,
        "target_moisture_min": field.target_moisture_min,
        "target_moisture_max": field.target_moisture_max,
        "readings_count": len(points),
        "data": points
    }

@router.post("/simulate-tick")
def trigger_simulation_tick(db: Session = Depends(get_db)):
    """
    Simulates a live IoT sensor data pulse across all registered fields.
    Clearly marks is_simulated=True so simulated data is never confused with real hardware.
    """
    fields = db.query(Field).all()
    updated_readings = []

    for f in fields:
        latest = db.query(SensorReading).filter(
            SensorReading.field_id == f.id
        ).order_by(SensorReading.recorded_at.desc()).first()

        prev_moisture = latest.soil_moisture_pct if latest else 22.0
        
        # If pump is ON, moisture rises; otherwise slow evaporation
        if f.pump_status == "ON":
            delta_moist = random.uniform(2.5, 4.5)
        else:
            delta_moist = random.uniform(-0.6, -0.1)

        new_moist = max(10.0, min(48.0, prev_moisture + delta_moist))
        air_temp = round(28.0 + random.uniform(-2.0, 3.5), 1)
        soil_temp = round(air_temp * 0.85 + random.uniform(1.0, 3.0), 1)

        reading = SensorReading(
            sensor_id=f.sensors[0].id if f.sensors else None,
            field_id=f.id,
            soil_moisture_pct=round(new_moist, 1),
            soil_temp_c=soil_temp,
            air_temp_c=air_temp,
            air_humidity_pct=round(60.0 + random.uniform(-8.0, 8.0), 1),
            battery_level=92.0,
            device_status="ONLINE",
            is_simulated=True,
            recorded_at=datetime.utcnow()
        )
        db.add(reading)
        db.commit()
        db.refresh(reading)

        # Alert evaluation
        alert_engine.evaluate_field_telemetry(db, f, new_moist)

        updated_readings.append({
            "field_id": f.id,
            "field_name": f.name,
            "new_moisture": round(new_moist, 1),
            "pump_status": f.pump_status,
            "is_simulated": True
        })

    return {
        "status": "success",
        "message": "Simulated live telemetry pulse recorded across all fields (labeled demo data)",
        "fields_updated": updated_readings
    }
