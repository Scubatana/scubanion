#pragma once

#include "ring.h"

// Envoi des images de lib/ring à l'anneau, sur IO23 (voir docs/borne-materiel.md).
namespace ringLeds {

void begin();

// N'envoie l'image que si elle a changé, au plus une fois toutes les 20 ms.
void show(const ring::Frame& frame);

}
