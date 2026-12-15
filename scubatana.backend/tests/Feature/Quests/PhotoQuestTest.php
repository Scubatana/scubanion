<?php

namespace Tests\Feature\Quests;

use App\Enums\Ambition;
use App\Models\Companion;
use App\Models\Place;
use App\Models\PlaceType;
use App\Models\Quest;
use App\Models\QuestBan;
use App\Models\QuestTask;
use App\Models\TaskType;
use App\Models\User;
use App\Models\UserQuest;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class PhotoQuestTest extends TestCase
{
	use RefreshDatabase;

	private const CASTLE = ['latitude' => 43.6953, 'longitude' => 7.2806];

	private User $lea;

	protected function setUp(): void
	{
		parent::setUp();

		$this->travelTo('2026-12-08 15:00:00');
		$this->lea = User::factory()->create(['pseudo' => 'Lea', 'ambition' => Ambition::GoOut, 'created_at' => '2026-09-01 10:00:00']);
		Companion::factory()->for($this->lea)->create();
		Sanctum::actingAs($this->lea);
	}

	private function photoQuest(string $type, array $target, int $count = 1): QuestTask
	{
		$quest = Quest::factory()->create(['name' => 'Souvenirs', 'auto_assign' => true]);

		return QuestTask::factory()->for($quest)->create([
			'step' => 1,
			'position' => 1,
			'task_type_id' => TaskType::byCode($type)->id,
			'description' => 'Prends une photo',
			'target' => $count,
			...$target,
		]);
	}

	private function castle(): Place
	{
		return Place::factory()->ofType('point_of_interest')->create(['name' => 'Colline du Château', ...self::CASTLE, 'radius_m' => 100]);
	}

	private function myQuestId(): int
	{
		return $this->getJson('/api/me/quests')->assertOk()->json('quests.0.id');
	}

	private function photo(int $userQuestId, QuestTask $task, array $body)
	{
		return $this->postJson("/api/me/quests/{$userQuestId}/tasks/{$task->id}", $body);
	}

	public function test_a_photo_task_is_sent_to_the_app_with_its_place(): void
	{
		$castle = $this->castle();
		$this->photoQuest('photo_place', ['place_id' => $castle->id]);

		$this->getJson('/api/me/quests')
			->assertOk()
			->assertJsonPath('quests.0.tasks.0.action', 'photo')
			->assertJsonPath('quests.0.tasks.0.type', 'photo_place')
			->assertJsonPath('quests.0.tasks.0.place.name', 'Colline du Château');
	}

	public function test_a_photo_taken_at_the_place_completes_the_task(): void
	{
		$task = $this->photoQuest('photo_place', ['place_id' => $this->castle()->id]);

		$this->photo($this->myQuestId(), $task, [...self::CASTLE, 'accuracy_m' => 10])
			->assertOk()
			->assertJsonPath('status', 'completed');
	}

	public function test_a_photo_taken_elsewhere_is_refused(): void
	{
		$task = $this->photoQuest('photo_place', ['place_id' => $this->castle()->id]);

		$this->photo($this->myQuestId(), $task, ['latitude' => 43.70, 'longitude' => 7.25])
			->assertUnprocessable()
			->assertJsonValidationErrors(['position' => "Tu n'es pas encore sur place."]);

		$this->assertNull(UserQuest::sole()->completed_at);
	}

	public function test_the_position_sent_every_minute_never_validates_a_photo(): void
	{
		$this->photoQuest('photo_place', ['place_id' => $this->castle()->id]);
		$this->myQuestId();

		$this->postJson('/api/me/position', [...self::CASTLE, 'accuracy_m' => 10])->assertNoContent();

		$this->getJson('/api/me/quests')->assertJsonPath('quests.0.tasks.0.completed', false);
		$this->assertNull(UserQuest::sole()->completed_at);
	}

	public function test_a_photo_in_a_type_of_place_counts_each_place_once(): void
	{
		Place::factory()->create(['name' => 'Jardin Albert Ier', 'latitude' => 43.6956, 'longitude' => 7.2686]);
		Place::factory()->create(['name' => 'Parc du Château', 'latitude' => 43.6953, 'longitude' => 7.2806]);
		$task = $this->photoQuest('photo_place_type', ['place_type_id' => PlaceType::where('code', 'park')->value('id')], 2);
		$userQuestId = $this->myQuestId();
		$albert = ['latitude' => 43.6956, 'longitude' => 7.2686];

		$this->photo($userQuestId, $task, $albert)->assertOk()->assertJsonPath('quest.tasks.0.value', 1)->assertJsonPath('place.name', 'Jardin Albert Ier');
		$this->travel(1)->minutes();
		$this->photo($userQuestId, $task, $albert)
			->assertUnprocessable()
			->assertJsonValidationErrors(['position' => 'Tu as déjà validé ce lieu : trouves-en un autre.']);
		$this->travel(1)->minutes();

		$this->photo($userQuestId, $task, ['latitude' => 43.6953, 'longitude' => 7.2806])->assertOk()->assertJsonPath('status', 'completed')->assertJsonPath('place.name', 'Parc du Château');
	}

	public function test_a_photo_taken_offline_is_accepted_later(): void
	{
		$task = $this->photoQuest('photo_place', ['place_id' => $this->castle()->id]);
		$userQuestId = $this->myQuestId();

		$this->travelTo('2026-12-09 10:00:00');

		$this->photo($userQuestId, $task, [...self::CASTLE, 'recorded_at' => '2026-12-07T12:00:00+01:00'])->assertUnprocessable()->assertJsonValidationErrors('recorded_at');
		$this->photo($userQuestId, $task, [...self::CASTLE, 'recorded_at' => '2026-12-08T18:00:00+01:00'])->assertOk()->assertJsonPath('status', 'completed');
	}

	public function test_a_photo_from_a_mocked_position_bans_the_player_silently(): void
	{
		$task = $this->photoQuest('photo_place', ['place_id' => $this->castle()->id]);

		$this->photo($this->myQuestId(), $task, [...self::CASTLE, 'mocked' => true])
			->assertUnprocessable()
			->assertJsonValidationErrors(['position' => "Tu n'es pas encore sur place."]);

		$this->assertSame('mocked', QuestBan::sole()->reason);
	}

	public function test_a_photo_needs_a_position(): void
	{
		$task = $this->photoQuest('photo_place', ['place_id' => $this->castle()->id]);

		$this->photo($this->myQuestId(), $task, [])->assertUnprocessable()->assertJsonValidationErrors(['latitude', 'longitude']);
	}
}
