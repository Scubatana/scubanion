<?php

namespace Tests\Feature\Encounters;

use App\Models\Encounter;
use App\Models\User;
use Illuminate\Console\Scheduling\Event;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ForgetEncounterZonesTest extends TestCase
{
	use RefreshDatabase;

	public function test_the_zone_is_forgotten_after_thirty_days_but_the_encounter_stays(): void
	{
		$this->travelTo('2026-12-08 03:00:00');
		[$lea, $noe, $mia] = User::factory()->count(3)->create();
		$old = Encounter::create(['user_id' => $lea->id, 'other_user_id' => $noe->id, 'met_at' => now()->subDays(31), 'zone' => 'spv0td', 'validated_at' => now()->subDays(31)]);
		$recent = Encounter::create(['user_id' => $lea->id, 'other_user_id' => $mia->id, 'met_at' => now()->subDays(29), 'zone' => 'spv0te', 'validated_at' => now()->subDays(29)]);

		$this->artisan('rencontres:oublier-zones')->assertSuccessful();

		$this->assertNull($old->fresh()->zone);
		$this->assertTrue($old->fresh()->isValidated());
		$this->assertSame('spv0te', $recent->fresh()->zone);
		$this->assertSame(2, Encounter::count());
	}

	public function test_the_zones_are_forgotten_every_day(): void
	{
		$event = collect(app(Schedule::class)->events())->first(fn (Event $event) => str_contains($event->command ?? '', 'rencontres:oublier-zones'));

		$this->assertNotNull($event);
		$this->assertSame('0 0 * * *', $event->expression);
	}
}
