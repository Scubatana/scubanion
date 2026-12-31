#include "st25dv_bus.h"

#include <Arduino.h>
#include <Wire.h>

namespace st25dvBus {

namespace {

// La puce programme 4 octets en 5 ms environ : un jeton d'environ 70 octets demande moins de 100 ms,
// un registre système quelques millisecondes.
constexpr unsigned long WRITE_TIMEOUT_MS = 250;

void sendAddress(uint8_t device, uint16_t address)
{
	Wire.beginTransmission(device);
	Wire.write(static_cast<uint8_t>(address >> 8));
	Wire.write(static_cast<uint8_t>(address & 0xFF));
}

bool waitUntilReady(uint8_t device)
{
	const unsigned long startedAt = millis();

	while (millis() - startedAt < WRITE_TIMEOUT_MS) {
		Wire.beginTransmission(device);

		if (Wire.endTransmission() == 0) {
			return true;
		}

		delay(2);
	}

	return false;
}

}

bool read(uint8_t device, uint16_t address, uint8_t* values, size_t count)
{
	sendAddress(device, address);

	if (Wire.endTransmission(false) != 0 || Wire.requestFrom(device, static_cast<uint8_t>(count)) != count) {
		return false;
	}

	for (size_t i = 0; i < count; i++) {
		values[i] = Wire.read();
	}

	return true;
}

bool readRegister(uint8_t device, uint16_t address, uint8_t& value)
{
	return read(device, address, &value, 1);
}

bool write(uint8_t device, uint16_t address, const uint8_t* data, size_t length)
{
	if (length + 2 > I2C_BUFFER_LENGTH) {
		return false;
	}

	sendAddress(device, address);
	Wire.write(data, length);

	if (Wire.endTransmission() != 0) {
		return false;
	}

	return waitUntilReady(device);
}

}
