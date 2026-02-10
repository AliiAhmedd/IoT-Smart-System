#include "ReadingsManager.h"

ReadingsManager::ReadingsManager() {}

void ReadingsManager::setup() {
  climate.setup();
  battery.setup();
}

SensorData ReadingsManager::read() {
  SensorData data;

  // 1️⃣ Get climate readings
  ClimateReadings cr = climate.read();
  data.temperature = cr.temperature;
  data.humidity = cr.humidity;
  data.pressure = cr.pressure;

  return data;
}

float ReadingsManager::getBatteryLevel() {

  float batteryLevel = battery.read();

  return batteryLevel;
}
