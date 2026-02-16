#include "MenuManager.h"

MenuManager::MenuManager() : display(128, 64, &Wire) {}

// Setup display and buttons
void MenuManager::setup() {
  pinMode(RED_BUTTON_PIN, INPUT_PULLDOWN);
  pinMode(BLACK_BUTTON_PIN, INPUT_PULLDOWN);
  pinMode(BUZZER_PIN, OUTPUT);

  Serial.begin(115200);

  if (!display.begin(SSD1306_SWITCHCAPVCC, 0x3C)) {
    Serial.println(F("SSD1306 allocation failed"));
    for (;;)
      ;
  }

  display.clearDisplay();
  display.setTextSize(1);
  display.setTextColor(SSD1306_WHITE);

  drawModeMenu();
}

// ======================
// BUTTON HELPERS (REAL DEBOUNCE)
// ======================

bool MenuManager::redButtonPressed() {
  unsigned long now = millis();

  if (digitalRead(RED_BUTTON_PIN) == HIGH && !redPressed &&
      (now - lastRedDebounce > debounceDelay)) {

    redPressed = true;
    lastRedDebounce = now;
    return true;
  }

  if (digitalRead(RED_BUTTON_PIN) == LOW)
    redPressed = false;

  return false;
}

bool MenuManager::blackButtonPressed() {
  unsigned long now = millis();

  if (digitalRead(BLACK_BUTTON_PIN) == HIGH && !blackPressed &&
      (now - lastBlackDebounce > debounceDelay)) {

    blackPressed = true;
    lastBlackDebounce = now;
    return true;
  }

  if (digitalRead(BLACK_BUTTON_PIN) == LOW)
    blackPressed = false;

  return false;
}

// ======================
// MAIN LOOP
// ======================

void MenuManager::loop() {
  unsigned long now = millis();

  if (!locked) {

    // ===== RED BUTTON NAVIGATION =====
    if (redButtonPressed()) {
      switch (state) {
      case MODE_SELECT:
        menuIndex = (menuIndex + 1) % 2;
        drawModeMenu();
        break;

      case STAFF_ID_SELECT:
        staffID = (staffID + 1) % 10;
        drawStaffSelect();
        break;

      case ROOM_NUMBER_SELECT:
        roomNumber = (roomNumber + 1) % 200;
        drawRoomSelect();
        break;
      }
    }

    // ===== BLACK BUTTON SELECT =====
    if (blackButtonPressed()) {
      switch (state) {

      case MODE_SELECT:
        currentMode = menuItems[menuIndex];

        if (currentMode == "staffMode") {
          state = STAFF_ID_SELECT;
          drawStaffSelect();
        } else {
          state = ROOM_NUMBER_SELECT;
          drawRoomSelect();
        }
        break;

      case STAFF_ID_SELECT:
      case ROOM_NUMBER_SELECT:
        locked = true;

        Serial.print("Selection locked. ");
        Serial.print("StaffID: ");
        Serial.print(staffID);
        Serial.print(" | Room #: ");
        Serial.println(roomNumber);

        drawRoomReadings();
        break;
      }
    }

  } else {

    // ===== LOCKED STATE =====
    if (currentMode == "roomMode") {
      drawRoomReadings();

      if (redButtonPressed() && !alarmActive) {
        alarmActive = true;
        alarmStartTime = now;
        alarmTone = 1000;

        Serial.println(">>> Alarm STARTED <<<");
      }

    } else if (currentMode == "staffMode") {
      drawStaffSelect();
    }
  }

  // ===== ALARM HANDLING =====
  if (alarmActive) {

    if (now - lastToneChange >= toneInterval) {
      alarmTone = (alarmTone == 1000) ? 500 : 1000;
      tone(BUZZER_PIN, alarmTone);
      lastToneChange = now;
    }

    if (now - alarmStartTime >= alarmDuration) {
      noTone(BUZZER_PIN);
      alarmActive = false;

      Serial.println(">>> Alarm STOPPED <<<");
    }
  }
}

// ======================
// DRAW FUNCTIONS
// ======================

void MenuManager::drawModeMenu() {
  display.clearDisplay();
  display.setCursor(0, 0);

  display.print("Current Mode: ");
  display.println(currentMode == "" ? "None" : currentMode);

  if (currentMode == "staffMode") {
    display.print("ID:");
    display.println(staffID);
  }

  if (currentMode == "roomMode") {
    display.print("#");
    display.println(roomNumber);
  }

  display.println("\nSelect Mode:");

  for (int i = 0; i < 2; i++) {
    display.print(i == menuIndex ? "> " : "  ");
    display.println(menuItems[i]);
  }

  display.display();
}

void MenuManager::drawStaffSelect() {
  display.clearDisplay();
  display.setCursor(0, 0);

  display.println("Staff ID Selection:");
  display.setTextSize(4);
  display.setCursor(50, 28);
  display.println(staffID);
  display.setTextSize(1);

  display.display();
}

void MenuManager::drawRoomSelect() {
  display.clearDisplay();
  display.setCursor(0, 0);

  display.println("Room Number Selection:");
  display.setTextSize(4);
  display.setCursor(50, 28);
  display.println(roomNumber);
  display.setTextSize(1);

  display.display();
}

void MenuManager::drawRoomReadings() {
  display.clearDisplay();
  display.setCursor(0, 0);

  display.print("RoomMode #");
  display.println(roomNumber);

  display.println("\nRed Btn: Alarm");

  display.display();
}
