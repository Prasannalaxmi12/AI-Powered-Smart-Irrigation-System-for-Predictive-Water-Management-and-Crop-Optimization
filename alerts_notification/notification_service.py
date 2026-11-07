"""
Multi-Channel Notification System.
Simulates sending SMS (Twilio), Email (SendGrid), and Web Push notifications.
"""

def send_notifications(farmer_phone: str, supervisor_email: str, alerts: list):
    if not alerts:
        return "No alerts to send."

    notification_logs = []

    for alert in alerts:
        # Channel 1: SMS (Twilio Mock)
        sms_log = f"[SMS to {farmer_phone}]: {alert['message']} Action: {alert['action']}"
        notification_logs.append(sms_log)
        
        # Channel 2: Email (SendGrid Mock) - Only for CRITICAL alerts
        if alert['severity'] == "CRITICAL":
            email_log = f"[Email to {supervisor_email}]: URGENT - {alert['message']}"
            notification_logs.append(email_log)

        # Channel 3: Web Push (Mock) - For all alerts
        push_log = f"[Web Push to App]: {alert['message']}"
        notification_logs.append(push_log)

    return notification_logs