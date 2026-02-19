#include <ESP8266WiFi.h>
#include <ESP8266HTTPClient.h>
#include <WiFiClientSecure.h>
#include <DHT.h>
#include <ArduinoJson.h>

// 1. WiFi Credentials
const char* ssid = "Anwar's A15";      // <--- YOUR WIFI NAME
const char* pass = "password";         // <--- YOUR WIFI PASSWORD

// 2. Server URL (Your Render Backend)
const char* serverUrl = "https://battery-monitor-w62k.onrender.com/api/upload";

// ----------- Pins -----------
#define ANALOG_PIN A0
#define DHTPIN D4
#define DHTTYPE DHT11

// ----------- Objects ----------
DHT dht(DHTPIN, DHTTYPE);

// ----------- Variables (From your code) -----------
float sensitivity = 0.185;
float currentMin = 0.01;
float currentMax = 0.05;

#define MIN_VOLTAGE 1.2
#define MAX_VOLTAGE 3.7

float tempMin = -20.0;
float tempMax = 60.0;

// Timer Variables
unsigned long lastTime = 0;
unsigned long timerDelay = 5000; // Send data every 5 seconds

void setup() {
  Serial.begin(9600);
  dht.begin();

  // WiFi Connection
  WiFi.mode(WIFI_STA);
  WiFi.begin(ssid, pass);
  
  Serial.print("Connecting to WiFi");
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\n✅ WiFi Connected!");
}

void loop() {
  // Run this logic every 5 seconds
  if ((millis() - lastTime) > timerDelay) {
    if (WiFi.status() == WL_CONNECTED) {
      collectAndSendData();
    } else {
      Serial.println("❌ WiFi Disconnected");
    }
    lastTime = millis();
  }
}

void collectAndSendData() {
  // --- 1. CALCULATE CURRENT (Your Original Logic) ---
  // Note: Reads A0
  int sensorValueCurrent = analogRead(ANALOG_PIN);
  float voltageForCurrent = (sensorValueCurrent * 3.3) / 1023.0;
  float current = (voltageForCurrent - 1.65) / sensitivity;
  current = abs(current);
  
  if (current < currentMin) current = currentMin;
  if (current > currentMax) current = currentMax;

  // --- 2. CALCULATE VOLTAGE & SOC (Your Original Logic) ---
  // Note: Reads A0 again (Ensure your hardware supports this switching if applicable)
  // If you only have one sensor on A0, these values might conflict, but I am keeping your logic as requested.
  int sensorValueVoltage = analogRead(ANALOG_PIN); 
  float voltage = (sensorValueVoltage * 3.3) / 1023.0;

  float batteryPercent = ((voltage - MIN_VOLTAGE) / (MAX_VOLTAGE - MIN_VOLTAGE)) * 100.0;
  if (batteryPercent < 0) batteryPercent = 0;
  if (batteryPercent > 100) batteryPercent = 100;

  // --- 3. CALCULATE TEMPERATURE (Your Original Logic) ---
  float temp = dht.readTemperature();
  if (isnan(temp)) temp = 0.0;
  if (temp < tempMin) temp = tempMin;
  if (temp > tempMax) temp = tempMax;

  // --- DEBUG PRINT ---
  Serial.print("V: "); Serial.print(voltage);
  Serial.print(" | I: "); Serial.print(current);
  Serial.print(" | T: "); Serial.print(temp);
  Serial.print(" | SOC: "); Serial.println(batteryPercent);

  // --- 4. SEND TO SERVER ---
  WiFiClientSecure client;
  client.setInsecure(); // Required for HTTPS (Render)
  HTTPClient http;

  // Prepare JSON
  StaticJsonDocument<256> doc;
  doc["voltage"] = voltage;
  doc["current"] = current;
  doc["temperature"] = temp;
  doc["soc"] = batteryPercent;

  String jsonPayload;
  serializeJson(doc, jsonPayload);

  // Send POST Request
  if (http.begin(client, serverUrl)) {
    http.addHeader("Content-Type", "application/json");
    int responseCode = http.POST(jsonPayload);

    if (responseCode > 0) {
      Serial.print("✅ Data Sent! Response: ");
      Serial.println(responseCode);
    } else {
      Serial.print("❌ Error: ");
      Serial.println(http.errorToString(responseCode).c_str());
    }
    http.end();
  } else {
    Serial.println("❌ Unable to connect to server");
  }
}