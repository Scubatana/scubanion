<?php

namespace Tests\Feature;

use App\Enums\QuestSource;
use App\Models\Accessory;
use App\Models\Companion;
use App\Models\Place;
use App\Models\Quest;
use App\Models\QuestBan;
use App\Models\QuestTask;
use App\Models\TaskType;
use App\Models\User;
use App\Models\UserPosition;
use App\Services\QuestEngine;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Route;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ApiHardeningTest extends TestCase
{
	use RefreshDatabase;

	public function test_rate_limiting_uses_forwarded_ip_from_trusted_proxy_and_ignores_untrusted_spoofing(): void
	{
		Mail::fake();

		foreach (range(1, 10) as $attempt) {
			$this->withServerVariables(['REMOTE_ADDR' => '172.18.0.2'])
				->withHeader('X-Forwarded-For', '198.51.100.10')
				->postJson('/api/auth/code', ['email' => "joueur{$attempt}@example.com"])
				->assertNoContent();
		}

		$this->withServerVariables(['REMOTE_ADDR' => '172.18.0.2'])
			->withHeader('X-Forwarded-For', '198.51.100.10')
			->postJson('/api/auth/code', ['email' => 'bloque@example.com'])
			->assertTooManyRequests();

		$this->withServerVariables(['REMOTE_ADDR' => '172.18.0.2'])
			->withHeader('X-Forwarded-For', '198.51.100.11')
			->postJson('/api/auth/code', ['email' => 'autre-ip@example.com'])
			->assertNoContent();

		$this->withServerVariables(['REMOTE_ADDR' => '198.51.100.10'])
			->withHeader('X-Forwarded-For', '203.0.113.99')
			->postJson('/api/auth/code', ['email' => 'usurpation@example.com'])
			->assertTooManyRequests();
	}

	public function test_default_validation_errors_are_returned_in_french(): void
	{
		Mail::fake();

		$response = $this->postJson('/api/auth/code', ['email' => 'pas-un-email'])
			->assertUnprocessable()
			->assertJsonValidationErrors('email');

		$this->assertSame('Indique une adresse e-mail valide.', $response->json('errors.email.0'));

		$user = User::factory()->create();
		Sanctum::actingAs($user);

		$goalResponse = $this->putJson('/api/me/goal', ['daily_step_goal' => 100])
			->assertUnprocessable()
			->assertJsonValidationErrors('daily_step_goal');

		$this->assertStringContainsString('objectif quotidien de pas', $goalResponse->json('errors.daily_step_goal.0'));

		$companionResponse = $this->putJson('/api/me/companion', [
			'name' => 'Compagnon',
			'species' => 'dog',
			'color' => 'brown',
		])->assertUnprocessable()->assertJsonValidationErrors('accessories');

		$this->assertSame('Le champ accessoires doit être présent.', $companionResponse->json('errors.accessories.0'));

		$requiredWithValidator = \Illuminate\Support\Facades\Validator::make(
			['longitude' => 7.28],
			['latitude' => ['required_with:longitude']]
		);
		$this->assertSame('Le champ latitude est obligatoire quand longitude est présent.', $requiredWithValidator->errors()->first('latitude'));
	}

	public function test_retired_worn_accessory_still_prevents_wearing_a_second_accessory_of_the_same_category(): void
	{
		$user = User::factory()->create();
		$companion = Companion::factory()->for($user)->create(['accessories' => ['crown']]);
		Accessory::where('code', 'crown')->update(['active' => false]);
		Sanctum::actingAs($user);

		$this->putJson('/api/me/companion', [
			'name' => $companion->name,
			'species' => $companion->species,
			'color' => $companion->color,
			'accessories' => ['crown', 'tophat'],
		])->assertUnprocessable()->assertJsonValidationErrors('accessories');
	}

	public function test_floating_point_gps_accuracy_is_accepted_and_rounded_for_positions_and_quest_checkins(): void
	{
		$user = User::factory()->create();
		Companion::factory()->for($user)->create();
		Sanctum::actingAs($user);

		$this->postJson('/api/me/position', [
			'latitude' => 43.6953,
			'longitude' => 7.2806,
			'accuracy_m' => 12.6,
		])->assertNoContent();

		$this->assertSame(13, UserPosition::sole()->accuracy_m);

		$place = Place::factory()->create(['latitude' => 43.6953, 'longitude' => 7.2806, 'radius_m' => 40]);
		$quest = Quest::factory()->create();
		$task = QuestTask::factory()->for($quest)->create([
			'step' => 1,
			'position' => 1,
			'task_type_id' => TaskType::byCode('visit_place')->id,
			'place_id' => $place->id,
			'target' => 1,
		]);
		$userQuest = app(QuestEngine::class)->give($user, $quest->fresh(), QuestSource::Manual, now());

		$this->postJson("/api/me/quests/{$userQuest->id}/tasks/{$task->id}", [
			'latitude' => 43.6953,
			'longitude' => 7.2806,
			'accuracy_m' => 18.4,
		])->assertOk()->assertJsonPath('status', 'completed');
	}

	public function test_expired_quest_bans_older_than_thirty_days_are_pruned(): void
	{
		$this->travelTo('2026-11-15 12:00:00');
		$user = User::factory()->create();

		QuestBan::create([
			'user_id' => $user->id,
			'reason' => 'teleport',
			'evidence' => ['distance_m' => 600000],
			'starts_at' => '2026-10-10 12:00:00',
			'ends_at' => '2026-10-11 12:00:00',
		]);
		$recentExpired = QuestBan::create([
			'user_id' => $user->id,
			'reason' => 'mocked',
			'evidence' => ['latitude' => 43.7],
			'starts_at' => '2026-11-01 12:00:00',
			'ends_at' => '2026-11-02 12:00:00',
		]);
		$active = QuestBan::create([
			'user_id' => $user->id,
			'reason' => 'mocked',
			'evidence' => ['latitude' => 43.7],
			'starts_at' => '2026-11-15 10:00:00',
			'ends_at' => '2026-11-16 10:00:00',
		]);

		$this->artisan('model:prune', ['--model' => [QuestBan::class]])->assertSuccessful();

		$this->assertEqualsCanonicalizing([$recentExpired->id, $active->id], QuestBan::pluck('id')->all());
	}

	public function test_model_prune_command_is_scheduled(): void
	{
		$schedule = app(\Illuminate\Console\Scheduling\Schedule::class);
		$events = collect($schedule->events());

		$this->assertTrue(
			$events->contains(fn ($event) => is_string($event->command) && str_contains($event->command, 'model:prune')),
			'La commande model:prune doit être planifiée.'
		);
	}

	public function test_framework_errors_are_readable_in_french_and_never_reveal_a_class_name(): void
	{
		Sanctum::actingAs(User::factory()->create());

		foreach ([true, false] as $debug) {
			config(['app.debug' => $debug]);

			$missing = 'Cet élément n\'existe plus ou n\'est plus disponible.';
			$this->postJson('/api/me/friends/999/accept')->assertNotFound()->assertJsonPath('message', $missing);
			$this->getJson('/api/route-inconnue')->assertNotFound()->assertJsonPath('message', $missing);
			$this->patchJson('/api/me')->assertMethodNotAllowed()->assertJsonPath('message', 'Cette action n\'est pas possible.');
		}

		$this->postJson('/api/me/friends/999/accept')->assertExactJson(['message' => $missing]);
	}

	public function test_a_refused_token_is_explained_in_french(): void
	{
		$this->getJson('/api/me')->assertUnauthorized()->assertJsonPath('message', 'Ta session a expiré. Reconnecte-toi.');
	}

	public function test_an_unexpected_failure_says_nothing_about_its_cause(): void
	{
		config(['app.debug' => false]);
		Route::get('/api/panne', fn () => throw new \RuntimeException('SQLSTATE[HY000]'));

		$this->getJson('/api/panne')->assertInternalServerError()->assertExactJson(['message' => 'Une erreur est survenue. Réessaie.']);
	}

	public function test_messages_written_for_the_players_are_kept(): void
	{
		Route::get('/api/refus', fn () => abort(403, 'Accès refusé.'));
		Route::get('/api/interdit', fn () => throw new \Illuminate\Auth\Access\AuthorizationException);

		$this->getJson('/api/refus')->assertForbidden()->assertJsonPath('message', 'Accès refusé.');
		$this->getJson('/api/interdit')->assertForbidden()->assertJsonPath('message', 'Cette action ne t\'est pas permise.');

		Sanctum::actingAs(User::factory()->withoutProfile()->create());
		$this->getJson('/api/me/friends/qr')->assertConflict()->assertJsonPath('message', 'Complète ton profil avant d\'ajouter des amis.');
	}

	public function test_each_action_has_its_own_limit(): void
	{
		Sanctum::actingAs(User::factory()->create());

		foreach (range(1, 30) as $attempt) {
			$this->putJson('/api/me/privacy', ['share_steps' => $attempt % 2 === 0]);
		}

		$this->putJson('/api/me/privacy', ['share_steps' => true])
			->assertTooManyRequests()
			->assertHeader('Retry-After')
			->assertJsonPath('message', 'Trop de tentatives. Réessaie dans un moment.');

		$this->postJson('/api/me/position', ['latitude' => 43.6953, 'longitude' => 7.2806, 'accuracy_m' => 12])->assertNoContent();
		$this->getJson('/api/me/encounters/qr')->assertOk();
		$this->assertNotSame(429, $this->postJson('/api/me/friends/qr', ['token' => 'faux'])->status());
	}

	public function test_every_numeric_limit_names_its_own_counter(): void
	{
		$limits = collect(Route::getRoutes()->getRoutes())
			->flatMap(fn ($route) => $route->gatherMiddleware())
			->filter(fn ($middleware) => is_string($middleware) && preg_match('/^throttle:\d/', $middleware));

		$this->assertNotEmpty($limits);
		$this->assertSame([], $limits->reject(fn (string $limit) => preg_match('/^throttle:\d+,\d+,[a-z-]+:$/', $limit) === 1)->values()->all());
		$this->assertSame([], $limits->duplicates()->values()->all());
	}
}
