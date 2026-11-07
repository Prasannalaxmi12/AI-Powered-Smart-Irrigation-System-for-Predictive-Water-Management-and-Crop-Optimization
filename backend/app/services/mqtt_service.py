import json
import logging
from datetime import datetime
from typing import Dict, Any, Optional
from sqlalchemy.orm import Session

from app.config import settings
from app.models import Sensor, SensorReading, Field
from app.schemas import SensorReadingCreate
from app.services.sensor_validator import SensorValidator
from app.services.alert_service import alert_engine

logger = logging.getLogger("krishi.mqtt")

class MQTTService:
    """
    Optional MQTT Service for Industrial & LoRaWAN / ESP32 Agricultural IoT Gateways.
    Supports MQTT PubSub for telemetry ingestion and remote pump actuation.
    """

    def __init__(self):
        self.enabled = settings.MQTT_ENABLED
        self.broker = settings.MQTT_BROKER_HOST
        self.port = settings.MQTT_BROKER_PORT
        self.prefix = settings.MQTT_TOPIC_PREFIX
        self.client = None
        self.is_connected = False

    def process_telemetry_packet(
        self,
        topic: str,
        payload_data: Any,
        db: Session
    ) -> Dict[str, Any]:
        """
        Core ingestion pipeline shared by live MQTT subscriber and REST test harness.
        Topic formats:
          - krishi/sensors/{device_id}/telemetry
          - krishi/fields/{field_id}/telemetry
        """
        try:
            if isinstance(payload_data, (bytes, bytearray)):
                payload_str = payload_data.decode("utf-8")
                data = json.loads(payload_str)
            elif isinstance(payload_data, str):
                data = json.loads(payload_data)
            elif isinstance(payload_data, dict):
                data = payload_data
            else:
                return {
                    "success": False,
                    "error": "Payload must be valid JSON string, bytes, or dictionary."
                }
        except Exception as e:
            logger.error(f"Failed to decode MQTT packet from topic {topic}: {e}")
            return {
                "success": False,
                "error": f"Invalid JSON payload: {str(e)}"
            }

        # Extract field_id from payload or topic path
        field_id = data.get("field_id")
        sensor_identifier = data.get("sensor_identifier") or data.get("device_id")

        if not field_id and "fields/" in topic:
            try:
                parts = topic.split("/")
                field_idx = parts.index("fields") + 1
                field_id = int(parts[field_idx])
            except (ValueError, IndexError):
                pass

        if not sensor_identifier and "sensors/" in topic:
            try:
                parts = topic.split("/")
                sensor_idx = parts.index("sensors") + 1
                sensor_identifier = parts[sensor_idx]
            except (ValueError, IndexError):
                pass

        if not field_id:
            # Try to resolve field_id via sensor_identifier
            if sensor_identifier:
                sensor_record = db.query(Sensor).filter(Sensor.device_identifier == sensor_identifier).first()
                if sensor_record:
                    field_id = sensor_record.field_id

        if not field_id:
            return {
                "success": False,
                "error": "Could not determine field_id from MQTT topic or payload."
            }

        field = db.query(Field).filter(Field.id == field_id).first()
        if not field:
            return {
                "success": False,
                "error": f"Target field with ID {field_id} does not exist in database."
            }

        # Resolve or auto-register sensor entity
        sensor = None
        if sensor_identifier:
            sensor = db.query(Sensor).filter(Sensor.device_identifier == sensor_identifier).first()
            if not sensor:
                sensor = Sensor(
                    field_id=field.id,
                    device_identifier=sensor_identifier,
                    sensor_type=data.get("sensor_type", "MQTT Agricultural IoT Node"),
                    battery_pct=float(data.get("battery_level", 95.0)),
                    status="ONLINE",
                    last_heartbeat=datetime.utcnow()
                )
                db.add(sensor)
                db.commit()
                db.refresh(sensor)
            else:
                sensor.battery_pct = float(data.get("battery_level", sensor.battery_pct))
                sensor.last_heartbeat = datetime.utcnow()
                sensor.status = data.get("device_status", "ONLINE")
                db.commit()

        # Parse timestamp
        recorded_at = datetime.utcnow()
        if data.get("timestamp"):
            try:
                recorded_at = datetime.fromisoformat(data["timestamp"].replace("Z", "+00:00"))
                # Strip tzinfo for SQLite consistency
                if recorded_at.tzinfo:
                    recorded_at = recorded_at.replace(tzinfo=None)
            except Exception:
                pass

        # Build create schema for validation
        create_schema = SensorReadingCreate(
            field_id=field.id,
            sensor_identifier=sensor_identifier,
            soil_moisture_pct=data.get("soil_moisture_pct") or data.get("moisture"),
            soil_temp_c=data.get("soil_temp_c") or data.get("soil_temp", 24.5),
            air_temp_c=data.get("air_temp_c") or data.get("temp", 28.0),
            air_humidity_pct=data.get("air_humidity_pct") or data.get("humidity", 60.0),
            battery_level=data.get("battery_level") or data.get("battery", 95.0),
            device_status=data.get("device_status", "ONLINE"),
            is_simulated=data.get("is_simulated", False),
            recorded_at=recorded_at
        )

        # Execute Sensor Validation
        validation = SensorValidator.validate_reading(create_schema, db, sensor)

        if not validation.is_valid:
            return {
                "success": False,
                "action": "REJECTED",
                "validation": validation.to_dict()
            }

        # Persist valid reading to database
        cleaned = validation.cleaned_data
        reading = SensorReading(
            sensor_id=sensor.id if sensor else (field.sensors[0].id if field.sensors else None),
            field_id=field.id,
            soil_moisture_pct=cleaned["soil_moisture_pct"],
            soil_temp_c=cleaned["soil_temp_c"],
            air_temp_c=cleaned["air_temp_c"],
            air_humidity_pct=cleaned["air_humidity_pct"],
            battery_level=cleaned["battery_level"],
            device_status=cleaned["device_status"],
            is_simulated=create_schema.is_simulated,
            recorded_at=cleaned["recorded_at"]
        )
        db.add(reading)
        db.commit()
        db.refresh(reading)

        # Evaluate automatic alert rules
        alert_engine.evaluate_field_telemetry(db, field, cleaned["soil_moisture_pct"])

        return {
            "success": True,
            "action": "STORED",
            "reading_id": reading.id,
            "field_id": field.id,
            "sensor_identifier": sensor.device_identifier if sensor else None,
            "soil_moisture_pct": reading.soil_moisture_pct,
            "device_status": reading.device_status,
            "is_simulated": reading.is_simulated,
            "timestamp": reading.recorded_at.isoformat(),
            "validation": validation.to_dict()
        }

    def start_background_listener(self):
        """
        Attempts to connect to live MQTT broker if paho-mqtt is available and MQTT_ENABLED=True.
        """
        if not self.enabled:
            logger.info("MQTT Integration is currently in STANDBY mode (MQTT_ENABLED=False).")
            return

        try:
            import paho.mqtt.client as mqtt
            client = mqtt.Client()

            if settings.MQTT_USERNAME:
                client.username_pw_set(settings.MQTT_USERNAME, settings.MQTT_PASSWORD)

            def on_connect(c, userdata, flags, rc):
                if rc == 0:
                    self.is_connected = True
                    logger.info(f"Connected to MQTT Broker at {self.broker}:{self.port}")
                    c.subscribe(f"{self.prefix}/#")
                else:
                    logger.warning(f"MQTT Broker connection failed with code {rc}")

            def on_message(c, userdata, msg):
                from app.database import SessionLocal
                db = SessionLocal()
                try:
                    self.process_telemetry_packet(msg.topic, msg.payload, db)
                finally:
                    db.close()

            client.on_connect = on_connect
            client.on_message = on_message
            client.connect_async(self.broker, self.port, 60)
            client.loop_start()
            self.client = client
        except ImportError:
            logger.info("paho-mqtt package not installed. MQTT REST packet handler is active.")
        except Exception as e:
            logger.warning(f"Could not connect to MQTT broker: {e}")

mqtt_service = MQTTService()
