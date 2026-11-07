from datetime import datetime
from sqlalchemy import (
    Column, Integer, String, Float, Boolean, DateTime, Date, ForeignKey, Text
)
from sqlalchemy.orm import relationship
from app.database import Base

class Farmer(Base):
    __tablename__ = "farmers"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    phone = Column(String(20), unique=True, index=True, nullable=False)
    email = Column(String(120), nullable=True)
    password_hash = Column(String(255), nullable=False)
    village = Column(String(100), default="Rampur")
    district = Column(String(100), default="Mandya")
    state = Column(String(100), default="Karnataka")
    preferred_language = Column(String(10), default="kn")  # 'en', 'hi', 'kn'
    created_at = Column(DateTime, default=datetime.utcnow)

    fields = relationship("Field", back_populates="farmer", cascade="all, delete-orphan")
    alerts = relationship("Alert", back_populates="farmer", cascade="all, delete-orphan")


class Field(Base):
    __tablename__ = "fields"

    id = Column(Integer, primary_key=True, index=True)
    farmer_id = Column(Integer, ForeignKey("farmers.id"), nullable=False)
    name = Column(String(100), nullable=False)
    area_acres = Column(Float, default=1.5)
    crop_type = Column(String(50), default="Tomato")
    growth_stage = Column(String(50), default="Flowering")  # Initial, Vegetative, Flowering, Maturity
    soil_type = Column(String(50), default="Loamy")          # Sandy, Loamy, Clay
    irrigation_type = Column(String(50), default="Drip")     # Drip, Sprinkler, Furrow
    pump_status = Column(String(20), default="OFF")          # ON, OFF, AUTO
    target_moisture_min = Column(Float, default=24.0)
    target_moisture_max = Column(Float, default=34.0)
    last_irrigated_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    farmer = relationship("Farmer", back_populates="fields")
    sensors = relationship("Sensor", back_populates="field", cascade="all, delete-orphan")
    schedules = relationship("IrrigationSchedule", back_populates="field", cascade="all, delete-orphan")
    readings = relationship("SensorReading", back_populates="field", cascade="all, delete-orphan")
    alerts = relationship("Alert", back_populates="field")


class Sensor(Base):
    __tablename__ = "sensors"

    id = Column(Integer, primary_key=True, index=True)
    field_id = Column(Integer, ForeignKey("fields.id"), nullable=False)
    device_identifier = Column(String(50), unique=True, index=True, nullable=False)
    sensor_type = Column(String(50), default="Soil Moisture & Temp")
    battery_pct = Column(Float, default=94.0)
    status = Column(String(20), default="ONLINE")  # ONLINE, LOW_BATTERY, OFFLINE
    last_heartbeat = Column(DateTime, default=datetime.utcnow)
    created_at = Column(DateTime, default=datetime.utcnow)

    field = relationship("Field", back_populates="sensors")
    readings = relationship("SensorReading", back_populates="sensor", cascade="all, delete-orphan")


class SensorReading(Base):
    __tablename__ = "sensor_readings"

    id = Column(Integer, primary_key=True, index=True)
    sensor_id = Column(Integer, ForeignKey("sensors.id"), nullable=True)
    field_id = Column(Integer, ForeignKey("fields.id"), nullable=False)
    soil_moisture_pct = Column(Float, nullable=False)
    soil_temp_c = Column(Float, default=24.5)
    air_temp_c = Column(Float, default=28.0)
    air_humidity_pct = Column(Float, default=65.0)
    battery_level = Column(Float, default=92.0)
    device_status = Column(String(30), default="ONLINE")  # ONLINE, LOW_BATTERY, OFFLINE, STALE, FAULT
    is_simulated = Column(Boolean, default=True)
    recorded_at = Column(DateTime, default=datetime.utcnow, index=True)

    field = relationship("Field", back_populates="readings")
    sensor = relationship("Sensor", back_populates="readings")


class IrrigationSchedule(Base):
    __tablename__ = "irrigation_schedules"

    id = Column(Integer, primary_key=True, index=True)
    field_id = Column(Integer, ForeignKey("fields.id"), nullable=False)
    scheduled_date = Column(Date, nullable=False)
    start_time = Column(String(20), nullable=False)
    end_time = Column(String(20), nullable=False)
    duration_minutes = Column(Integer, default=45)
    water_volume_liters = Column(Float, default=12000.0)
    status = Column(String(20), default="PENDING")  # PENDING, RUNNING, COMPLETED, SKIPPED
    triggered_by = Column(String(50), default="AI_MODEL")  # AI_MODEL, FARMER_MANUAL, WEATHER_OVERRIDE
    reason = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    field = relationship("Field", back_populates="schedules")


class Alert(Base):
    __tablename__ = "alerts"

    id = Column(Integer, primary_key=True, index=True)
    farmer_id = Column(Integer, ForeignKey("farmers.id"), nullable=False)
    field_id = Column(Integer, ForeignKey("fields.id"), nullable=True)
    title = Column(String(150), nullable=False)
    message = Column(Text, nullable=False)
    severity = Column(String(20), default="WARNING")  # CRITICAL, WARNING, INFO, SUCCESS
    alert_type = Column(String(50), default="DROUGHT_RISK")  # DROUGHT_RISK, LOW_MOISTURE, OVER_WATERING, SENSOR_OFFLINE, RAIN_FORECAST, BATTERY_LOW, SENSOR_FAILURE
    is_read = Column(Boolean, default=False)
    is_resolved = Column(Boolean, default=False)
    resolved_at = Column(DateTime, nullable=True)
    resolved_by = Column(String(50), nullable=True)
    sent_channels = Column(String(50), default="PUSH,SMS")
    delivery_status = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    farmer = relationship("Farmer", back_populates="alerts")
    field = relationship("Field", back_populates="alerts")


class WaterSavingsRecord(Base):
    __tablename__ = "water_savings_records"

    id = Column(Integer, primary_key=True, index=True)
    farmer_id = Column(Integer, nullable=False)
    field_id = Column(Integer, nullable=False)
    period_date = Column(Date, nullable=False)
    water_used_liters = Column(Float, default=8000.0)
    baseline_liters = Column(Float, default=12500.0)
    water_saved_liters = Column(Float, default=4500.0)
    electricity_saved_kwh = Column(Float, default=3.2)
    cost_saved_inr = Column(Float, default=180.0)
    created_at = Column(DateTime, default=datetime.utcnow)
