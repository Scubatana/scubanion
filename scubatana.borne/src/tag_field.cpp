#include "tag_field.h"

#include "st25dv.h"
#include "st25dv_bus.h"

namespace tagField {

// Bit FIELD_ON de EH_CTRL_DYN. La broche GPO (IO35) dit seulement quand le champ change :
// c'est cette lecture qui dit s'il est là.
bool read(bool& fieldOn)
{
	uint8_t value = 0;

	if (!st25dvBus::readRegister(st25dv::USER_MEMORY, st25dv::EH_CTRL_DYN, value)) {
		return false;
	}

	fieldOn = st25dv::fieldOn(value);

	return true;
}

}
