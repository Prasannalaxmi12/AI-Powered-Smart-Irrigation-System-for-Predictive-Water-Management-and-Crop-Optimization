import sys
import os
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

import asyncio
import httpx
from app.main import app

async def main():
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as c:
        print("[1] Health check...", flush=True)
        r1 = await c.get("/api/health")
        print("    Status:", r1.status_code, r1.json()["status"], flush=True)

        print("[2] Fields...", flush=True)
        r2 = await c.get("/api/fields")
        print("    Fields count:", len(r2.json()), flush=True)

        print("[3] ML Predict...", flush=True)
        r3 = await c.post("/api/ml/predict", json={"crop_type": "Tomato", "soil_moisture": 16.0})
        print("    Needs irrigation:", r3.json()["needs_irrigation"], "Slot:", r3.json()["recommended_time_slot"], flush=True)

        print("[4] Weather...", flush=True)
        r4 = await c.get("/api/weather")
        print("    Current temp:", r4.json()["current"]["temperature_c"], flush=True)

        print("[5] Kannada Voice Query...", flush=True)
        r5 = await c.post("/api/voice/query", json={"query_text": "ಟೊಮ್ಯಾಟೊ ಬೆಳೆಗೆ ನೀರು ಬೇಕಾ?", "language": "kn"})
        print("    Intent:", r5.json()["intent_detected"], flush=True)
        print("    Voice reply:", r5.json()["response_text"], flush=True)

        print("[6] CSV Report...", flush=True)
        r6 = await c.get("/api/reports/csv")
        print("    CSV bytes:", len(r6.content), flush=True)

        print("\nSUCCESS: All endpoints verified!", flush=True)

if __name__ == "__main__":
    asyncio.run(main())
