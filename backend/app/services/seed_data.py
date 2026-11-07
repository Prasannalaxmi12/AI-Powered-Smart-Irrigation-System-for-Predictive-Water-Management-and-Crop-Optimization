from datetime import datetime, timedelta, date
from sqlalchemy.orm import Session
import hashlib
from app.models import Farmer, Field, Sensor, SensorReading, IrrigationSchedule, Alert, WaterSavingsRecord

def hash_password(password: str) -> str:
    return hashlib.sha256(password.encode("utf-8")).hexdigest()

def seed_database(db: Session):
    # Check if database already has data
    if db.query(Farmer).first():
        return

    print("Seeding initial agricultural demo data...")

    # 1. Farmer Profile
    farmer = Farmer(
        name="Ramesh Gowda (ರಮೇಶ್ ಗೌಡ)",
        phone="9876543210",
        email="ramesh.gowda@krishimitra.in",
        password_hash=hash_password("krishi123"),
        village="Rampur",
        district="Mandya",
        state="Karnataka",
        preferred_language="kn",
        created_at=datetime.utcnow() - timedelta(days=60)
    )
    db.add(farmer)
    db.commit()
    db.refresh(farmer)

    # 2. Fields
    fields_data = [
        {
            "name": "North Parcel - Tomato (ಉತ್ತರ ಪಾರ್ಸೆಲ್ - ಟೊಮ್ಯಾಟೊ)",
            "area_acres": 1.5,
            "crop_type": "Tomato",
            "growth_stage": "Flowering",
            "soil_type": "Loamy",
            "irrigation_type": "Drip",
            "pump_status": "OFF",
            "target_moisture_min": 24.0,
            "target_moisture_max": 34.0,
            "current_moisture": 18.2,  # Low -> Needs water!
            "device_id": "IOT-MND-01",
            "battery": 92.0
        },
        {
            "name": "East Canal Field - Paddy (ಪೂರ್ವ ಕಾಲುವೆ ಗದ್ದೆ - ಭತ್ತ)",
            "area_acres": 2.5,
            "crop_type": "Rice (Paddy)",
            "growth_stage": "Vegetative",
            "soil_type": "Clay",
            "irrigation_type": "AWD (Alternate Wetting)",
            "pump_status": "OFF",
            "target_moisture_min": 32.0,
            "target_moisture_max": 45.0,
            "current_moisture": 37.5,  # Optimal
            "device_id": "IOT-MND-02",
            "battery": 88.0
        },
        {
            "name": "South Ridge - Maize (ದಕ್ಷಿಣ ಸಾಲು - ಜೋಳ)",
            "area_acres": 2.0,
            "crop_type": "Maize (Corn)",
            "growth_stage": "Initial",
            "soil_type": "Sandy",
            "irrigation_type": "Sprinkler",
            "pump_status": "OFF",
            "target_moisture_min": 18.0,
            "target_moisture_max": 28.0,
            "current_moisture": 22.0,  # Healthy
            "device_id": "IOT-MND-03",
            "battery": 42.0
        },
        {
            "name": "West Agro Plot - Sugarcane (ಪಶ್ಚಿಮ ಕೃಷಿ ಪ್ಲಾಟ್ - ಕಬ್ಬು)",
            "area_acres": 3.0,
            "crop_type": "Sugarcane",
            "growth_stage": "Maturity",
            "soil_type": "Clay",
            "irrigation_type": "Furrow",
            "pump_status": "AUTO",
            "target_moisture_min": 30.0,
            "target_moisture_max": 42.0,
            "current_moisture": 31.8,  # Optimal
            "device_id": "IOT-MND-04",
            "battery": 96.0
        }
    ]

    field_objects = []
    sensor_objects = []

    for item in fields_data:
        f = Field(
            farmer_id=farmer.id,
            name=item["name"],
            area_acres=item["area_acres"],
            crop_type=item["crop_type"],
            growth_stage=item["growth_stage"],
            soil_type=item["soil_type"],
            irrigation_type=item["irrigation_type"],
            pump_status=item["pump_status"],
            target_moisture_min=item["target_moisture_min"],
            target_moisture_max=item["target_moisture_max"],
            last_irrigated_at=datetime.utcnow() - timedelta(days=2, hours=4),
            created_at=datetime.utcnow() - timedelta(days=45)
        )
        db.add(f)
        db.commit()
        db.refresh(f)
        field_objects.append(f)

        s = Sensor(
            field_id=f.id,
            device_identifier=item["device_id"],
            sensor_type="Soil Moisture & Temp IoT Node",
            battery_pct=item["battery"],
            status="ONLINE",
            last_heartbeat=datetime.utcnow() - timedelta(minutes=12),
            created_at=datetime.utcnow() - timedelta(days=45)
        )
        db.add(s)
        db.commit()
        db.refresh(s)
        sensor_objects.append(s)

        # 3. Seed 14 Days Historical Telemetry (one reading every 4 hours)
        now = datetime.utcnow()
        base_moist = item["current_moisture"]
        for d in range(14, -1, -1):
            for h in [2, 6, 10, 14, 18, 22]:
                reading_time = now - timedelta(days=d, hours=(24 - h))
                # Diurnal temperature fluctuation
                temp_air = 22.0 + 10.0 * (1.0 - abs(h - 14) / 10.0)
                temp_soil = temp_air * 0.8 + 3.0
                hum = 75.0 - 25.0 * (1.0 - abs(h - 14) / 10.0)
                
                # Moisture variations
                # Daily depletion
                day_offset = (d % 3) * 2.5
                fluctuation = (h / 24.0) * 1.5
                rec_moist = max(12.0, base_moist + day_offset - fluctuation)

                r = SensorReading(
                    sensor_id=s.id,
                    field_id=f.id,
                    soil_moisture_pct=round(rec_moist, 1),
                    soil_temp_c=round(temp_soil, 1),
                    air_temp_c=round(temp_air, 1),
                    air_humidity_pct=round(hum, 1),
                    battery_level=max(30.0, item["battery"] - (d * 0.2)),
                    is_simulated=True,
                    recorded_at=reading_time
                )
                db.add(r)

    db.commit()

    # 4. Seed Irrigation Schedules
    today = date.today()
    tomato_field = field_objects[0]
    paddy_field = field_objects[1]
    maize_field = field_objects[2]

    schedules_data = [
        {
            "field_id": tomato_field.id,
            "scheduled_date": today,
            "start_time": "06:00 AM",
            "end_time": "06:45 AM",
            "duration_minutes": 45,
            "water_volume_liters": 11500.0,
            "status": "PENDING",
            "triggered_by": "AI_MODEL",
            "reason": "Predicted water deficit: Flowering stage + low soil moisture (18.2%)"
        },
        {
            "field_id": maize_field.id,
            "scheduled_date": today,
            "start_time": "07:00 AM",
            "end_time": "07:35 AM",
            "duration_minutes": 35,
            "water_volume_liters": 8200.0,
            "status": "COMPLETED",
            "triggered_by": "AI_MODEL",
            "reason": "Scheduled morning sprinkle cycle"
        },
        {
            "field_id": paddy_field.id,
            "scheduled_date": today + timedelta(days=1),
            "start_time": "05:30 AM",
            "end_time": "06:45 AM",
            "duration_minutes": 75,
            "water_volume_liters": 22000.0,
            "status": "PENDING",
            "triggered_by": "AI_MODEL",
            "reason": "Alternate Wetting and Drying (AWD) threshold reached"
        },
        {
            "field_id": tomato_field.id,
            "scheduled_date": today + timedelta(days=2),
            "start_time": "06:00 AM",
            "end_time": "06:40 AM",
            "duration_minutes": 40,
            "water_volume_liters": 10800.0,
            "status": "SKIPPED",
            "triggered_by": "WEATHER_OVERRIDE",
            "reason": "Rain Guard: Monsoon shower of 18mm forecast. Skipped to prevent over-watering."
        },
        {
            "field_id": maize_field.id,
            "scheduled_date": today + timedelta(days=3),
            "start_time": "06:30 AM",
            "end_time": "07:15 AM",
            "duration_minutes": 45,
            "water_volume_liters": 9500.0,
            "status": "PENDING",
            "triggered_by": "AI_MODEL",
            "reason": "Vegetative growth moisture replenishment"
        }
    ]

    for sch in schedules_data:
        s = IrrigationSchedule(**sch)
        db.add(s)

    # 5. Seed Alerts
    alerts_data = [
        {
            "farmer_id": farmer.id,
            "field_id": tomato_field.id,
            "title": "Drought Stress Alert: North Parcel (Tomato)",
            "message": "Soil moisture has dropped to 18.2% (critical threshold: 24%). AI schedule generated for 06:00 AM.",
            "severity": "CRITICAL",
            "alert_type": "DROUGHT_RISK",
            "is_read": False,
            "sent_channels": "PUSH,SMS"
        },
        {
            "farmer_id": farmer.id,
            "field_id": paddy_field.id,
            "title": "Rain Forecast: Irrigation Auto-Adjusted",
            "message": "18mm rainfall predicted in 48 hours. Upcoming Wednesday watering postponed to save 22,000L.",
            "severity": "INFO",
            "alert_type": "RAIN_FORECAST",
            "is_read": False,
            "sent_channels": "PUSH"
        },
        {
            "farmer_id": farmer.id,
            "field_id": maize_field.id,
            "title": "Irrigation Complete: South Ridge",
            "message": "35-minute morning sprinkler cycle completed. 8,200 Liters delivered successfully.",
            "severity": "SUCCESS",
            "alert_type": "PUMP_CYCLE",
            "is_read": True,
            "sent_channels": "PUSH"
        }
    ]

    for a in alerts_data:
        alt = Alert(**a)
        db.add(alt)

    # 6. Seed Water Savings Records (Last 14 days)
    for i in range(14, 0, -1):
        rec_date = today - timedelta(days=i)
        baseline = 16000.0 + (i % 4) * 1200.0
        used = baseline * 0.64 + ((i * 37) % 500)
        saved = baseline - used
        savings_record = WaterSavingsRecord(
            farmer_id=farmer.id,
            field_id=tomato_field.id,
            period_date=rec_date,
            water_used_liters=round(used),
            baseline_liters=round(baseline),
            water_saved_liters=round(saved),
            electricity_saved_kwh=round(saved * 0.00065, 1),
            cost_saved_inr=round(saved * 0.00065 * 7.5, 1)
        )
        db.add(savings_record)

    db.commit()
    print("Database seeding completed successfully.")
