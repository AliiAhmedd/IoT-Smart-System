#include <Arduino.h>
#include <ReadingsManager.h>

ReadingsManager readingsManager;

void setup(){
    readingsManager.setup();


}

void loop(){
    readingsManager.read();
    
}
