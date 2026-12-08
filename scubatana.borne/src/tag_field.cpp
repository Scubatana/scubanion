#include "tag_field.h"

#include <Arduino.h>
#include <Wire.h>

#include "st25dv.h"

namespace tagField {

// Lecture régulière du bit FIELD_ON, par le bus I2C déjà câblé. Quand la broche GPO sera soudée (IO35),
// une interruption remplacera cette lecture : la puce préviendra elle-même à l'arrivée et au départ.
bool read(bool& fieldOn)
{
	Wire.beginTransmission(st25dv::USER_MEMORY);
	Wire.write(static_cast<uint8_t>(st25dv::EH_CTRL_DYN >> 8));
	Wire.write(static_cast<uint8_t>(st25dv::EH_CTRL_DYN & 0xFF));

	if (Wire.endTransmission(false) != 0 || Wire.requestFrom(st25dv::USER_MEMORY, static_cast<uint8_t>(1)) != 1) {
		return false;
	}

	fieldOn = st25dv::fieldOn(Wire.read());

	return true;
}

}
