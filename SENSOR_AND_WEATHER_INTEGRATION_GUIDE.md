# Hardware Sensor & Weather Integration Guide
## AI-Powered Smart Irrigation System for Predictive Water Management & Crop Optimization

---

## 1. Architectural Overview & Strict Provenance Guarantee

The **Krishi Jal Smart Irrigation Platform** integrates real-world IoT soil telemetry and satellite microclimate forecasting to power machine-learning irrigation decisions.

### Strict Data Provenance Policy
To prevent simulated data from being represented as real hardware telemetry:
1. **Live Hardware Verification**: Any data packet transmitted by a physical ESP32/microcontroller or received from a verified MQTT broker carries `is_simulated: false`.
2. **Deterministic Labeling**: Whenever physical devices are offline or API credentials are not supplied, the platform activates a realistic agricultural simulation engine. Every simulated payload carries `is_simulated: true`, `data_source: "SIMULATED_HIGH_FIDELITY_DEMO"`, and a visible badge in both the API and user interface.
3. **Auditability**: Every sensor reading stores its origin timestamp, battery voltage/percentage, and device operating status (`ONLINE`, `LOW_BATTERY`, `STALE`, or `ERROR`).

```
  +-------------------------------------------------------------+
  |                   FIELD SENSING HARDWARE                    |
  |  [Capacitive Moisture v2.0]  [RS485 Modbus NPK/Moisture]    |
  +-------------------------------------------------------------+
                |                                  |
         (Analog / I2C)                     (Modbus RS485)
                v                                  v
  +-------------------------------------------------------------+
  |              ESP32 / LoRaWAN FIELD GATEWAY NODE             |
  +-------------------------------------------------------------+
            /                              \
     (WiFi / 4G Cellular)            (MQTT over TCP/TLS)
           /                                \
          v                                  v
+-----------------------+          +-----------------------+
| REST Ingestion API    |          | Optional MQTT Broker  |
| POST /api/sensors/    |          | (Mosquitto / HiveMQ)  |
|       ingest          |          | port 1883 / 8883      |
+-----------------------+          +-----------------------+
            \                              /
             v                            v
  +-------------------------------------------------------------+
  |                 FASTAPI INGESTION ENGINE                    |
  | - SensorValidator: bounds [-20, 65C], [0, 100% moisture]    |
  | - Duplicate packet rejection (10-second deduplication)      |
  | - Staleness detection (>24h stale check, idle alert)        |
  | - Reading gap interval detection                            |
  +-------------------------------------------------------------+
                |                                  ^
                v                                  |
  +-----------------------+          +--------------------------+
  |  PostgreSQL / SQLite  |          | Weather Service Provider |
  |  Database Storage     |          | (OpenWeatherMap /        |
  +-----------------------+          |  Tomorrow.io / FAO-56)   |
                |                    +--------------------------+
                +-------------------+--------------+
                                    |
                                    v
                     +------------------------------+
                     | Random Forest ML Engine      |
                     | - Crop growth stage & soil   |
                     | - Validated soil moisture %  |
                     | - Rainfall forecast guard    |
                     | - 7-day irrigation history   |
                     +------------------------------+
```

---

## 2. Soil Moisture Sensor Hardware & Field Setup

### 2.1 Recommended Sensor Hardware

| Sensor Model | Interface | Operating Voltage | Accuracy | Soil Longevity |
| :--- | :--- | :--- | :--- | :--- |
| **Capacitive Soil Moisture v1.2 / v2.0** | Analog (0 - 3.3V) | 3.3V - 5.0V | ±3% VWC | High (Corrosion resistant) |
| **RS485 Modbus Soil Sensor** | Digital RS-485 (UART) | 5.0V - 12.0V | ±1.5% VWC | Ultra-High (Industrial grade) |
| **Decagon / Meter TEROS 10** | Analog Voltage | 3.0V - 15.0V | ±1.0% VWC | Commercial Agronomic Standard |
| **Tensio-mark / Watermark 200SS** | AC Resistance Bridge | 2.5V - 5.0V | ±5 kPa | Excellent matric suction curve |

### 2.2 ESP32 Microcontroller Pin Wiring

```
ESP32 NodeMCU Pin        Capacitive Moisture Sensor v2.0
------------------        -------------------------------
3V3 (Pin 1)     ------->  VCC (Red)
GND (Pin 2)     ------->  GND (Black)
GPIO 34 (ADC1)  ------->  AOUT (Yellow)
```

> [!IMPORTANT]
> Always connect analog soil sensors to **ADC1** pins (GPIO 32, 33, 34, 35, 36, 39) on the ESP32. **ADC2** pins cannot be read while the WiFi radio is transmitting.

---

## 3. Microcontroller Firmware Examples

### 3.1 ESP32 REST HTTP Telemetry Client (Arduino C++)

```cpp
#include <WiFi.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>

const char* ssid = "YOUR_FARM_WIFI";
const char* password = "YOUR_WIFI_PASSWORD";
const char* serverUrl = "http://YOUR_SERVER_IP:8000/api/sensors/ingest";

const int SENSOR_PIN = 34;
const int AIR_VALUE = 3200;    // Calibration in dry air
const int WATER_VALUE = 1350;  // Calibration in water cup

void setup() {
  Serial.begin(115200);
  pinMode(SENSOR_PIN, INPUT);
  
  WiFi.begin(ssid, password);
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\n[WiFi] Connected to Farm AP");
}

void loop() {
  if (WiFi.status() == WL_CONNECTED) {
    // 1. Read Analog Sensor and Calculate Moisture %
    int rawVal = analogRead(SENSOR_PIN);
    float moisturePct = map(rawVal, AIR_VALUE, WATER_VALUE, 0, 100);
    moisturePct = constrain(moisturePct, 0.0, 100.0);

    // 2. Build JSON Payload
    StaticJsonDocument<256> doc;
    doc["sensor_identifier"] = "ESP32-NODE-MANDYA-01";
    doc["field_id"] = 1;
    doc["soil_moisture_pct"] = moisturePct;
    doc["air_temp_c"] = 28.4;
    doc["air_humidity_pct"] = 62.0;
    doc["battery_level"] = 96.0;
    doc["device_status"] = "ONLINE";

    String jsonPayload;
    serializeJson(doc, jsonPayload);

    // 3. Dispatch HTTP POST
    HTTPClient http;
    http.begin(serverUrl);
    http.addHeader("Content-Type", "application/json");
    
    int httpResponseCode = http.POST(jsonPayload);
    if (httpResponseCode == 201) {
      Serial.printf("[REST] Ingested moisture: %.1f%%\n", moisturePct);
    } else {
      Serial.printf("[REST] Failed with code: %d\n", httpResponseCode);
    }
    http.end();
  }

  // Deep sleep or delay 15 minutes to preserve battery
  delay(15 * 60 * 1000);
}
```

---

### 3.2 ESP32 MQTT Telemetry Client (Arduino C++)

```cpp
#include <WiFi.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>

const char* mqttServer = "192.168.1.100";
const int mqttPort = 1883;
const char* mqttTopic = "krishi/sensors/ESP32-NODE-MANDYA-01/telemetry";

WiFiClient espClient;
PubSubClient mqttClient(espClient);

void setupMqtt() {
  mqttClient.setServer(mqttServer, mqttPort);
}

void publishTelemetry(float moisturePct, float batteryLevel) {
  if (!mqttClient.connected()) {
    while (!mqttClient.connected()) {
      if (mqttClient.connect("ESP32_Mandya_Sensor")) {
        Serial.println("[MQTT] Connected to Broker");
      } else {
        delay(2000);
      }
    }
  }

  StaticJsonDocument<256> doc;
  doc["sensor_identifier"] = "ESP32-NODE-MANDYA-01";
  doc["field_id"] = 1;
  doc["soil_moisture_pct"] = moisturePct;
  doc["battery_level"] = batteryLevel;
  doc["device_status"] = "ONLINE";

  char buffer[256];
  serializeJson(doc, buffer);
  mqttClient.publish(mqttTopic, buffer);
  Serial.printf("[MQTT] Published: %s\n", buffer);
}
```

---

## 4. Optional MQTT Broker Integration

The backend includes an automatic MQTT subscriber service (`app/services/mqtt_service.py`).

### 4.1 Broker Configuration
Run Eclipse Mosquitto on your edge server or Raspberry Pi:
```bash
# Ubuntu / Debian
sudo apt-get install mosquitto mosquitto-clients
sudo systemctl enable --now mosquitto

# Docker container
docker run -d --name mosquitto -p 1883:1883 -p 9001:9001 eclipse-mosquitto
```

Configure backend environment variables in `backend/.env`:
```env
MQTT_ENABLED=true
MQTT_BROKER_HOST=localhost
MQTT_BROKER_PORT=1883
MQTT_TOPIC=krishi/#
```

### 4.2 Topic Structures Supported
1. `krishi/sensors/{sensor_identifier}/telemetry`
2. `krishi/fields/{field_id}/telemetry`

When a packet is received, the MQTT ingestion pipeline:
1. Decodes and parses JSON payload.
2. Runs agronomic validation (`SensorValidator`).
3. Auto-registers new field hardware nodes or updates existing heartbeats.
4. Evaluates real-time threshold alerts (`alert_engine`).
5. Commits reading with `is_simulated: false`.

---

## 5. Weather API Integration & Evapotranspiration

The weather service (`app/services/weather_service.py`) connects to real satellite microclimate forecasts.

### 5.1 Supported Providers
1. **OpenWeatherMap** (5-Day / 3-Hour microclimate forecast with 24-hour upcoming rainfall aggregation).
2. **Tomorrow.io** (Hourly / Daily agro-climatic timelines).

### 5.2 Server Environment Configuration
Add credentials in `backend/.env`:
```env
WEATHER_PROVIDER=auto
OPENWEATHER_API_KEY=your_actual_openweathermap_key_here
TOMORROW_IO_API_KEY=your_actual_tomorrow_io_key_here
WEATHER_CACHE_TTL_MINUTES=15
```

### 5.3 Evapotranspiration ($ET_0$) Calculation
The system calculates daily reference evapotranspiration using the standard **FAO-56 Penman-Monteith equation**:

$$ET_0 = \frac{0.408 \Delta (R_n - G) + \gamma \frac{900}{T + 273} u_2 (e_s - e_a)}{\Delta + \gamma (1 + 0.34 u_2)}$$

Where:
- $\Delta$: Slope of saturation vapor pressure curve ($kPa/^\circ C$)
- $R_n$: Net radiation at the crop surface ($MJ/m^2/day$)
- $G$: Soil heat flux density ($\approx 0$ for daily calculations)
- $\gamma$: Psychrometric constant ($0.066\ kPa/^\circ C$)
- $T$: Mean daily air temperature ($^\circ C$)
- $u_2$: Wind speed at 2 m height ($m/s$)
- $e_s - e_a$: Vapor pressure deficit ($kPa$)

---

## 6. Sensor REST API Reference

### 6.1 Ingest Single Reading
`POST /api/sensors/ingest`

**Request Body**:
```json
{
  "sensor_identifier": "ESP32-NODE-MANDYA-01",
  "field_id": 1,
  "soil_moisture_pct": 28.5,
  "soil_temp_c": 24.2,
  "air_temp_c": 30.1,
  "air_humidity_pct": 58.0,
  "battery_level": 94.0,
  "device_status": "ONLINE"
}
```

**Response (201 Created)**:
```json
{
  "id": 42,
  "field_id": 1,
  "sensor_id": 1,
  "soil_moisture_pct": 28.5,
  "soil_temp_c": 24.2,
  "air_temp_c": 30.1,
  "air_humidity_pct": 58.0,
  "battery_level": 94.0,
  "device_status": "ONLINE",
  "is_simulated": false,
  "recorded_at": "2026-10-27T18:00:00Z"
}
```

### 6.2 Ingest Batch Telemetry
`POST /api/sensors/batch`

Accepts array of reading objects for store-and-forward edge gateways recovering from cellular connectivity dropouts.

### 6.3 Field Sensor Diagnostics & Staleness Check
`GET /api/sensors/status/{field_id}`

**Response**:
```json
{
  "field_id": 1,
  "field_name": "North Parcel - Tomato",
  "sensors_count": 1,
  "sensors": [
    {
      "sensor_id": 1,
      "identifier": "ESP32-NODE-MANDYA-01",
      "status": "ONLINE",
      "battery_pct": 94.0,
      "last_heartbeat": "2026-10-27T18:00:00Z",
      "elapsed_since_heartbeat_minutes": 2.4,
      "is_stale": false,
      "is_battery_critical": false
    }
  ],
  "last_reading_relative": "2 mins ago",
  "is_hardware_connected": true,
  "gap_analysis": {
    "gaps_detected": 0,
    "total_dropout_hours": 0.0,
    "telemetry_reliability_score_pct": 100.0
  }
}
```

---

## 7. Automated Test Verification

Run all test suites from the project root:

```bash
# 1. Sensor Ingestion & Weather Integration Unit & Functional Tests (15 tests)
python -u backend/tests/test_sensors_weather.py

# 2. Complete Backend Regression Suite (9 tests)
python -u backend/tests/test_endpoints.py

# 3. Multilingual Indic Language Suite (17 tests)
npm test --prefix frontend

# 4. Next.js Production Build
npm run build --prefix frontend
```
