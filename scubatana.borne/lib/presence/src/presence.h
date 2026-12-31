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

	// La puce refuse l'I2C un court instant pendant qu'un téléphone la lit. Si elle ne répond plus du tout
	// (fil débranché, puce en panne), on ne saurait jamais que le téléphone est reparti : au bout de ce délai
	// sans réponse, on le considère parti, pour que la borne reprenne (MQTT, repos de l'écran, jeton).
	static constexpr uint32_t SILENCE_DELAY_MS = 10000;

	// La puce a répondu. fieldOn : elle voit un champ NFC. now : millis().
	Event update(bool fieldOn, uint32_t now);

	// La puce n'a pas répondu.
	Event noAnswer(uint32_t now);

	bool present() const;

private:
	Event leave();

	bool phonePresent = false;
	bool fieldSeenOff = false;
	uint32_t fieldOffSince = 0;
	uint32_t lastAnswerAt = 0;
};

}
