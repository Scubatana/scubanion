#pragma once

#include <array>
#include <cstdint>
#include <string>

// Protection de la puce NFC ST25DV (voir docs/borne-materiel.md, « Protéger la puce NFC »).
// Adresses et format des commandes repris du pilote de ST (stm32duino/ST25DV, st25dv_io.h et .cpp).
namespace st25dv {

// Adresses I2C sur 7 bits : mémoire utilisateur et registres dynamiques, registres système.
constexpr uint8_t USER_MEMORY = 0x53;
constexpr uint8_t SYSTEM_MEMORY = 0x57;

// Registres système (adresse sur deux octets, lus et écrits par SYSTEM_MEMORY).
constexpr uint16_t RFA1SS = 0x0004;
constexpr uint16_t LOCK_CFG = 0x000F;
constexpr uint16_t I2C_PASSWORD = 0x0900;

// Registres dynamiques (lus par USER_MEMORY).
// EH_CTRL_DYN : bit 2 (FIELD_ON) à 1 quand un téléphone alimente la puce par son champ NFC.
constexpr uint16_t EH_CTRL_DYN = 0x2002;

// I2C_SSO_DYN : bit 0 à 1 quand la session de sécurité I2C est ouverte.
constexpr uint16_t I2C_SSO_DYN = 0x2004;

constexpr size_t PASSWORD_SIZE = 8;

using Password = std::array<uint8_t, PASSWORD_SIZE>;

// Mot de passe I2C d'usine : 8 octets à zéro.
constexpr Password FACTORY_PASSWORD{};

// Trame d'un mot de passe : mot de passe, code de validation, mot de passe à nouveau.
using PasswordFrame = std::array<uint8_t, PASSWORD_SIZE * 2 + 1>;

// Mot de passe I2C de la borne, dérivé de son secret comme le mot de passe MQTT : rien de plus à enregistrer.
Password passwordFor(const std::string& secret);

// Ouvre la session de sécurité I2C (code 0x09).
PasswordFrame presentFrame(const Password& password);

// Remplace le mot de passe I2C, session ouverte (code 0x07).
PasswordFrame changeFrame(const Password& password);

// Zone 1 (toute la mémoire utilisateur) : lecture NFC libre, écriture NFC interdite (RW_PROTECTION_A1 = 11),
// sans mot de passe NFC (PWD_CTRL_A1 = 00).
bool rfWriteForbidden(uint8_t rfa1ss);

uint8_t withRfWriteForbidden(uint8_t rfa1ss);

// LOCK_CFG à 1 : plus aucun registre système n'est modifiable en NFC.
bool configurationLocked(uint8_t lockCfg);

bool sessionOpen(uint8_t i2cSsoDyn);

bool fieldOn(uint8_t ehCtrlDyn);

}
