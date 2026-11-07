import os
import requests
import base64
import logging
from typing import Dict, Any, Optional, List
from app.config import settings

logger = logging.getLogger("krishi.sarvam")

# Official Sarvam AI Language Capabilities (Verified against Sarvam API docs)
# Sarvam officially supports 11 languages (10 Indic + Indian English) for Saaras ASR, Bulbul TTS, and Mayura Translate
SARVAM_SUPPORTED_LANGUAGES = {
    "en": {"code": "en-IN", "name": "English", "speaker": "arvind"},
    "hi": {"code": "hi-IN", "name": "Hindi", "speaker": "meera"},
    "bn": {"code": "bn-IN", "name": "Bengali", "speaker": "pavithra"},
    "kn": {"code": "kn-IN", "name": "Kannada", "speaker": "arvind"},
    "te": {"code": "te-IN", "name": "Telugu", "speaker": "arvind"},
    "ta": {"code": "ta-IN", "name": "Tamil", "speaker": "meera"},
    "mr": {"code": "mr-IN", "name": "Marathi", "speaker": "amol"},
    "gu": {"code": "gu-IN", "name": "Gujarati", "speaker": "arvind"},
    "ml": {"code": "ml-IN", "name": "Malayalam", "speaker": "pavithra"},
    "or": {"code": "od-IN", "name": "Odia", "speaker": "arvind"},
    "pa": {"code": "pa-IN", "name": "Punjabi", "speaker": "amartya"}
}

# The remaining 12 Eighth Schedule languages (Sarvam does NOT support; fallback via Web Speech or Text-Only)
NON_SARVAM_SCHEDULED_LANGUAGES = {
    "as": {"name": "Assamese", "bcp47": "as-IN"},
    "brx": {"name": "Bodo", "bcp47": "brx-IN"},
    "doi": {"name": "Dogri", "bcp47": "doi-IN"},
    "ks": {"name": "Kashmiri", "bcp47": "ks-IN", "direction": "rtl"},
    "kok": {"name": "Konkani", "bcp47": "kok-IN"},
    "mai": {"name": "Maithili", "bcp47": "mai-IN"},
    "mni": {"name": "Manipuri", "bcp47": "mni-IN"},
    "ne": {"name": "Nepali", "bcp47": "ne-IN"},
    "sa": {"name": "Sanskrit", "bcp47": "sa-IN"},
    "sat": {"name": "Santali", "bcp47": "sat-IN"},
    "sd": {"name": "Sindhi", "bcp47": "sd-IN", "direction": "rtl"},
    "ur": {"name": "Urdu", "bcp47": "ur-IN", "direction": "rtl"}
}

class SarvamAdapter:
    """
    Secure server-side adapter for Sarvam AI.
    Never exposes API keys to client code.
    Enforces honest provenance: clearly distinguishes live Sarvam API execution from labeled simulation fallback.
    """

    def __init__(self):
        self.api_key = settings.SARVAM_API_KEY
        self.base_url = "https://api.sarvam.ai"

    def is_configured(self) -> bool:
        """Returns True only when a valid-length API key is provided."""
        return bool(self.api_key and len(self.api_key) > 5)

    def is_language_supported(self, lang_code: str) -> bool:
        """Checks if language has native Sarvam AI voice/translation support."""
        base_code = lang_code.split("-")[0].lower()
        return base_code in SARVAM_SUPPORTED_LANGUAGES

    def get_sarvam_bcp47(self, lang_code: str) -> Optional[str]:
        base_code = lang_code.split("-")[0].lower()
        if base_code in SARVAM_SUPPORTED_LANGUAGES:
            return SARVAM_SUPPORTED_LANGUAGES[base_code]["code"]
        return None

    def speech_to_text(self, audio_base64: str, language_code: str = "kn") -> Dict[str, Any]:
        """
        Transcribes farmer speech using Sarvam Saaras ASR model.
        Returns provenance and transcription.
        """
        base_lang = language_code.split("-")[0].lower()
        sarvam_code = self.get_sarvam_bcp47(base_lang)

        if not sarvam_code:
            return {
                "is_simulated": True,
                "provider": "UNSUPPORTED_LANGUAGE_FALLBACK",
                "transcript": "",
                "error": f"Language '{language_code}' does not have official Sarvam Saaras ASR support.",
                "language": language_code
            }

        if self.is_configured() and audio_base64:
            try:
                headers = {
                    "api-subscription-key": self.api_key
                }
                audio_bytes = base64.b64decode(audio_base64)
                files = {
                    "file": ("audio.wav", audio_bytes, "audio/wav")
                }
                data = {
                    "language_code": sarvam_code,
                    "model": "saaras:v1"
                }
                res = requests.post(f"{self.base_url}/speech-to-text", files=files, data=data, headers=headers, timeout=8.0)
                if res.status_code == 200:
                    json_data = res.json()
                    return {
                        "is_simulated": False,
                        "provider": "SARVAM_AI_SAARAS",
                        "transcript": json_data.get("transcript", ""),
                        "language": sarvam_code
                    }
                else:
                    logger.warning(f"Sarvam STT returned HTTP {res.status_code}: {res.text}")
            except Exception as e:
                logger.warning(f"Sarvam STT network call failed: {e}")

        # Deterministic demo fallback
        demo_transcripts = {
            "kn": "ಹೊಲಕ್ಕೆ ಇಂದು ನೀರು ಹಾಕಬೇಕಾ?",
            "hi": "क्या आज खेत में पानी देना चाहिए?",
            "en": "Should I water my crop today?",
            "te": "ఈ రోజు పంటకు నీరు పెట్టాలా?",
            "ta": "இன்று பயிருக்கு தண்ணீர் பாய்ச்ச வேண்டுமா?",
            "bn": "আজ কি ফসলে জল দেওয়া উচিত?",
            "mr": "आज पिकाला पाणी द्यावे का?",
            "gu": "શું આજે પાકને પાણી આપવું જોઈએ?",
            "pa": "ਕੀ ਅੱਜ ਫ਼ਸਲ ਨੂੰ ਪਾਣੀ ਦੇਣਾ ਚਾਹੀਦਾ ਹੈ?",
            "ml": "ഇന്ന് വിളയ്ക്ക് നനയ്ക്കണോ?",
            "or": "ଆଜି ଫସଲକୁ ପାଣି ଦେବା ଉଚିତ କି?"
        }
        return {
            "is_simulated": True,
            "provider": "SIMULATED_DEMO_ASR",
            "transcript": demo_transcripts.get(base_lang, "Should I water my crop today?"),
            "language": language_code,
            "notice": "Simulated speech transcription. Provide SARVAM_API_KEY in environment for live Saaras ASR."
        }

    def text_to_speech(self, text: str, language_code: str = "kn") -> Dict[str, Any]:
        """
        Synthesizes spoken audio using Sarvam Bulbul TTS model.
        Returns base64 audio and honest provenance.
        """
        base_lang = language_code.split("-")[0].lower()
        sarvam_code = self.get_sarvam_bcp47(base_lang)

        if not sarvam_code:
            return {
                "is_simulated": True,
                "provider": "TEXT_ONLY_OR_WEB_SPEECH",
                "audio_base64": None,
                "language": language_code,
                "supports_voice": False,
                "notice": f"Sarvam AI Bulbul TTS does not support '{language_code}'. Browser Web Speech synthesis fallback available."
            }

        speaker = SARVAM_SUPPORTED_LANGUAGES[base_lang]["speaker"]

        if self.is_configured():
            try:
                headers = {
                    "api-subscription-key": self.api_key,
                    "Content-Type": "application/json"
                }
                payload = {
                    "inputs": [text[:500]], # limit chunk to safe size
                    "target_language_code": sarvam_code,
                    "speaker": speaker,
                    "pitch": 0,
                    "pace": 1.0,
                    "loudness": 1.5,
                    "speech_sample_rate": 22050,
                    "enable_preprocessing": True,
                    "model": "bulbul:v1"
                }
                res = requests.post(f"{self.base_url}/text-to-speech", json=payload, headers=headers, timeout=8.0)
                if res.status_code == 200:
                    data = res.json()
                    audios = data.get("audios", [])
                    if audios and len(audios[0]) > 0:
                        return {
                            "is_simulated": False,
                            "provider": "SARVAM_AI_BULBUL",
                            "audio_base64": audios[0],
                            "language": sarvam_code,
                            "supports_voice": True
                        }
                else:
                    logger.warning(f"Sarvam TTS returned HTTP {res.status_code}: {res.text}")
            except Exception as e:
                logger.warning(f"Sarvam TTS network call failed: {e}")

        # Labeled demo fallback (client will use high-fidelity Web Speech API or display text)
        return {
            "is_simulated": True,
            "provider": "SIMULATED_DEMO_TTS",
            "audio_base64": None,
            "language": language_code,
            "supports_voice": True,
            "notice": "Simulated TTS response. Configure SARVAM_API_KEY in server environment for server-side Bulbul audio stream."
        }

    def translate_text(self, text: str, target_lang: str, source_lang: str = "en") -> str:
        """
        Translates dynamic agricultural recommendations via Sarvam Mayura model.
        Falls back to original text if unsupported or API unconfigured.
        """
        base_target = target_lang.split("-")[0].lower()
        base_source = source_lang.split("-")[0].lower()

        target_bcp47 = self.get_sarvam_bcp47(base_target)
        source_bcp47 = self.get_sarvam_bcp47(base_source) or "en-IN"

        if not target_bcp47 or target_bcp47 == source_bcp47:
            return text

        if self.is_configured():
            try:
                headers = {
                    "api-subscription-key": self.api_key,
                    "Content-Type": "application/json"
                }
                payload = {
                    "input": text,
                    "source_language_code": source_bcp47,
                    "target_language_code": target_bcp47,
                    "speaker_gender": "Male",
                    "mode": "formal",
                    "model": "mayura:v1"
                }
                res = requests.post(f"{self.base_url}/translate", json=payload, headers=headers, timeout=6.0)
                if res.status_code == 200:
                    return res.json().get("translated_text", text)
            except Exception as e:
                logger.warning(f"Sarvam Mayura translation failed: {e}")

        return text

    def get_capability_matrix(self) -> Dict[str, Any]:
        """
        Builds the complete language capability matrix for all 23 languages
        (English + all 22 scheduled Indian languages).
        """
        configured = self.is_configured()
        matrix = {}

        # 1. Sarvam 11 Supported Languages
        for code, meta in SARVAM_SUPPORTED_LANGUAGES.items():
            matrix[code] = {
                "name": meta["name"],
                "bcp47": meta["code"],
                "is_scheduled": code != "en",
                "speech_recognition": "sarvam_saaras",
                "text_to_speech": "sarvam_bulbul",
                "translation": "sarvam_mayura",
                "voice_provider": "Sarvam AI" if configured else "Sarvam AI (Demo Mode)",
                "voice_enabled": True,
                "api_configured": configured
            }

        # 2. Remaining 12 Scheduled Indian Languages
        for code, meta in NON_SARVAM_SCHEDULED_LANGUAGES.items():
            matrix[code] = {
                "name": meta["name"],
                "bcp47": meta["bcp47"],
                "is_scheduled": True,
                "speech_recognition": "web_speech_or_none",
                "text_to_speech": "web_speech_or_text",
                "translation": "agronomic_dictionary_template",
                "voice_provider": "Browser Web Speech Fallback / Text-Only",
                "voice_enabled": False, # Voice disabled or web-speech only
                "api_configured": False
            }

        return {
            "sarvam_api_configured": configured,
            "total_languages": len(matrix),
            "sarvam_supported_count": len(SARVAM_SUPPORTED_LANGUAGES),
            "fallback_languages_count": len(NON_SARVAM_SCHEDULED_LANGUAGES),
            "languages": matrix
        }

sarvam_adapter = SarvamAdapter()
