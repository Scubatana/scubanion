<?php

namespace Tests\Feature\Encounters;

use App\Models\Block;
use App\Models\Companion;
use App\Models\Encounter;
use App\Models\Passage;
use App\Models\Place;
use App\Models\QuestBan;
use App\Models\Terminal;
use App\Models\User;
use App\Services\EncounterService;
use App\Services\QuestEngine;
use App\Services\TerminalDisplay;
use App\Services\TerminalTokenService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Exceptions;
use Laravel\Sanctum\Sanctum;
use RuntimeException;
use Tests\TestCase;

class BorneEncounterTest extends TestCase
{
	use RefreshDatabase;

	private Terminal $terminal;

	private User $lea;

	private User $noe;

	protected function setUp(): void
	{
		parent::setUp();

		$this->travelTo('2026-12-08 15:00:00');
		$castle = Place::factory()->create(['latitude' => 43.6953, 'longitude' => 7.2806, 'radius_m' => 100]);
		$this->terminal = Terminal::factory()->create(['code' => 'chateau-01', 'name' => 'Borne du Château', 'place_id' => $castle->id]);
		$this->lea = User::factory()->create(['pseudo' => 'Lea']);
		$this->noe = User::factory()->create(['pseudo' => 'Noe']);
		$this->mock(TerminalDisplay::class)->shouldReceive('show')->byDefault();
	}

	private function pass(User $player, ?string $scannedAt = null, ?Terminal $terminal = null)
	{
		Sanctum::actingAs($player);
		$at = $scannedAt === null ? now() : now()->parse($scannedAt);
		$token = app(TerminalTokenService::class)->generate($terminal ?? $this->terminal, $at);

		return $this->postJson('/api/me/passages', ['token' => $token, 'latitude' => 43.6954, 'longitude' => 7.2806, 'accuracy_m' => 10, 'recorded_at' => $at->toIso8601String()]);
	}

	public function test_two_players_at_the_same_terminal_within_ten_minutes_meet(): void
	{
		$this->pass($this->noe, '2026-12-08 14:52:00')->assertOk();
		$this->pass($this->lea)->assertOk();

		$encounter = Encounter::sole();
		$this->assertSame('2026-12-08 15:00:00', $encounter->met_at->toDateTimeString());
		$this->assertSame('spv0td', $encounter->zone);
		$this->assertTrue($encounter->isValidated());
		$this->assertTrue(Encounter::between($this->lea, $this->noe)->exists());
	}

	public function test_meeting_at_a_terminal_adds_the_encounter_bonus_to_the_passage_reward(): void
	{
		Companion::factory()->for($this->lea)->create();
		Companion::factory()->for($this->noe)->create();

		$this->pass($this->noe, '2026-12-08 14:52:00')->assertOk()->assertJsonPath('companion.xp', 100);
		$this->pass($this->lea)->assertOk()->assertJsonPath('reward_xp', 100)->assertJsonPath('companion.xp', 100 + 50);

		$this->assertSame(100 + 50, $this->noe->companion()->sole()->xp);
	}

	public function test_two_passages_more_than_ten_minutes_apart_are_not_an_encounter(): void
	{
		$this->pass($this->noe, '2026-12-08 14:49:00')->assertOk();
		$this->pass($this->lea)->assertOk();

		$this->assertSame(0, Encounter::count());
	}

	public function test_two_different_terminals_are_not_an_encounter(): void
	{
		$this->pass($this->noe, '2026-12-08 14:58:00', Terminal::factory()->create(['code' => 'port-01']))->assertOk();
		$this->pass($this->lea)->assertOk();

		$this->assertSame(0, Encounter::count());
	}

	public function test_a_passage_sent_later_counts_at_the_time_it_was_scanned(): void
	{
		$this->pass($this->noe, '2026-12-08 09:00:00')->assertOk();
		$this->pass($this->lea, '2026-12-08 09:05:00')->assertOk();
		$this->pass($this->noe, '2026-12-08 12:00:00')->assertOk();

		$encounter = Encounter::sole();
		$this->assertSame('2026-12-08 09:05:00', $encounter->met_at->toDateTimeString());
	}

	public function test_a_player_banned_for_cheating_meets_nobody_at_a_terminal(): void
	{
		$this->pass($this->noe, '2026-12-08 14:58:00')->assertOk();
		QuestBan::factory()->for($this->noe)->create(['starts_at' => now(), 'ends_at' => now()->addDay()]);
		$this->pass($this->lea)->assertOk();

		$this->assertSame(0, Encounter::count());
	}

	public function test_blocked_players_do_not_meet_at_a_terminal(): void
	{
		Block::create(['user_id' => $this->lea->id, 'blocked_id' => $this->noe->id]);

		$this->pass($this->noe, '2026-12-08 14:58:00')->assertOk();
		$this->pass($this->lea)->assertOk();

		$this->assertSame(0, Encounter::count());
	}

	public function test_a_failing_refresh_never_stops_the_other_encounters(): void
	{
		Exceptions::fake();
		$this->mock(QuestEngine::class)->shouldReceive('refreshPlayer')->andThrow(new RuntimeException('panne'));
		Companion::factory()->for($this->lea)->create();
		$mia = User::factory()->create(['pseudo' => 'Mia']);

		$this->pass($this->noe, '2026-12-08 14:52:00')->assertOk();
		$this->pass($mia, '2026-12-08 14:55:00')->assertOk();
		$this->pass($this->lea)->assertOk()->assertJsonPath('companion.xp', 100 + 50 + 50);

		$this->assertSame(2, Encounter::involving($this->lea)->count());
		Exceptions::assertReported(RuntimeException::class);
	}

	public function test_meeting_several_players_at_once_recalculates_each_player_only_once(): void
	{
		$mia = User::factory()->create(['pseudo' => 'Mia']);
		$this->pass($this->noe, '2026-12-08 14:52:00')->assertOk();
		$this->pass($mia, '2026-12-08 14:55:00')->assertOk();
		$this->pass($this->lea)->assertOk();
		Encounter::query()->delete();
		$this->mock(QuestEngine::class)->shouldReceive('refreshPlayer')->times(3);

		app(EncounterService::class)->meetAtTerminal(Passage::where('user_id', $this->lea->id)->sole());

		$this->assertSame(2, Encounter::involving($this->lea)->count());
	}

	public function test_a_failing_encounter_never_fails_the_passage(): void
	{
		Exceptions::fake();
		$this->mock(EncounterService::class)->shouldReceive('meetAtTerminal')->once()->andThrow(new RuntimeException('panne'));

		$this->pass($this->lea)->assertOk()->assertJsonPath('terminal.code', 'chateau-01');

		$this->assertSame(1, Passage::count());
		Exceptions::assertReported(RuntimeException::class);
	}
}
