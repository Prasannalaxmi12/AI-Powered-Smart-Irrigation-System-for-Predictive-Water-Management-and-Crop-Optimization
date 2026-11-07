"""
Full End-to-End Integration Test Suite for Krishi Jal Smart Irrigation Platform.
Verifies the complete 13-stage agricultural workflow:
1. Farmer registration and login
2. Farm and field creation
3. Crop and sensor registration
4. Sensor data ingestion
5. Weather data retrieval
6. ML-based irrigation prediction
7. Irrigation schedule generation
8. Alerts and notifications
9. Language switching
10. Multilingual AI assistant
11. Voice assistance where supported
12. Irrigation history and charts
13. PDF and CSV report downloads
"""

import sys
import os
import json
from datetime import datetime, timedelta

if sys.stdout and hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if sys.stderr and hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.database import SessionLocal
from app.models import Farmer, Field, Sensor, SensorReading, IrrigationSchedule, Alert
from app.api.auth import register, login
from app.api.fields import create_field, get_all_fields, toggle_pump
from app.api.sensors import ingest_sensor_reading, get_sensor_history, get_latest_sensor_reading
from app.api.weather import get_weather
from app.api.ml_prediction import predict_irrigation
from app.api.schedule import generate_auto_schedules, get_schedules
from app.api.alerts import get_alerts, resolve_alert, update_field_thresholds
from app.api.voice_assistant import handle_voice_query, get_language_capabilities
from app.api.reports import download_csv_report, download_pdf_report, get_analytics_summary
from app.schemas import (
    FarmerCreate,
    FarmerLogin,
    FieldCreate,
    SensorReadingCreate,
    MLPredictionRequest,
    VoiceQueryRequest,
    AlertResolveRequest,
    ThresholdConfigUpdate
)

def run_e2e_workflow():
    db = SessionLocal()
    print("==================================================================")
    print("STARTING FULL END-TO-END SMART IRRIGATION WORKFLOW INTEGRATION")
    print("==================================================================")

    # ----------------------------------------------------------------
    # STAGE 1: Farmer Registration and Login
    # ----------------------------------------------------------------
    print("\n[STAGE 1] Farmer Registration & Authentication...")
    test_phone = f"+9198765{datetime.utcnow().strftime('%M%S%f')[:5]}"
    reg_req = FarmerCreate(
        full_name="E2E Test Farmer Gowda",
        phone_number=test_phone,
        password="secure_password_123",
        village="Rampur",
        district="Mandya",
        state="Karnataka",
        preferred_language="kn"
    )
    farmer_reg = register(reg_req, db)
    assert farmer_reg["status"] == "success"
    farmer_id = farmer_reg["farmer"]["id"]
    print(f"  [PASS] Farmer registered: ID={farmer_id}, Name='{farmer_reg['farmer']['full_name']}', Phone={test_phone}")

    # Login
    login_req = FarmerLogin(phone_number=test_phone, password="secure_password_123")
    token_resp = login(login_req, db)
    assert "access_token" in token_resp
    assert token_resp["token_type"] == "bearer"
    print(f"  [PASS] Farmer logged in successfully. JWT Token: {token_resp['access_token'][:20]}...")

    # ----------------------------------------------------------------
    # STAGE 2: Farm and Field Creation
    # ----------------------------------------------------------------
    print("\n[STAGE 2] Farm & Field Creation...")
    field_req = FieldCreate(
        name="E2E Agro Parcel - Tomato (ಇ2ಇ ಟೊಮ್ಯಾಟೊ ಪಾರ್ಸೆಲ್)",
        area_acres=2.0,
        crop_type="Tomato",
        growth_stage="Flowering",
        soil_type="Loamy",
        irrigation_type="Drip",
        target_moisture_min=22.0,
        target_moisture_max=36.0
    )
    field_item = create_field(field_req, current_farmer_id=farmer_id, db=db)
    field_id = field_item["id"]
    assert field_id is not None
    assert field_item["name"] == field_req.name
    print(f"  [PASS] Field created: ID={field_id}, Crop='{field_item['crop_type']}', Target Range=[{field_item['target_moisture_min']}%, {field_item['target_moisture_max']}%]")

    # ----------------------------------------------------------------
    # STAGE 3: Crop and Sensor Registration
    # ----------------------------------------------------------------
    print("\n[STAGE 3] Sensor Hardware Registration...")
    # Clean up any lingering sensor from previous test executions
    old_sensor = db.query(Sensor).filter(Sensor.device_identifier == "ESP32-E2E-NODE-01").first()
    if old_sensor:
        db.query(SensorReading).filter(SensorReading.sensor_id == old_sensor.id).delete()
        db.delete(old_sensor)
        db.commit()

    sensor = Sensor(
        field_id=field_id,
        device_identifier="ESP32-E2E-NODE-01",
        sensor_type="Capacitive Moisture & Thermal Node",
        battery_pct=96.0,
        status="ONLINE",
        last_heartbeat=datetime.utcnow()
    )
    db.add(sensor)
    db.commit()
    db.refresh(sensor)
    assert sensor.id is not None
    print(f"  [PASS] Sensor registered: ID={sensor.id}, Identifier='{sensor.device_identifier}', Status={sensor.status}")

    # ----------------------------------------------------------------
    # STAGE 4: Sensor Data Ingestion & Validation
    # ----------------------------------------------------------------
    print("\n[STAGE 4] Soil Moisture Telemetry Ingestion & Validation...")
    reading_payload = SensorReadingCreate(
        sensor_identifier=sensor.device_identifier,
        field_id=field_id,
        soil_moisture_pct=17.5, # Below 22% target min -> creates moisture stress
        soil_temp_c=25.4,
        air_temp_c=31.2,
        air_humidity_pct=58.0,
        battery_level=95.0,
        device_status="ONLINE"
    )
    ingested = ingest_sensor_reading(reading_payload, db=db)
    assert ingested.id is not None
    assert ingested.soil_moisture_pct == 17.5
    assert ingested.device_status == "ONLINE"
    print(f"  [PASS] Reading #{ingested.id} ingested. Moisture: {ingested.soil_moisture_pct}%, Temp: {ingested.soil_temp_c}°C, Status: {ingested.device_status}")

    latest_check = get_latest_sensor_reading(field_id=field_id, db=db)
    assert latest_check["soil_moisture_pct"] == 17.5
    print(f"  [PASS] Dashboard latest reading relative timestamp: '{latest_check['relative_time']}'")

    # ----------------------------------------------------------------
    # STAGE 5: Weather Data Retrieval
    # ----------------------------------------------------------------
    print("\n[STAGE 5] Microclimate Weather Retrieval...")
    weather = get_weather(lat=12.52, lon=76.89, location="Mandya, Karnataka")
    assert "current" in weather and "forecast" in weather
    assert len(weather["forecast"]) >= 5
    curr_weather = weather["current"]
    assert "temperature_c" in curr_weather
    assert "et0_evapotranspiration_mm" in curr_weather
    print(f"  [PASS] Weather active: Temp={curr_weather['temperature_c']}°C, Condition='{curr_weather['condition']}', ET0={curr_weather['et0_evapotranspiration_mm']} mm/day")

    # ----------------------------------------------------------------
    # STAGE 6: ML-Based Irrigation Prediction
    # ----------------------------------------------------------------
    print("\n[STAGE 6] Random Forest ML Irrigation Prediction...")
    ml_req = MLPredictionRequest(
        field_id=field_id,
        soil_moisture=17.5,
        soil_temp=25.4,
        air_temp=curr_weather["temperature_c"],
        air_humidity=float(curr_weather["humidity_pct"]),
        rainfall_forecast=float(curr_weather.get("rainfall_forecast_24h_mm", 0.0)),
        crop_type="Tomato",
        growth_stage="Flowering",
        soil_type="Loamy",
        field_area_acres=2.0
    )
    prediction = predict_irrigation(ml_req, db)
    needs_irr = prediction["needs_irrigation"] if isinstance(prediction, dict) else prediction.needs_irrigation
    vol = prediction["total_field_volume_liters"] if isinstance(prediction, dict) else prediction.total_field_volume_liters
    dur = prediction["duration_minutes"] if isinstance(prediction, dict) else prediction.duration_minutes
    slot = prediction["recommended_time_slot"] if isinstance(prediction, dict) else prediction.recommended_time_slot
    assert needs_irr is True
    assert vol > 0
    assert dur >= 20
    print(f"  [PASS] ML Prediction: Needs Irrigation={needs_irr}, Volume={vol:,} L, Duration={dur} mins")
    print(f"    Slot: {slot}")

    # ----------------------------------------------------------------
    # STAGE 7: Irrigation Schedule Generation
    # ----------------------------------------------------------------
    print("\n[STAGE 7] Automated Irrigation Schedule Generation...")
    auto_sched = generate_auto_schedules(db)
    assert auto_sched["status"] == "success"
    schedules = get_schedules(view="all", db=db)
    assert len(schedules) >= 1
    print(f"  [PASS] Auto-schedule generated. Active farm schedules: {len(schedules)}")

    # ----------------------------------------------------------------
    # STAGE 8: Alerts, Thresholds & Multi-Channel Notifications
    # ----------------------------------------------------------------
    print("\n[STAGE 8] Agronomic Alerts & Multi-Channel Notifications...")
    # Low moisture alert should be active for 17.5% (< 22.0% target)
    alerts = get_alerts(status_filter="all", field_id=field_id, db=db)
    assert len(alerts) >= 1
    active_alert = alerts[0]
    print(f"  [PASS] Alert generated: ID={active_alert['id']}, Title='{active_alert['title']}' ({active_alert['severity']})")

    # Resolve alert
    resolve_resp = resolve_alert(
        alert_id=active_alert["id"],
        payload=AlertResolveRequest(resolved_by="Farmer Ramesh"),
        db=db
    )
    assert resolve_resp["is_resolved"] is True
    print(f"  [PASS] Alert #{active_alert['id']} successfully resolved: resolved_at={resolve_resp['resolved_at']}")

    # Configure custom threshold
    th_resp = update_field_thresholds(
        field_id=field_id,
        payload=ThresholdConfigUpdate(target_moisture_min=23.0, target_moisture_max=35.0),
        db=db
    )
    assert th_resp["target_moisture_min"] == 23.0
    print(f"  [PASS] Configured thresholds updated: Min={th_resp['target_moisture_min']}%, Max={th_resp['target_moisture_max']}%")

    # ----------------------------------------------------------------
    # STAGE 9: Language Switching & Localization
    # ----------------------------------------------------------------
    print("\n[STAGE 9] Multilingual Localization & Language Switching...")
    farmer = db.query(Farmer).filter(Farmer.id == farmer_id).first()
    farmer.preferred_language = "hi"
    db.commit()
    assert farmer.preferred_language == "hi"
    print(f"  [PASS] Language preference updated to Hindi ('hi') and persisted.")

    # ----------------------------------------------------------------
    # STAGE 10: Multilingual AI Assistant (Krishi Mitra)
    # ----------------------------------------------------------------
    print("\n[STAGE 10] Grounded AI Farmer Assistant...")
    # Ask in Kannada
    q_kn = VoiceQueryRequest(
        query_text="ಹೊಲಕ್ಕೆ ಎಷ್ಟು ನೀರು ಬೇಕು?",
        language="kn",
        field_id=field_id
    )
    ai_kn = handle_voice_query(q_kn, db)
    assert ai_kn["intent_detected"] == "WATER_QUANTITY"
    assert ai_kn["grounded_data"]["field_id"] == field_id
    print(f"  [PASS] Kannada Inquiry -> {ai_kn['response_text'][:80]}...")

    # Ask in English
    q_en = VoiceQueryRequest(
        query_text="Should I water my crop today?",
        language="en",
        field_id=field_id
    )
    ai_en = handle_voice_query(q_en, db)
    assert ai_en["intent_detected"] == "IRRIGATION_CHECK"
    assert ai_en["grounded_data"]["soil_moisture_pct"] is not None
    print(f"  [PASS] English Inquiry -> {ai_en['response_text'][:80]}...")

    # ----------------------------------------------------------------
    # STAGE 11: Voice Assistance Capability Verification
    # ----------------------------------------------------------------
    print("\n[STAGE 11] Voice Capability Matrix Verification...")
    caps = get_language_capabilities()
    assert caps["total_languages"] == 23
    assert caps["sarvam_supported_count"] == 11
    assert caps["fallback_languages_count"] == 12
    # Verify strict documentation compliance
    assert caps["languages"]["kn"]["voice_enabled"] is True
    assert caps["languages"]["ur"]["voice_enabled"] is False # Urdu has text fallback
    print("  [PASS] Capability matrix verified against official provider specifications.")

    # ----------------------------------------------------------------
    # STAGE 12: Irrigation History & Analytics Charts
    # ----------------------------------------------------------------
    print("\n[STAGE 12] Irrigation History & Analytics Telemetry...")
    history = get_sensor_history(field_id=field_id, days=7, db=db)
    assert history["field_id"] == field_id
    assert history["readings_count"] >= 1
    analytics = get_analytics_summary(db)
    assert analytics["summary"]["total_water_saved_liters"] > 0
    print(f"  [PASS] History points: {history['readings_count']}, Total water saved: {analytics['summary']['total_water_saved_liters']:,} L")

    # ----------------------------------------------------------------
    # STAGE 13: PDF & CSV Report Downloads with Provenance
    # ----------------------------------------------------------------
    print("\n[STAGE 13] Multilingual CSV & PDF Report Downloads...")
    # CSV Download
    csv_resp = download_csv_report(language="kn", db=db)
    assert csv_resp.status_code == 200
    assert "text/csv" in csv_resp.media_type
    content = csv_resp.body.decode("utf-8-sig")
    assert "ESP32-E2E-NODE-01" in content
    assert "E2E Agro Parcel" in content
    print(f"  [PASS] Kannada CSV Report generated ({len(csv_resp.body)} bytes).")

    # PDF Download
    pdf_resp = download_pdf_report(language="en", db=db)
    assert pdf_resp.status_code == 200
    assert pdf_resp.media_type == "application/pdf"
    assert len(pdf_resp.body) > 1000
    print(f"  [PASS] Matplotlib PDF Executive Report generated ({len(pdf_resp.body):,} bytes).")

    print("\n==================================================================")
    print("ALL 13 STAGES OF THE END-TO-END WORKFLOW PASSED WITH 100% SUCCESS!")
    print("==================================================================")
    db.close()

if __name__ == "__main__":
    run_e2e_workflow()
