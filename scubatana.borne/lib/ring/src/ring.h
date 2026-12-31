#pragma once

#include <array>
#include <cstddef>
#include <cstdint>
#include <string>

// Anneau de 24 LED WS2812 autour de la zone de scan (voir docs/borne-materiel.md). Ce module calcule seulement
// les couleurs, image par image : l'envoi aux LED est dans src/ring_leds.cpp.
namespace ring {

constexpr size_t SIZE = 24;

// Sans valeurs par défaut : le compilateur de l'ESP32 (C++11) n'accepte alors plus Color{r, g, b}. Color{} vaut noir.
struct Color {
	uint8_t r;
	uint8_t g;
	uint8_t b;

	bool operator==(const Color& other) const;
	bool operator!=(const Color& other) const;
};

using Frame = std::array<Color, SIZE>;

// Courant de l'anneau, estimé : environ 20 mA par canal allumé à fond, plus 1 mA par LED.
uint32_t estimatedMilliamps(const Frame& frame);

// L'anneau partage le chargeur avec la carte : il ne doit pas dépasser environ 0,4 A. Une image qui dépasserait
// maxMilliamps est assombrie d'autant, couleurs conservées.
Frame limited(const Frame& frame, uint32_t maxMilliamps);

constexpr uint32_t MAX_MILLIAMPS = 350;

enum class Result {
	None,
	Rewarded,
	AlreadyRewarded,
};

// Le status du message d'affichage (voir docs/mqtt.md), comme pour l'écran.
Result resultFor(const std::string& status);

// Les temps sont en millisecondes (millis()).
class Animator {
public:
	// Au repos, l'anneau « respire » doucement : un cycle complet en BREATH_PERIOD_MS.
	static constexpr uint32_t BREATH_PERIOD_MS = 4000;

	// Téléphone posé : l'anneau se remplit LED par LED en FILL_MS, puis reste plein.
	static constexpr uint32_t FILL_MS = 1500;

	// La réponse du serveur s'efface vers l'accueil pendant ses FADE_MS dernières millisecondes.
	static constexpr uint32_t FADE_MS = 1000;

	void phoneArrived(uint32_t now);

	void phoneLeft();

	// Montre la réponse du serveur pendant duration, comme l'écran. Result::None ne change rien.
	void showResult(Result result, uint32_t now, uint32_t duration);

	// Écran au repos : l'anneau baisse lui aussi, et ne respire plus.
	void setResting(bool resting);

	Frame frame(uint32_t now) const;

private:
	Frame waiting(uint32_t now) const;

	bool phonePresent = false;
	uint32_t phoneArrivedAt = 0;
	Result result = Result::None;
	uint32_t resultShownAt = 0;
	uint32_t resultDuration = 0;
	bool resting = false;
};

}
