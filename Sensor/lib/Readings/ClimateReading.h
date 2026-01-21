#include <Arduino.h>
#include <bme68xLibrary.h>
#include "Wire.h"


struct Readings {
    float temperature;
    float humidity;
    float pressure;
};

class ClimateReading{
    public:
        ClimateReading();
        void setup();
        Readings read();

    private:
        Bme68x bme68x;


};
