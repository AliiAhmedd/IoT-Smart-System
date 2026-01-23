#include <Arduino.h>
#include <WiFi.h>
#include <HTTPClient.h>
#include <ReadingsManager.h>
#include <WebServer.h>

ReadingsManager readingsManager;


String SSID = "BasestationAP";
String PASSWORD = "12345678";
const char* basestationIP = "192.168.42.1"; // Basestation IP
String SENSOR_ID;


bool internalTesting = false;
int sendDelay = 5000;

void handleTemperature();
void sendToBaseStation(float temperature, float humidity, float pressure);

String mode = "readRoom";
String location = "room";



void setup() {
    readingsManager.setup();
    Serial.begin(115200);
    WiFi.mode(WIFI_STA);
    WiFi.begin(SSID.c_str(), PASSWORD.c_str());
    SENSOR_ID = WiFi.macAddress();
    Serial.println(SENSOR_ID);


    if (!internalTesting) {

        Serial.print("Connecting to basestation: ");
        int attempts = 0;
        while (WiFi.status() != WL_CONNECTED && attempts < 20) { // 10s timeout
            delay(500);
            Serial.print(".");
            attempts++;
        }

        if (WiFi.status() == WL_CONNECTED) {
            Serial.println("\nConnected!");
            Serial.print("IP: ");
            Serial.println(WiFi.localIP());
        } else {
            Serial.println("\nFailed to connect to basestation!");
        }
    }
}

void loop(){
    readingsManager.read();

    Serial.println(readingsManager.temperature);
    Serial.println(readingsManager.humidity);
    Serial.println(readingsManager.pressure);

    
    sendToBaseStation(readingsManager.temperature, readingsManager.humidity, readingsManager.pressure);

    delay(sendDelay);
}

void sendToBaseStation(float temperature, float humidity, float pressure) {
    if (WiFi.status() == WL_CONNECTED) {
        HTTPClient http;
        
        String url = "http://" + String(basestationIP) + "/sensorData";
        http.begin(url);

        http.addHeader("Content-Type", "application/json"); // set JSON content type

        // create JSON payload
        String json = "{";
        json += "\"id\":\"" + SENSOR_ID + "\",";
        json += "\"temperature\":" + String(temperature, 2) + ",";
        json += "\"humidity\":" + String(humidity, 2) + ",";
        json += "\"pressure\":" + String(pressure, 2) + ",";
        json += "\"mode\":\"" + mode + "\",";
        json += "\"location\":\"" + location + "\"";
        json += "}";


        // send POST request
        int httpResponseCode = http.POST(json);

        if (httpResponseCode > 0) {
            Serial.print("POST Response code: ");
            Serial.println(httpResponseCode);
        } else {
            Serial.print("Error on sending POST: ");
            Serial.println(http.errorToString(httpResponseCode));
        }

        Serial.println("sent data");
        http.end(); // free resources
    }
}

