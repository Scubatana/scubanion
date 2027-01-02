<?php

namespace Tests\Feature\Places;

use App\Models\Place;
use App\Services\OsmPlaceImporter;
use Database\Seeders\OsmPlaceSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class OsmPlacesTest extends TestCase
{
	use RefreshDatabase;

	private string $file;

	protected function setUp(): void
	{
		parent::setUp();

		$this->file = base_path('tests/fixtures/osm-places.json');
		config(['places.osm.retry_delay_ms' => 0]);
	}

	public function test_the_seeder_loads_the_places_of_the_file_and_can_run_again(): void
	{
		(new OsmPlaceSeeder)->run($this->file);
		(new OsmPlaceSeeder)->run($this->file);

		$this->assertSame(3, Place::where('source', 'osm')->count());
		$museum = Place::where('external_id', 'n101')->sole();
		$this->assertSame('Musée Matisse', $museum->name);
		$this->assertSame('point_of_interest', $museum->type->code);
		$this->assertSame(40, $museum->radius_m);
		$this->assertNull(Place::where('external_id', 'n404')->first());
	}

	public function test_a_place_turned_off_stays_off_when_the_seeder_runs_again(): void
	{
		(new OsmPlaceSeeder)->run($this->file);
		$museum = Place::where('external_id', 'n101')->sole();
		$this->assertTrue($museum->active);
		$museum->update(['active' => false, 'name' => 'Ancien nom']);

		(new OsmPlaceSeeder)->run($this->file);

		$this->assertFalse($museum->fresh()->active);
		$this->assertSame('Musée Matisse', $museum->fresh()->name);
	}

	public function test_a_place_already_created_by_hand_is_not_imported_twice(): void
	{
		Place::factory()->create(['name' => 'Jardin Albert Ier', 'latitude' => 43.6956, 'longitude' => 7.2686]);

		(new OsmPlaceSeeder)->run($this->file);

		$this->assertSame(1, Place::where('name', 'Jardin Albert Ier')->count());
		$this->assertNull(Place::where('external_id', 'w202')->first());
	}

	public function test_the_command_writes_parks_and_points_of_interest_with_a_bounded_radius(): void
	{
		config(['places.osm.file' => 'storage/framework/testing/osm-test.json']);
		Http::fake([
			'*' => Http::sequence()
				->push(['elements' => [
					['type' => 'way', 'id' => 7, 'tags' => ['leisure' => 'park', 'name' => 'Parc Phoenix'], 'center' => ['lat' => 43.6669, 'lon' => 7.2153], 'bounds' => ['minlat' => 43.66, 'minlon' => 7.20, 'maxlat' => 43.6737, 'maxlon' => 7.2306]],
					['type' => 'way', 'id' => 8, 'tags' => ['leisure' => 'park'], 'center' => ['lat' => 43.7, 'lon' => 7.2]],
					['type' => 'relation', 'id' => 5, 'tags' => ['leisure' => 'park', 'name' => 'Parc Borély'], 'bounds' => ['minlat' => 43.258, 'minlon' => 5.38, 'maxlat' => 43.262, 'maxlon' => 5.386]],
				]])
				->push(['elements' => [['type' => 'node', 'id' => 9, 'tags' => ['tourism' => 'viewpoint', 'name' => 'Point de vue'], 'lat' => 43.69, 'lon' => 7.28]]])
				->push(['elements' => []]),
		]);

		$this->artisan('lieux:telecharger-osm')
			->expectsOutputToContain('Parcs : 3 reçu(s).')
			->expectsOutputToContain('3 lieu(x) écrit(s)')
			->assertSuccessful();

		$rows = json_decode(file_get_contents(base_path('storage/framework/testing/osm-test.json')), true);
		unlink(base_path('storage/framework/testing/osm-test.json'));
		$this->assertSame([['n9', 'point_of_interest', 'Point de vue', 43.69, 7.28, 40], ['r5', 'park', 'Parc Borély', 43.26, 5.383, 243], ['w7', 'park', 'Parc Phoenix', 43.6669, 7.2153, 300]], $rows);
		Http::assertSent(fn (Request $request) => str_contains($request['data'], '"ISO3166-2"="FR-PAC"') && $request->hasHeader('User-Agent', 'Scubanion/1.0 (+https://github.com/Scubatana/scubanion)'));
	}

	public function test_the_command_retries_a_busy_server_then_gives_up(): void
	{
		Http::fake(['*' => Http::response('busy', 502)]);

		$this->artisan('lieux:telecharger-osm')
			->expectsOutputToContain('Parcs : essai 2 sur 5')
			->expectsOutputToContain("Parcs : Overpass n'a pas répondu après 5 essais.")
			->assertFailed();

		Http::assertSentCount(5);
	}

	public function test_the_query_targets_the_region_and_every_category(): void
	{
		$queries = app(OsmPlaceImporter::class)->queries();

		$this->assertSame(['Parcs', "Points d'intérêt (tourism)", "Points d'intérêt (historic)"], array_keys($queries));
		$this->assertStringContainsString('out tags bb;', $queries['Parcs']);
	}
}
