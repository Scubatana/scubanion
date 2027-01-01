<?php

namespace Tests\Feature\Map;

use App\Models\Place;
use App\Models\PlaceType;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class MapTest extends TestCase
{
	use RefreshDatabase;

	protected function setUp(): void
	{
		parent::setUp();

		Sanctum::actingAs(User::factory()->create());
	}

	public function test_it_sends_every_place_of_the_map_in_one_answer(): void
	{
		$castle = Place::factory()->ofType('point_of_interest')->create(['name' => 'Colline du Château', 'latitude' => 43.6953, 'longitude' => 7.2806, 'radius_m' => 150]);
		Place::factory()->create(['name' => 'Parc fermé', 'latitude' => 43.70, 'longitude' => 7.27, 'active' => false]);
		Place::factory()->ofType('zone')->create(['name' => 'Zone de ciblage', 'latitude' => 43.70, 'longitude' => 7.27]);
		$marseille = Place::factory()->create(['name' => 'Parc Borély', 'latitude' => 43.2603, 'longitude' => 5.3826]);
		$forestType = PlaceType::create(['code' => 'forest', 'label' => 'Forêt']);
		$forest = Place::factory()->create(['place_type_id' => $forestType->id, 'name' => 'Forêt', 'latitude' => 43.80, 'longitude' => 7.25]);
		$forest->setOutline([[43.76, 7.24], [43.74, 7.26], [43.84, 7.26]]);

		$this->getJson('/api/map')
			->assertOk()
			->assertJsonCount(3, 'places')
			->assertJsonPath('places.0', ['id' => $castle->id, 'name' => 'Colline du Château', 'type' => 'point_of_interest', 'latitude' => 43.6953, 'longitude' => 7.2806, 'radius_m' => 150, 'outline' => null])
			->assertJsonPath('places.1.id', $marseille->id)
			->assertJsonPath('places.2.name', 'Forêt')
			->assertJsonPath('places.2.radius_m', null)
			->assertJsonPath('places.2.outline', [[43.76, 7.24], [43.74, 7.26], [43.84, 7.26]]);
	}

	public function test_the_places_can_be_cached_with_an_etag_until_they_change(): void
	{
		Place::factory()->create(['name' => 'Parc Phoenix']);
		$etag = $this->getJson('/api/map')->assertOk()->headers->get('ETag');

		$this->assertNotEmpty($etag);
		$this->getJson('/api/map', ['If-None-Match' => $etag])->assertStatus(304);

		Place::factory()->create(['name' => 'Jardin Albert Ier']);

		$this->getJson('/api/map', ['If-None-Match' => $etag])->assertOk()->assertJsonCount(2, 'places');
	}

	public function test_the_catalog_of_types_can_be_cached_with_an_etag(): void
	{
		$response = $this->getJson('/api/catalog/types')
			->assertOk()
			->assertJsonPath('place_types.0', ['code' => 'park', 'label' => 'Parc', 'icon' => 'tree', 'color' => '#4FA871', 'on_map' => true])
			->assertJsonPath('task_types.0', ['code' => 'steps', 'label' => 'Marcher', 'app_action' => 'auto']);
		$etag = $response->headers->get('ETag');

		$this->assertNotEmpty($etag);
		$this->getJson('/api/catalog/types', ['If-None-Match' => $etag])->assertStatus(304);

		PlaceType::create(['code' => 'forest', 'label' => 'Forêt']);
		$this->getJson('/api/catalog/types', ['If-None-Match' => $etag])->assertOk()->assertJsonCount(6, 'place_types');
	}

	public function test_it_requires_a_token(): void
	{
		$this->app['auth']->forgetGuards();

		$this->withHeader('Authorization', 'Bearer faux')->getJson('/api/map')->assertUnauthorized();
	}
}
