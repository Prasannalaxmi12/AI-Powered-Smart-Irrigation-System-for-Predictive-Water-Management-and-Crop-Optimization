from datetime import datetime, date
from typing import Optional, List, Dict, Any
from pydantic import BaseModel, Field as PydanticField

# Farmer Schemas
class FarmerBase(BaseModel):
    name: Optional[str] = None
    full_name: Optional[str] = None
    phone: Optional[str] = None
    phone_number: Optional[str] = None
    email: Optional[str] = None
    village: Optional[str] = "Rampur"
    district: Optional[str] = "Mandya"
    state: Optional[str] = "Karnataka"
    preferred_language: Optional[str] = "kn"

class FarmerCreate(FarmerBase):
    password: Optional[str] = "krishi123"

class FarmerLogin(BaseModel):
    phone: Optional[str] = None
    phone_number: Optional[str] = None
    password: str

class FarmerResponse(FarmerBase):
    id: int
    created_at: Optional[datetime] = None
    class Config:
        from_attributes = True

# Field Schemas
class FieldBase(BaseModel):
    name: str
    area_acres: float = 1.5
    crop_type: str = "Tomato"
    growth_stage: str = "Flowering"
    soil_type: str = "Loamy"
    irrigation_type: str = "Drip"
    target_moisture_min: float = 24.0
    target_moisture_max: float = 34.0

class FieldCreate(FieldBase):
    pass

class FieldUpdate(BaseModel):
    name: Optional[str] = None
    crop_type: Optional[str] = None
    growth_stage: Optional[str] = None
    soil_type: Optional[str] = None
    irrigation_type: Optional[str] = None
    pump_status: Optional[str] = None
    target_moisture_min: Optional[float] = None
    target_moisture_max: Optional[float] = None

class SensorResponse(BaseModel):
    id: int
    field_id: int
    device_identifier: str
    sensor_type: str
    battery_pct: float
    status: str
    last_heartbeat: datetime
    class Config:
        from_attributes = True

class FieldResponse(FieldBase):
    id: int
    farmer_id: int
    pump_status: str
    last_irrigated_at: Optional[datetime] = None
    created_at: datetime
    sensors: List[SensorResponse] = []
    latest_moisture: Optional[float] = None
    moisture_status: Optional[str] = None  # CRITICAL_DRY, MODERATE, OPTIMAL, OVER_WATERED
    last_sensor_update: Optional[datetime] = None
    last_sensor_update_relative: Optional[str] = None
    sensor_device_status: Optional[str] = "ONLINE"
    is_sensor_simulated: Optional[bool] = False
    class Config:
        from_attributes = True

# Sensor Reading Schemas
class SensorReadingCreate(BaseModel):
    sensor_identifier: Optional[str] = None
    sensor_id: Optional[int] = None
    field_id: int
    soil_moisture_pct: float
    recorded_at: Optional[datetime] = None
    device_status: Optional[str] = "ONLINE"
    soil_temp_c: Optional[float] = 24.5
    air_temp_c: Optional[float] = 28.0
    air_humidity_pct: Optional[float] = 60.0
    battery_level: Optional[float] = 95.0
    is_simulated: Optional[bool] = False

class SensorReadingResponse(BaseModel):
    id: int
    sensor_id: Optional[int] = None
    field_id: int
    soil_moisture_pct: float
    soil_temp_c: float
    air_temp_c: float
    air_humidity_pct: float
    battery_level: float
    device_status: Optional[str] = "ONLINE"
    is_simulated: bool
    recorded_at: datetime
    class Config:
        from_attributes = True

# Schedule Schemas
class ScheduleCreate(BaseModel):
    field_id: int
    scheduled_date: date
    start_time: str
    end_time: str
    duration_minutes: int
    water_volume_liters: float
    triggered_by: Optional[str] = "AI_MODEL"
    reason: Optional[str] = None

class ScheduleResponse(BaseModel):
    id: int
    field_id: int
    field_name: Optional[str] = None
    crop_type: Optional[str] = None
    scheduled_date: date
    start_time: str
    end_time: str
    duration_minutes: int
    water_volume_liters: float
    status: str
    triggered_by: str
    reason: Optional[str]
    created_at: datetime
    class Config:
        from_attributes = True

# ML Prediction Schemas
class MLPredictionRequest(BaseModel):
    field_id: Optional[int] = None
    soil_moisture: Optional[float] = None
    soil_temp: Optional[float] = 25.0
    air_temp: Optional[float] = 30.0
    air_humidity: Optional[float] = 55.0
    rainfall_forecast: Optional[float] = 0.0
    crop_type: Optional[str] = "Tomato"
    growth_stage: Optional[str] = "Flowering"
    soil_type: Optional[str] = "Loamy"
    field_area_acres: Optional[float] = 1.5

class MLPredictionResponse(BaseModel):
    field_id: Optional[int]
    needs_irrigation: bool
    confidence_pct: float
    recommended_volume_l_sqm: float
    total_field_volume_liters: float
    duration_minutes: int
    urgency: str
    recommended_time_slot: str
    slot_rationale: str
    explanation: str
    water_saved_liters_est: int
    water_savings_pct: float
    feature_importances: Optional[Dict[str, float]] = None
    data_provenance: Optional[Dict[str, Any]] = None
    historical_irrigation_summary: Optional[Dict[str, Any]] = None

# Alert Schemas
class AlertResponse(BaseModel):
    id: int
    farmer_id: int
    field_id: Optional[int]
    field_name: Optional[str] = None
    title: str
    message: str
    severity: str
    alert_type: str
    is_read: bool
    is_resolved: Optional[bool] = False
    resolved_at: Optional[datetime] = None
    resolved_by: Optional[str] = None
    sent_channels: str
    delivery_status: Optional[str] = None
    created_at: datetime
    class Config:
        from_attributes = True

class AlertResolveRequest(BaseModel):
    resolved_by: Optional[str] = "Farmer"
    notes: Optional[str] = None

class ThresholdConfigUpdate(BaseModel):
    target_moisture_min: float
    target_moisture_max: float
    alert_sensitivity: Optional[str] = "NORMAL" # NORMAL, SENSITIVE, RELAXED

class PushSubscriptionPayload(BaseModel):
    endpoint: str
    keys: Optional[Dict[str, str]] = None
    farmer_id: Optional[int] = 1


# Voice Assistant Schemas
class VoiceQueryRequest(BaseModel):
    query_text: Optional[str] = None
    audio_base64: Optional[str] = None
    language: Optional[str] = "kn"  # 'en', 'hi', 'kn'
    field_id: Optional[int] = None

class VoiceQueryResponse(BaseModel):
    query_recognized: str
    response_text: str
    response_audio_base64: Optional[str] = None
    intent_detected: str
    language: str
    action_data: Optional[Dict[str, Any]] = None
    is_simulated: Optional[bool] = False
    provider: Optional[str] = "sarvam_ai"
    grounded_data: Optional[Dict[str, Any]] = None
