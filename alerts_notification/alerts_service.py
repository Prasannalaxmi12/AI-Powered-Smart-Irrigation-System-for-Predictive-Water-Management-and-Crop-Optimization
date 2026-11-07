"""
Milestone 3: ML Alert Engine.
Monitors field conditions and triggers alerts for Drought, Over-watering, and Sensor Failure.
"""

def check_alert_rules(soil_moisture: float, water_usage_liters: float, hours_offline: float):
    alerts = []
    
    # 1. Drought Risk
    if soil_moisture < 20.0:
        alerts.append({
            "type": "DROUGHT_RISK",
            "severity": "CRITICAL",
            "message": f"Critical drought risk! Soil moisture is at {soil_moisture}%.",
            "action": "Turn on irrigation immediately."
        })
        
    # 2. Over-watering
    if water_usage_liters > 5000.0:
        alerts.append({
            "type": "OVER_WATERING",
            "severity": "WARNING",
            "message": f"Over-watering detected. Usage hit {water_usage_liters} liters today.",
            "action": "Check valves for leaks."
        })
        
    # 3. Sensor Failure
    if hours_offline > 12.0:
        alerts.append({
            "type": "SENSOR_FAILURE",
            "severity": "WARNING",
            "message": f"Device offline. No sensor data for {hours_offline} hours.",
            "action": "Check battery or network connection."
        })
        
    return alerts