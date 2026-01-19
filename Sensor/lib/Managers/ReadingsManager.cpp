#include <Arduino.h>

#include "ReadingsManager.h"

ReadingsManager::ReadingsManager(){
    
}

ReadingsManager::setup(){
    climateReading.setup();
    
}

ReadingsManager::read(){
    Readings r = climateReading.read();

    temperature = r.temperature;
    humidity = r.humidity;
    pressure = r.pressure;
}
