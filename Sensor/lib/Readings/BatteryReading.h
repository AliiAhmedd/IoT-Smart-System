#pragma once
#include <Adafruit_MAX1704X.h>
#include <Arduino.h>
#include <Wire.h>
#include <bme68xLibrary.h>

class BatteryReading {
public:
  BatteryReading();
  void setup();
  float read();

  float fuelGaugeVoltage;
  float batteryVoltage;

private:
  Adafruit_MAX17048 battery;
};
