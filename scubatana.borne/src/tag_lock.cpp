#include "tag_lock.h"

#include <Arduino.h>
#include <Wire.h>

#include "st25dv.h"

namespace tagLock {

namespace {

// Un registre système se programme en quelques millisecondes : la puce ne répond pas pendant ce temps.
constexpr unsigned long WRITE_TIMEOUT_MS = 100;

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

bool readRegister(uint8_t device, uint16_t address, uint8_t& value)
{
	Wire.beginTransmission(device);
	Wire.write(static_cast<uint8_t>(address >> 8));
	Wire.write(static_cast<uint8_t>(address & 0xFF));

	if (Wire.endTransmission(false) != 0 || Wire.requestFrom(device, static_cast<uint8_t>(1)) != 1) {
		return false;
	}

	value = Wire.read();

	return true;
}

bool writeSystem(uint16_t address, const uint8_t* data, size_t length)
{
	Wire.beginTransmission(st25dv::SYSTEM_MEMORY);
	Wire.write(static_cast<uint8_t>(address >> 8));
	Wire.write(static_cast<uint8_t>(address & 0xFF));
	Wire.write(data, length);

	if (Wire.endTransmission() != 0) {
		return false;
	}

	return waitUntilReady(st25dv::SYSTEM_MEMORY);
}

// Présente un mot de passe et dit si la session de sécurité I2C est ouverte.
bool present(const st25dv::Password& password)
{
	const st25dv::PasswordFrame frame = st25dv::presentFrame(password);
	uint8_t session = 0;

	writeSystem(st25dv::I2C_PASSWORD, frame.data(), frame.size());

	return readRegister(st25dv::USER_MEMORY, st25dv::I2C_SSO_DYN, session) && st25dv::sessionOpen(session);
}

// Un mauvais mot de passe referme la session : la configuration n'est plus modifiable jusqu'au prochain.
void closeSession(const st25dv::Password& password)
{
	st25dv::Password wrong = password;

	for (uint8_t& byte : wrong) {
		byte = static_cast<uint8_t>(~byte);
	}

	if (present(wrong)) {
		Serial.println("Puce NFC : la session I2C n'a pas pu être refermée");
	}
}

bool writeRegister(uint16_t address, uint8_t value)
{
	uint8_t written = 0;

	return writeSystem(address, &value, 1) && readRegister(st25dv::SYSTEM_MEMORY, address, written) && written == value;
}

}

bool protect(const std::string& secret)
{
	const st25dv::Password password = st25dv::passwordFor(secret);
	uint8_t rfa1ss = 0;
	uint8_t lockCfg = 0;

	if (!readRegister(st25dv::SYSTEM_MEMORY, st25dv::RFA1SS, rfa1ss) || !readRegister(st25dv::SYSTEM_MEMORY, st25dv::LOCK_CFG, lockCfg)) {
		Serial.println("Puce NFC absente ou occupée : protection non vérifiée");
		return false;
	}

	// Le mot de passe de la borne, ou celui d'usine au premier démarrage (il est alors remplacé).
	if (!present(password)) {
		if (!present(st25dv::FACTORY_PASSWORD)) {
			Serial.println("Puce NFC : mot de passe I2C inconnu (secret de la borne changé ?), protection non modifiable");
			return st25dv::rfWriteForbidden(rfa1ss) && st25dv::configurationLocked(lockCfg);
		}

		const st25dv::PasswordFrame frame = st25dv::changeFrame(password);

		if (!writeSystem(st25dv::I2C_PASSWORD, frame.data(), frame.size()) || !present(password)) {
			Serial.println("Puce NFC : mot de passe I2C non remplacé");
			closeSession(password);
			return false;
		}

		Serial.println("Puce NFC : mot de passe I2C d'usine remplacé");
	}

	bool protectedNow = true;

	if (!st25dv::rfWriteForbidden(rfa1ss)) {
		protectedNow = writeRegister(st25dv::RFA1SS, st25dv::withRfWriteForbidden(rfa1ss)) && protectedNow;
		Serial.println(protectedNow ? "Puce NFC : écriture NFC interdite" : "Puce NFC : écriture NFC non interdite");
	}

	if (!st25dv::configurationLocked(lockCfg)) {
		const bool locked = writeRegister(st25dv::LOCK_CFG, static_cast<uint8_t>(lockCfg | 0x01));
		protectedNow = locked && protectedNow;
		Serial.println(locked ? "Puce NFC : configuration verrouillée côté NFC" : "Puce NFC : configuration non verrouillée");
	}

	closeSession(password);

	if (protectedNow) {
		Serial.println("Puce NFC protégée");
	}

	return protectedNow;
}

}
