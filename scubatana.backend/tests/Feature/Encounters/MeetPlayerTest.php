<?php

namespace Tests\Feature\Encounters;

use App\Enums\Ambition;
use App\Models\Block;
use App\Models\Companion;
use App\Models\Encounter;
use App\Models\Quest;
use App\Models\QuestBan;
use App\Models\QuestTask;
use App\Models\TaskType;
use App\Models\User;
use App\Models\UserPosition;
use App\Services\EncounterService;
use App\Services\FriendQrService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class MeetPlayerTest extends TestCase
{
	use RefreshDatabase;

	private const HERE = ['latitude' => 43.6953, 'longitude' => 7.2806];

	private User $lea;

	private User $noe;

	protected function setUp(): void
	{
		parent::setUp();

		$this->travelTo('2026-12-08 15:00:00');
		$this->lea = User::factory()->create(['pseudo' => 'Lea', 'ambition' => Ambition::MeetPeople, 'created_at' => '2026-09-01 10:00:00']);
		$this->noe = User::factory()->create(['pseudo' => 'Noe', 'ambition' => Ambition::MeetPeople, 'created_at' => '2026-09-01 10:00:00']);
		Companion::factory()->for($this->lea)->create();
		Companion::factory()->for($this->noe)->create();
	}

	private function noeQr(string $purpose = FriendQrService::ENCOUNTER): string
	{
		return app(FriendQrService::class)->issue($this->noe, $purpose)['token'];
	}

	private function locate(User $player, float $latitude, float $longitude, array $extra = []): void
	{
		UserPosition::factory()->for($player)->create(['latitude' => $latitude, 'longitude' => $longitude, 'accuracy_m' => null, 'mocked' => false, 'recorded_at' => now()->subMinute(), ...$extra]);
	}

	private function meet(string $token, array $position = [])
	{
		Sanctum::actingAs($this->lea);

		return $this->postJson('/api/me/encounters', ['token' => $token, ...$position]);
	}

	private function assertTooFar($response): void
	{
		$response->assertUnprocessable()->assertJsonValidationErrors(['position' => EncounterService::TOO_FAR]);
		$this->assertSame(0, Encounter::count());
	}

	public function test_a_player_gets_an_encounter_qr_valid_for_a_minute(): void
	{
		Sanctum::actingAs($this->noe);

		$this->getJson('/api/me/encounters/qr')
			->assertOk()
			->assertJsonPath('expires_at', '2026-12-08T15:01:00+01:00')
			->assertJsonStructure(['token', 'expires_at']);
	}

	public function test_a_player_without_a_profile_cannot_meet_anyone(): void
	{
		$this->lea->update(['pseudo' => null]);

		Sanctum::actingAs($this->lea);
		$this->getJson('/api/me/encounters/qr')->assertConflict();
		$this->meet($this->noeQr(), self::HERE)->assertConflict();
	}

	public function test_two_players_close_to_each_other_meet(): void
	{
		$this->locate($this->noe, 43.6954, 7.2807);

		$this->meet($this->noeQr(), [...self::HERE, 'accuracy_m' => 8])
			->assertCreated()
			->assertJsonPath('player', ['pseudo' => 'Noe'])
			->assertJsonPath('met_at', '2026-12-08T15:00:00+01:00')
			->assertJsonPath('new', true)
			->assertJsonPath('reward_xp', 50)
			->assertJsonPath('companion.xp', 50);

		$encounter = Encounter::sole();
		$this->assertSame([min($this->lea->id, $this->noe->id), max($this->lea->id, $this->noe->id)], [$encounter->user_id, $encounter->other_user_id]);
		$this->assertSame('spv0td', $encounter->zone);
		$this->assertTrue($encounter->isValidated());
	}

	public function test_two_players_too_far_apart_do_not_meet(): void
	{
		$this->locate($this->noe, 43.6973, 7.2806);

		$this->assertTooFar($this->meet($this->noeQr(), self::HERE));
	}

	public function test_the_gps_accuracy_widens_the_distance_but_only_up_to_a_limit(): void
	{
		$this->locate($this->noe, 43.6968, 7.2806, ['accuracy_m' => 40]);

		$this->assertTooFar($this->meet($this->noeQr(), [...self::HERE, 'accuracy_m' => 5]));

		UserPosition::where('user_id', $this->noe->id)->update(['latitude' => 43.6971, 'accuracy_m' => 5000]);
		$this->assertTooFar($this->meet($this->noeQr(), [...self::HERE, 'accuracy_m' => 5000]));

		UserPosition::where('user_id', $this->noe->id)->update(['latitude' => 43.6968, 'accuracy_m' => 40]);
		$this->meet($this->noeQr(), [...self::HERE, 'accuracy_m' => 30])->assertCreated();
	}

	public function test_the_scanner_needs_a_recent_position(): void
	{
		$this->locate($this->noe, 43.6954, 7.2807);
		$this->locate($this->lea, 43.6953, 7.2806, ['recorded_at' => now()->subMinutes(11)]);

		$this->meet($this->noeQr())
			->assertUnprocessable()
			->assertJsonValidationErrors(['position' => EncounterService::LOCATE_YOURSELF]);
	}

	public function test_the_scanned_player_needs_a_recent_position(): void
	{
		$this->locate($this->noe, 43.6954, 7.2807, ['recorded_at' => now()->subMinutes(11)]);

		$this->meet($this->noeQr(), self::HERE)
			->assertUnprocessable()
			->assertJsonValidationErrors(['position' => "Demande à Noe d'ouvrir Scubanion avec sa localisation activée, puis scanne à nouveau."]);
	}

	public function test_the_last_position_received_is_used_when_the_scan_sends_none(): void
	{
		$this->locate($this->noe, 43.6954, 7.2807);
		$this->locate($this->lea, 43.6953, 7.2806, ['recorded_at' => now()->subMinutes(9)]);

		$this->meet($this->noeQr())->assertCreated();
	}

	public function test_a_mocked_position_bans_its_author_and_looks_like_being_too_far(): void
	{
		$this->locate($this->noe, 43.6954, 7.2807);

		$this->assertTooFar($this->meet($this->noeQr(), [...self::HERE, 'mocked' => true]));

		$this->assertSame('mocked', QuestBan::sole()->reason);
		$this->assertTrue(QuestBan::sole()->user->is($this->lea));
	}

	public function test_a_player_banned_for_cheating_meets_nobody_and_is_not_told_why(): void
	{
		$this->locate($this->noe, 43.6954, 7.2807);
		QuestBan::factory()->for($this->noe)->create(['starts_at' => now(), 'ends_at' => now()->addDay()]);

		$this->assertTooFar($this->meet($this->noeQr(), self::HERE));
	}

	public function test_a_block_between_the_players_looks_like_an_expired_qr(): void
	{
		$this->locate($this->noe, 43.6954, 7.2807);
		Block::create(['user_id' => $this->noe->id, 'blocked_id' => $this->lea->id]);

		$this->meet($this->noeQr(), self::HERE)
			->assertUnprocessable()
			->assertJsonValidationErrors(['token' => EncounterService::INVALID_QR]);
		$this->assertSame(0, Encounter::count());
	}

	public function test_an_expired_qr_is_refused(): void
	{
		$this->locate($this->noe, 43.6954, 7.2807);
		$token = $this->noeQr();
		$this->travel(61)->seconds();

		$this->meet($token, self::HERE)->assertUnprocessable()->assertJsonValidationErrors(['token' => EncounterService::INVALID_QR]);
	}

	public function test_a_friend_qr_does_not_prove_an_encounter(): void
	{
		$this->locate($this->noe, 43.6954, 7.2807);

		$this->meet($this->noeQr(FriendQrService::FRIEND), self::HERE)->assertUnprocessable()->assertJsonValidationErrors(['token' => EncounterService::INVALID_QR]);
	}

	public function test_an_encounter_qr_does_not_make_friends(): void
	{
		Sanctum::actingAs($this->lea);

		$this->postJson('/api/me/friends/qr', ['token' => $this->noeQr()])->assertUnprocessable()->assertJsonValidationErrors('token');
	}

	public function test_a_player_cannot_meet_themselves(): void
	{
		$this->locate($this->lea, 43.6953, 7.2806);
		$token = app(FriendQrService::class)->issue($this->lea, FriendQrService::ENCOUNTER)['token'];

		$this->meet($token, self::HERE)->assertUnprocessable()->assertJsonValidationErrors(['token' => EncounterService::INVALID_QR]);
	}

	public function test_a_pair_meets_only_once_a_day(): void
	{
		$this->locate($this->noe, 43.6954, 7.2807);

		$this->meet($this->noeQr(), self::HERE)->assertCreated();
		$this->travel(5)->minutes();
		UserPosition::where('user_id', $this->noe->id)->update(['recorded_at' => now()]);
		$this->meet($this->noeQr(), self::HERE)->assertOk()->assertJsonPath('new', false)->assertJsonPath('met_at', '2026-12-08T15:00:00+01:00');
		$this->assertSame(1, Encounter::count());

		$this->travelTo('2026-12-09 09:00:00');
		UserPosition::where('user_id', $this->noe->id)->update(['recorded_at' => now()]);
		$this->meet($this->noeQr(), self::HERE)->assertCreated();
		$this->assertSame(2, Encounter::count());
	}

	public function test_an_encounter_gives_a_bonus_to_both_players(): void
	{
		$this->locate($this->noe, 43.6954, 7.2807);

		$this->meet($this->noeQr(), self::HERE)->assertCreated();

		$this->assertSame(50, Encounter::sole()->rewardFor($this->lea));
		$this->assertSame(50, Encounter::sole()->rewardFor($this->noe));
		$this->assertSame(50, $this->lea->companion()->sole()->xp);
		$this->assertSame(50, $this->noe->companion()->sole()->xp);
	}

	public function test_a_player_over_the_daily_limit_gets_no_bonus_but_the_other_player_does(): void
	{
		config(['encounters.daily_rewards' => 1]);
		$mia = User::factory()->create(['pseudo' => 'Mia']);
		Companion::factory()->for($mia)->create();
		Encounter::factory()->create(['user_id' => $this->lea->id, 'other_user_id' => $mia->id, 'user_reward_xp' => 50, 'other_reward_xp' => 0]);
		$this->locate($this->noe, 43.6954, 7.2807);

		$this->meet($this->noeQr(), self::HERE)->assertCreated()->assertJsonPath('new', true)->assertJsonPath('reward_xp', 0);

		$encounter = Encounter::between($this->lea, $this->noe)->sole();
		$this->assertTrue($encounter->isValidated());
		$this->assertSame(0, $encounter->rewardFor($this->lea));
		$this->assertSame(50, $encounter->rewardFor($this->noe));
		$this->assertSame(50, $this->noe->companion()->sole()->xp);
	}

	public function test_the_daily_limit_starts_again_the_next_day(): void
	{
		config(['encounters.daily_rewards' => 1]);
		$this->locate($this->noe, 43.6954, 7.2807);
		$this->meet($this->noeQr(), self::HERE)->assertCreated()->assertJsonPath('reward_xp', 50);

		$this->travelTo('2026-12-09 15:00:00');
		UserPosition::query()->delete();
		$this->locate($this->noe, 43.6954, 7.2807);

		$this->meet($this->noeQr(), self::HERE)->assertCreated()->assertJsonPath('reward_xp', 50);
		$this->assertSame(100, $this->lea->companion()->sole()->xp);
	}

	public function test_meeting_again_the_same_day_gives_no_other_bonus(): void
	{
		$this->locate($this->noe, 43.6954, 7.2807);

		$this->meet($this->noeQr(), self::HERE)->assertCreated();
		$this->meet($this->noeQr(), self::HERE)->assertOk()->assertJsonPath('new', false)->assertJsonPath('reward_xp', 0);

		$this->assertSame(50, $this->lea->companion()->sole()->xp);
		$this->assertSame(50, $this->noe->companion()->sole()->xp);
	}

	public function test_the_position_needs_both_coordinates(): void
	{
		$this->meet($this->noeQr(), ['latitude' => 43.6953])->assertUnprocessable()->assertJsonValidationErrors('longitude');
		$this->meet($this->noeQr(), [...self::HERE, 'recorded_at' => now()->addMinutes(10)->toIso8601String()])->assertUnprocessable()->assertJsonValidationErrors('recorded_at');
	}

	public function test_an_encounter_moves_the_meet_tasks_of_both_players(): void
	{
		$quest = Quest::factory()->create(['name' => 'Rencontres', 'auto_assign' => true]);
		QuestTask::factory()->for($quest)->create(['step' => 1, 'position' => 1, 'task_type_id' => TaskType::byCode('meet_player')->id, 'description' => 'Croise un joueur', 'target' => 1]);

		foreach ([$this->lea, $this->noe] as $player) {
			Sanctum::actingAs($player);
			$this->getJson('/api/me/quests')->assertOk()->assertJsonPath('quests.0.tasks.0.value', 0);
		}

		$this->locate($this->noe, 43.6954, 7.2807);
		$this->meet($this->noeQr(), self::HERE)->assertCreated();

		foreach ([$this->lea, $this->noe] as $player) {
			$this->assertNotNull($player->userQuests()->sole()->completed_at);
		}
	}
}
