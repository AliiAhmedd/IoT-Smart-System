#include <Arduino.h>

#include "ReadingsManager.h"

ReadingsManager::ReadingsManager(){
    
}

void ReadingsManager::setup(){
    climateReading.setup();
    
}

void ReadingsManager::read(){
    Readings r = climateReading.read();

    temperature = r.temperature;
    humidity = r.humidity;
    pressure = r.pressure;
}
