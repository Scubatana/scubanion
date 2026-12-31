#include <unity.h>

#include "presence.h"

using presence::Detector;
using presence::Event;

namespace {

constexpr uint32_t DELAY = Detector::LEAVE_DELAY_MS;

}

void setUp() {}

void tearDown() {}

void test_nothing_happens_without_a_phone()
{
	Detector detector;

	TEST_ASSERT_TRUE(detector.update(false, 0) == Event::None);
	TEST_ASSERT_TRUE(detector.update(false, 10000) == Event::None);
	TEST_ASSERT_FALSE(detector.present());
}

void test_a_phone_arrives_as_soon_as_the_field_appears()
{
	Detector detector;

	TEST_ASSERT_TRUE(detector.update(true, 100) == Event::Arrived);
	TEST_ASSERT_TRUE(detector.present());
	TEST_ASSERT_TRUE(detector.update(true, 200) == Event::None);
}

void test_a_phone_leaves_after_the_delay_without_field()
{
	Detector detector;
	detector.update(true, 0);

	TEST_ASSERT_TRUE(detector.update(false, 1000) == Event::None);
	TEST_ASSERT_TRUE(detector.update(false, 1000 + DELAY - 1) == Event::None);
	TEST_ASSERT_TRUE(detector.update(false, 1000 + DELAY) == Event::Left);
	TEST_ASSERT_FALSE(detector.present());
	TEST_ASSERT_TRUE(detector.update(false, 1000 + 3 * DELAY) == Event::None);
}

// Pendant une lecture, le téléphone coupe parfois son champ une seconde : ce n'est pas un départ.
void test_a_short_gap_in_the_field_does_not_count_as_leaving()
{
	Detector detector;
	detector.update(true, 0);

	TEST_ASSERT_TRUE(detector.update(false, 1000) == Event::None);
	TEST_ASSERT_TRUE(detector.update(true, 2000) == Event::None);
	TEST_ASSERT_TRUE(detector.update(false, 3000) == Event::None);
	TEST_ASSERT_TRUE(detector.update(false, 3000 + DELAY - 1) == Event::None);
	TEST_ASSERT_TRUE(detector.update(false, 3000 + DELAY) == Event::Left);
}

void test_millis_wrapping_around_is_handled()
{
	Detector detector;
	detector.update(true, 0xFFFFFF00);

	TEST_ASSERT_TRUE(detector.update(false, 0xFFFFFF80) == Event::None);
	TEST_ASSERT_TRUE(detector.update(false, 0xFFFFFF80 + DELAY) == Event::Left);
}

// Une puce qui ne répond plus du tout ne doit pas laisser la borne croire qu'un téléphone est posé pour toujours.
void test_a_silent_chip_ends_the_visit_after_the_silence_delay()
{
	Detector detector;
	detector.update(true, 1000);

	TEST_ASSERT_TRUE(detector.noAnswer(1100) == Event::None);
	TEST_ASSERT_TRUE(detector.noAnswer(1000 + Detector::SILENCE_DELAY_MS - 1) == Event::None);
	TEST_ASSERT_TRUE(detector.present());
	TEST_ASSERT_TRUE(detector.noAnswer(1000 + Detector::SILENCE_DELAY_MS) == Event::Left);
	TEST_ASSERT_FALSE(detector.present());
	TEST_ASSERT_TRUE(detector.noAnswer(1000 + 2 * Detector::SILENCE_DELAY_MS) == Event::None);
}

// La puce occupée par une lecture refuse l'I2C un instant : chaque réponse relance le délai.
void test_short_silences_do_not_end_the_visit()
{
	Detector detector;
	detector.update(true, 0);

	TEST_ASSERT_TRUE(detector.noAnswer(5000) == Event::None);
	TEST_ASSERT_TRUE(detector.update(true, 6000) == Event::None);
	TEST_ASSERT_TRUE(detector.noAnswer(6000 + Detector::SILENCE_DELAY_MS - 1) == Event::None);
	TEST_ASSERT_TRUE(detector.present());
}

void test_a_silent_chip_without_a_phone_changes_nothing()
{
	Detector detector;

	TEST_ASSERT_TRUE(detector.noAnswer(Detector::SILENCE_DELAY_MS * 3) == Event::None);
	TEST_ASSERT_FALSE(detector.present());
}

// Après un départ forcé, un champ qui revient est une nouvelle arrivée.
void test_a_phone_can_arrive_again_after_a_silence()
{
	Detector detector;
	detector.update(true, 0);
	detector.noAnswer(Detector::SILENCE_DELAY_MS);

	TEST_ASSERT_TRUE(detector.update(true, Detector::SILENCE_DELAY_MS + 100) == Event::Arrived);
}

int main()
{
	UNITY_BEGIN();
	RUN_TEST(test_nothing_happens_without_a_phone);
	RUN_TEST(test_a_phone_arrives_as_soon_as_the_field_appears);
	RUN_TEST(test_a_phone_leaves_after_the_delay_without_field);
	RUN_TEST(test_a_short_gap_in_the_field_does_not_count_as_leaving);
	RUN_TEST(test_millis_wrapping_around_is_handled);
	RUN_TEST(test_a_silent_chip_ends_the_visit_after_the_silence_delay);
	RUN_TEST(test_short_silences_do_not_end_the_visit);
	RUN_TEST(test_a_silent_chip_without_a_phone_changes_nothing);
	RUN_TEST(test_a_phone_can_arrive_again_after_a_silence);

	return UNITY_END();
}
