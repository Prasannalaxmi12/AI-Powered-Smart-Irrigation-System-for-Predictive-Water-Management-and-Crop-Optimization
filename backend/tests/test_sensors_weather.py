import os
import sys
import tempfile
os.environ["MPLCONFIGDIR"] = tempfile.gettempdir()
os.environ["PYTHONIOENCODING"] = "utf-8"
from datetime import datetime, timedelta
from unittest.mock import patch, MagicMock
import requests

# Ensure backend directory is in path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.database import SessionLocal, engine, Base
from app.models import Field, Sensor, SensorReading, Farmer, IrrigationSchedule
from app.schemas import SensorReadingCreate
from app.services.sensor_validator import SensorValidator
from app.services.mqtt_service import mqtt_service
from app.services.weather_service import weather_service
from app.api.sensors import ingest_sensor_reading, get_sensor_health_and_diagnostics, get_latest_sensor_reading
from app.api.ml_prediction import predict_irrigation
from app.schemas import MLPredictionRequest
from fastapi import HTTPException

# Setup database tables
Base.metadata.create_all(bind=engine)

def get_test_db():
    db = SessionLocal()
    try:
        # Ensure at least one test farmer and field exist
        farmer = db.query(Farmer).first()
        if not farmer:
            farmer = Farmer(
                name="Test Farmer",
                phone="9999900000",
                password_hash="test",
                village="Mandya",
                district="Mandya"
            )
            db.add(farmer)
            db.commit()
            db.refresh(farmer)

        field = db.query(Field).first()
        if not field:
            field = Field(
                farmer_id=farmer.id,
                name="Field 1 - Test Tomato",
                area_acres=2.0,
                crop_type="Tomato",
                growth_stage="Flowering",
                soil_type="Loamy",
                irrigation_type="Drip",
                target_moisture_min=24.0,
                target_moisture_max=34.0,
                last_irrigated_at=datetime.utcnow() - timedelta(days=2)
            )
            db.add(field)
            db.commit()
            db.refresh(field)

        sensor = db.query(Sensor).filter(Sensor.field_id == field.id).first()
        if not sensor:
            sensor = Sensor(
                field_id=field.id,
                device_identifier="TEST-SENSOR-01",
                sensor_type="Soil Moisture & Temp Node",
                battery_pct=95.0,
                status="ONLINE",
                last_heartbeat=datetime.utcnow()
            )
            db.add(sensor)
            db.commit()
            db.refresh(sensor)

        yield db, field, sensor
    finally:
        db.close()


# ==============================================================================
# 1. SENSOR VALIDATION TESTS
# ==============================================================================

def test_valid_sensor_reading_ingestion():
    """Verifies that valid readings are accepted, validated, and stored with device status."""
    for db, field, sensor in get_test_db():
        payload = SensorReadingCreate(
            field_id=field.id,
            sensor_identifier=sensor.device_identifier,
            soil_moisture_pct=28.5,
            soil_temp_c=24.0,
            air_temp_c=29.0,
            air_humidity_pct=65.0,
            battery_level=94.0,
            device_status="ONLINE",
            is_simulated=False,
            recorded_at=datetime.utcnow() - timedelta(minutes=5)
        )

        reading = ingest_sensor_reading(payload, db)

        assert reading.id is not None
        assert reading.field_id == field.id
        assert reading.soil_moisture_pct == 28.5
        assert reading.device_status == "ONLINE"
        assert reading.is_simulated is False
        assert reading.recorded_at is not None
        print("[PASS] test_valid_sensor_reading_ingestion")
        break


def test_invalid_moisture_percentage_rejected():
    """Verifies that moisture percentage < 0% or > 100% is strictly rejected with HTTP 422."""
    for db, field, sensor in get_test_db():
        # Negative moisture test
        payload_neg = SensorReadingCreate(
            field_id=field.id,
            sensor_identifier=sensor.device_identifier,
            soil_moisture_pct=-10.5,
            is_simulated=False
        )
        try:
            ingest_sensor_reading(payload_neg, db)
            assert False, "Negative moisture must raise HTTPException 422"
        except HTTPException as e:
            assert e.status_code == 422
            assert any("physically invalid" in err for err in e.detail["errors"])

        # Moisture > 100% test
        payload_high = SensorReadingCreate(
            field_id=field.id,
            sensor_identifier=sensor.device_identifier,
            soil_moisture_pct=112.0,
            is_simulated=False
        )
        try:
            ingest_sensor_reading(payload_high, db)
            assert False, "Moisture > 100% must raise HTTPException 422"
        except HTTPException as e:
            assert e.status_code == 422
            assert any("physically invalid" in err for err in e.detail["errors"])

        print("[PASS] test_invalid_moisture_percentage_rejected")
        break


def test_duplicate_reading_detection():
    """Verifies that identical readings from the same sensor within 10s are detected as duplicate."""
    for db, field, sensor in get_test_db():
        t0 = datetime.utcnow()
        payload1 = SensorReadingCreate(
            field_id=field.id,
            sensor_identifier=sensor.device_identifier,
            soil_moisture_pct=26.4,
            soil_temp_c=23.5,
            recorded_at=t0
        )
        # First reading succeeds
        ingest_sensor_reading(payload1, db)

        # Immediate identical duplicate within 2 seconds
        payload2 = SensorReadingCreate(
            field_id=field.id,
            sensor_identifier=sensor.device_identifier,
            soil_moisture_pct=26.4,
            soil_temp_c=23.5,
            recorded_at=t0 + timedelta(seconds=2)
        )
        validation = SensorValidator.validate_reading(payload2, db, sensor)
        assert validation.is_duplicate is True
        assert any("Duplicate sensor reading" in err for err in validation.errors)

        print("[PASS] test_duplicate_reading_detection")
        break


def test_stale_data_detection():
    """Verifies that packets with timestamps older than 24h are flagged as STALE."""
    for db, field, sensor in get_test_db():
        old_time = datetime.utcnow() - timedelta(hours=36)
        payload = SensorReadingCreate(
            field_id=field.id,
            sensor_identifier=sensor.device_identifier,
            soil_moisture_pct=22.0,
            recorded_at=old_time
        )
        validation = SensorValidator.validate_reading(payload, db, sensor)
        assert validation.is_stale is True
        assert validation.device_status == "STALE"
        assert any("older than 24 hours" in w for w in validation.warnings)

        print("[PASS] test_stale_data_detection")
        break


def test_sensor_staleness_idle_check():
    """Verifies that an idle sensor with no heartbeat past threshold is marked STALE."""
    for db, field, sensor in get_test_db():
        # Set heartbeat 90 minutes ago
        sensor.last_heartbeat = datetime.utcnow() - timedelta(minutes=90)
        sensor.status = "ONLINE"
        db.commit()

        result = SensorValidator.check_sensor_staleness(db, sensor.id, threshold_minutes=60)
        assert result["is_stale"] is True
        assert result["status"] == "STALE"
        assert result["minutes_inactive"] >= 89.0

        print("[PASS] test_sensor_staleness_idle_check")
        break


def test_missing_reading_gaps_detection():
    """Verifies that time-series gaps in sensor reporting are successfully detected."""
    for db, field, sensor in get_test_db():
        now = datetime.utcnow()
        # Seed 2 readings separated by a 4-hour gap
        r1 = SensorReading(
            field_id=field.id,
            sensor_id=sensor.id,
            soil_moisture_pct=25.0,
            recorded_at=now - timedelta(hours=5),
            is_simulated=True
        )
        r2 = SensorReading(
            field_id=field.id,
            sensor_id=sensor.id,
            soil_moisture_pct=24.5,
            recorded_at=now - timedelta(hours=1),
            is_simulated=True
        )
        db.add_all([r1, r2])
        db.commit()

        gap_report = SensorValidator.detect_reading_gaps(
            db, field.id, expected_interval_minutes=30, lookback_hours=12
        )
        assert gap_report["gaps_detected_count"] >= 1
        assert any(g["duration_minutes"] >= 60 for g in gap_report["gaps"])
        assert gap_report["reliability_percentage"] <= 100.0

        print("[PASS] test_missing_reading_gaps_detection")
        break


def test_dashboard_latest_sensor_update_format():
    """Verifies that /api/sensors/latest/{field_id} returns relative time and device status."""
    for db, field, sensor in get_test_db():
        res = get_latest_sensor_reading(field.id, db)
        assert res["has_readings"] is True
        assert "recorded_at_relative" in res
        assert "device_status" in res
        assert "is_simulated" in res
        print("[PASS] test_dashboard_latest_sensor_update_format")
        break


# ==============================================================================
# 2. MQTT INTEGRATION TESTS
# ==============================================================================

def test_mqtt_telemetry_packet_pipeline():
    """Verifies that an incoming MQTT packet is parsed, validated, and persisted."""
    for db, field, sensor in get_test_db():
        mqtt_packet = {
            "field_id": field.id,
            "sensor_identifier": "MQTT-NODE-MANDYA-01",
            "soil_moisture_pct": 27.2,
            "soil_temp_c": 23.8,
            "battery_level": 91.0,
            "device_status": "ONLINE",
            "is_simulated": False,
            "timestamp": (datetime.utcnow() + timedelta(minutes=10)).isoformat()
        }

        topic = f"krishi/sensors/MQTT-NODE-MANDYA-01/telemetry"
        result = mqtt_service.process_telemetry_packet(topic, mqtt_packet, db)

        assert result["success"] is True
        assert result["action"] == "STORED"
        assert result["soil_moisture_pct"] == 27.2
        assert result["device_status"] == "ONLINE"
        assert result["is_simulated"] is False

        print("[PASS] test_mqtt_telemetry_packet_pipeline")
        break


def test_mqtt_invalid_packet_rejection():
    """Verifies that an invalid MQTT packet (e.g. moisture > 100) is rejected."""
    for db, field, sensor in get_test_db():
        bad_packet = {
            "field_id": field.id,
            "sensor_identifier": "MQTT-NODE-ERR",
            "soil_moisture_pct": 140.0,
            "device_status": "ONLINE"
        }
        topic = "krishi/sensors/MQTT-NODE-ERR/telemetry"
        result = mqtt_service.process_telemetry_packet(topic, bad_packet, db)

        assert result["success"] is False
        assert result["action"] == "REJECTED"
        assert any("physically invalid" in err for err in result["validation"]["errors"])

        print("[PASS] test_mqtt_invalid_packet_rejection")
        break


# ==============================================================================
# 3. WEATHER INTEGRATION & FAULT TOLERANCE TESTS
# ==============================================================================

def test_weather_missing_api_key_labeled_demo():
    """Verifies that unconfigured weather returns clearly labeled demo simulation data."""
    # Ensure keys are temporarily unset
    original_owm = weather_service.owm_api_key
    weather_service.owm_api_key = ""
    weather_service.tomorrow_api_key = ""

    try:
        data = weather_service.get_current_and_forecast(bypass_cache=True)
        assert data["is_simulated"] is True
        assert "SIMULATED" in data["data_source"]
        assert "data_notice" in data
        assert "rainfall_forecast_24h_mm" in data["current"]
        assert "et0_evapotranspiration_mm" in data["current"]
        assert len(data["forecast"]) >= 5
        print("[PASS] test_weather_missing_api_key_labeled_demo")
    finally:
        weather_service.owm_api_key = original_owm


def test_weather_timeout_fallback():
    """Verifies that weather provider timeouts trigger graceful labeled demo fallback."""
    weather_service.owm_api_key = "dummy_key_for_test"

    with patch("requests.get", side_effect=requests.exceptions.Timeout("Connection timed out")):
        data = weather_service.get_current_and_forecast(bypass_cache=True)
        assert data["is_simulated"] is True
        assert data["provider_status"] == "OPENWEATHERMAP_UNAVAILABLE"
        assert data["current"]["temperature_c"] > 0
        print("[PASS] test_weather_timeout_fallback")

    weather_service.owm_api_key = ""


def test_weather_rate_limit_429_fallback():
    """Verifies that HTTP 429 Rate Limit responses trigger fallback without throwing."""
    weather_service.owm_api_key = "dummy_key_for_test"

    mock_resp = MagicMock()
    mock_resp.status_code = 429
    with patch("requests.get", return_value=mock_resp):
        data = weather_service.get_current_and_forecast(bypass_cache=True)
        assert data["is_simulated"] is True
        assert data["provider_status"] == "OPENWEATHERMAP_UNAVAILABLE"
        print("[PASS] test_weather_rate_limit_429_fallback")

    weather_service.owm_api_key = ""


def test_weather_missing_rain_key_handling():
    """Verifies that OpenWeatherMap responses lacking the 'rain' object default to 0.0 mm without error."""
    mock_owm_response = {
        "list": [
            {
                "dt_txt": "2026-10-27 12:00:00",
                "main": {"temp": 28.5, "feels_like": 30.0, "temp_max": 31.0, "temp_min": 22.0, "humidity": 55},
                "wind": {"speed": 3.2},
                "weather": [{"main": "Clear", "description": "clear sky", "icon": "01d"}]
                # Notice: NO "rain" key present!
            }
        ]
    }

    weather_service.owm_api_key = "mock_key"
    mock_resp = MagicMock()
    mock_resp.status_code = 200
    mock_resp.json.return_value = mock_owm_response

    with patch("requests.get", return_value=mock_resp):
        res = weather_service.fetch_from_openweathermap(12.52, 76.89, "Mandya")
        assert res is not None
        assert res["current"]["rainfall_forecast_24h_mm"] == 0.0
        assert res["forecast"][0]["rainfall_mm"] == 0.0
        assert res["is_simulated"] is False
        print("[PASS] test_weather_missing_rain_key_handling")

    weather_service.owm_api_key = ""


def test_weather_penman_monteith_et0():
    """Verifies FAO-56 Penman-Monteith ET₀ calculation produces realistic values."""
    et0_normal = weather_service.calculate_et0(temp_c=30.0, humidity_pct=60.0, wind_kmh=10.0)
    assert 3.0 <= et0_normal <= 6.5

    # Hotter and drier day should increase ET₀
    et0_hot_dry = weather_service.calculate_et0(temp_c=38.0, humidity_pct=25.0, wind_kmh=18.0)
    assert et0_hot_dry > et0_normal

    print("[PASS] test_weather_penman_monteith_et0")


# ==============================================================================
# 4. COMBINED ML ENGINE INTEGRATION TEST
# ==============================================================================

def test_ml_prediction_combining_sensor_weather_crop_history():
    """
    Verifies that the ML engine combines:
    - Crop type & growth stage
    - Soil moisture from validated sensor telemetry
    - Forecast rainfall from weather integration
    - Historical irrigation data
    """
    for db, field, sensor in get_test_db():
        # Insert completed schedule for historical record
        sched = IrrigationSchedule(
            field_id=field.id,
            scheduled_date=(datetime.utcnow() - timedelta(days=2)).date(),
            start_time="06:00 AM",
            end_time="07:00 AM",
            duration_minutes=60,
            water_volume_liters=10000.0,
            status="COMPLETED",
            triggered_by="AI_MODEL"
        )
        db.add(sched)
        db.commit()

        # Call ML prediction
        req = MLPredictionRequest(field_id=field.id)
        pred = predict_irrigation(req, db)

        assert pred["field_id"] == field.id
        assert "needs_irrigation" in pred
        assert "confidence_pct" in pred
        assert "data_provenance" in pred
        assert "historical_irrigation_summary" in pred

        prov = pred["data_provenance"]
        assert prov["crop_type"] == field.crop_type
        assert prov["growth_stage"] == field.growth_stage
        assert prov["soil_moisture_pct"] > 0
        assert "forecast_rainfall_24h_mm" in prov
        assert "sensor_is_simulated" in prov
        assert "weather_is_simulated" in prov

        hist = pred["historical_irrigation_summary"]
        assert hist["completed_schedules_7d_count"] >= 1
        assert hist["cumulative_water_applied_7d_liters"] >= 10000.0

        print("[PASS] test_ml_prediction_combining_sensor_weather_crop_history")
        break


if __name__ == "__main__":
    print("\n=======================================================")
    print("  RUNNING SENSOR & WEATHER MODULE INTEGRATION TESTS")
    print("=======================================================\n")
    test_valid_sensor_reading_ingestion()
    test_invalid_moisture_percentage_rejected()
    test_duplicate_reading_detection()
    test_stale_data_detection()
    test_sensor_staleness_idle_check()
    test_missing_reading_gaps_detection()
    test_dashboard_latest_sensor_update_format()
    test_mqtt_telemetry_packet_pipeline()
    test_mqtt_invalid_packet_rejection()
    test_weather_missing_api_key_labeled_demo()
    test_weather_timeout_fallback()
    test_weather_rate_limit_429_fallback()
    test_weather_missing_rain_key_handling()
    test_weather_penman_monteith_et0()
    test_ml_prediction_combining_sensor_weather_crop_history()
    print("\n=======================================================")
    print("  ALL 15 SENSOR & WEATHER TESTS COMPLETED SUCCESSFULLY!")
    print("=======================================================\n")
