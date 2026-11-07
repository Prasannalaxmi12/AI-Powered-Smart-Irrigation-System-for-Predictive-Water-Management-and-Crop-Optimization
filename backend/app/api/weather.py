from fastapi import APIRouter, Query
from app.services.weather_service import weather_service
from app.config import settings

router = APIRouter()

@router.get("")
def get_weather(
    lat: float = 12.5218,
    lon: float = 76.8951,
    location: str = "Mandya, Karnataka",
    bypass_cache: bool = False
):
    """
    Retrieves current agricultural weather and 5-day microclimate forecast.
    Integrates OpenWeatherMap / Tomorrow.io if server environment credentials are provided.
    Falls back gracefully to high-fidelity labeled demo simulation if offline or unconfigured.
    """
    # Safe fallback if invoked directly with FastAPI Query defaults in unit tests
    lat_val = float(lat.default) if hasattr(lat, "default") else float(lat)
    lon_val = float(lon.default) if hasattr(lon, "default") else float(lon)
    loc_val = str(location.default) if hasattr(location, "default") else str(location)
    bypass_val = bool(bypass_cache.default) if hasattr(bypass_cache, "default") else bool(bypass_cache)

    return weather_service.get_current_and_forecast(
        latitude=lat_val,
        longitude=lon_val,
        location_name=loc_val,
        bypass_cache=bypass_val
    )

@router.get("/status")
def get_weather_provider_status():
    """
    Returns the live weather configuration status without leaking secret credentials.
    """
    has_owm = bool(settings.OPENWEATHER_API_KEY and len(settings.OPENWEATHER_API_KEY) > 5)
    has_tomorrow = bool(settings.TOMORROW_IO_API_KEY and len(settings.TOMORROW_IO_API_KEY) > 5)

    return {
        "active_provider": settings.WEATHER_PROVIDER,
        "cache_ttl_minutes": settings.WEATHER_CACHE_TTL_MINUTES,
        "providers_configured": {
            "openweathermap": {
                "is_configured": has_owm,
                "status": "READY" if has_owm else "MISSING_API_KEY"
            },
            "tomorrow_io": {
                "is_configured": has_tomorrow,
                "status": "READY" if has_tomorrow else "MISSING_API_KEY"
            }
        },
        "mode": "LIVE_SATELLITE_TELEMETRY" if (has_owm or has_tomorrow) else "LABELED_DEMO_SIMULATION",
        "data_provenance_guarantee": "Simulated microclimate readings are always labeled with is_simulated=True"
    }
