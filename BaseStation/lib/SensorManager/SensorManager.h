#ifndef SENSORMANAGER_H
#define SENSORMANAGER_H

#include <Arduino.h>
#include <map>
#include <ArduinoJson.h>

struct SensorInfo {
    float temperature;
    float humidity;
    float pressure;
    String mode;        // e.g., "normal", "calibration"
    String location;
    unsigned long lastUpdate;
};

class SensorManager {
private:
    std::map<String, SensorInfo> sensors;
    unsigned long timeoutMs;

public:
    // Constructor: specify timeout in milliseconds (default 30 seconds)
    SensorManager(unsigned long timeout = 30000) {
        timeoutMs = timeout;
    }

    // Handle incoming JSON data from a sensor
    void handleSensorData(const String& jsonData) {
        DynamicJsonDocument doc(512);  // 512 bytes, adjust if needed
        DeserializationError error = deserializeJson(doc, jsonData);
        if (error) {
            Serial.print("Failed to parse JSON: ");
            Serial.println(error.c_str());
            return;
        }

        String sensorID = doc["id"]; // Unique ID per sensor
        SensorInfo info;
        info.temperature = doc["temperature"];
        info.humidity = doc["humidity"];
        info.pressure = doc["pressure"];
        info.mode = doc["mode"] | "normal";        // default if not provided
        info.location = doc["location"] | "unknown";
        info.lastUpdate = millis();

        sensors[sensorID] = info;

        Serial.print("Updated sensor ");
        Serial.println(sensorID);
    }

    // Remove sensors that haven't updated within the timeout
    void cleanupSensors() {
        unsigned long now = millis();
        for (auto it = sensors.begin(); it != sensors.end(); ) {
            if (now - it->second.lastUpdate > timeoutMs) {
                Serial.print("Sensor timed out: ");
                Serial.println(it->first);
                it = sensors.erase(it);
            } else {
                ++it;
            }
        }
    }

    // Optional: print all sensors
    void printSensors() {
        Serial.println("---- Sensor List ----");
        for (const auto& pair : sensors) {
            const SensorInfo& info = pair.second;
            Serial.print("ID: "); Serial.println(pair.first);
            Serial.print(" Temp: "); Serial.println(info.temperature);
            Serial.print(" Humidity: "); Serial.println(info.humidity);
            Serial.print(" Pressure: "); Serial.println(info.pressure);
            Serial.print(" Mode: "); Serial.println(info.mode);
            Serial.print(" Location: "); Serial.println(info.location);
            Serial.print(" Last Update: "); Serial.println(info.lastUpdate);
        }
    }

    // Get the number of currently active sensors
    size_t sensorCount() const {
        return sensors.size();
    }

    // Check if a specific sensor ID exists
    bool hasSensor(const String& sensorID) const {
        return sensors.find(sensorID) != sensors.end();
    }

    // Get sensor info (returns nullptr if not found)
    const SensorInfo* getSensor(const String& sensorID) const {
        auto it = sensors.find(sensorID);
        if (it != sensors.end()) return &it->second;
        return nullptr;
    }
};
#endif // SENSORMANAGER_H

