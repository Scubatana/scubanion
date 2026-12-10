<?php

namespace App\Services;

use App\Support\Geo;
use Illuminate\Support\Facades\Http;
use RuntimeException;

class OsmPlaceImporter
{
	private const POINT_OF_INTEREST_TAGS = [
		'tourism' => ['museum', 'viewpoint', 'attraction'],
		'historic' => ['monument', 'castle', 'memorial'],
	];

	public function fetch(?callable $report = null): array
	{
		$report ??= fn (string $message) => null;
		$elements = [];

		foreach ($this->queries() as $label => $query) {
			$received = $this->elements($query, $label, $report);
			$report("{$label} : ".count($received).' reçu(s).');
			$elements = [...$elements, ...$received];
		}

		return $this->rows($elements);
	}

	public function queries(): array
	{
		$region = 'area["ISO3166-2"="'.config('places.osm.region').'"][admin_level=4]->.region;';
		$selectors = ['Parcs' => 'nwr["leisure"="park"]["name"](area.region);'];

		foreach (self::POINT_OF_INTEREST_TAGS as $key => $values) {
			$selectors["Points d'intérêt ({$key})"] = 'nwr["'.$key.'"~"^('.implode('|', $values).')$"]["name"](area.region);';
		}

		return array_map(fn (string $selector) => '[out:json][timeout:120];'.$region.$selector.'out tags bb;', $selectors);
	}

	private function elements(string $query, string $label, callable $report): array
	{
		$attempts = config('places.osm.attempts');

		for ($attempt = 1; $attempt <= $attempts; $attempt++) {
			$report("{$label} : essai {$attempt} sur {$attempts}…");
			$response = Http::withUserAgent('Scubanion/1.0 (+https://github.com/Scubatana/scubanion)')
				->timeout(150)
				->asForm()
				->post(config('places.osm.overpass_url'), ['data' => $query]);

			if ($response->successful() && is_array($response->json('elements'))) {
				return $response->json('elements');
			}

			if ($attempt < $attempts) {
				$delay = config('places.osm.retry_delay_ms') * 2 ** ($attempt - 1);
				$report("{$label} : Overpass occupé ({$response->status()}), nouvel essai dans ".intdiv($delay, 1000).' s.');
				usleep($delay * 1000);
			}
		}

		throw new RuntimeException("{$label} : Overpass n'a pas répondu après {$attempts} essais.");
	}

	public function rows(array $elements): array
	{
		$rows = [];

		foreach ($elements as $element) {
			$row = $this->row($element);

			if ($row !== null) {
				$rows[$row[0]] = $row;
			}
		}

		ksort($rows);

		return array_values($rows);
	}

	private function row(array $element): ?array
	{
		$tags = $element['tags'] ?? [];
		$name = trim((string) ($tags['name'] ?? ''));
		$bounds = $element['bounds'] ?? null;
		$latitude = $element['lat'] ?? $element['center']['lat'] ?? ($bounds === null ? null : ($bounds['minlat'] + $bounds['maxlat']) / 2);
		$longitude = $element['lon'] ?? $element['center']['lon'] ?? ($bounds === null ? null : ($bounds['minlon'] + $bounds['maxlon']) / 2);

		if ($name === '' || $latitude === null || $longitude === null) {
			return null;
		}

		return [
			substr((string) $element['type'], 0, 1).$element['id'],
			($tags['leisure'] ?? null) === 'park' ? 'park' : 'point_of_interest',
			mb_substr($name, 0, 120),
			round((float) $latitude, 6),
			round((float) $longitude, 6),
			$this->radius($element, (float) $latitude, (float) $longitude),
		];
	}

	private function radius(array $element, float $latitude, float $longitude): int
	{
		$bounds = $element['bounds'] ?? null;
		$radius = $bounds === null
			? 0
			: max(
				Geo::distanceInMeters($latitude, $longitude, $bounds['maxlat'], $longitude),
				Geo::distanceInMeters($latitude, $longitude, $latitude, $bounds['maxlon']),
			);

		return (int) min(config('places.osm.max_radius_m'), max(config('places.osm.min_radius_m'), round($radius)));
	}
}
