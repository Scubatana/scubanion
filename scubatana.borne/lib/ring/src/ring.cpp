#include "ring.h"

#include <cmath>

namespace ring {

namespace {

constexpr uint32_t MILLIAMPS_PER_FULL_CHANNEL = 20;
constexpr uint32_t MILLIAMPS_PER_LED = 1;
constexpr uint32_t FULL_CHANNEL = 255;

// Couleurs choisies pour rester sous MAX_MILLIAMPS anneau plein. Bleu de l'accueil, vert et orange de l'écran.
constexpr Color IDLE_COLOR = {0, 24, 48};
// Veilleuse quand l'écran est au repos : presque le minimum des LED (une pièce sombre la rend déjà bien visible),
// très en dessous du bas de la respiration (0, 7, 14), sans s'éteindre.
constexpr Color RESTING_COLOR = {0, 1, 2};
constexpr Color FILL_COLOR = {16, 48, 104};
constexpr Color REWARDED_COLOR = {16, 120, 28};
// Le vert des WS2812 ressort beaucoup plus que le rouge : peu de vert, sinon l'orange tourne au jaune (vu sur l'anneau).
constexpr Color ALREADY_REWARDED_COLOR = {130, 26, 0};

// La respiration descend jusqu'à 30 % de IDLE_COLOR, sans jamais s'éteindre : l'anneau reste visible.
constexpr float BREATH_LOWEST = 0.3F;
constexpr float FULL_TURN = 6.2831853F;

uint8_t scaled(uint8_t channel, float factor)
{
	return static_cast<uint8_t>(std::lround(channel * factor));
}

Color scaled(Color color, float factor)
{
	return {scaled(color.r, factor), scaled(color.g, factor), scaled(color.b, factor)};
}

uint8_t mixed(uint8_t from, uint8_t to, float amount)
{
	return static_cast<uint8_t>(std::lround(from + (to - from) * amount));
}

Color mixed(Color from, Color to, float amount)
{
	return {mixed(from.r, to.r, amount), mixed(from.g, to.g, amount), mixed(from.b, to.b, amount)};
}

Frame filled(Color color)
{
	Frame frame;
	frame.fill(color);
	return frame;
}

Color resultColor(Result result)
{
	return result == Result::Rewarded ? REWARDED_COLOR : ALREADY_REWARDED_COLOR;
}

}

bool Color::operator==(const Color& other) const
{
	return r == other.r && g == other.g && b == other.b;
}

bool Color::operator!=(const Color& other) const
{
	return !(*this == other);
}

uint32_t estimatedMilliamps(const Frame& frame)
{
	uint32_t channels = 0;

	for (const Color& color : frame) {
		channels += color.r + color.g + color.b;
	}

	return channels * MILLIAMPS_PER_FULL_CHANNEL / FULL_CHANNEL + MILLIAMPS_PER_LED * SIZE;
}

Frame limited(const Frame& frame, uint32_t maxMilliamps)
{
	const uint32_t milliamps = estimatedMilliamps(frame);
	const uint32_t base = MILLIAMPS_PER_LED * SIZE;

	if (milliamps <= maxMilliamps) {
		return frame;
	}

	if (maxMilliamps <= base) {
		return filled({});
	}

	// Arrondi vers le bas : l'image assombrie ne doit pas repasser au-dessus du plafond.
	const float factor = static_cast<float>(maxMilliamps - base) / static_cast<float>(milliamps - base);
	Frame result;

	for (size_t i = 0; i < SIZE; i++) {
		const Color& color = frame[i];
		result[i] = {static_cast<uint8_t>(color.r * factor), static_cast<uint8_t>(color.g * factor), static_cast<uint8_t>(color.b * factor)};
	}

	return result;
}

Result resultFor(const std::string& status)
{
	if (status == "rewarded") {
		return Result::Rewarded;
	}

	if (status == "already_rewarded") {
		return Result::AlreadyRewarded;
	}

	return Result::None;
}

void Animator::phoneArrived(uint32_t now)
{
	phonePresent = true;
	phoneArrivedAt = now;
}

void Animator::phoneLeft()
{
	phonePresent = false;
}

void Animator::showResult(Result shown, uint32_t now, uint32_t duration)
{
	if (shown == Result::None) {
		return;
	}

	result = shown;
	resultShownAt = now;
	resultDuration = duration;
}

void Animator::setResting(bool rest)
{
	resting = rest;
}

Frame Animator::frame(uint32_t now) const
{
	const uint32_t sinceResult = now - resultShownAt;

	if (result == Result::None || sinceResult >= resultDuration) {
		return limited(waiting(now), MAX_MILLIAMPS);
	}

	const Frame full = filled(resultColor(result));
	const uint32_t fadeStart = resultDuration > FADE_MS ? resultDuration - FADE_MS : 0;

	if (sinceResult < fadeStart) {
		return limited(full, MAX_MILLIAMPS);
	}

	const Frame after = waiting(now);
	const float amount = static_cast<float>(sinceResult - fadeStart) / static_cast<float>(resultDuration - fadeStart);
	Frame blended;

	for (size_t i = 0; i < SIZE; i++) {
		blended[i] = mixed(full[i], after[i], amount);
	}

	return limited(blended, MAX_MILLIAMPS);
}

// Sans réponse à montrer : anneau qui se remplit si un téléphone est posé, respiration sinon.
Frame Animator::waiting(uint32_t now) const
{
	if (phonePresent) {
		const uint32_t elapsed = now - phoneArrivedAt;
		const Color background = scaled(IDLE_COLOR, BREATH_LOWEST);

		if (elapsed >= FILL_MS) {
			return filled(FILL_COLOR);
		}

		// Les LED s'allument l'une après l'autre, chacune en fondu pendant sa part de FILL_MS.
		const float lit = static_cast<float>(elapsed) * SIZE / FILL_MS;
		Frame filling;

		for (size_t i = 0; i < SIZE; i++) {
			const float amount = lit - static_cast<float>(i);
			filling[i] = amount >= 1 ? FILL_COLOR : amount <= 0 ? background : mixed(background, FILL_COLOR, amount);
		}

		return filling;
	}

	if (resting) {
		return filled(RESTING_COLOR);
	}

	const float phase = static_cast<float>(now % BREATH_PERIOD_MS) / BREATH_PERIOD_MS;
	const float level = BREATH_LOWEST + (1 - BREATH_LOWEST) * (0.5F - 0.5F * std::cos(FULL_TURN * phase));

	return filled(scaled(IDLE_COLOR, level));
}

}
