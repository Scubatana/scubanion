#include "ring_leds.h"

#include <Adafruit_NeoPixel.h>

namespace ringLeds {

namespace {

// Broche MOSI du port SPI de la carte, libre tant que la microSD ne sert pas.
constexpr int16_t PIN = 23;

// Environ 50 images par seconde : assez pour un fondu régulier, et l'envoi de 24 LED ne prend que 0,8 ms.
constexpr unsigned long FRAME_MS = 20;

// Ordre des couleurs vérifié sur l'anneau de test (rouge, vert et bleu affichés dans le bon ordre).
Adafruit_NeoPixel leds(ring::SIZE, PIN, NEO_GRB + NEO_KHZ800);

ring::Frame shown{};

unsigned long shownAt = 0;

void send(const ring::Frame& frame)
{
	for (size_t i = 0; i < ring::SIZE; i++) {
		leds.setPixelColor(i, frame[i].r, frame[i].g, frame[i].b);
	}

	leds.show();
	shown = frame;
	shownAt = millis();
}

}

void begin()
{
	leds.begin();
	send({});
}

void show(const ring::Frame& frame)
{
	if (frame == shown || millis() - shownAt < FRAME_MS) {
		return;
	}

	send(frame);
}

}
