#include <unity.h>

#include "ring.h"

using ring::Animator;
using ring::Color;
using ring::Frame;
using ring::Result;

namespace {

constexpr uint32_t RESULT_MS = 8000;

bool uniform(const Frame& frame)
{
	for (const Color& color : frame) {
		if (color != frame[0]) {
			return false;
		}
	}

	return true;
}

uint32_t brightness(const Color& color)
{
	return color.r + color.g + color.b;
}

size_t countOf(const Frame& frame, const Color& color)
{
	size_t count = 0;

	for (const Color& each : frame) {
		count += each == color ? 1 : 0;
	}

	return count;
}

Frame filledWith(Color color)
{
	Frame frame;
	frame.fill(color);
	return frame;
}

}

void setUp() {}

void tearDown() {}

void test_the_idle_ring_breathes_without_going_dark()
{
	Animator animator;
	const Frame low = animator.frame(0);
	const Frame high = animator.frame(Animator::BREATH_PERIOD_MS / 2);

	TEST_ASSERT_TRUE(uniform(low));
	TEST_ASSERT_TRUE(uniform(high));
	TEST_ASSERT_GREATER_THAN(0, brightness(low[0]));
	TEST_ASSERT_GREATER_THAN(brightness(low[0]), brightness(high[0]));
	TEST_ASSERT_TRUE(animator.frame(Animator::BREATH_PERIOD_MS) == low);
}

void test_the_resting_ring_is_steady_and_dimmer()
{
	Animator animator;
	const Frame awake = animator.frame(0);

	animator.setResting(true);
	const Frame resting = animator.frame(0);

	TEST_ASSERT_TRUE(animator.frame(Animator::BREATH_PERIOD_MS / 2) == resting);
	TEST_ASSERT_GREATER_THAN(0, brightness(resting[0]));
	// Nettement plus sombre que le bas de la respiration, pour qu'on voie la différence.
	TEST_ASSERT_LESS_THAN(brightness(awake[0]) / 2, brightness(resting[0]));

	animator.setResting(false);
	TEST_ASSERT_TRUE(animator.frame(0) == awake);
}

void test_the_ring_fills_while_a_phone_is_on_it()
{
	Animator animator;
	animator.phoneArrived(1000);

	const Frame full = animator.frame(1000 + Animator::FILL_MS);
	const Color fill = full[0];

	TEST_ASSERT_TRUE(uniform(full));
	TEST_ASSERT_EQUAL(0, countOf(animator.frame(1000), fill));
	TEST_ASSERT_EQUAL(12, countOf(animator.frame(1000 + Animator::FILL_MS / 2), fill));
	TEST_ASSERT_TRUE(animator.frame(1000 + 60000) == full);
}

void test_the_ring_fills_in_order()
{
	Animator animator;
	animator.phoneArrived(0);

	const Color fill = animator.frame(Animator::FILL_MS)[0];
	const Frame half = animator.frame(Animator::FILL_MS / 2);

	TEST_ASSERT_TRUE(half[0] == fill);
	TEST_ASSERT_TRUE(half[11] == fill);
	TEST_ASSERT_TRUE(half[12] != fill);
	TEST_ASSERT_TRUE(half[23] != fill);
}

void test_the_ring_breathes_again_when_the_phone_leaves()
{
	Animator animator;
	const Frame idle = animator.frame(5000);

	animator.phoneArrived(1000);
	animator.phoneLeft();

	TEST_ASSERT_TRUE(animator.frame(5000) == idle);
}

void test_a_reward_turns_the_ring_green_then_fades_back()
{
	Animator animator;
	animator.showResult(Result::Rewarded, 1000, RESULT_MS);
	const Frame shown = animator.frame(1000);

	TEST_ASSERT_TRUE(uniform(shown));
	TEST_ASSERT_GREATER_THAN(shown[0].r, shown[0].g);
	TEST_ASSERT_GREATER_THAN(shown[0].b, shown[0].g);
	TEST_ASSERT_TRUE(animator.frame(1000 + RESULT_MS - Animator::FADE_MS) == shown);

	const Frame fading = animator.frame(1000 + RESULT_MS - Animator::FADE_MS / 2);
	TEST_ASSERT_TRUE(fading != shown);

	Animator idle;
	TEST_ASSERT_TRUE(animator.frame(1000 + RESULT_MS) == idle.frame(1000 + RESULT_MS));
}

void test_an_already_counted_visit_turns_the_ring_orange()
{
	Animator animator;
	animator.showResult(Result::AlreadyRewarded, 0, RESULT_MS);
	const Color shown = animator.frame(0)[0];

	TEST_ASSERT_GREATER_THAN(shown.g, shown.r);
	TEST_ASSERT_GREATER_THAN(shown.b, shown.g);
}

void test_the_answer_shows_even_with_the_phone_still_on_the_ring()
{
	Animator animator;
	animator.phoneArrived(0);
	const Frame full = animator.frame(Animator::FILL_MS);

	animator.showResult(Result::Rewarded, 3000, RESULT_MS);

	TEST_ASSERT_TRUE(animator.frame(3000) != full);
	TEST_ASSERT_TRUE(animator.frame(3000 + RESULT_MS) == full);
}

void test_an_unknown_answer_changes_nothing()
{
	Animator animator;
	const Frame idle = animator.frame(1000);

	animator.showResult(ring::resultFor("autre"), 0, RESULT_MS);

	TEST_ASSERT_TRUE(animator.frame(1000) == idle);
	TEST_ASSERT_TRUE(ring::resultFor("rewarded") == Result::Rewarded);
	TEST_ASSERT_TRUE(ring::resultFor("already_rewarded") == Result::AlreadyRewarded);
}

void test_the_current_estimate_counts_every_channel()
{
	TEST_ASSERT_EQUAL(24, ring::estimatedMilliamps(filledWith({})));
	TEST_ASSERT_EQUAL(24 * 60 + 24, ring::estimatedMilliamps(filledWith({255, 255, 255})));
	TEST_ASSERT_EQUAL(24 * 20 + 24, ring::estimatedMilliamps(filledWith({255, 0, 0})));
}

void test_a_bright_frame_is_dimmed_under_the_limit()
{
	const Frame white = filledWith({255, 255, 255});
	const Frame dimmed = ring::limited(white, ring::MAX_MILLIAMPS);

	TEST_ASSERT_LESS_OR_EQUAL(ring::MAX_MILLIAMPS, ring::estimatedMilliamps(dimmed));
	TEST_ASSERT_TRUE(uniform(dimmed));
	TEST_ASSERT_EQUAL(dimmed[0].r, dimmed[0].g);
	TEST_ASSERT_GREATER_THAN(0, dimmed[0].r);

	const Frame dim = filledWith({10, 20, 30});
	TEST_ASSERT_TRUE(ring::limited(dim, ring::MAX_MILLIAMPS) == dim);
}

void test_every_animation_stays_under_the_limit()
{
	Animator idle;
	Animator filling;
	Animator rewarded;
	Animator already;

	filling.phoneArrived(0);
	rewarded.showResult(Result::Rewarded, 0, RESULT_MS);
	already.showResult(Result::AlreadyRewarded, 0, RESULT_MS);

	for (uint32_t now = 0; now < 10000; now += 50) {
		TEST_ASSERT_LESS_OR_EQUAL(ring::MAX_MILLIAMPS, ring::estimatedMilliamps(idle.frame(now)));
		TEST_ASSERT_LESS_OR_EQUAL(ring::MAX_MILLIAMPS, ring::estimatedMilliamps(filling.frame(now)));
		TEST_ASSERT_LESS_OR_EQUAL(ring::MAX_MILLIAMPS, ring::estimatedMilliamps(rewarded.frame(now)));
		TEST_ASSERT_LESS_OR_EQUAL(ring::MAX_MILLIAMPS, ring::estimatedMilliamps(already.frame(now)));
	}
}

void test_millis_wrapping_around_does_not_break_the_fill()
{
	Animator animator;
	const uint32_t justBeforeWrap = UINT32_MAX - 100;
	animator.phoneArrived(justBeforeWrap);

	const Color fill = animator.frame(justBeforeWrap + Animator::FILL_MS)[0];

	TEST_ASSERT_EQUAL(24, countOf(animator.frame(justBeforeWrap + Animator::FILL_MS), fill));
	TEST_ASSERT_EQUAL(0, countOf(animator.frame(justBeforeWrap), fill));
}

int main()
{
	UNITY_BEGIN();
	RUN_TEST(test_the_idle_ring_breathes_without_going_dark);
	RUN_TEST(test_the_resting_ring_is_steady_and_dimmer);
	RUN_TEST(test_the_ring_fills_while_a_phone_is_on_it);
	RUN_TEST(test_the_ring_fills_in_order);
	RUN_TEST(test_the_ring_breathes_again_when_the_phone_leaves);
	RUN_TEST(test_a_reward_turns_the_ring_green_then_fades_back);
	RUN_TEST(test_an_already_counted_visit_turns_the_ring_orange);
	RUN_TEST(test_the_answer_shows_even_with_the_phone_still_on_the_ring);
	RUN_TEST(test_an_unknown_answer_changes_nothing);
	RUN_TEST(test_the_current_estimate_counts_every_channel);
	RUN_TEST(test_a_bright_frame_is_dimmed_under_the_limit);
	RUN_TEST(test_every_animation_stays_under_the_limit);
	RUN_TEST(test_millis_wrapping_around_does_not_break_the_fill);

	return UNITY_END();
}
