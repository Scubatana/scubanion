#include "st25dv.h"

#include "sha256.h"

namespace st25dv {

namespace {

constexpr uint8_t PRESENT_CODE = 0x09;
constexpr uint8_t CHANGE_CODE = 0x07;

constexpr uint8_t RW_PROTECTION_MASK = 0x0C;
constexpr uint8_t PASSWORD_CONTROL_MASK = 0x03;

// Les fins de zone comptent en blocs de 32 octets.
constexpr uint32_t AREA_UNIT = 32;

// GPO_EN et FIELD_CHANGE_EN.
constexpr uint8_t FIELD_CHANGE_SIGNAL = 0x88;

PasswordFrame frame(const Password& password, uint8_t code)
{
	PasswordFrame result{};

	for (size_t i = 0; i < PASSWORD_SIZE; i++) {
		result[i] = password[i];
		result[PASSWORD_SIZE + 1 + i] = password[i];
	}

	result[PASSWORD_SIZE] = code;

	return result;
}

}

Password passwordFor(const std::string& secret)
{
	static const std::string PURPOSE = "nfc-i2c";
	uint8_t digest[token::SHA256_SIZE];

	token::hmacSha256(
		reinterpret_cast<const uint8_t*>(secret.data()), secret.size(),
		reinterpret_cast<const uint8_t*>(PURPOSE.data()), PURPOSE.size(),
		digest);

	Password password{};

	for (size_t i = 0; i < PASSWORD_SIZE; i++) {
		password[i] = digest[i];
	}

	return password;
}

PasswordFrame presentFrame(const Password& password)
{
	return frame(password, PRESENT_CODE);
}

PasswordFrame changeFrame(const Password& password)
{
	return frame(password, CHANGE_CODE);
}

bool rfWriteForbidden(uint8_t rfa1ss)
{
	return (rfa1ss & (RW_PROTECTION_MASK | PASSWORD_CONTROL_MASK)) == RW_PROTECTION_MASK;
}

uint8_t withRfWriteForbidden(uint8_t rfa1ss)
{
	return static_cast<uint8_t>((rfa1ss & ~(RW_PROTECTION_MASK | PASSWORD_CONTROL_MASK)) | RW_PROTECTION_MASK);
}

uint8_t lastAreaEnd(const MemorySize& memorySize)
{
	const uint32_t blocks = (static_cast<uint32_t>(memorySize[1]) << 8 | memorySize[0]) + 1;
	const uint32_t blockSize = static_cast<uint32_t>(memorySize[2]) + 1;

	return static_cast<uint8_t>(blocks * blockSize / AREA_UNIT - 1);
}

bool fieldChangeSignalled(uint8_t gpo1)
{
	return (gpo1 & FIELD_CHANGE_SIGNAL) == FIELD_CHANGE_SIGNAL;
}

uint8_t withFieldChangeSignalled(uint8_t gpo1)
{
	return static_cast<uint8_t>(gpo1 | FIELD_CHANGE_SIGNAL);
}

bool configurationLocked(uint8_t lockCfg)
{
	return (lockCfg & 0x01) == 0x01;
}

bool sessionOpen(uint8_t i2cSsoDyn)
{
	return (i2cSsoDyn & 0x01) == 0x01;
}

bool fieldOn(uint8_t ehCtrlDyn)
{
	return (ehCtrlDyn & 0x04) == 0x04;
}

}
