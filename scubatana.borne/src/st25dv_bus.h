#pragma once

#include <cstddef>
#include <cstdint>

// Accès I2C à la puce NFC ST25DV : ses mémoires et registres s'adressent sur deux octets.
// Partagé par la protection (tag_lock), la lecture du champ (tag_field) et l'écriture du jeton (main).
namespace st25dvBus {

bool read(uint8_t device, uint16_t address, uint8_t* values, size_t count);

bool readRegister(uint8_t device, uint16_t address, uint8_t& value);

// Pendant qu'elle programme son EEPROM, la puce ne répond pas : on attend qu'elle réponde à nouveau.
// Faux si elle refuse l'écriture (occupée par un téléphone, par exemple) ou ne revient pas à temps.
bool write(uint8_t device, uint16_t address, const uint8_t* data, size_t length);

}
