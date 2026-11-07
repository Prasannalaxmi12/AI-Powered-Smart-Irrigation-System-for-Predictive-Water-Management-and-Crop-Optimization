import sys
import os
from unittest.mock import patch, MagicMock
from datetime import datetime, timedelta

if sys.stdout and hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if sys.stderr and hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.database import SessionLocal
from app.models import Field, Sensor, SensorReading, Alert, IrrigationSchedule
from app.schemas import AlertResolveRequest, ThresholdConfigUpdate
from app.services.alert_service import alert_engine
from app.services.notification_service import notification_service
from app.api.alerts import get_alerts, resolve_alert, update_field_thresholds
from app.api.reports import download_csv_report, download_pdf_report, get_analytics_summary

def get_test_context():
    db = SessionLocal()
    field = db.query(Field).first()
    if not field:
        field = Field(
            farmer_id=1,
            name="Test Parcel",
            crop_type="Tomato",
            target_moisture_min=24.0,
            target_moisture_max=34.0,
            area_acres=1.5
        )
        db.add(field)
        db.commit()
        db.refresh(field)

    sensor = db.query(Sensor).filter(Sensor.field_id == field.id).first()
    if not sensor:
        sensor = Sensor(
            field_id=field.id,
            device_identifier="IOT-TEST-NODE",
            sensor_type="Soil Moisture Node",
            battery_pct=88.0,
            status="ONLINE",
            last_heartbeat=datetime.utcnow()
        )
        db.add(sensor)
        db.commit()
        db.refresh(sensor)

    return db, field, sensor

def run_tests():
    print("==================================================================")
    print("RUNNING ALERTS, NOTIFICATIONS, PWA & REPORTS TEST SUITE")
    print("==================================================================")

    db, field, sensor = get_test_context()

    # ----------------------------------------------------------------
    # 1. ALERTS ENGINE: 5 Core Agronomic Anomaly Rules
    # ----------------------------------------------------------------
    print("\n[TEST 1] Alert Rule 1: Low Soil Moisture...")
    # Clear existing test alerts and reset thresholds for deterministic test state
    field.target_moisture_min = 24.0
    field.target_moisture_max = 34.0
    db.query(Alert).filter(Alert.field_id == field.id).delete()
    db.commit()

    # Target min is 24.0%. 21.0% is low moisture (between target_min - 4 and target_min)
    alerts_low = alert_engine.evaluate_field_telemetry(db, field, current_moisture=21.0, rain_forecast_mm=0.0)
    assert len(alerts_low) >= 1
    a1 = alerts_low[0]
    assert a1.alert_type == "LOW_MOISTURE"
    assert a1.severity == "WARNING"
    assert "below target" in a1.message.lower()
    print(f"  [PASS] Created LOW_MOISTURE warning: '{a1.title}'")

    print("\n[TEST 2] Alert Rule 2: Critical Drought Risk...")
    # 16.0% is critically low (< target_min - 4.0)
    alerts_drought = alert_engine.evaluate_field_telemetry(db, field, current_moisture=16.0, rain_forecast_mm=0.0)
    assert len(alerts_drought) >= 1
    a2 = alerts_drought[0]
    assert a2.alert_type == "DROUGHT_RISK"
    assert a2.severity == "CRITICAL"
    print(f"  [PASS] Created DROUGHT_RISK critical alert: '{a2.title}'")

    print("\n[TEST 3] Alert Rule 3: Excessive Watering / Waterlogging...")
    # Target max is 34.0%. 42.0% is excessively high (> target_max + 6.0)
    alerts_over = alert_engine.evaluate_field_telemetry(db, field, current_moisture=42.0, rain_forecast_mm=0.0)
    assert len(alerts_over) >= 1
    a3 = alerts_over[0]
    assert a3.alert_type == "OVER_WATERING"
    assert a3.severity == "WARNING"
    print(f"  [PASS] Created OVER_WATERING warning: '{a3.title}'")

    print("\n[TEST 4] Alert Rule 4: Expected Rainfall (Rain Guard)...")
    alerts_rain = alert_engine.evaluate_field_telemetry(db, field, current_moisture=28.0, rain_forecast_mm=16.5)
    assert len(alerts_rain) >= 1
    a4 = alerts_rain[0]
    assert a4.alert_type == "RAIN_FORECAST"
    assert a4.severity == "INFO"
    assert "Rain Guard" in a4.title
    print(f"  [PASS] Created RAIN_FORECAST Rain Guard info alert: '{a4.title}'")

    print("\n[TEST 5] Alert Rule 5: Sensor Disconnection / Failure & Battery Decay...")
    # Stale heartbeat (> 180 mins)
    sensor.last_heartbeat = datetime.utcnow() - timedelta(minutes=240)
    sensor.battery_pct = 12.0 # Critical battery (< 15%)
    db.commit()

    alert_sensor = alert_engine.check_sensor_health(db, sensor)
    assert alert_sensor is not None
    assert alert_sensor.alert_type in ("BATTERY_LOW", "SENSOR_OFFLINE")
    print(f"  [PASS] Created Sensor Health Alert: '{alert_sensor.title}' ({alert_sensor.severity})")

    # ----------------------------------------------------------------
    # 2. DUPLICATE-ALERT PREVENTION
    # ----------------------------------------------------------------
    print("\n[TEST 6] Duplicate-Alert Prevention (Anti-Spam Cooldown)...")
    # Immediate repeat telemetry with same drought condition should NOT create a duplicate alert
    dup_check = alert_engine.evaluate_field_telemetry(db, field, current_moisture=16.0, rain_forecast_mm=0.0)
    assert len(dup_check) == 0, "Duplicate alert was inappropriately created within cooldown window"
    print("  [PASS] Anti-spam engine successfully prevented duplicate alert within cooldown window.")

    # ----------------------------------------------------------------
    # 3. ALERT RESOLUTION & HISTORY AUDIT TRAIL
    # ----------------------------------------------------------------
    print("\n[TEST 7] Alert Resolution & History Audit Trail...")
    active_before = get_alerts(status_filter="active", db=db)
    target_alert = active_before[0]
    res_resp = resolve_alert(
        alert_id=target_alert["id"],
        payload=AlertResolveRequest(resolved_by="Farmer Ramesh", notes="Irrigation scheduled"),
        db=db
    )
    assert res_resp["is_resolved"] is True
    assert res_resp["resolved_by"] == "Farmer Ramesh"

    resolved_list = get_alerts(status_filter="resolved", db=db)
    assert any(a["id"] == target_alert["id"] for a in resolved_list)
    print(f"  [PASS] Alert #{target_alert['id']} resolved with timestamp and audit attribution.")

    # ----------------------------------------------------------------
    # 4. CONFIGURABLE THRESHOLDS PER FIELD
    # ----------------------------------------------------------------
    print("\n[TEST 8] Configurable Field Moisture Thresholds...")
    up_res = update_field_thresholds(
        field_id=field.id,
        payload=ThresholdConfigUpdate(target_moisture_min=20.0, target_moisture_max=36.0),
        db=db
    )
    assert up_res["target_moisture_min"] == 20.0
    assert up_res["target_moisture_max"] == 36.0
    print(f"  [PASS] Field #{field.id} thresholds updated: Min={up_res['target_moisture_min']}%, Max={up_res['target_moisture_max']}%")

    # ----------------------------------------------------------------
    # 5. NOTIFICATION PROVIDERS & ERROR / DEMO HANDLING
    # ----------------------------------------------------------------
    print("\n[TEST 9] Multi-Channel Notification Dispatch & Labeled Demo Handling...")
    # A. Twilio SMS
    sms_res = notification_service.send_sms_twilio("+919876543210", "Test Irrigation Alert")
    assert sms_res["channel"] == "SMS_TWILIO"
    assert sms_res["status"] in ("SENT", "SIMULATED_SENT")
    if sms_res["status"] == "SIMULATED_SENT":
        assert sms_res["is_simulated"] is True
        print(f"  [PASS] Twilio SMS demo fallback labeled honestly: {sms_res['provider_notice'][:50]}...")

    # B. SendGrid Email
    email_res = notification_service.send_email_sendgrid("farmer@krishimitra.in", "Alert", "Moisture low")
    assert email_res["channel"] == "EMAIL_SENDGRID"
    assert email_res["status"] in ("SENT", "SIMULATED_SENT")
    print(f"  [PASS] SendGrid Email status: {email_res['status']}")

    # C. Browser Web Push
    push_res = notification_service.send_browser_push("Drought Alert", "Soil moisture is low")
    assert push_res["status"] == "DELIVERED"
    assert push_res["channel"] == "BROWSER_PUSH"
    print(f"  [PASS] Browser Web Push delivered to {push_res['recipients_count']} registered workers.")

    # D. Twilio Provider Failure Handling
    print("\n[TEST 10] Notification Provider Failure / Timeout Resilience...")
    notification_service.twilio_sid = "AC_FAKE_TEST_SID_FOR_FAILURE_TEST"
    notification_service.twilio_auth_token = "fake_auth_token"
    with patch("requests.post", side_effect=Exception("Connection timed out")):
        fail_sms = notification_service.send_sms_twilio("+919876543210", "Failure test")
        assert fail_sms["status"] == "FAILED"
        assert "Connection timed out" in fail_sms["error_detail"]
        print("  [PASS] Twilio network timeout handled gracefully with status=FAILED (no crash).")
    notification_service.twilio_sid = ""
    notification_service.twilio_auth_token = ""

    # ----------------------------------------------------------------
    # 6. REPORTS: CSV & PDF GENERATION WITH PROVENANCE
    # ----------------------------------------------------------------
    print("\n[TEST 11] CSV Report Download with Provenance & Multilingual Headings...")
    for lang in ["en", "kn", "hi"]:
        csv_resp = download_csv_report(language=lang, db=db)
        assert csv_resp.status_code == 200
        assert "text/csv" in csv_resp.media_type
        content = csv_resp.body.decode("utf-8-sig")
        # Verify required sections
        assert "Data Provenance" in content or "ದತ್ತಾಂಶ ಮೂಲ" in content or "डेटा स्रोत" in content
        assert "Field" in content or "ಕ್ಷೇತ್ರ" in content or "खेत" in content
        assert "Schedule" in content or "ವೇಳಾಪಟ್ಟಿ" in content or "कार्यक्रम" in content
        assert "Alert" in content or "ಎಚ್ಚರಿಕೆ" in content or "चेतावनी" in content
        print(f"  [PASS] CSV report generated for '{lang}' ({len(csv_resp.body)} bytes).")

    print("\n[TEST 12] PDF Executive Report Download...")
    pdf_resp = download_pdf_report(language="en", db=db)
    assert pdf_resp.status_code == 200
    assert pdf_resp.media_type == "application/pdf"
    assert len(pdf_resp.body) > 1000, "PDF size too small"
    print(f"  [PASS] Matplotlib PDF executive report generated ({len(pdf_resp.body):,} bytes).")

    print("\n==================================================================")
    print("ALL 12 ALERTS, NOTIFICATIONS & REPORTS TESTS COMPLETED (100%)")
    print("==================================================================")
    db.close()

if __name__ == "__main__":
    run_tests()
