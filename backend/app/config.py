import os
from pathlib import Path
try:
    from pydantic import BaseSettings
except (ImportError, AttributeError):
    from pydantic.v1 import BaseSettings

class Settings(BaseSettings):
    APP_NAME: str = "AI-Powered Smart Irrigation System"
    API_V1_PREFIX: str = "/api"
    DEBUG: bool = True
    
    # Database Configuration (PostgreSQL default in prod, SQLite fallback for local development)
    DATABASE_URL: str = os.getenv("DATABASE_URL", "sqlite:///./smart_irrigation.db")

    # Security / Auth
    SECRET_KEY: str = os.getenv("SECRET_KEY", "super-secret-krishi-smart-irrigation-key-2026")
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7  # 7 days

    # External APIs & Weather Providers
    OPENWEATHER_API_KEY: str = os.getenv("OPENWEATHER_API_KEY", "")
    TOMORROW_IO_API_KEY: str = os.getenv("TOMORROW_IO_API_KEY", os.getenv("WEATHER_API_KEY", ""))
    WEATHER_PROVIDER: str = os.getenv("WEATHER_PROVIDER", "tomorrowio" if (os.getenv("TOMORROW_IO_API_KEY") or os.getenv("WEATHER_API_KEY")) else "openweathermap")
    WEATHER_CACHE_TTL_MINUTES: int = int(os.getenv("WEATHER_CACHE_TTL_MINUTES", "15"))
    SARVAM_API_KEY: str = os.getenv("SARVAM_API_KEY", "")
    TWILIO_ACCOUNT_SID: str = os.getenv("TWILIO_ACCOUNT_SID", "")
    TWILIO_AUTH_TOKEN: str = os.getenv("TWILIO_AUTH_TOKEN", "")
    SENDGRID_API_KEY: str = os.getenv("SENDGRID_API_KEY", "")

    # IoT Sensors & Optional MQTT Configuration
    MQTT_ENABLED: bool = os.getenv("MQTT_ENABLED", "false").lower() in ("true", "1", "yes")
    MQTT_BROKER_HOST: str = os.getenv("MQTT_BROKER_HOST", "localhost")
    MQTT_BROKER_PORT: int = int(os.getenv("MQTT_BROKER_PORT", "1883"))
    MQTT_TOPIC_PREFIX: str = os.getenv("MQTT_TOPIC_PREFIX", "krishi")
    MQTT_USERNAME: str = os.getenv("MQTT_USERNAME", "")
    MQTT_PASSWORD: str = os.getenv("MQTT_PASSWORD", "")
    SENSOR_STALE_THRESHOLD_MINUTES: int = int(os.getenv("SENSOR_STALE_THRESHOLD_MINUTES", "60"))

    # CORS
    BACKEND_CORS_ORIGINS: list = [
        "http://localhost:3000",
        "http://localhost:3001",
        "http://127.0.0.1:3000",
        "http://127.0.0.1:3001",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
        "http://localhost:5000",
        "http://127.0.0.1:5000",
    ]

    class Config:
        case_sensitive = True
        env_file = [
            ".env",
            "backend/.env",
            "../.env"
        ]

settings = Settings()
