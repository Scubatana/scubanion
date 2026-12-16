#include "tag_lock.h"

#include <Arduino.h>

#include "st25dv.h"
#include "st25dv_bus.h"

namespace tagLock {

namespace {

bool readSystem(uint16_t address, uint8_t& value)
{
	return st25dvBus::readRegister(st25dv::SYSTEM_MEMORY, address, value);
}

bool writeSystem(uint16_t address, const uint8_t* data, size_t length)
{
	return st25dvBus::write(st25dv::SYSTEM_MEMORY, address, data, length);
}

// Présente un mot de passe et dit si la session de sécurité I2C est ouverte.
bool present(const st25dv::Password& password)
{
	const st25dv::PasswordFrame frame = st25dv::presentFrame(password);
	uint8_t session = 0;

	writeSystem(st25dv::I2C_PASSWORD, frame.data(), frame.size());

	return st25dvBus::readRegister(st25dv::USER_MEMORY, st25dv::I2C_SSO_DYN, session) && st25dv::sessionOpen(session);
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

	return writeSystem(address, &value, 1) && readSystem(address, written) && written == value;
}

// La zone 1 doit couvrir toute la mémoire, sinon la fin du jeton tomberait dans une zone encore inscriptible
// en NFC. La puce impose ENDA1 ≤ ENDA2 ≤ ENDA3 : on remonte ENDA3 et ENDA2 avant ENDA1. Elle refuse (NACK)
// une fin de zone égale à la précédente, ce qui n'empêche rien : seul ENDA1 compte, et il est relu.
bool extendArea1(uint8_t lastEnd)
{
	for (const uint16_t address : { st25dv::ENDA3, st25dv::ENDA2 }) {
		uint8_t end = 0;

		if (readSystem(address, end) && end < lastEnd) {
			writeSystem(address, &lastEnd, 1);
		}
	}

	return writeRegister(st25dv::ENDA1, lastEnd);
}

struct Settings {
	uint8_t rfa1ss = 0;
	uint8_t lockCfg = 0;
	uint8_t gpo1 = 0;
	uint8_t enda1 = 0;
	uint8_t lastEnd = 0;

	// Jamais de réduction : on ne fait qu'étendre une zone 1 trop courte.
	bool area1Whole() const { return enda1 >= lastEnd; }

	bool complete() const
	{
		return st25dv::rfWriteForbidden(rfa1ss) && st25dv::configurationLocked(lockCfg)
			&& st25dv::fieldChangeSignalled(gpo1) && area1Whole();
	}
};

bool readSettings(Settings& settings)
{
	st25dv::MemorySize memorySize{};

	if (!readSystem(st25dv::RFA1SS, settings.rfa1ss) || !readSystem(st25dv::LOCK_CFG, settings.lockCfg)
		|| !readSystem(st25dv::GPO1, settings.gpo1) || !readSystem(st25dv::ENDA1, settings.enda1)
		|| !st25dvBus::read(st25dv::SYSTEM_MEMORY, st25dv::MEMORY_SIZE, memorySize.data(), memorySize.size())) {
		return false;
	}

	settings.lastEnd = st25dv::lastAreaEnd(memorySize);

	return true;
}

void report(bool done, const char* success, const char* failure)
{
	Serial.println(done ? success : failure);
}

}

bool protect(const std::string& secret)
{
	const st25dv::Password password = st25dv::passwordFor(secret);
	Settings settings;

	if (!readSettings(settings)) {
		Serial.println("Puce NFC absente ou occupée : protection non vérifiée");
		return false;
	}

	// Le mot de passe de la borne, ou celui d'usine au premier démarrage (il est alors remplacé).
	if (!present(password)) {
		if (!present(st25dv::FACTORY_PASSWORD)) {
			Serial.println("Puce NFC : mot de passe I2C inconnu (secret de la borne changé ?), protection non modifiable");
			return settings.complete();
		}

		const st25dv::PasswordFrame frame = st25dv::changeFrame(password);

		if (!writeSystem(st25dv::I2C_PASSWORD, frame.data(), frame.size()) || !present(password)) {
			Serial.println("Puce NFC : mot de passe I2C non remplacé");
			closeSession(password);
			return false;
		}

		Serial.println("Puce NFC : mot de passe I2C d'usine remplacé");
	}

	// Seul ce qui manque est écrit : aux démarrages suivants, rien ne touche l'EEPROM.
	bool done = true;

	if (!settings.area1Whole()) {
		const bool extended = extendArea1(settings.lastEnd);
		report(extended, "Puce NFC : zone 1 étendue à toute la mémoire", "Puce NFC : zone 1 non étendue");
		done = extended && done;
	}

	if (!st25dv::rfWriteForbidden(settings.rfa1ss)) {
		const bool forbidden = writeRegister(st25dv::RFA1SS, st25dv::withRfWriteForbidden(settings.rfa1ss));
		report(forbidden, "Puce NFC : écriture NFC interdite", "Puce NFC : écriture NFC non interdite");
		done = forbidden && done;
	}

	// Le réglage d'usine convient déjà : on ne le réécrit que s'il a été changé.
	if (!st25dv::fieldChangeSignalled(settings.gpo1)) {
		const bool signalled = writeRegister(st25dv::GPO1, st25dv::withFieldChangeSignalled(settings.gpo1));
		report(signalled, "Puce NFC : GPO signale les téléphones (effectif après une coupure de courant)",
			"Puce NFC : GPO non réglé");
		done = signalled && done;
	}

	// En dernier : une fois verrouillée, la configuration n'est plus modifiable en NFC.
	if (!st25dv::configurationLocked(settings.lockCfg)) {
		const bool locked = writeRegister(st25dv::LOCK_CFG, static_cast<uint8_t>(settings.lockCfg | 0x01));
		report(locked, "Puce NFC : configuration verrouillée côté NFC", "Puce NFC : configuration non verrouillée");
		done = locked && done;
	}

	closeSession(password);

	if (done) {
		Serial.println("Puce NFC protégée");
	}

	return done;
}

}
