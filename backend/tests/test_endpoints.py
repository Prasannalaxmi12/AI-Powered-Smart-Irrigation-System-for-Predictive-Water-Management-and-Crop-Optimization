import sys
import os
import io

if sys.stdout and hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if sys.stderr and hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.database import SessionLocal
from app.api.health import health_check
from app.api.fields import get_all_fields, get_field_by_id, toggle_pump
from app.api.sensors import clean_and_normalize_reading, get_sensor_history
from app.api.ml_prediction import predict_irrigation, get_model_info, get_model_comparison
from app.api.schedule import get_schedules
from app.api.weather import get_weather
from app.api.voice_assistant import handle_voice_query, get_suggested_queries
from app.api.alerts import get_alerts
from app.api.reports import get_analytics_summary, download_csv_report
from app.schemas import MLPredictionRequest, VoiceQueryRequest, SensorReadingCreate

def run_tests():
    db = SessionLocal()
    print("==================================================")
    print("RUNNING SMART IRRIGATION TEST SUITE")
    print("==================================================")

    # 1. Health check
    print("[TEST 1] System Health Endpoint...")
    h = health_check(db)
    assert h["status"] == "healthy", f"Health check failed: {h}"
    assert h["database_connected"] is True
    assert h["ml_model_loaded"] is True
    print(f"  [PASS] PASSED: System is healthy. ML Accuracy: {h['ml_model_accuracy']*100:.1f}%, DB Connected.")

    # 2. Fields
    print("\n[TEST 2] Farm & Field Management...")
    fields = get_all_fields(farmer_id=1, db=db)
    assert len(fields) >= 4, f"Expected >= 4 fields, got {len(fields)}"
    print(f"  [PASS] PASSED: {len(fields)} fields retrieved.")
    for f in fields:
        print(f"    - {f['name']}: {f['crop_type']} ({f['growth_stage']}), Moisture={f['latest_moisture']}%, Status={f['moisture_status']}")

    # 3. Pump control toggle
    print("\n[TEST 3] Smart Pump Remote Control...")
    f1 = fields[0]
    res_on = toggle_pump(f1["id"], "ON", db)
    assert res_on["pump_status"] == "ON"
    res_off = toggle_pump(f1["id"], "OFF", db)
    assert res_off["pump_status"] == "OFF"
    print(f"  [PASS] PASSED: Field {f1['id']} pump ON -> OFF cycle validated.")

    # 4. Sensor Telemetry & Ingestion Cleaning
    print("\n[TEST 4] Sensor Telemetry & Outlier Cleaning...")
    dirty = SensorReadingCreate(
        field_id=f1["id"],
        soil_moisture_pct=145.0,  # Invalid reading > 100%
        air_temp_c=120.0,         # Invalid thermal spike > 65C
        air_humidity_pct=-15.0    # Invalid negative humidity
    )
    cleaned = clean_and_normalize_reading(dirty)
    assert cleaned["soil_moisture_pct"] == 100.0, "Moisture not clipped"
    assert cleaned["air_temp_c"] == 65.0, "Temp not clipped"
    assert cleaned["air_humidity_pct"] == 0.0, "Negative humidity not clipped"
    print(f"  [PASS] PASSED: Sensor data normalization correctly bounded inputs to safe physiological ranges.")

    # 5. ML Predictive Model (Random Forest)
    print("\n[TEST 5] Random Forest ML Prediction Engine...")
    # Tomato in flowering stage with dry soil (16%)
    req_dry = MLPredictionRequest(
        crop_type="Tomato",
        growth_stage="Flowering",
        soil_type="Loamy",
        soil_moisture=16.0,
        air_temp=33.0,
        air_humidity=45.0,
        rainfall_forecast=0.0,
        field_area_acres=1.5
    )
    pred_dry = predict_irrigation(req_dry, db)
    assert pred_dry["needs_irrigation"] is True
    assert pred_dry["total_field_volume_liters"] > 5000
    assert pred_dry["duration_minutes"] >= 20
    print(f"  [PASS] PASSED: ML detected moisture stress. Recommended {pred_dry['total_field_volume_liters']:,} L, {pred_dry['duration_minutes']} min duration.")
    print(f"    Slot: {pred_dry['recommended_time_slot']}")
    print(f"    Explanation: {pred_dry['explanation']}")

    # Rain Guard Test: Rainfall forecast >= 15mm should defer irrigation
    req_rain = MLPredictionRequest(
        crop_type="Tomato",
        growth_stage="Flowering",
        soil_type="Loamy",
        soil_moisture=16.0,
        rainfall_forecast=22.0
    )
    pred_rain = predict_irrigation(req_rain, db)
    assert pred_rain["needs_irrigation"] is False
    assert "Rain" in pred_rain["urgency"]
    print(f"  [PASS] PASSED: Rain Guard deferred irrigation: {pred_rain['urgency']}. Saved {pred_rain['water_saved_liters_est']:,} L!")

    # 6. Weather Service
    print("\n[TEST 6] Agricultural Weather Service...")
    weather = get_weather(location="Mandya, Karnataka")
    assert "current" in weather and "forecast" in weather
    assert len(weather["forecast"]) >= 5
    print(f"  [PASS] PASSED: 5-day forecast active. Current Mandya Temp: {weather['current']['temperature_c']}°C, Condition: {weather['current']['condition']}.")

    # 7. Voice Assistant (Kannada & Hindi)
    print("\n[TEST 7] Multilingual Voice Assistant ('Krishi Mitra')...")
    # Kannada query
    q_kn = VoiceQueryRequest(query_text="ಟೊಮ್ಯಾಟೊ ಬೆಳೆಗೆ ನೀರು ಬೇಕಾ?", language="kn")
    resp_kn = handle_voice_query(q_kn, db)
    assert resp_kn["intent_detected"] == "IRRIGATION_CHECK"
    assert "ನೀರು" in resp_kn["response_text"] or len(resp_kn["response_text"]) > 20
    print(f"  [PASS] PASSED: Kannada Voice Query -> {resp_kn['response_text'][:80]}...")

    # Hindi query
    q_hi = VoiceQueryRequest(query_text="खेत में पानी की मोटर चालू करो", language="hi")
    resp_hi = handle_voice_query(q_hi, db)
    assert resp_hi["intent_detected"] == "PUMP_ACTION"
    assert "चालू" in resp_hi["response_text"]
    print(f"  [PASS] PASSED: Hindi Pump Control Query -> {resp_hi['response_text']}")

    # 8. Schedules and Alerts
    print("\n[TEST 8] Irrigation Schedules & Real-Time Alerts...")
    schedules = get_schedules(view="all", db=db)
    assert len(schedules) > 0
    print(f"  [PASS] PASSED: {len(schedules)} irrigation schedules loaded.")

    alerts = get_alerts(unread_only=False, db=db)
    assert len(alerts) > 0
    print(f"  [PASS] PASSED: {len(alerts)} alerts active in system.")

    # 9. Analytics & CSV Report
    print("\n[TEST 9] Analytics & Report Downloads...")
    analytics = get_analytics_summary(db)
    summary = analytics["summary"]
    assert summary["total_water_saved_liters"] > 0
    assert summary["savings_percentage"] > 20.0
    print(f"  [PASS] PASSED: Analytics Summary: {summary['total_water_saved_liters']:,} L ({summary['savings_percentage']}%) water saved, {summary['electricity_saved_kwh']} kWh electricity saved.")

    csv_res = download_csv_report(db)
    assert csv_res.status_code == 200
    assert "Field ID,Field Name" in csv_res.body.decode("utf-8")
    print(f"  [PASS] PASSED: CSV report downloaded successfully ({len(csv_res.body)} bytes).")

    # 10. MLflow Multi-Model Tracking & Comparison
    print("\n[TEST 10] MLflow Multi-Model Evaluation & Experiment Tracking...")
    comp = get_model_comparison()
    assert comp["experiment"] == "Smart_Irrigation_Optimization"
    assert len(comp["models"]) >= 3
    assert comp["champion"] == "Random Forest (Production Champion)"
    champion_m = next(m for m in comp["models"] if m["status"] == "CHAMPION")
    assert champion_m["accuracy"] > 0.95
    assert champion_m["run_id"] is not None
    print(f"  [PASS] PASSED: MLflow Experiment '{comp['experiment']}' verified with {len(comp['models'])} evaluated pipelines.")
    print(f"    - Champion Model: {comp['champion']} (Accuracy: {champion_m['accuracy']*100:.1f}%, F1: {champion_m['f1_score']:.4f})")

    print("\n==================================================")
    print("ALL 10 TEST SUITES COMPLETED WITH 100% SUCCESS!")
    print("==================================================")
    db.close()

if __name__ == "__main__":
    run_tests()
