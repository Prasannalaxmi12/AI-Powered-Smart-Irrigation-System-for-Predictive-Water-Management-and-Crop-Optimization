from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from typing import List, Dict, Any, Optional

from app.database import get_db
from app.schemas import VoiceQueryRequest, VoiceQueryResponse
from app.services.farmer_ai_assistant import farmer_ai_assistant
from app.services.sarvam_adapter import sarvam_adapter

router = APIRouter()

@router.post("/query", response_model=VoiceQueryResponse)
def handle_voice_query(request: VoiceQueryRequest, db: Session = Depends(get_db)):
    """
    Multilingual Grounded AI Farmer Assistant ('Krishi Mitra').
    Processes voice or text queries across English and all 22 scheduled Indian languages.
    Synthesizes live sensor moisture, weather forecasts, irrigation schedules, and alerts.
    """
    lang = request.language or "kn"
    query_text = request.query_text

    # If audio is sent without text, transcribe via Sarvam Saaras ASR (or demo fallback)
    if not query_text and request.audio_base64:
        stt_res = sarvam_adapter.speech_to_text(request.audio_base64, language_code=lang)
        query_text = stt_res.get("transcript", "")

    if not query_text or not query_text.strip():
        # Fallback question if nothing audible or input is empty
        default_questions = {
            "kn": "ಹೊಲಕ್ಕೆ ಇಂದು ನೀರು ಬೇಕಾ?",
            "hi": "क्या आज खेत में पानी देना चाहिए?",
            "en": "Should I water my crop today?",
            "te": "ఈ రోజు పంటకు నీరు పెట్టాలా?",
            "ta": "இன்று பயிருக்கு தண்ணீர் பாய்ச்ச வேண்டுமா?",
            "bn": "আজ কি ফসলে জল দেওয়া উচিত?",
            "mr": "आज पिकाला पाणी द्यावे का?",
            "gu": "શું આજે પાಕને પાણી આપવું જોઈએ?",
            "pa": "ਕੀ ਅੱਜ ਫ਼ਸਲ ਨੂੰ ਪਾਣੀ ਦੇਣਾ ਚਾਹੀਦਾ ਹੈ?",
            "ml": "ഇന്ന് വിളയ്ക്ക് നനയ്ക്കണോ?",
            "or": "ଆଜି ଫସଲକୁ ପାଣି ଦେବା ଉଚିତ କି?"
        }
        base_l = lang.split("-")[0].lower()
        query_text = default_questions.get(base_l, "Should I water my crop today?")

    # Process grounded inquiry through Farmer AI Assistant
    result = farmer_ai_assistant.process_query(
        db=db,
        query=query_text,
        language=lang,
        field_id=request.field_id
    )

    return {
        "query_recognized": result["query_recognized"],
        "response_text": result["response_text"],
        "response_audio_base64": result.get("response_audio_base64"),
        "intent_detected": result["intent_detected"],
        "language": result["language"],
        "is_simulated": result.get("is_simulated", True),
        "provider": result.get("provider", "SIMULATED_DEMO_TTS"),
        "grounded_data": result.get("grounded_data"),
        "action_data": result.get("action_data")
    }

@router.get("/capabilities")
def get_language_capabilities():
    """
    Returns the comprehensive language capability matrix for all 23 languages.
    Specifies availability of Sarvam Saaras ASR, Bulbul TTS, Mayura Translation,
    and Browser Web Speech / Text-Only fallbacks.
    """
    return sarvam_adapter.get_capability_matrix()

@router.get("/suggested-queries")
def get_suggested_queries(language: str = "kn"):
    """
    Returns suggested quick-tap questions in the farmer's selected language.
    Directly addresses core irrigation inquiries with actual farm context.
    """
    base_l = language.split("-")[0].lower()

    queries = {
        "kn": [
            {"label": "ಇಂದು ಹೊಲಕ್ಕೆ ನೀರು ಬೇಕೆ?", "query": "ಇಂದು ಹೊಲಕ್ಕೆ ನೀರು ಬೇಕೆ?", "category": "irrigation"},
            {"label": "ನನ್ನ ಹೊಲಕ್ಕೆ ಎಷ್ಟು ನೀರು ಬೇಕು?", "query": "ನನ್ನ ಹೊಲಕ್ಕೆ ಎಷ್ಟು ನೀರು ಬೇಕು?", "category": "quantity"},
            {"label": "ಇಂದು ಮಳೆ ಬರುತ್ತದೆಯೇ?", "query": "ಇಂದು ಮಳೆ ಬರುತ್ತದೆಯೇ?", "category": "weather"},
            {"label": "ಹೊಲದಲ್ಲಿ ಯಾವುದೇ ಎಚ್ಚರಿಕೆ ಇದೆಯೇ?", "query": "ಹೊಲದಲ್ಲಿ ಯಾವುದೇ ಎಚ್ಚರಿಕೆ ಇದೆಯೇ?", "category": "warning"},
            {"label": "ಮುಂದಿನ ನೀರಾವರಿ ಯಾವಾಗ?", "query": "ಮುಂದಿನ ನೀರಾವರಿ ಯಾವಾಗ?", "category": "schedule"},
            {"label": "ನೀರಾವರಿ ಮೋಟಾರ್ ಆನ್ ಮಾಡಿ", "query": "ನೀರಾವರಿ ಮೋಟಾರ್ ಆನ್ ಮಾಡಿ", "category": "pump"}
        ],
        "hi": [
            {"label": "क्या आज खेत में पानी देना चाहिए?", "query": "क्या आज खेत में पानी देना चाहिए?", "category": "irrigation"},
            {"label": "खेत को कितने पानी की जरूरत है?", "query": "खेत को कितने पानी की जरूरत है?", "category": "quantity"},
            {"label": "क्या आज बारिश होगी?", "query": "क्या आज बारिश होगी?", "category": "weather"},
            {"label": "खेत में कोई चेतावनी या समस्या है क्या?", "query": "खेत में कोई चेतावनी या समस्या है क्या?", "category": "warning"},
            {"label": "अगली सिंचाई कब करनी है?", "query": "अगली सिंचाई कब करनी है?", "category": "schedule"},
            {"label": "पानी की मोटर चालू करो", "query": "पानी की मोटर चालू करो", "category": "pump"}
        ],
        "en": [
            {"label": "Should I water my crop today?", "query": "Should I water my crop today?", "category": "irrigation"},
            {"label": "How much water does my field need?", "query": "How much water does my field need?", "category": "quantity"},
            {"label": "Will it rain today?", "query": "Will it rain today?", "category": "weather"},
            {"label": "Why is my field showing a warning?", "query": "Why is my field showing a warning?", "category": "warning"},
            {"label": "When should I irrigate next?", "query": "When should I irrigate next?", "category": "schedule"},
            {"label": "Turn ON the irrigation pump", "query": "Turn ON the irrigation pump", "category": "pump"}
        ],
        "te": [
            {"label": "ఈ రోజు పంటకు నీరు పెట్టాలా?", "query": "ఈ రోజు పంటకు నీరు పెట్టాలా?", "category": "irrigation"},
            {"label": "పొలానికి ఎంత నీరు అవసరం?", "query": "పొలానికి ఎంత నీరు అవసరం?", "category": "quantity"},
            {"label": "ఈ రోజు వర్షం పడుతుందా?", "query": "ఈ రోజు వర్షం పడుతుందా?", "category": "weather"},
            {"label": "పొలంలో ఏవైనా సమస్యలు ఉన్నాయా?", "query": "పొలంలో ఏవైనా సమస్యలు ఉన్నాయా?", "category": "warning"},
            {"label": "తదుపరి సాగునీరు ఎప్పుడు?", "query": "తదుపరి సాగునీరు ఎప్పుడు?", "category": "schedule"},
            {"label": "సాగునీటి మోటార్ ఆన్ చేయండి", "query": "సాగునీటి మోటార్ ఆన్ చేయండి", "category": "pump"}
        ],
        "ta": [
            {"label": "இன்று பயிருக்கு தண்ணீர் பாய்ச்ச வேண்டுமா?", "query": "இன்று பயிருக்கு தண்ணீர் பாய்ச்ச வேண்டுமா?", "category": "irrigation"},
            {"label": "வயலுக்கு எவ்வளவு தண்ணீர் தேவை?", "query": "வயலுக்கு எவ்வளவு தண்ணீர் தேவை?", "category": "quantity"},
            {"label": "இன்று மழை பெய்யுமா?", "query": "இன்று மழை பெய்யுமா?", "category": "weather"},
            {"label": "அடுத்த பாசனம் எப்போது?", "query": "அடுத்த பாசனம் எப்போது?", "category": "schedule"}
        ],
        "bn": [
            {"label": "আজ কি ফসলে জল দেওয়া উচিত?", "query": "আজ কি ফসলে জল দেওয়া উচিত?", "category": "irrigation"},
            {"label": "জমিতে কত জল লাগবে?", "query": "জমিতে কত জল লাগবে?", "category": "quantity"},
            {"label": "আজ কি বৃষ্টি হবে?", "query": "আজ কি বৃষ্টি হবে?", "category": "weather"},
            {"label": "পরবর্তী সেচ কখন দিতে হবে?", "query": "পরবর্তী সেচ কখন দিতে হবে?", "category": "schedule"}
        ],
        "mr": [
            {"label": "आज पिकाला पाणी द्यावे का?", "query": "आज पिकाला पाणी द्यावे का?", "category": "irrigation"},
            {"label": "शेताला किती पाण्याची गरज आहे?", "query": "शेताला किती पाण्याची गरज आहे?", "category": "quantity"},
            {"label": "आज पाऊस पडेल का?", "query": "आज पाऊस पडेल का?", "category": "weather"},
            {"label": "पुढील पाणी कधी द्यायचे?", "query": "पुढील पाणी कधी द्यायचे?", "category": "schedule"}
        ],
        "gu": [
            {"label": "શું આજે પાકને પાણી આપવું જોઈએ?", "query": "શું આજે પાકને પાણી આપવું જોઈએ?", "category": "irrigation"},
            {"label": "ખેતરને કેટલા પાણીની જરૂર છે?", "query": "ખેતરને કેટલા પાણીની જરૂર છે?", "category": "quantity"},
            {"label": "શું આજે વરસાદ પડશે?", "query": "શું આજે વરસાદ પડશે?", "category": "weather"},
            {"label": "આગામી પિયત ક્યારે આપવું?", "query": "આગામી પિયત ક્યારે આપવું?", "category": "schedule"}
        ],
        "pa": [
            {"label": "ਕੀ ਅੱਜ ਫ਼ਸਲ ਨੂੰ ਪਾਣੀ ਦੇਣਾ ਚਾਹੀਦਾ ਹੈ?", "query": "ਕੀ ਅੱਜ ਫ਼ਸਲ ਨੂੰ ਪਾਣੀ ਦੇਣਾ ਚਾਹੀਦਾ ਹੈ?", "category": "irrigation"},
            {"label": "ਖੇਤ ਨੂੰ ਕਿੰਨੇ ਪਾਣੀ ਦੀ ਲੋੜ ਹੈ?", "query": "ਖੇਤ ਨੂੰ ਕਿੰਨੇ ਪਾਣੀ ਦੀ ਲੋੜ ਹੈ?", "category": "quantity"},
            {"label": "ਕੀ ਅੱਜ ਮੀਂਹ ਪਵੇਗਾ?", "query": "ਕੀ ਅੱਜ ਮੀਂਹ ਪਵੇਗਾ?", "category": "weather"},
            {"label": "ਅਗਲੀ ਸਿੰਚਾਈ ਕਦੋਂ ਕਰਨੀ ਹੈ?", "query": "ਅਗਲੀ ਸਿੰਚਾਈ ਕਦੋਂ ਕਰਨੀ ਹੈ?", "category": "schedule"}
        ],
        "ml": [
            {"label": "ഇന്ന് വിളയ്ക്ക് നനയ്ക്കണോ?", "query": "ഇന്ന് വിളയ്ക്ക് നനയ്ക്കണോ?", "category": "irrigation"},
            {"label": "പാടത്തിന് എത്ര വെള്ളം ആവശ്യമുണ്ട്?", "query": "പാടത്തിന് എത്ര വെള്ളം ആവശ്യമുണ്ട്?", "category": "quantity"},
            {"label": "ഇന്ന് മഴ പെയ്യുമോ?", "query": "ഇന്ന് മഴ പെയ്യുമോ?", "category": "weather"}
        ],
        "or": [
            {"label": "ଆଜି ଫସଲକୁ ପାଣି ଦେବା ଉଚିତ କି?", "query": "ଆଜି ଫସଲକୁ ପାଣି ଦେବା ଉଚିତ କି?", "category": "irrigation"},
            {"label": "ଜମିକୁ କେତେ ପାଣି ଦରକାର?", "query": "ଜମିକୁ କେତେ ପାଣି ଦରକାର?", "category": "quantity"},
            {"label": "ଆଜି ବର୍ଷା ହେବ କି?", "query": "ଆଜି ବର୍ଷା ହେବ କି?", "category": "weather"}
        ],
        "ur": [
            {"label": "کیا آج فصل کو پانی دینا چاہیے؟", "query": "کیا آج فصل کو پانی دینا چاہیے؟", "category": "irrigation"},
            {"label": "کھیت کو کتنے پانی کی ضرورت ہے؟", "query": "کھیت کو کتنے پانی کی ضرورت ہے؟", "category": "quantity"},
            {"label": "کیا آج بارش ہوگی؟", "query": "کیا آج بارش ہوگی؟", "category": "weather"}
        ]
    }

    return queries.get(base_l, queries["en"])
