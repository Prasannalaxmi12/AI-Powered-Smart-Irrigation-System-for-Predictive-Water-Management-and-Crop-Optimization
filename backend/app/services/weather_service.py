import os
import requests
import logging
from typing import Dict, Any, List, Optional
from datetime import datetime, timedelta
from app.config import settings

logger = logging.getLogger("krishi.weather")

class WeatherService:
    """
    Agricultural Microclimate & Weather Service.
    Integrates OpenWeatherMap and Tomorrow.io with comprehensive fault tolerance:
    - Automatic caching to prevent rate-limit exhaustion
    - Graceful handling of network timeouts, API errors, 429 rate limits, and missing rain attributes
    - Labeled high-fidelity simulation when API credentials are absent or providers are offline
    """

    def __init__(self):
        self.owm_api_key = settings.OPENWEATHER_API_KEY
        self.tomorrow_api_key = settings.TOMORROW_IO_API_KEY
        self.provider = settings.WEATHER_PROVIDER.lower()
        self.cache_ttl = timedelta(minutes=settings.WEATHER_CACHE_TTL_MINUTES)
        self._cache: Dict[str, Dict[str, Any]] = {}

    def _get_cache_key(self, lat: float, lon: float) -> str:
        return f"{round(lat, 2)}_{round(lon, 2)}"

    def calculate_et0(self, temp_c: float, humidity_pct: float, wind_kmh: float = 8.5) -> float:
        """
        Calculates reference evapotranspiration (ET₀ in mm/day)
        Approximated via the FAO-56 Penman-Monteith equation for tropical/subtropical agro-zones.
        """
        # Slope of saturation vapor pressure curve Delta (kPa/°C)
        delta = 4098.0 * (0.6108 * (2.7183 ** ((17.27 * temp_c) / (temp_c + 237.3)))) / ((temp_c + 237.3) ** 2)
        # Psychrometric constant gamma (kPa/°C) for typical agro-climatic elevations
        gamma = 0.066
        # Wind speed at 2m height (m/s)
        u2 = max(0.5, wind_kmh / 3.6)
        # Saturated vapor pressure (kPa)
        es = 0.6108 * (2.7183 ** ((17.27 * temp_c) / (temp_c + 237.3)))
        # Actual vapor pressure (kPa)
        ea = es * (max(10.0, min(100.0, humidity_pct)) / 100.0)
        # Vapor pressure deficit (kPa)
        vpd = max(0.05, es - ea)
        # Net radiation proxy Rn (MJ/m²/day) for reference grass surface
        rn = 9.0 + (temp_c * 0.08)
        
        # FAO-56 radiation and aerodynamic terms
        num_rad = 0.408 * delta * rn
        num_aero = gamma * (900.0 / (temp_c + 273.0)) * u2 * vpd
        denom = delta + (gamma * (1.0 + 0.34 * u2))
        
        et0 = (num_rad + num_aero) / denom
        return round(max(1.5, min(12.0, et0)), 2)

    def fetch_from_openweathermap(self, lat: float, lon: float, location_name: str) -> Optional[Dict[str, Any]]:
        """
        Fetches live 5-day / 3-hour microclimate forecast from OpenWeatherMap.
        """
        if not self.owm_api_key:
            return None

        url = f"https://api.openweathermap.org/data/2.5/forecast?lat={lat}&lon={lon}&appid={self.owm_api_key}&units=metric"
        try:
            res = requests.get(url, timeout=4.0)
            if res.status_code == 200:
                data = res.json()
                current_item = data["list"][0]

                # Group 3-hour intervals into daily forecast blocks
                daily_forecast: List[Dict[str, Any]] = []
                days_seen = set()

                for item in data["list"]:
                    dt_txt = item["dt_txt"]
                    date_str = dt_txt.split(" ")[0]

                    if date_str not in days_seen and len(daily_forecast) < 5:
                        days_seen.add(date_str)
                        # Safely extract rainfall (OpenWeatherMap omits the 'rain' dictionary if 0 mm)
                        rain_vol = float(item.get("rain", {}).get("3h", 0.0))
                        
                        dt_obj = datetime.strptime(date_str, "%Y-%m-%d")
                        daily_forecast.append({
                            "date": date_str,
                            "day_name": "Today" if date_str == datetime.utcnow().strftime("%Y-%m-%d") else dt_obj.strftime("%a"),
                            "temp_max": round(float(item["main"]["temp_max"]), 1),
                            "temp_min": round(float(item["main"]["temp_min"]), 1),
                            "humidity": int(item["main"]["humidity"]),
                            "rainfall_mm": round(rain_vol * 2.5, 1),  # estimate daily from sample
                            "condition": item["weather"][0]["main"],
                            "description": item["weather"][0]["description"].title(),
                            "icon": item["weather"][0].get("icon", "02d")
                        })

                # Calculate 24-hour upcoming rainfall forecast
                rain_24h = sum(
                    float(item.get("rain", {}).get("3h", 0.0))
                    for item in data["list"][:8]
                )

                curr_temp = round(float(current_item["main"]["temp"]), 1)
                curr_humid = int(current_item["main"]["humidity"])
                wind_kmh = round(float(current_item["wind"]["speed"]) * 3.6, 1)

                return {
                    "is_simulated": False,
                    "data_source": "OPENWEATHERMAP_LIVE",
                    "provider_status": "ONLINE",
                    "location": location_name,
                    "latitude": lat,
                    "longitude": lon,
                    "current": {
                        "temperature_c": curr_temp,
                        "feels_like_c": round(float(current_item["main"]["feels_like"]), 1),
                        "humidity_pct": curr_humid,
                        "wind_speed_kmh": wind_kmh,
                        "rainfall_forecast_24h_mm": round(rain_24h, 1),
                        "solar_radiation_mj": 21.4,
                        "condition": current_item["weather"][0]["main"],
                        "description": current_item["weather"][0]["description"].title(),
                        "et0_evapotranspiration_mm": self.calculate_et0(curr_temp, curr_humid, wind_kmh)
                    },
                    "forecast": daily_forecast,
                    "updated_at": datetime.utcnow().isoformat()
                }
            elif res.status_code == 429:
                logger.warning("OpenWeatherMap quota exceeded (HTTP 429 Rate Limited).")
            elif res.status_code in (401, 403):
                logger.error("OpenWeatherMap authorization failed. Verify OPENWEATHER_API_KEY.")
            else:
                logger.warning(f"OpenWeatherMap returned unexpected status: {res.status_code}")
        except requests.exceptions.Timeout:
            logger.warning("OpenWeatherMap request timed out after 4 seconds.")
        except Exception as e:
            logger.warning(f"Error calling OpenWeatherMap: {e}")

        return None

    def fetch_from_tomorrow_io(self, lat: float, lon: float, location_name: str) -> Optional[Dict[str, Any]]:
        """
        Fetches live forecast from Tomorrow.io API.
        """
        if not self.tomorrow_api_key:
            return None

        url = f"https://api.tomorrow.io/v4/weather/forecast?location={lat},{lon}&apikey={self.tomorrow_api_key}&units=metric"
        try:
            res = requests.get(url, timeout=4.0)
            if res.status_code == 200:
                data = res.json()
                timelines = data.get("timelines", {})
                daily = timelines.get("daily", [])

                daily_forecast = []
                for idx, day in enumerate(daily[:5]):
                    vals = day.get("values", {})
                    date_str = day.get("time", "").split("T")[0]
                    rain_mm = float(vals.get("rainAccumulation", 0.0) or 0.0)

                    daily_forecast.append({
                        "date": date_str,
                        "day_name": "Today" if idx == 0 else datetime.strptime(date_str, "%Y-%m-%d").strftime("%a"),
                        "temp_max": round(float(vals.get("temperatureMax", 30.0)), 1),
                        "temp_min": round(float(vals.get("temperatureMin", 20.0)), 1),
                        "humidity": int(vals.get("humidityAvg", 65)),
                        "rainfall_mm": round(rain_mm, 1),
                        "condition": "Rain" if rain_mm > 2.0 else "Clear",
                        "description": "Scattered precipitation" if rain_mm > 2.0 else "Favorable farming skies",
                        "icon": "10d" if rain_mm > 2.0 else "01d"
                    })

                curr_vals = daily[0].get("values", {}) if daily else {}
                curr_temp = round(float(curr_vals.get("temperatureAvg", 28.5)), 1)
                curr_humid = int(curr_vals.get("humidityAvg", 60))
                wind_kmh = round(float(curr_vals.get("windSpeedAvg", 2.5)) * 3.6, 1)
                rain_24h = round(float(curr_vals.get("rainAccumulation", 0.0) or 0.0), 1)

                hour = datetime.now().hour
                is_night = hour >= 19 or hour < 6
                is_evening = 17 <= hour < 19

                if rain_24h > 2.0:
                    live_cond = "Rain"
                    live_desc = "Tomorrow.io: Precipitation forecast"
                elif is_night:
                    live_cond = "Clear Night"
                    live_desc = "Tomorrow.io: Clear nocturnal skies; minimal evapotranspiration"
                elif is_evening:
                    live_cond = "Clear Evening"
                    live_desc = "Tomorrow.io: Sunset twilight window; declining transpiration"
                else:
                    live_cond = "Sunny"
                    live_desc = "Tomorrow.io: Favorable sunny farming skies"

                return {
                    "is_simulated": False,
                    "data_source": "TOMORROW_IO_LIVE",
                    "provider_status": "ONLINE",
                    "location": location_name,
                    "latitude": lat,
                    "longitude": lon,
                    "current": {
                        "temperature_c": curr_temp,
                        "feels_like_c": curr_temp + (1.2 if not is_night else -0.5),
                        "humidity_pct": curr_humid,
                        "wind_speed_kmh": wind_kmh,
                        "rainfall_forecast_24h_mm": rain_24h,
                        "solar_radiation_mj": 0.0 if is_night else (2.5 if is_evening else 22.1),
                        "condition": live_cond,
                        "description": live_desc,
                        "et0_evapotranspiration_mm": self.calculate_et0(curr_temp, curr_humid, wind_kmh)
                    },
                    "forecast": daily_forecast,
                    "updated_at": datetime.utcnow().isoformat()
                }
            elif res.status_code == 429:
                logger.warning("Tomorrow.io quota exceeded (HTTP 429).")
        except requests.exceptions.Timeout:
            logger.warning("Tomorrow.io request timed out.")
        except Exception as e:
            logger.warning(f"Tomorrow.io error: {e}")

        return None

    def get_labeled_simulated_weather(
        self,
        latitude: float,
        longitude: float,
        location_name: str,
        reason: str = "MISSING_API_KEY"
    ) -> Dict[str, Any]:
        """
        Generates realistic agricultural weather simulation for the Mandya / Karnataka semi-arid zone.
        Strictly labeled so simulated telemetry is never represented as live hardware data.
        """
        today = datetime.utcnow()
        base_temp = 29.5

        forecast = [
            {
                "date": (today + timedelta(days=0)).strftime("%Y-%m-%d"),
                "day_name": "Today",
                "temp_max": 32.4,
                "temp_min": 21.0,
                "humidity": 62,
                "rainfall_mm": 0.0,
                "condition": "Sunny",
                "description": "Clear and warm agricultural window",
                "icon": "01d"
            },
            {
                "date": (today + timedelta(days=1)).strftime("%Y-%m-%d"),
                "day_name": (today + timedelta(days=1)).strftime("%a"),
                "temp_max": 31.8,
                "temp_min": 22.1,
                "humidity": 68,
                "rainfall_mm": 2.5,
                "condition": "Partly Cloudy",
                "description": "Scattered cloud cover with light breeze",
                "icon": "02d"
            },
            {
                "date": (today + timedelta(days=2)).strftime("%Y-%m-%d"),
                "day_name": (today + timedelta(days=2)).strftime("%a"),
                "temp_max": 28.5,
                "temp_min": 20.4,
                "humidity": 84,
                "rainfall_mm": 18.0,
                "condition": "Rain",
                "description": "Monsoon convective shower (Rain Guard Trigger)",
                "icon": "10d"
            },
            {
                "date": (today + timedelta(days=3)).strftime("%Y-%m-%d"),
                "day_name": (today + timedelta(days=3)).strftime("%a"),
                "temp_max": 29.0,
                "temp_min": 21.2,
                "humidity": 78,
                "rainfall_mm": 6.5,
                "condition": "Rain",
                "description": "Moderate post-monsoon showers",
                "icon": "10d"
            },
            {
                "date": (today + timedelta(days=4)).strftime("%Y-%m-%d"),
                "day_name": (today + timedelta(days=4)).strftime("%a"),
                "temp_max": 30.5,
                "temp_min": 21.8,
                "humidity": 65,
                "rainfall_mm": 0.0,
                "condition": "Partly Cloudy",
                "description": "Clearing skies, suitable for fertilization",
                "icon": "02d"
            }
        ]

        # Dynamic time-of-day simulation based on Indian Standard Time (UTC+5:30)


        ist_now = today + timedelta(hours=5, minutes=30)


        hour = ist_now.hour



        if 6 <= hour < 12:


            curr_temp = 27.2


            feels_like = 28.5


            condition = "Clear Morning"


            desc = "Pleasant morning window with optimal solar assimilation"


            solar_rad = 18.2


            icon_code = "01d"


            et0_demand = 4.2


        elif 12 <= hour < 17:


            curr_temp = 31.8


            feels_like = 33.4


            condition = "Sunny"


            desc = "Warm afternoon with elevated evapotranspiration"


            solar_rad = 24.5


            icon_code = "01d"


            et0_demand = 5.6


        elif 17 <= hour < 19:


            curr_temp = 27.5


            feels_like = 28.2


            condition = "Partly Cloudy (Evening)"


            desc = "Pleasant evening twilight; declining solar radiation and cool breeze"


            solar_rad = 2.1


            icon_code = "02d"


            et0_demand = 2.4


        else:


            curr_temp = 23.2


            feels_like = 23.0


            condition = "Clear Night"


            desc = "Cool nocturnal atmospheric window; minimal transpiration stress"


            solar_rad = 0.0


            icon_code = "01n"


            et0_demand = 1.1



        curr_humid = 68 if (hour >= 17 or hour < 8) else 58


        wind_kmh = 10.4



        return {


            "is_simulated": True,


            "data_source": "SIMULATED_HIGH_FIDELITY_DEMO",


            "provider_status": reason,


            "data_notice": (


                "Simulated microclimate data for demonstration. "


                "Provide OPENWEATHER_API_KEY or TOMORROW_IO_API_KEY in server environment for live satellite telemetry."


            ),


            "location": location_name,


            "latitude": latitude,


            "longitude": longitude,


            "current": {


                "temperature_c": curr_temp,


                "feels_like_c": feels_like,


                "humidity_pct": curr_humid,


                "wind_speed_kmh": wind_kmh,


                "rainfall_forecast_24h_mm": 0.0,


                "solar_radiation_mj": solar_rad,


                "condition": condition,


                "description": desc,


                "icon": icon_code,


                "et0_evapotranspiration_mm": et0_demand


            },
            "forecast": forecast,
            "updated_at": today.isoformat()
        }

    def get_current_and_forecast(
        self,
        latitude: float = 12.5218,
        longitude: float = 76.8951,
        location_name: str = "Mandya, Karnataka",
        bypass_cache: bool = False
    ) -> Dict[str, Any]:
        """
        Main entry point for weather retrieval.
        Checks cache -> queries active provider -> falls back gracefully with labeled demo data.
        """
        cache_key = self._get_cache_key(latitude, longitude)
        now = datetime.utcnow()

        # Check Cache
        if not bypass_cache and cache_key in self._cache:
            entry = self._cache[cache_key]
            if now - entry["timestamp"] < self.cache_ttl:
                return entry["data"]

        # Attempt Live Provider
        live_data = None
        failure_reason = "NO_CREDENTIALS_CONFIGURED"

        if self.provider == "tomorrowio" or (self.provider == "auto" and self.tomorrow_api_key):
            live_data = self.fetch_from_tomorrow_io(latitude, longitude, location_name)
            if not live_data:
                failure_reason = "TOMORROW_IO_UNAVAILABLE"

        if not live_data and (self.provider in ("openweathermap", "auto") and self.owm_api_key):
            live_data = self.fetch_from_openweathermap(latitude, longitude, location_name)
            if not live_data:
                failure_reason = "OPENWEATHERMAP_UNAVAILABLE"

        # If live fetch succeeded, cache and return
        if live_data:
            self._cache[cache_key] = {"timestamp": now, "data": live_data}
            return live_data

        # Fallback to labeled simulated data
        simulated_data = self.get_labeled_simulated_weather(latitude, longitude, location_name, reason=failure_reason)
        self._cache[cache_key] = {"timestamp": now, "data": simulated_data}
        return simulated_data

weather_service = WeatherService()
