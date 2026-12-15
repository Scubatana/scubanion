#include "presence.h"

namespace presence {

Event Detector::update(bool fieldOn, uint32_t now)
{
	if (fieldOn) {
		fieldSeenOff = false;

		if (!phonePresent) {
			phonePresent = true;
			return Event::Arrived;
		}

		return Event::None;
	}

	if (!phonePresent) {
		return Event::None;
	}

	if (!fieldSeenOff) {
		fieldSeenOff = true;
		fieldOffSince = now;
		return Event::None;
	}

	if (now - fieldOffSince >= LEAVE_DELAY_MS) {
		phonePresent = false;
		fieldSeenOff = false;
		return Event::Left;
	}

	return Event::None;
}

bool Detector::present() const
{
	return phonePresent;
}

}
