# Sensor and Pin Mapping

Wiring reference for the ATmega2560 cluster mockup. Pin assignments match `clusters.ino`.

## Connections

| Component | Module pin / wire | Mega 2560 connection | Notes |
|---|---|---|---|
| KY-001 temperature sensor | `S` / `DATA` | D22 | DS18B20 OneWire data |
|  | `+` / `VCC` | 5V | Check the module labels |
|  | `-` / `GND` | GND | Add a 4.7 kΩ pull-up from DATA to 5V only if the module does not already include one |
| MQ-7 gas sensor module | `AO` | A0 | Analog reading used by the sketch |
|  | `VCC` | 5V | Ensure the supply can provide the module's heater current |
|  | `GND` | GND | Use a shared ground with the Mega |
|  | `DO` | Not connected | The sketch does not use the module's digital comparator output |
| HC-SR501 PIR | `OUT` | D2 | HIGH indicates detected motion |
|  | `VCC` | 5V | |
|  | `GND` | GND | |
| RGB LED | Red channel | D5 | Put a 220–330 Ω resistor in series with this channel |
|  | Green channel | D6 | Put a 220–330 Ω resistor in series with this channel |
|  | Blue channel | D8 | Put a 220–330 Ω resistor in series with this channel |
|  | Common cathode | GND | This matches the sketch default (`RGB_COMMON_ANODE = false`) |
| Fan driver | Control / `IN` / MOSFET gate | D7 | Do not connect the fan motor directly to D7 |
| Techman VN-241 fan | Positive lead | External regulated +5V | Rated 5 V DC, 100 mA |
|  | Negative lead | Driver's switched output | Connect through the transistor/MOSFET driver |

## Power and wiring notes

- Connect the external fan supply ground to Mega GND so the control signal has a common reference.
- Do not power the fan from a Mega digital pin. D7 controls the driver; the external 5 V supply powers the fan.
- The RGB mapping assumes a common-cathode LED. For a common-anode LED, connect its common lead to 5V and set `RGB_COMMON_ANODE` to `true` in `clusters.ino`.
- The KY-001 board may already contain the DS18B20 pull-up resistor; check before adding another.
- The MQ-7 is primarily a carbon monoxide sensor, not a general-purpose smoke detector. The sketch's threshold of `200` is a provisional raw ADC value, not a calibrated gas concentration.
- Confirm the fan/driver documentation before deciding whether an external flyback diode is required.

## Current control thresholds

- Fan turns on above 30 °C and turns off at or below 28 °C.
- MQ-7 alarm threshold: raw analog reading of 200.
- Serial Monitor speed: 9600 baud.
