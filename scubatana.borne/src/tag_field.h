#pragma once

// Champ NFC vu par la puce : un téléphone est posé et l'alimente (voir docs/borne-materiel.md).
namespace tagField {

// Faux si la puce ne répond pas (absente, ou occupée pendant qu'un téléphone la lit) : on ne sait pas.
bool read(bool& fieldOn);

}
