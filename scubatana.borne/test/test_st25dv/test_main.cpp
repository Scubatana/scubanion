#include <unity.h>

#include "st25dv.h"

void setUp() {}

void tearDown() {}

// Valeurs de référence : printf 'nfc-i2c' | openssl dgst -sha256 -hmac '<secret>', 8 premiers octets.
void test_the_i2c_password_is_derived_from_the_secret()
{
	const st25dv::Password expected{ 0x42, 0x8C, 0xEB, 0xE4, 0x30, 0xF6, 0x60, 0x49 };
	const st25dv::Password other{ 0x39, 0x30, 0x5D, 0x86, 0x2A, 0xB0, 0xD7, 0x6B };

	TEST_ASSERT_EQUAL_HEX8_ARRAY(expected.data(), st25dv::passwordFor("secret-de-test-scubanion").data(), st25dv::PASSWORD_SIZE);
	TEST_ASSERT_EQUAL_HEX8_ARRAY(other.data(), st25dv::passwordFor("un-autre-secret").data(), st25dv::PASSWORD_SIZE);
}

void test_the_derived_password_is_never_the_factory_one()
{
	TEST_ASSERT_FALSE(st25dv::passwordFor("secret-de-test-scubanion") == st25dv::FACTORY_PASSWORD);
}

void test_presenting_a_password_repeats_it_around_code_09()
{
	const st25dv::Password password{ 1, 2, 3, 4, 5, 6, 7, 8 };
	const uint8_t expected[] = { 1, 2, 3, 4, 5, 6, 7, 8, 0x09, 1, 2, 3, 4, 5, 6, 7, 8 };

	TEST_ASSERT_EQUAL_HEX8_ARRAY(expected, st25dv::presentFrame(password).data(), sizeof(expected));
}

void test_changing_the_password_uses_code_07()
{
	const st25dv::Password password{ 1, 2, 3, 4, 5, 6, 7, 8 };
	const uint8_t expected[] = { 1, 2, 3, 4, 5, 6, 7, 8, 0x07, 1, 2, 3, 4, 5, 6, 7, 8 };

	TEST_ASSERT_EQUAL_HEX8_ARRAY(expected, st25dv::changeFrame(password).data(), sizeof(expected));
}

void test_area_1_is_protected_only_with_write_forbidden_and_no_rf_password()
{
	TEST_ASSERT_FALSE(st25dv::rfWriteForbidden(0x00));
	TEST_ASSERT_FALSE(st25dv::rfWriteForbidden(0x04));
	TEST_ASSERT_FALSE(st25dv::rfWriteForbidden(0x0D));
	TEST_ASSERT_TRUE(st25dv::rfWriteForbidden(0x0C));
}

void test_protecting_area_1_keeps_the_other_bits()
{
	TEST_ASSERT_EQUAL_HEX8(0x0C, st25dv::withRfWriteForbidden(0x00));
	TEST_ASSERT_EQUAL_HEX8(0x0C, st25dv::withRfWriteForbidden(0x05));
	TEST_ASSERT_EQUAL_HEX8(0xFC, st25dv::withRfWriteForbidden(0xF3));
}

void test_lock_and_session_bits()
{
	TEST_ASSERT_TRUE(st25dv::configurationLocked(0x01));
	TEST_ASSERT_FALSE(st25dv::configurationLocked(0x00));
	TEST_ASSERT_TRUE(st25dv::sessionOpen(0x01));
	TEST_ASSERT_FALSE(st25dv::sessionOpen(0x00));
}

void test_the_field_bit_says_whether_a_phone_powers_the_chip()
{
	TEST_ASSERT_TRUE(st25dv::fieldOn(0x04));
	TEST_ASSERT_TRUE(st25dv::fieldOn(0x0C));
	TEST_ASSERT_FALSE(st25dv::fieldOn(0x08));
	TEST_ASSERT_FALSE(st25dv::fieldOn(0x00));
}

// MEM_SIZE des trois tailles de ST25DV : 512 blocs de 4 octets pour le 16K (celui de la borne),
// 128 pour le 04K, 2 048 pour le 64K.
void test_the_last_area_end_covers_the_whole_memory()
{
	TEST_ASSERT_EQUAL_HEX8(0x3F, st25dv::lastAreaEnd({ 0xFF, 0x01, 0x03 }));
	TEST_ASSERT_EQUAL_HEX8(0x0F, st25dv::lastAreaEnd({ 0x7F, 0x00, 0x03 }));
	TEST_ASSERT_EQUAL_HEX8(0xFF, st25dv::lastAreaEnd({ 0xFF, 0x07, 0x03 }));
}

// Réglage d'usine 0x88, lu sur la puce de la borne le 15/12/2026.
void test_gpo_signals_field_changes_only_with_both_bits()
{
	TEST_ASSERT_TRUE(st25dv::fieldChangeSignalled(0x88));
	TEST_ASSERT_TRUE(st25dv::fieldChangeSignalled(0xFF));
	TEST_ASSERT_FALSE(st25dv::fieldChangeSignalled(0x08));
	TEST_ASSERT_FALSE(st25dv::fieldChangeSignalled(0x80));
	TEST_ASSERT_EQUAL_HEX8(0x88, st25dv::withFieldChangeSignalled(0x00));
	TEST_ASSERT_EQUAL_HEX8(0xC9, st25dv::withFieldChangeSignalled(0x41));
}

int main()
{
	UNITY_BEGIN();
	RUN_TEST(test_the_i2c_password_is_derived_from_the_secret);
	RUN_TEST(test_the_derived_password_is_never_the_factory_one);
	RUN_TEST(test_presenting_a_password_repeats_it_around_code_09);
	RUN_TEST(test_changing_the_password_uses_code_07);
	RUN_TEST(test_area_1_is_protected_only_with_write_forbidden_and_no_rf_password);
	RUN_TEST(test_protecting_area_1_keeps_the_other_bits);
	RUN_TEST(test_lock_and_session_bits);
	RUN_TEST(test_the_field_bit_says_whether_a_phone_powers_the_chip);
	RUN_TEST(test_the_last_area_end_covers_the_whole_memory);
	RUN_TEST(test_gpo_signals_field_changes_only_with_both_bits);

	return UNITY_END();
}
