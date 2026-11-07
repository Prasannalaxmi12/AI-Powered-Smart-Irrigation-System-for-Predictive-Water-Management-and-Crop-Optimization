from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List, Optional
from datetime import date, timedelta
from app.database import get_db
from app.models import IrrigationSchedule, Field, SensorReading
from app.schemas import ScheduleCreate, ScheduleResponse
from app.ml.predictor import predictor
from app.services.weather_service import weather_service

router = APIRouter()

@router.get("", response_model=List[ScheduleResponse])
def get_schedules(
    view: str = "all",  # 'today', 'weekly', 'all'
    field_id: Optional[int] = None,
    db: Session = Depends(get_db)
):
    query = db.query(IrrigationSchedule)
    today = date.today()

    if field_id is not None:
        query = query.filter(IrrigationSchedule.field_id == field_id)

    if view == "today":
        query = query.filter(IrrigationSchedule.scheduled_date == today)
    elif view == "weekly":
        week_end = today + timedelta(days=7)
        query = query.filter(
            IrrigationSchedule.scheduled_date >= today - timedelta(days=1),
            IrrigationSchedule.scheduled_date <= week_end
        )

    schedules = query.order_by(IrrigationSchedule.scheduled_date.asc(), IrrigationSchedule.start_time.asc()).all()

    result = []
    for s in schedules:
        field = s.field
        result.append({
            "id": s.id,
            "field_id": s.field_id,
            "field_name": field.name if field else "Unknown Field",
            "crop_type": field.crop_type if field else "N/A",
            "scheduled_date": s.scheduled_date,
            "start_time": s.start_time,
            "end_time": s.end_time,
            "duration_minutes": s.duration_minutes,
            "water_volume_liters": s.water_volume_liters,
            "status": s.status,
            "triggered_by": s.triggered_by,
            "reason": s.reason,
            "created_at": s.created_at
        })

    return result

@router.post("", response_model=ScheduleResponse)
def create_schedule(payload: ScheduleCreate, db: Session = Depends(get_db)):
    field = db.query(Field).filter(Field.id == payload.field_id).first()
    if not field:
        raise HTTPException(status_code=404, detail="Field not found")

    sched = IrrigationSchedule(
        field_id=payload.field_id,
        scheduled_date=payload.scheduled_date,
        start_time=payload.start_time,
        end_time=payload.end_time,
        duration_minutes=payload.duration_minutes,
        water_volume_liters=payload.water_volume_liters,
        triggered_by=payload.triggered_by or "FARMER_MANUAL",
        reason=payload.reason or "Manual farmer irrigation plan"
    )
    db.add(sched)
    db.commit()
    db.refresh(sched)

    return {
        "id": sched.id,
        "field_id": sched.field_id,
        "field_name": field.name,
        "crop_type": field.crop_type,
        "scheduled_date": sched.scheduled_date,
        "start_time": sched.start_time,
        "end_time": sched.end_time,
        "duration_minutes": sched.duration_minutes,
        "water_volume_liters": sched.water_volume_liters,
        "status": sched.status,
        "triggered_by": sched.triggered_by,
        "reason": sched.reason,
        "created_at": sched.created_at
    }

@router.put("/{schedule_id}/status")
def update_schedule_status(schedule_id: int, new_status: str, db: Session = Depends(get_db)):
    sched = db.query(IrrigationSchedule).filter(IrrigationSchedule.id == schedule_id).first()
    if not sched:
        raise HTTPException(status_code=404, detail="Schedule not found")

    status_upper = new_status.upper()
    if status_upper not in ["PENDING", "RUNNING", "COMPLETED", "SKIPPED"]:
        raise HTTPException(status_code=400, detail="Invalid status")

    sched.status = status_upper
    db.commit()
    return {"status": "success", "schedule_id": sched.id, "new_status": sched.status}

@router.post("/generate-auto")
def auto_generate_schedules(db: Session = Depends(get_db)):
    """
    Evaluates all fields using the Random Forest ML pipeline and weather forecast.
    Auto-schedules required waterings into energy-efficient slots.
    """
    fields = db.query(Field).all()
    today = date.today()
    created = []

    weather = weather_service.get_current_and_forecast()
    current_weather = weather.get("current", {})
    air_temp = current_weather.get("temperature_c", 30.0)
    humidity = current_weather.get("humidity_pct", 60.0)
    rain_forecast = current_weather.get("rainfall_forecast_24h_mm", 0.0)

    for f in fields:
        # Check if an active schedule already exists today
        existing = db.query(IrrigationSchedule).filter(
            IrrigationSchedule.field_id == f.id,
            IrrigationSchedule.scheduled_date == today,
            IrrigationSchedule.status.in_(["PENDING", "RUNNING"])
        ).first()

        if existing:
            continue

        latest_reading = db.query(SensorReading).filter(
            SensorReading.field_id == f.id
        ).order_by(SensorReading.recorded_at.desc()).first()

        moisture = latest_reading.soil_moisture_pct if latest_reading else 22.0

        pred = predictor.predict_field_irrigation(
            soil_moisture=moisture,
            soil_temp=25.0,
            air_temp=air_temp,
            air_humidity=humidity,
            rainfall_forecast=rain_forecast,
            crop_type=f.crop_type,
            growth_stage=f.growth_stage,
            soil_type=f.soil_type,
            field_area_acres=f.area_acres
        )

        if pred["needs_irrigation"]:
            start_t = "06:00 AM" if air_temp > 28 else "05:30 PM"
            dur = pred["duration_minutes"]
            end_t = "06:45 AM" if dur <= 45 else "07:15 AM"

            sch = IrrigationSchedule(
                field_id=f.id,
                scheduled_date=today,
                start_time=start_t,
                end_time=end_t,
                duration_minutes=dur,
                water_volume_liters=pred["total_field_volume_liters"],
                status="PENDING",
                triggered_by="AI_MODEL",
                reason=pred["explanation"]
            )
            db.add(sch)
            created.append({"field": f.name, "volume_liters": sch.water_volume_liters, "time": start_t})

    db.commit()
    return {"status": "success", "schedules_created": len(created), "details": created}

generate_auto_schedules = auto_generate_schedules

