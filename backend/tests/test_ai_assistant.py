import sys
import os

if sys.stdout and hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if sys.stderr and hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.database import SessionLocal
from app.models import Field, SensorReading, IrrigationSchedule, Alert
from app.schemas import VoiceQueryRequest
from app.api.voice_assistant import handle_voice_query, get_language_capabilities, get_suggested_queries
from app.services.sarvam_adapter import sarvam_adapter, SARVAM_SUPPORTED_LANGUAGES, NON_SARVAM_SCHEDULED_LANGUAGES
from app.services.farmer_ai_assistant import farmer_ai_assistant

def run_ai_assistant_tests():
    db = SessionLocal()
    print("==================================================================")
    print("RUNNING MULTILINGUAL GROUNDED FARMER AI ASSISTANT TEST SUITE")
    print("==================================================================")

    fields = db.query(Field).all()
    assert len(fields) >= 2, "Need at least 2 fields for testing"
    f1 = fields[0] # North Parcel - Tomato
    f2 = fields[1] # East Canal Field - Paddy

    # 1. Capability Matrix Test
    print("\n[TEST 1] Language Capability Matrix & Provider Verification...")
    caps = get_language_capabilities()
    assert caps["total_languages"] == 23, f"Expected 23 languages, got {caps['total_languages']}"
    assert caps["sarvam_supported_count"] == 11, f"Expected 11 Sarvam languages, got {caps['sarvam_supported_count']}"
    assert caps["fallback_languages_count"] == 12, f"Expected 12 fallback languages, got {caps['fallback_languages_count']}"

    # Verify 11 Sarvam supported languages
    expected_sarvam = {"en", "hi", "bn", "kn", "te", "ta", "mr", "gu", "ml", "or", "pa"}
    for lang in expected_sarvam:
        lang_cap = caps["languages"][lang]
        assert lang_cap["voice_enabled"] is True
        assert lang_cap["speech_recognition"] == "sarvam_saaras"
        assert lang_cap["text_to_speech"] == "sarvam_bulbul"
        assert lang_cap["translation"] == "sarvam_mayura"

    # Verify non-Sarvam languages are NOT falsely marked as Sarvam supported
    unsupported = {"as", "ur", "ks", "kok", "mai", "sa", "sd"}
    for lang in unsupported:
        lang_cap = caps["languages"][lang]
        assert lang_cap["voice_enabled"] is False
        assert "sarvam" not in lang_cap["speech_recognition"]
        assert "sarvam" not in lang_cap["text_to_speech"]

    print("  [PASS] Capability matrix strictly reflects Sarvam AI documentation without false claims.")

    # 2. Honest Provenance & Labeled Demo Mode Test
    print("\n[TEST 2] Honest Provenance & Labeled Demo Mode...")
    # Without API key, should return is_simulated: True
    q_demo = VoiceQueryRequest(query_text="Should I water my crop today?", language="en")
    res_demo = handle_voice_query(q_demo, db)
    assert res_demo["is_simulated"] is True
    assert "SIMULATED" in res_demo["provider"] or "DEMO" in res_demo["provider"]
    assert res_demo["grounded_data"] is not None
    print(f"  [PASS] Labeled demo mode correctly set (is_simulated={res_demo['is_simulated']}, provider='{res_demo['provider']}').")

    # 3. Grounded Question: "Should I water my crop today?"
    print("\n[TEST 3] Question: 'Should I water my crop today?'...")
    req_water = VoiceQueryRequest(
        query_text="Should I water my tomato crop today?",
        language="en",
        field_id=f1.id
    )
    res_water = handle_voice_query(req_water, db)
    assert res_water["intent_detected"] == "IRRIGATION_CHECK"
    assert res_water["grounded_data"]["field_id"] == f1.id
    assert "moisture" in res_water["response_text"].lower() or "water" in res_water["response_text"].lower()
    print(f"  [PASS] Handled IRRIGATION_CHECK -> {res_water['response_text'][:90]}...")
    print(f"    Grounded Soil Moisture: {res_water['grounded_data']['soil_moisture_pct']}%, Target Min: {res_water['grounded_data']['target_moisture_min']}%")

    # 4. Grounded Question: "How much water does my field need?"
    print("\n[TEST 4] Question: 'How much water does my field need?'...")
    req_qty = VoiceQueryRequest(
        query_text="How much water does my field need?",
        language="en",
        field_id=f1.id
    )
    res_qty = handle_voice_query(req_qty, db)
    assert res_qty["intent_detected"] == "WATER_QUANTITY"
    assert res_qty["grounded_data"]["recommended_volume_liters"] is not None
    assert "liters" in res_qty["response_text"].lower()
    print(f"  [PASS] Handled WATER_QUANTITY -> {res_qty['response_text'][:90]}...")
    print(f"    Grounded Volume: {res_qty['grounded_data']['recommended_volume_liters']:,} Liters")

    # 5. Grounded Question: "Will it rain today?"
    print("\n[TEST 5] Question: 'Will it rain today?'...")
    req_rain = VoiceQueryRequest(
        query_text="Will it rain today in Mandya?",
        language="en",
        field_id=f1.id
    )
    res_rain = handle_voice_query(req_rain, db)
    assert res_rain["intent_detected"] == "WEATHER_REPORT"
    assert "temperature" in res_rain["response_text"].lower() or "rain" in res_rain["response_text"].lower()
    assert res_rain["grounded_data"]["rainfall_forecast_24h_mm"] is not None
    print(f"  [PASS] Handled WEATHER_REPORT -> {res_rain['response_text'][:90]}...")
    print(f"    Grounded Weather: Temp={res_rain['grounded_data']['temperature_c']}°C, 24h Rain={res_rain['grounded_data']['rainfall_forecast_24h_mm']}mm")

    # 6. Grounded Question: "Why is my field showing a warning?"
    print("\n[TEST 6] Question: 'Why is my field showing a warning?'...")
    req_warn = VoiceQueryRequest(
        query_text="Why is my field showing a warning?",
        language="en",
        field_id=f1.id
    )
    res_warn = handle_voice_query(req_warn, db)
    assert res_warn["intent_detected"] == "FIELD_WARNING"
    assert res_warn["grounded_data"]["active_alerts_count"] >= 0
    print(f"  [PASS] Handled FIELD_WARNING -> {res_warn['response_text'][:90]}...")
    print(f"    Grounded Active Alerts: {res_warn['grounded_data']['active_alerts_count']}")

    # 7. Grounded Question: "When should I irrigate next?"
    print("\n[TEST 7] Question: 'When should I irrigate next?'...")
    req_sched = VoiceQueryRequest(
        query_text="When should I irrigate next?",
        language="en",
        field_id=f1.id
    )
    res_sched = handle_voice_query(req_sched, db)
    assert res_sched["intent_detected"] == "NEXT_SCHEDULE"
    assert "irrigation" in res_sched["response_text"].lower() or "schedule" in res_sched["response_text"].lower()
    print(f"  [PASS] Handled NEXT_SCHEDULE -> {res_sched['response_text'][:90]}...")
    print(f"    Grounded Next Slot: {res_sched['grounded_data']['next_schedule_slot']}")

    # 8. Multilingual Explanations (Telugu, Kannada, Hindi)
    print("\n[TEST 8] Multilingual Grounding (Telugu, Kannada & Hindi)...")
    req_kn = VoiceQueryRequest(
        query_text="ಟೊಮ್ಯಾಟೊ ಬೆಳೆಗೆ ಎಷ್ಟು ನೀರು ಬೇಕು?",
        language="kn",
        field_id=f1.id
    )
    res_kn = handle_voice_query(req_kn, db)
    assert res_kn["intent_detected"] == "WATER_QUANTITY"
    assert "ಲೀಟರ್" in res_kn["response_text"] or "ನೀರು" in res_kn["response_text"]
    assert "Namaste" not in res_kn["response_text"]
    print(f"  [PASS] Kannada Response -> {res_kn['response_text'][:80]}...")

    req_hi = VoiceQueryRequest(
        query_text="क्या आज खेत में बारिश होगी?",
        language="hi",
        field_id=f1.id
    )
    res_hi = handle_voice_query(req_hi, db)
    assert res_hi["intent_detected"] == "WEATHER_REPORT"
    assert "बारिश" in res_hi["response_text"] or "तापमान" in res_hi["response_text"]
    assert "Namaste" not in res_hi["response_text"]
    print(f"  [PASS] Hindi Response -> {res_hi['response_text'][:80]}...")

    # Telugu Voice & Intent Verification
    req_te_water = VoiceQueryRequest(
        query_text="ఈ రోజు పంటకు నీరు పెట్టాలా?",
        language="te",
        field_id=f1.id
    )
    res_te_water = handle_voice_query(req_te_water, db)
    assert res_te_water["intent_detected"] == "IRRIGATION_CHECK"
    assert "నీరు" in res_te_water["response_text"] or "తేమ" in res_te_water["response_text"]
    assert "Namaste" not in res_te_water["response_text"]
    print(f"  [PASS] Telugu Irrigation Response -> {res_te_water['response_text'][:80]}...")

    req_te_qty = VoiceQueryRequest(
        query_text="పొలానికి ఎంత నీరు అవసరం?",
        language="te",
        field_id=f1.id
    )
    res_te_qty = handle_voice_query(req_te_qty, db)
    assert res_te_qty["intent_detected"] == "WATER_QUANTITY"
    assert "లీటర్" in res_te_qty["response_text"] or "తేమ" in res_te_qty["response_text"]
    assert "Namaste" not in res_te_qty["response_text"]
    print(f"  [PASS] Telugu Water Quantity Response -> {res_te_qty['response_text'][:80]}...")

    req_hi_water = VoiceQueryRequest(
        query_text="क्या आज खेत में पानी देना चाहिए?",
        language="hi",
        field_id=f1.id
    )
    res_hi_water = handle_voice_query(req_hi_water, db)
    assert res_hi_water["intent_detected"] == "IRRIGATION_CHECK"
    assert "पानी" in res_hi_water["response_text"] or "नमी" in res_hi_water["response_text"]
    assert "Namaste" not in res_hi_water["response_text"]
    print(f"  [PASS] Hindi Irrigation Response -> {res_hi_water['response_text'][:80]}...")

    # 9. Field Context Switch Test (Field 1 vs Field 2)
    print("\n[TEST 9] Field Selection & Context Isolation...")
    req_f2 = VoiceQueryRequest(
        query_text="Should I water my crop today?",
        language="en",
        field_id=f2.id
    )
    res_f2 = handle_voice_query(req_f2, db)
    assert res_f2["grounded_data"]["field_id"] == f2.id
    assert res_f2["grounded_data"]["crop_type"] == f2.crop_type
    assert f2.crop_type.lower() in res_f2["response_text"].lower() or f2.name.lower() in res_f2["response_text"].lower()
    print(f"  [PASS] Field 2 query specifically grounded in {f2.name} ({f2.crop_type}).")

    # 10. Suggested Queries Coverage
    print("\n[TEST 10] Suggested Queries Verification Across Indian Languages...")
    for lang in ["en", "kn", "hi", "te", "ta", "bn", "mr", "gu", "pa", "ml", "or", "ur"]:
        sq = get_suggested_queries(lang)
        assert len(sq) >= 3, f"Insufficient suggested queries for {lang}"
        assert any("irrigation" in item["category"] or "weather" in item["category"] for item in sq)
    print("  [PASS] Suggested queries verified across 12 major Indian languages.")

    print("\n==================================================================")
    print("ALL 10 MULTILINGUAL AI ASSISTANT TEST SUITES PASSED (100%)")
    print("==================================================================")
    db.close()

if __name__ == "__main__":
    run_ai_assistant_tests()
