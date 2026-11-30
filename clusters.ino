// Required external libraries:
// - OneWire
// - DallasTemperature
// Install both from Arduino IDE: Sketch > Include Library > Manage Libraries,
// then search for and install each library by name.
#include <OneWire.h>
#include <DallasTemperature.h>
#include <Servo.h>

// Arduino Mega 2560 pin assignments
const uint8_t PIR_PIN = 2;
const uint8_t MAGNET_PIN = 3;    // KY-021 reed / Hall: LOW = door closed
const uint8_t FAN_PIN = 7;       // Drives the NPN (or Wokwi relay stand-in), not the fan directly
const uint8_t MQ7_PIN = A0;      // Connect to the MQ-7 module's AO pin
const uint8_t TEMP_PIN = 22;     // KY-001 / DS18B20 data pin
const uint8_t LED_RED_PIN = 5;
const uint8_t LED_GREEN_PIN = 6;
const uint8_t LED_BLUE_PIN = 8;
const uint8_t SERVO_PIN = 9;     // SG90 signal: Mega digital pin 9
const uint8_t BUZZER_PIN = 10;   // Active 5 V buzzer I/O (HIGH = on)

// Temperature control
const float FAN_ON_TEMP_C = 25.0;
const float FAN_OFF_TEMP_C = 23.0;  // Hysteresis prevents rapid switching

// Provisional ADC threshold; tune using the Serial Monitor and your MQ-7 module.
// This is a relative signal threshold, not a calibrated smoke or CO concentration.
const int MQ7_ALARM_THRESHOLD = 200;

// Set true only if the RGB LED is common-anode. Common-cathode LEDs use false.
const bool RGB_COMMON_ANODE = false;

const int SERVO_IDLE_DEG = -10;
const int SERVO_TRIGGER_DEG = 90;
const unsigned long SERVO_ACTIVE_MS = 3000;
const int SERVO_MIN_US = 544;
const int SERVO_MAX_US = 2400;

// DS18B20 temperature conversion at 12-bit resolution takes up to 750 ms.
const unsigned long TEMP_CONVERSION_MS = 750;
const unsigned long STATUS_PRINT_MS = 1000;

OneWire oneWire(TEMP_PIN);
DallasTemperature temperatureSensor(&oneWire);
Servo miServo;

float temperatureC = DEVICE_DISCONNECTED_C;
int mq7Value = 0;
bool temperatureValid = false;
bool fanIsOn = false;
bool buzzerIsOn = false;
int servoDeg = SERVO_IDLE_DEG;
bool servoPulseActive = false;
bool pirWasHigh = false;
bool gasAlarmWasActive = false;
bool temperatureConversionPending = false;
unsigned long temperatureConversionStartedAt = 0;
unsigned long lastStatusPrintAt = 0;
unsigned long servoPulseStartedAt = 0;

void setColor(bool red, bool green, bool blue) {
  const uint8_t onLevel = RGB_COMMON_ANODE ? LOW : HIGH;
  const uint8_t offLevel = RGB_COMMON_ANODE ? HIGH : LOW;

  digitalWrite(LED_RED_PIN, red ? onLevel : offLevel);
  digitalWrite(LED_GREEN_PIN, green ? onLevel : offLevel);
  digitalWrite(LED_BLUE_PIN, blue ? onLevel : offLevel);
}

void startTemperatureConversion() {
  temperatureSensor.requestTemperatures();
  temperatureConversionStartedAt = millis();
  temperatureConversionPending = true;
}

void updateTemperature() {
  if (!temperatureConversionPending ||
      millis() - temperatureConversionStartedAt < TEMP_CONVERSION_MS) {
    return;
  }

  temperatureC = temperatureSensor.getTempCByIndex(0);
  temperatureValid =
      temperatureC != DEVICE_DISCONNECTED_C &&
      temperatureC >= -55.0 &&
      temperatureC <= 125.0;
  temperatureConversionPending = false;
  startTemperatureConversion();
}

bool doorClosedByMagnet() {
  return digitalRead(MAGNET_PIN) == LOW;
}

bool alarmIsActive() {
  const bool gasAlarm = mq7Value >= MQ7_ALARM_THRESHOLD;
  const bool temperatureAlarm = !temperatureValid || temperatureC > FAN_ON_TEMP_C;
  return gasAlarm || temperatureAlarm;
}

void notifySmokeAlarm() {
  const bool gasAlarm = mq7Value >= MQ7_ALARM_THRESHOLD;
  if (gasAlarm && !gasAlarmWasActive) {
    Serial.print(F("EVENT SMOKE MQ7_A0="));
    Serial.println(mq7Value);
  }
  gasAlarmWasActive = gasAlarm;
}

void setServoDeg(int deg) {
  servoDeg = deg;
  if (deg < 0) {
    const long pulseUs =
        SERVO_MIN_US + (long)deg * (SERVO_MAX_US - SERVO_MIN_US) / 180;
    miServo.writeMicroseconds(constrain(pulseUs, 400, SERVO_MAX_US));
    return;
  }
  miServo.write(deg);
}

void updateServoFromPir() {
  const bool pirHigh = digitalRead(PIR_PIN) == HIGH;
  const bool pirRisingEdge = pirHigh && !pirWasHigh;
  pirWasHigh = pirHigh;

  if (pirRisingEdge && !servoPulseActive) {
    servoPulseActive = true;
    servoPulseStartedAt = millis();
    setServoDeg(SERVO_TRIGGER_DEG);
  }

  if (servoPulseActive && (millis() - servoPulseStartedAt >= SERVO_ACTIVE_MS)) {
    servoPulseActive = false;
    setServoDeg(SERVO_IDLE_DEG);
  }
}

void updateIndicators() {
  const bool motionDetected = digitalRead(PIR_PIN) == HIGH;
  const bool magnetPresent = doorClosedByMagnet();
  const bool envAlarm = alarmIsActive();

  fanIsOn = envAlarm;
  buzzerIsOn = envAlarm;
  digitalWrite(FAN_PIN, fanIsOn ? HIGH : LOW);
  digitalWrite(BUZZER_PIN, buzzerIsOn ? HIGH : LOW);

  if (!magnetPresent) {
    setColor(true, false, false);
  } else if (envAlarm) {
    setColor(true, false, false);
  } else if (motionDetected) {
    setColor(false, false, true);
  } else {
    setColor(false, true, false);
  }
}

void printStatus() {
  if (millis() - lastStatusPrintAt < STATUS_PRINT_MS) {
    return;
  }
  lastStatusPrintAt = millis();

  const bool gasAlarm = mq7Value >= MQ7_ALARM_THRESHOLD;
  const bool temperatureAlarm = !temperatureValid || temperatureC > FAN_ON_TEMP_C;
  const bool motionDetected = digitalRead(PIR_PIN) == HIGH;
  const bool magnetClosed = doorClosedByMagnet();

  Serial.print(F("TEMP_C="));
  if (temperatureValid) {
    Serial.print(temperatureC, 1);
  } else {
    Serial.print(F("ERROR"));
  }

  Serial.print(F(" | TEMP_ALARM="));
  Serial.print(temperatureAlarm ? F("YES") : F("NO"));

  Serial.print(F(" | MQ7_A0="));
  Serial.print(mq7Value);
  Serial.print(F(" | MQ7_ALARM="));
  Serial.print(gasAlarm ? F("YES") : F("NO"));

  Serial.print(F(" | PIR="));
  Serial.print(motionDetected ? F("MOTION") : F("CLEAR"));

  Serial.print(F(" | SERVO_DEG="));
  Serial.print(servoDeg);

  Serial.print(F(" | MAGNET="));
  Serial.print(magnetClosed ? F("CLOSED") : F("OPEN"));

  Serial.print(F(" | FAN="));
  Serial.print(fanIsOn ? F("ON") : F("OFF"));

  Serial.print(F(" | BUZZER="));
  Serial.print(buzzerIsOn ? F("ON") : F("OFF"));

  Serial.print(F(" | RGB="));
  if (!magnetClosed || fanIsOn) {
    Serial.println(F("RED"));
  } else if (motionDetected) {
    Serial.println(F("BLUE"));
  } else {
    Serial.println(F("GREEN"));
  }
}

void setup() {
  pinMode(PIR_PIN, INPUT);
  pinMode(MAGNET_PIN, INPUT_PULLUP);
  pinMode(FAN_PIN, OUTPUT);
  pinMode(BUZZER_PIN, OUTPUT);
  pinMode(LED_RED_PIN, OUTPUT);
  pinMode(LED_GREEN_PIN, OUTPUT);
  pinMode(LED_BLUE_PIN, OUTPUT);

  digitalWrite(FAN_PIN, LOW);
  digitalWrite(BUZZER_PIN, LOW);
  setColor(false, false, false);

  Serial.begin(9600);
  Serial.println(F("Cluster monitor ready - 9600 baud"));
  Serial.println(F("KY-021 D3: magnet present = normal, absent = RGB red only"));

  miServo.attach(SERVO_PIN);
  setServoDeg(SERVO_IDLE_DEG);

  temperatureSensor.begin();
  temperatureSensor.setWaitForConversion(false);
  startTemperatureConversion();
}

void loop() {
  mq7Value = analogRead(MQ7_PIN);
  updateTemperature();
  notifySmokeAlarm();
  updateServoFromPir();
  updateIndicators();
  printStatus();
}
