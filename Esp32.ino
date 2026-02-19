#include <WiFi.h>
#include <HTTPClient.h>
#include <WiFiClientSecure.h>
#include <DHT.h>
#include <ArduinoJson.h>

// 1. WiFi & Server
const char* ssid = "YOUR_WIFI_NAME";
const char* pass = "YOUR_WIFI_PASSWORD";
const char* serverUrl = "https://battery-monitor-w62k.onrender.com/api/upload";

// 2. Pins (ESP32)
#define V1_PIN 34 // Bat 1 Voltage
#define I1_PIN 35 // Bat 1 Current
#define V2_PIN 32 // Bat 2 Voltage
#define I2_PIN 33 // Bat 2 Current
#define RELAY_PIN 26 // Smart Switch Relay

#define DHTPIN 4
#define DHTTYPE DHT11
DHT dht(DHTPIN, DHTTYPE);

// 3. Limits & Variables
#define MIN_VOLTAGE 11.0
#define MAX_VOLTAGE 12.0
#define TEMP_CRIT 45.0

int activeBattery = 1; 
String switchReason = "System Boot - Default Bat 1";

unsigned long lastTime = 0;
unsigned long timerDelay = 5000;

void setup() {
  Serial.begin(115200);
  dht.begin();
  
  pinMode(RELAY_PIN, OUTPUT);
  digitalWrite(RELAY_PIN, LOW); // LOW = Battery 1 Active (NC)

  WiFi.begin(ssid, pass);
  while (WiFi.status() != WL_CONNECTED) {
    delay(500); Serial.print(".");
  }
  Serial.println("\n✅ WiFi Connected!");
}

void loop() {
  if ((millis() - lastTime) > timerDelay) {
    if (WiFi.status() == WL_CONNECTED) processAndSendData();
    lastTime = millis();
  }
}

// Simulated scaling for 12V through a voltage divider
float readVoltage(int pin) {
  int adc = analogRead(pin);
  // Example multiplier for a 12V voltage divider -> ESP32 3.3V
  return (adc * 3.3 / 4095.0) * 5.0; // Adjust the '5.0' based on your actual resistors
}

float readCurrent(int pin) {
  int adc = analogRead(pin);
  float v = (adc * 3.3 / 4095.0);
  return abs((v - 1.65) / 0.185); // ACS712 logic
}

void processAndSendData() {
  // Read Battery 1
  float v1 = readVoltage(V1_PIN);
  float i1 = readCurrent(I1_PIN);
  float t1 = dht.readTemperature(); // Using 1 sensor for ambient/system temp
  float soc1 = ((v1 - MIN_VOLTAGE) / (MAX_VOLTAGE - MIN_VOLTAGE)) * 100.0;
  soc1 = constrain(soc1, 0, 100);

  // Read Battery 2
  float v2 = readVoltage(V2_PIN);
  float i2 = readCurrent(I2_PIN);
  float t2 = t1; // Assuming both batteries share the same thermal environment
  float soc2 = ((v2 - MIN_VOLTAGE) / (MAX_VOLTAGE - MIN_VOLTAGE)) * 100.0;
  soc2 = constrain(soc2, 0, 100);

  // --- SMART SWITCH LOGIC ---
  if (activeBattery == 1) {
    if (v1 < MIN_VOLTAGE || v1 > MAX_VOLTAGE || t1 > TEMP_CRIT) {
      activeBattery = 2;
      digitalWrite(RELAY_PIN, HIGH); // Switch to Bat 2 (NO)
      
      if (v1 < MIN_VOLTAGE) switchReason = "Bat 1 Undervoltage (<11V)";
      else if (v1 > MAX_VOLTAGE) switchReason = "Bat 1 Overvoltage (>12V)";
      else if (t1 > TEMP_CRIT) switchReason = "Bat 1 Thermal Critical";
      
      Serial.println("⚠️ SWITCHOVER INITIATED: " + switchReason);
    }
  }

  // --- SEND JSON ---
  WiFiClientSecure client;
  client.setInsecure();
  HTTPClient http;

  StaticJsonDocument<512> doc;
  
  // Bat 1 Object
  JsonObject bat1 = doc.createNestedObject("bat1");
  bat1["v"] = v1; bat1["i"] = i1; bat1["t"] = t1; bat1["soc"] = soc1;
  
  // Bat 2 Object
  JsonObject bat2 = doc.createNestedObject("bat2");
  bat2["v"] = v2; bat2["i"] = i2; bat2["t"] = t2; bat2["soc"] = soc2;

  doc["active_battery"] = activeBattery;
  doc["switch_reason"] = switchReason;

  String jsonPayload;
  serializeJson(doc, jsonPayload);

  if (http.begin(client, serverUrl)) {
    http.addHeader("Content-Type", "application/json");
    http.POST(jsonPayload);
    http.end();
  }
}