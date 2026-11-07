from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List, Optional
from datetime import datetime
from app.database import get_db
from app.models import Field, SensorReading, Alert
from app.schemas import FieldResponse, FieldCreate, FieldUpdate
from app.services.sensor_validator import SensorValidator

router = APIRouter()

def compute_moisture_status(moisture: float, min_thresh: float, max_thresh: float) -> str:
    if moisture < min_thresh:
        return "CRITICAL_DRY"
    elif moisture < min_thresh + 3.0:
        return "MODERATE"
    elif moisture <= max_thresh:
        return "OPTIMAL"
    else:
        return "OVER_WATERED"

@router.get("", response_model=List[FieldResponse])
def get_all_fields(farmer_id: int = 1, db: Session = Depends(get_db)):
    fields = db.query(Field).filter(Field.farmer_id == farmer_id).all()
    if not fields:
        fields = db.query(Field).all()

    result = []
    for f in fields:
        latest_reading = db.query(SensorReading).filter(
            SensorReading.field_id == f.id
        ).order_by(SensorReading.recorded_at.desc()).first()

        latest_moist = latest_reading.soil_moisture_pct if latest_reading else 22.0
        status = compute_moisture_status(latest_moist, f.target_moisture_min, f.target_moisture_max)

        f_dict = {
            "id": f.id,
            "farmer_id": f.farmer_id,
            "name": f.name,
            "area_acres": f.area_acres,
            "crop_type": f.crop_type,
            "growth_stage": f.growth_stage,
            "soil_type": f.soil_type,
            "irrigation_type": f.irrigation_type,
            "pump_status": f.pump_status,
            "target_moisture_min": f.target_moisture_min,
            "target_moisture_max": f.target_moisture_max,
            "last_irrigated_at": f.last_irrigated_at,
            "created_at": f.created_at,
            "sensors": f.sensors,
            "latest_moisture": latest_moist,
            "moisture_status": status,
            "last_sensor_update": latest_reading.recorded_at if latest_reading else None,
            "last_sensor_update_relative": SensorValidator.format_relative_time(latest_reading.recorded_at) if latest_reading else "No updates",
            "sensor_device_status": latest_reading.device_status if latest_reading else (f.sensors[0].status if f.sensors else "OFFLINE"),
            "is_sensor_simulated": latest_reading.is_simulated if latest_reading else True
        }
        result.append(f_dict)

    return result

@router.get("/{field_id}", response_model=FieldResponse)
def get_field_by_id(field_id: int, db: Session = Depends(get_db)):
    field = db.query(Field).filter(Field.id == field_id).first()
    if not field:
        raise HTTPException(status_code=404, detail="Field not found")

    latest_reading = db.query(SensorReading).filter(
        SensorReading.field_id == field.id
    ).order_by(SensorReading.recorded_at.desc()).first()

    latest_moist = latest_reading.soil_moisture_pct if latest_reading else 22.0
    status = compute_moisture_status(latest_moist, field.target_moisture_min, field.target_moisture_max)

    return {
        "id": field.id,
        "farmer_id": field.farmer_id,
        "name": field.name,
        "area_acres": field.area_acres,
        "crop_type": field.crop_type,
        "growth_stage": field.growth_stage,
        "soil_type": field.soil_type,
        "irrigation_type": field.irrigation_type,
        "pump_status": field.pump_status,
        "target_moisture_min": field.target_moisture_min,
        "target_moisture_max": field.target_moisture_max,
        "last_irrigated_at": field.last_irrigated_at,
        "created_at": field.created_at,
        "sensors": field.sensors,
        "latest_moisture": latest_moist,
        "moisture_status": status,
        "last_sensor_update": latest_reading.recorded_at if latest_reading else None,
        "last_sensor_update_relative": SensorValidator.format_relative_time(latest_reading.recorded_at) if latest_reading else "No updates",
        "sensor_device_status": latest_reading.device_status if latest_reading else (field.sensors[0].status if field.sensors else "OFFLINE"),
        "is_sensor_simulated": latest_reading.is_simulated if latest_reading else True
    }

@router.post("", response_model=FieldResponse)
def create_field(payload: FieldCreate, farmer_id: int = 1, current_farmer_id: Optional[int] = None, db: Session = Depends(get_db)):
    actual_farmer_id = current_farmer_id if current_farmer_id is not None else farmer_id
    f = Field(
        farmer_id=actual_farmer_id,
        name=payload.name,
        area_acres=payload.area_acres,
        crop_type=payload.crop_type,
        growth_stage=payload.growth_stage,
        soil_type=payload.soil_type,
        irrigation_type=payload.irrigation_type,
        target_moisture_min=payload.target_moisture_min,
        target_moisture_max=payload.target_moisture_max
    )
    db.add(f)
    db.commit()
    db.refresh(f)
    return get_field_by_id(f.id, db)

@router.put("/{field_id}")
def update_field(field_id: int, payload: FieldUpdate, db: Session = Depends(get_db)):
    field = db.query(Field).filter(Field.id == field_id).first()
    if not field:
        raise HTTPException(status_code=404, detail="Field not found")

    for k, v in payload.dict(exclude_unset=True).items():
        setattr(field, k, v)
    db.commit()
    return {"status": "updated", "field_id": field.id}

@router.post("/{field_id}/pump")
def toggle_pump(field_id: int, new_status: str, db: Session = Depends(get_db)):
    """
    Controls smart irrigation pump: ON, OFF, AUTO.
    """
    field = db.query(Field).filter(Field.id == field_id).first()
    if not field:
        raise HTTPException(status_code=404, detail="Field not found")

    status_upper = new_status.upper()
    if status_upper not in ["ON", "OFF", "AUTO"]:
        raise HTTPException(status_code=400, detail="Status must be ON, OFF, or AUTO")

    field.pump_status = status_upper
    if status_upper == "ON":
        field.last_irrigated_at = datetime.utcnow()
        # Create an informative alert
        alert = Alert(
            farmer_id=field.farmer_id,
            field_id=field.id,
            title=f"Pump Started: {field.name}",
            message=f"Irrigation pump was triggered manually for {field.name}. Monitoring moisture replenishment.",
            severity="INFO",
            alert_type="PUMP_CYCLE"
        )
        db.add(alert)

    db.commit()
    return {
        "status": "success",
        "field_id": field.id,
        "pump_status": field.pump_status,
        "last_irrigated_at": field.last_irrigated_at.isoformat() if field.last_irrigated_at else None
    }
