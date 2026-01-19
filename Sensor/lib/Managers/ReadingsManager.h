#include <Arduino.h>
#include <ClimateReading.h>

class ReadingsManager {
    public:
        ReadingsManager();
        void setup();
        void read();

        float temperature;
        float humiditys
        float pressure;

     // here rwill be all the objcts that will be read or maybe it will be set in private
    private:
        ClimateReading climateReading;

};
