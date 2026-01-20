#include <WiFi.h>
#include <HTTPClient.h>
#include <WebServer.h>
#include <SensorManager.h>

const char* ssid = "BasestationAP";
const char* password = "12345678";
const char* frontendHost = "192.168.1.100";

bool OFFLINE = true;

WebServer server(80);
SensorManager sensorManager(30000);

void handleSensorEndpoint() {
    String jsonData = server.arg("plain");
    Serial.println("Received: " + jsonData);

    sensorManager.handleSensorData(jsonData);
    sensorManager.printSensors();

    if (!OFFLINE) {
        HTTPClient http;
        String url = "http://" + String(frontendHost) + ":3000/api/roomTemperature";
        http.begin(url);
        http.addHeader("Content-Type", "application/json");
        int responseCode = http.POST(jsonData);
        Serial.print("Forward Response: "); Serial.println(responseCode);
        http.end();
    }

    server.send(200, "text/plain", "OK");
}

void setup() {
    Serial.begin(115200);

    delay(3000);

    WiFi.softAP(ssid, password);
    Serial.println("Basestation AP started");
    Serial.print("AP IP: "); Serial.println(WiFi.softAPIP());

    server.on("/sensorData", HTTP_POST, handleSensorEndpoint);
    server.begin();
}

void loop() {
    server.handleClient();
}

