#pragma once

#include <string>

// Protection de la puce NFC en I2C (voir docs/borne-materiel.md, « Protéger la puce NFC »).
namespace tagLock {

// Vérifie la protection de la puce et ne réécrit que ce qui manque. Vrai si la puce est protégée.
bool protect(const std::string& secret);

}
