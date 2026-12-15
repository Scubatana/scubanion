#include <Arduino.h>
#include <algorithm>
#include <MQTT.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <Wire.h>
#include <esp_sntp.h>
#include <sys/time.h>
#include <time.h>

#include "autorites_racines.h"
#include "messages.h"
#include "ndef.h"
#include "presence.h"
#include "ring.h"
#include "ring_leds.h"
#include "rtc.h"
#include "screen.h"
#include "st25dv.h"
#include "st25dv_bus.h"
#include "tag_field.h"
#include "tag_lock.h"
#include "token.h"

#if __has_include("borne_config.h")
#include "borne_config.h"
#else
#warning "include/borne_config.h absent : la configuration d'exemple est utilisée"
#include "borne_config.example.h"
#endif

#ifndef MQTT_TLS
#error "MQTT_TLS manquant dans include/borne_config.h : reprendre le bloc MQTT de borne_config.example.h"
#endif

#if MQTT_TLS && !defined(MQTT_CA_CERT)
#define MQTT_CA_CERT LETS_ENCRYPT_ROOTS
#endif

namespace {

constexpr const char* FIRMWARE_VERSION = "0.7.0";

constexpr time_t EARLIEST_VALID_TIME = 1767225600;

constexpr unsigned long TOKEN_REFRESH_MS = 5UL * 60 * 1000;

// La puce refuse l'I2C pendant qu'un téléphone la lit : on réessaie peu après.
constexpr unsigned long TAG_RETRY_MS = 1000;

// Chaîne I2C sur le port SPI de la carte (voir docs/borne-materiel.md).
constexpr int I2C_SDA_PIN = 27;

constexpr int I2C_SCL_PIN = 18;

// Broche GPO du module NFC, entrée seule de la carte, avec une résistance de tirage de 10 kΩ vers le 3,3 V
// (voir docs/borne-materiel.md). La puce la tire à 0 un instant quand un champ NFC apparaît ou disparaît.
constexpr int GPO_PIN = 35;

// Horloge DS3231, sur la même chaîne I2C que la puce NFC.
constexpr uint8_t RTC_ADDRESS = 0x68;

constexpr unsigned long WAITING_MESSAGE_MS = 5000;

constexpr unsigned long HEARTBEAT_MS = 30UL * 1000;

constexpr unsigned long MQTT_RETRY_MS = 5000;

constexpr unsigned long MQTT_RETRY_MAX_MS = 60UL * 1000;

// Par défaut, le client TLS attend 30 s une adresse qui ne répond pas, et 120 s la négociation : la borne
// serait figée (plus de jeton, plus de détection du téléphone). On borne ces attentes.
constexpr uint32_t MQTT_CONNECT_TIMEOUT_SECONDS = 2;

constexpr unsigned long MQTT_HANDSHAKE_TIMEOUT_SECONDS = 5;

constexpr int MQTT_KEEP_ALIVE_SECONDS = 15;

constexpr int QOS_AT_LEAST_ONCE = 1;

// Le jeton a été écrit au plus 5 minutes avant le scan : au-delà de 10 minutes,
// la réponse vient d'un téléphone qui a envoyé son jeton plus tard, hors ligne.
constexpr int64_t DISPLAY_MAX_AGE_SECONDS = 10 * 60;

constexpr unsigned long DISPLAY_DURATION_MS = 8000;

// Sans passage depuis 2 minutes, l'écran se met au repos (rétroéclairage bas, logo immobile).
constexpr unsigned long SCREEN_REST_AFTER_MS = 2UL * 60 * 1000;

const std::string STATE_TOPIC = messages::topic(BORNE_CODE, "etat");

const std::string DISPLAY_TOPIC = messages::topic(BORNE_CODE, "affichage");

const std::string OFFLINE_MESSAGE = messages::offline();

const std::string MQTT_ACCOUNT_PASSWORD = token::mqttPassword(BORNE_SECRET);

#if MQTT_TLS
WiFiClientSecure network;
#else
WiFiClient network;
#endif

MQTTClient mqtt(512);

bool tokenAttempted = false;

// Protection de la puce NFC : vérifiée au démarrage, puis réessayée tant que la puce ne répond pas.
constexpr unsigned long TAG_PROTECTION_RETRY_MS = 30UL * 1000;

bool tagProtected = false;

bool tagProtectionAttempted = false;

unsigned long lastTagProtectionAt = 0;

// Téléphone posé sur la borne. Une impulsion sur GPO fait lire le champ NFC aussitôt (voir src/tag_field.cpp),
// puis toutes les 100 ms tant qu'un téléphone est là : son départ n'est compté qu'après 2 s sans champ.
constexpr unsigned long FIELD_POLL_MS = 100;

// Juste après une impulsion, la puce peut refuser l'I2C le temps que le téléphone la lise : on insiste
// à FIELD_POLL_MS pendant cette fenêtre.
constexpr unsigned long FIELD_CHECK_WINDOW_MS = 1000;

// Sans téléphone, une lecture par seconde suffit comme filet de sécurité : impulsion manquée, ou borne
// dont la broche GPO n'est pas câblée.
constexpr unsigned long FIELD_IDLE_POLL_MS = 1000;

presence::Detector phone;

// Anneau de LED : respiration au repos, remplissage sous le téléphone, vert ou orange selon la réponse.
ring::Animator ringAnimator;

unsigned long lastFieldPollAt = 0;

volatile bool gpoPulsed = false;

unsigned long lastPulseAt = 0;

void IRAM_ATTR onGpoPulse()
{
	gpoPulsed = true;
}

// Dernier passage (téléphone posé ou affichage reçu) : l'écran se met au repos 2 minutes après.
unsigned long lastActivityAt = 0;

// Le téléphone vient de repartir : écrire un nouveau jeton, celui qu'il a lu ne servira plus.
bool newTokenWanted = false;

// Le jeton porte l'heure à la seconde : on attend la seconde suivante pour qu'il change vraiment.
time_t lastTokenTime = 0;

bool hasToken = false;

unsigned long lastTokenAt = 0;

unsigned long lastWaitingMessageAt = 0;

bool mqttAttempted = false;

unsigned long lastMqttAttemptAt = 0;

unsigned long mqttRetryMs = MQTT_RETRY_MS;

unsigned long lastHeartbeatAt = 0;

bool hasPendingDisplay = false;

messages::Display pendingDisplay;

bool showingDisplay = false;

unsigned long displayShownAt = 0;

bool idleShown = false;

bool idleShownOnline = false;

// Levé par la tâche SNTP à chaque synchronisation : le DS3231 est réglé ensuite dans loop(),
// pour ne jamais utiliser le bus I2C en même temps que l'écriture du tag.
volatile bool clockJustSynced = false;

bool clockIsSet()
{
	return time(nullptr) > EARLIEST_VALID_TIME;
}

bool readRtc(uint8_t firstRegister, uint8_t* values, uint8_t count)
{
	Wire.beginTransmission(RTC_ADDRESS);
	Wire.write(firstRegister);

	if (Wire.endTransmission() != 0 || Wire.requestFrom(RTC_ADDRESS, count) != count) {
		return false;
	}

	for (uint8_t i = 0; i < count; i++) {
		values[i] = Wire.read();
	}

	return true;
}

bool writeRtc(uint8_t firstRegister, const uint8_t* values, uint8_t count)
{
	Wire.beginTransmission(RTC_ADDRESS);
	Wire.write(firstRegister);
	Wire.write(values, count);

	return Wire.endTransmission() == 0;
}

// Au démarrage, l'ESP32 n'a pas l'heure. Le DS3231 l'a gardée sur sa pile : la borne écrit donc des
// jetons valables même sans Wi-Fi (BOR-09), et NTP la corrige dès que le réseau revient.
void restoreClock()
{
	uint8_t status = 0;
	rtc::Registers registers{};
	uint64_t seconds = 0;

	if (!readRtc(rtc::STATUS_REGISTER, &status, 1)) {
		Serial.println("Horloge DS3231 absente : l'heure viendra de NTP");
		return;
	}

	if (!rtc::isTrustworthy(status) || !readRtc(rtc::TIME_REGISTER, registers.data(), registers.size())
		|| !rtc::toUnix(registers, seconds) || seconds <= static_cast<uint64_t>(EARLIEST_VALID_TIME)) {
		Serial.println("Heure du DS3231 perdue ou jamais réglée : l'heure viendra de NTP");
		return;
	}

	const timeval now = {static_cast<time_t>(seconds), 0};
	settimeofday(&now, nullptr);
	Serial.println("Heure reprise du DS3231");
}

// Recopie l'heure NTP dans le DS3231 et efface son drapeau d'arrêt d'oscillateur.
void saveClock()
{
	const rtc::Registers registers = rtc::fromUnix(static_cast<uint64_t>(time(nullptr)));
	uint8_t status = 0;

	if (!writeRtc(rtc::TIME_REGISTER, registers.data(), registers.size()) || !readRtc(rtc::STATUS_REGISTER, &status, 1)) {
		Serial.println("Horloge DS3231 non réglée (absente ?)");
		return;
	}

	const uint8_t cleared = rtc::clearedStatus(status);

	if (cleared != status && !writeRtc(rtc::STATUS_REGISTER, &cleared, 1)) {
		Serial.println("Drapeau d'arrêt du DS3231 non effacé");
		return;
	}

	Serial.println("Horloge DS3231 réglée sur l'heure NTP");
}

void onClockSynced(timeval*)
{
	clockJustSynced = true;
}

void waitForClock()
{
	if (millis() - lastWaitingMessageAt < WAITING_MESSAGE_MS) {
		return;
	}

	lastWaitingMessageAt = millis();
	Serial.println(WiFi.status() == WL_CONNECTED ? "Heure en cours de synchronisation..." : "En attente du Wi-Fi...");
}

bool writeTag(const std::vector<uint8_t>& tag)
{
	if (tag.empty() || tag.size() + 2 > I2C_BUFFER_LENGTH) {
		Serial.println("Adresse du tag trop longue : vérifier NFC_URL_PREFIX");
		return false;
	}

	return st25dvBus::write(st25dv::USER_MEMORY, 0x0000, tag.data(), tag.size());
}

void writeToken()
{
	const time_t now = time(nullptr);
	const std::string scanToken = token::generate(BORNE_CODE, BORNE_SECRET, static_cast<uint64_t>(now));
	const std::string address = std::string(NFC_URL_PREFIX) + scanToken;

	tokenAttempted = true;
	lastTokenAt = millis();
	lastTokenTime = now;
	hasToken = writeTag(ndef::uriTag(address));

	Serial.printf(hasToken ? "Tag écrit : %s\n" : "Tag NFC non écrit (puce absente ou occupée) : %s\n", address.c_str());
}

// Appelé pendant mqtt.loop() : ne pas publier ici. L'écran est dessiné ensuite, dans updateScreen().
void receiveDisplay(String& topic, String& payload)
{
	messages::Display display;

	if (!messages::parseDisplay(std::string(payload.c_str(), payload.length()), display)) {
		Serial.println("Affichage illisible, ignoré");
		return;
	}

	if (clockIsSet() && !messages::isRecent(display, time(nullptr), DISPLAY_MAX_AGE_SECONDS)) {
		Serial.println("Affichage d'un scan trop ancien, ignoré");
		return;
	}

	Serial.printf("Affichage (%s) : %s\n", display.status.c_str(), display.message.c_str());

	pendingDisplay = display;
	hasPendingDisplay = true;
}

// Téléphone arrivé : on réveille l'écran et l'anneau se remplit. Reparti : nouveau jeton dans le tag.
void watchPhone()
{
	if (gpoPulsed) {
		gpoPulsed = false;
		lastPulseAt = millis();
	}

	const bool watching = phone.present() || millis() - lastPulseAt < FIELD_CHECK_WINDOW_MS;

	if (millis() - lastFieldPollAt < (watching ? FIELD_POLL_MS : FIELD_IDLE_POLL_MS)) {
		return;
	}

	lastFieldPollAt = millis();
	bool fieldOn = false;

	// Une puce qui ne répond pas un instant (occupée pendant que le téléphone la lit) ne change rien ;
	// une puce qui ne répond plus du tout finit par compter comme un départ.
	const presence::Event event = tagField::read(fieldOn) ? phone.update(fieldOn, millis()) : phone.noAnswer(millis());

	switch (event) {
	case presence::Event::Arrived:
		Serial.println("Téléphone posé");
		lastActivityAt = millis();
		screen::wake();
		ringAnimator.phoneArrived(millis());
		break;
	case presence::Event::Left:
		Serial.println("Téléphone reparti : nouveau jeton");
		lastActivityAt = millis();
		newTokenWanted = true;
		ringAnimator.phoneLeft();
		break;
	case presence::Event::None:
		break;
	}
}

// Montre la réponse du serveur pendant DISPLAY_DURATION_MS, puis revient à l'écran d'accueil.
void updateScreen()
{
	if (hasPendingDisplay) {
		hasPendingDisplay = false;
		screen::showDisplay(pendingDisplay);
		showingDisplay = true;
		displayShownAt = millis();
		ringAnimator.showResult(ring::resultFor(pendingDisplay.status), displayShownAt, DISPLAY_DURATION_MS);
		lastActivityAt = displayShownAt;
		return;
	}

	if (showingDisplay && millis() - displayShownAt < DISPLAY_DURATION_MS) {
		return;
	}

	const bool online = mqtt.connected();

	if (showingDisplay || !idleShown || online != idleShownOnline) {
		screen::showIdle(online);
		showingDisplay = false;
		idleShown = true;
		idleShownOnline = online;
	}

	// lastActivityAt vaut 0 au démarrage : le repos arrive aussi 2 minutes après l'allumage.
	// Jamais pendant qu'un téléphone est posé.
	if (!screen::isResting() && !phone.present() && millis() - lastActivityAt >= SCREEN_REST_AFTER_MS) {
		screen::rest();
		Serial.println("Écran au repos");
	}

	screen::animate();
}

// L'anneau suit l'écran : il baisse quand l'écran se met au repos.
void updateRing()
{
	ringAnimator.setResting(screen::isResting());
	ringLeds::show(ringAnimator.frame(millis()));
}

void publishOnline()
{
	mqtt.publish(STATE_TOPIC.c_str(), messages::online(FIRMWARE_VERSION).c_str(), true, QOS_AT_LEAST_ONCE);
	lastHeartbeatAt = millis();
}

// Une tentative bloque la boucle (au plus MQTT_CONNECT_TIMEOUT_SECONDS) : on l'évite pendant qu'un téléphone
// est posé, et on espace les tentatives tant que le broker ne répond pas.
void connectMqtt()
{
	if (phone.present() || (mqttAttempted && millis() - lastMqttAttemptAt < mqttRetryMs)) {
		return;
	}

	mqttAttempted = true;
	lastMqttAttemptAt = millis();

	if (!mqtt.connect(BORNE_CODE, BORNE_CODE, MQTT_ACCOUNT_PASSWORD.c_str())) {
		mqttRetryMs = std::min(mqttRetryMs * 2, MQTT_RETRY_MAX_MS);
		Serial.printf("Connexion au broker MQTT %s:%d refusée ou impossible (erreur %d, code %d)\n",
			MQTT_HOST, MQTT_PORT, static_cast<int>(mqtt.lastError()), static_cast<int>(mqtt.returnCode()));
#if MQTT_TLS
		char reason[128];

		if (network.lastError(reason, sizeof(reason)) != 0) {
			Serial.printf("TLS : %s\n", reason);
		}
#endif
		return;
	}

	mqttRetryMs = MQTT_RETRY_MS;
	Serial.println("Connectée au broker MQTT");
	mqtt.subscribe(DISPLAY_TOPIC.c_str(), QOS_AT_LEAST_ONCE);
	publishOnline();
}

void keepMqttConnected()
{
	if (WiFi.status() != WL_CONNECTED) {
		return;
	}

	// Le certificat du broker a des dates de validité : sans l'heure, la borne ne peut pas le vérifier.
	if (MQTT_TLS && !clockIsSet()) {
		return;
	}

	if (!mqtt.connected()) {
		connectMqtt();
		return;
	}

	mqtt.loop();

	if (millis() - lastHeartbeatAt >= HEARTBEAT_MS) {
		publishOnline();
	}
}

}

void setup()
{
	Serial.begin(115200);
	Serial.printf("Borne %s, firmware %s\n", BORNE_CODE, FIRMWARE_VERSION);

	screen::begin();
	ringLeds::begin();
	Wire.begin(I2C_SDA_PIN, I2C_SCL_PIN);
	restoreClock();

	// IO35 n'a pas de résistance de tirage interne : c'est celle de 10 kΩ qui la tient à 1 au repos.
	pinMode(GPO_PIN, INPUT);
	attachInterrupt(digitalPinToInterrupt(GPO_PIN), onGpoPulse, FALLING);

	WiFi.mode(WIFI_STA);
	WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
	sntp_set_time_sync_notification_cb(onClockSynced);
	configTime(0, 0, NTP_SERVER);

#if MQTT_TLS
	network.setCACert(MQTT_CA_CERT);
	network.setHandshakeTimeout(MQTT_HANDSHAKE_TIMEOUT_SECONDS);
#endif
	network.setTimeout(MQTT_CONNECT_TIMEOUT_SECONDS);

	mqtt.begin(MQTT_HOST, MQTT_PORT, network);
	mqtt.setKeepAlive(MQTT_KEEP_ALIVE_SECONDS);
	mqtt.setCleanSession(false);
	mqtt.setWill(STATE_TOPIC.c_str(), OFFLINE_MESSAGE.c_str(), true, QOS_AT_LEAST_ONCE);
	mqtt.onMessage(receiveDisplay);
}

void loop()
{
	if (clockJustSynced) {
		clockJustSynced = false;
		saveClock();
	}

	if (!tagProtected && (!tagProtectionAttempted || millis() - lastTagProtectionAt >= TAG_PROTECTION_RETRY_MS)) {
		tagProtectionAttempted = true;
		lastTagProtectionAt = millis();
		tagProtected = tagLock::protect(BORNE_SECRET);
	}

	watchPhone();
	keepMqttConnected();
	updateScreen();
	updateRing();

	if (!clockIsSet()) {
		waitForClock();
		return;
	}

	// Rien n'est écrit sous un téléphone : la puce occupée à programmer sa mémoire pourrait lui donner un mélange
	// de l'ancien et du nouveau jeton. Son départ écrit de toute façon un nouveau jeton.
	if (phone.present()) {
		return;
	}

	if (newTokenWanted && time(nullptr) != lastTokenTime) {
		newTokenWanted = false;
		writeToken();
		return;
	}

	if (!tokenAttempted || millis() - lastTokenAt >= (hasToken ? TOKEN_REFRESH_MS : TAG_RETRY_MS)) {
		writeToken();
	}
}
