#pragma once

#include <cstdint>

// Détection du téléphone posé sur la borne, à partir du champ NFC vu par la puce (voir docs/borne-materiel.md).
namespace presence {

enum class Event {
	None,
	Arrived,
	Left,
};

// Le téléphone est arrivé dès que le champ apparaît. Il n'est reparti qu'après LEAVE_DELAY_MS sans champ :
// pendant une lecture, le téléphone coupe parfois son champ une seconde environ (mesuré sur la carte).
class Detector {
public:
	static constexpr uint32_t LEAVE_DELAY_MS = 2000;

	// fieldOn : la puce voit un champ NFC. now : millis().
	Event update(bool fieldOn, uint32_t now);

	bool present() const;

private:
	bool phonePresent = false;
	bool fieldSeenOff = false;
	uint32_t fieldOffSince = 0;
};

}
