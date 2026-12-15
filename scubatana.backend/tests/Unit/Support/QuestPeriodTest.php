<?php

namespace Tests\Unit\Support;

use App\Enums\QuestRepeat;
use App\Support\QuestPeriod;
use Carbon\CarbonImmutable;
use Tests\TestCase;

class QuestPeriodTest extends TestCase
{
	private const PARIS = 'Europe/Paris';

	protected function setUp(): void
	{
		parent::setUp();

		config(['app.timezone' => self::PARIS]);
	}

	public function test_a_one_time_quest_has_a_single_period_that_never_ends(): void
	{
		$period = QuestPeriod::at(QuestRepeat::Once, $this->paris('2026-12-15 14:00'));

		$this->assertSame('once', $period->key);
		$this->assertNull($period->endsAt);
	}

	public function test_a_daily_quest_lasts_until_midnight(): void
	{
		$period = QuestPeriod::at(QuestRepeat::Daily, $this->paris('2026-12-15 14:00'));

		$this->assertSame('2026-12-15', $period->key);
		$this->assertEndsAt('2026-12-16 00:00', $period);
	}

	public function test_a_daily_quest_follows_the_paris_day_and_not_the_utc_day(): void
	{
		// 23 h 30 UTC, c'est déjà 0 h 30 le lendemain à Paris.
		$period = QuestPeriod::at(QuestRepeat::Daily, CarbonImmutable::parse('2026-12-15 23:30', 'UTC'));

		$this->assertSame('2026-12-16', $period->key);
		$this->assertEndsAt('2026-12-17 00:00', $period);
	}

	public function test_a_weekly_quest_lasts_until_next_monday(): void
	{
		$period = QuestPeriod::at(QuestRepeat::Weekly, $this->paris('2026-12-15 14:00'));

		$this->assertSame('2026-W51', $period->key);
		$this->assertEndsAt('2026-12-21 00:00', $period);
	}

	public function test_sunday_evening_still_belongs_to_the_current_week(): void
	{
		$period = QuestPeriod::at(QuestRepeat::Weekly, $this->paris('2026-12-20 23:59'));

		$this->assertSame('2026-W51', $period->key);
		$this->assertEndsAt('2026-12-21 00:00', $period);
	}

	public function test_new_year_s_day_belongs_to_the_last_week_of_the_previous_year(): void
	{
		// Le 01/01/2027 est un vendredi : en numérotation ISO, il fait partie de la semaine 53 de 2026.
		$period = QuestPeriod::at(QuestRepeat::Weekly, $this->paris('2027-01-01 10:00'));

		$this->assertSame('2026-W53', $period->key);
		$this->assertEndsAt('2027-01-04 00:00', $period);
	}

	private function paris(string $moment): CarbonImmutable
	{
		return CarbonImmutable::parse($moment, self::PARIS);
	}

	private function assertEndsAt(string $expected, QuestPeriod $period): void
	{
		$this->assertNotNull($period->endsAt);
		$this->assertTrue(
			$period->endsAt->equalTo($this->paris($expected)),
			"La période devait finir le {$expected} (Paris), elle finit le {$period->endsAt->setTimezone(self::PARIS)}.",
		);
	}
}
