#include "BatteryReading.h"

BatteryReading::BatteryReading() {}

void BatteryReading::setup() {
  if (!battery.begin()) {
    Serial.println("Failed to initialize battery sensor!");
  };
}

float BatteryReading::read() {

  fuelGaugeVoltage = battery.cellVoltage();
  batteryVoltage = (fuelGaugeVoltage / 4.2) * 100;

  if (batteryVoltage >= 100) {
    batteryVoltage = 100;
  }

  return batteryVoltage;
}
