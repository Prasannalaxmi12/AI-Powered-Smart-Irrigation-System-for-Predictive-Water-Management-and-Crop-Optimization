import os
import tempfile
os.environ["MPLCONFIGDIR"] = os.path.join(tempfile.gettempdir(), "mpl_irrigation")
os.makedirs(os.environ["MPLCONFIGDIR"], exist_ok=True)
import asyncio
import sys

# Ensure backend directory is in python search path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

import httpx
from app.main import app

async def run_all_tests():
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
        print("[1/8] Testing /api/health ...")
        res = await client.get("/api/health")
        assert res.status_code == 200, f"Health check failed: {res.text}"
        data = res.json()
        assert data["status"] == "healthy"
        assert data["database_connected"] is True
        assert data["ml_model_loaded"] is True
        print(f"      -> Healthy! DB Connected: {data['database_connected']}, ML Accuracy: {data['ml_model_accuracy']*100:.1f}%")

        print("[2/8] Testing /api/fields listing ...")
        res = await client.get("/api/fields")
        assert res.status_code == 200
        fields = res.json()
        assert len(fields) >= 4
        print(f"      -> {len(fields)} fields loaded successfully.")
        for f in fields:
            print(f"         • {f['name']} ({f['crop_type']}): Moisture={f['latest_moisture']}%, Status={f['moisture_status']}")

        print("[3/8] Testing ML Prediction (Needs Irrigation) ...")
        payload = {
            "crop_type": "Tomato",
            "growth_stage": "Flowering",
            "soil_type": "Loamy",
            "soil_moisture": 16.0,
            "air_temp": 32.0,
            "air_humidity": 50.0,
            "rainfall_forecast": 0.0,
            "field_area_acres": 1.5
        }
        res = await client.post("/api/ml/predict", json=payload)
        assert res.status_code == 200
        ml_data = res.json()
        assert ml_data["needs_irrigation"] is True
        assert ml_data["total_field_volume_liters"] > 0
        print(f"      -> Prediction: Needs Irrigation = {ml_data['needs_irrigation']}")
        print(f"         Volume: {ml_data['total_field_volume_liters']:,} L, Duration: {ml_data['duration_minutes']} mins")
        print(f"         Time Slot: {ml_data['recommended_time_slot']}")

        print("[4/8] Testing ML Rain Guard (Postpone Irrigation) ...")
        rain_payload = {
            "crop_type": "Tomato",
            "growth_stage": "Flowering",
            "soil_type": "Loamy",
            "soil_moisture": 16.0,
            "rainfall_forecast": 22.0  # heavy rain
        }
        res = await client.post("/api/ml/predict", json=rain_payload)
        assert res.status_code == 200
        rain_data = res.json()
        assert rain_data["needs_irrigation"] is False
        print(f"      -> Rain Guard Active: Needs Irrigation = {rain_data['needs_irrigation']}, Urgency = {rain_data['urgency']}")

        print("[5/8] Testing Multilingual Voice Assistant (Kannada & Hindi) ...")
        kn_res = await client.post("/api/voice/query", json={"query_text": "ಟೊಮ್ಯಾಟೊ ಬೆಳೆಗೆ ನೀರು ಬೇಕಾ?", "language": "kn"})
        assert kn_res.status_code == 200
        kn_data = kn_res.json()
        print(f"      -> Kannada recognized: '{kn_data['query_recognized']}'")
        print(f"         Response: {kn_data['response_text'][:60]}...")

        hi_res = await client.post("/api/voice/query", json={"query_text": "खेत में पानी चाहिए क्या?", "language": "hi"})
        assert hi_res.status_code == 200
        hi_data = hi_res.json()
        print(f"      -> Hindi recognized: '{hi_data['query_recognized']}'")
        print(f"         Response: {hi_data['response_text'][:60]}...")

        print("[6/8] Testing Schedules & Weather APIs ...")
        sch_res = await client.get("/api/schedules")
        assert sch_res.status_code == 200
        print(f"      -> {len(sch_res.json())} schedules retrieved.")

        w_res = await client.get("/api/weather")
        assert w_res.status_code == 200
        w_data = w_res.json()
        print(f"      -> Weather: {w_data['current']['temperature_c']}°C, Condition: {w_data['current']['condition']}")

        print("[7/8] Testing Alerts Engine ...")
        alert_res = await client.get("/api/alerts")
        assert alert_res.status_code == 200
        print(f"      -> {len(alert_res.json())} alerts active.")

        print("[8/8] Testing CSV and PDF Report Generation ...")
        csv_res = await client.get("/api/reports/csv")
        assert csv_res.status_code == 200
        assert b"Field ID,Field Name" in csv_res.content
        print(f"      -> CSV generated ({len(csv_res.content)} bytes)")

        pdf_res = await client.get("/api/reports/pdf")
        assert pdf_res.status_code == 200
        assert pdf_res.content.startswith(b"%PDF")
        print(f"      -> PDF report generated ({len(pdf_res.content)} bytes)")

        print("\n==========================================")
        print("ALL 8 BACKEND AND ML TESTS PASSED 100%!")
        print("==========================================")

if __name__ == "__main__":
    asyncio.run(run_all_tests())
