<?php

namespace Database\Seeders;

use App\Models\Place;
use App\Models\PlaceType;
use App\Support\Geo;
use Illuminate\Database\Seeder;

class OsmPlaceSeeder extends Seeder
{
	public function run(?string $file = null): void
	{
		$path = $file ?? base_path(config('places.osm.file'));

		if (! is_file($path)) {
			return;
		}

		$types = PlaceType::pluck('id', 'code');
		$manual = Place::where('source', '!=', 'osm')->get(['place_type_id', 'latitude', 'longitude']);
		$now = now();

		foreach (json_decode(file_get_contents($path), true) ?? [] as [$id, $type, $name, $latitude, $longitude, $radius]) {
			$typeId = $types[$type] ?? null;

			if ($typeId === null || $this->duplicates($manual, $typeId, $latitude, $longitude)) {
				continue;
			}

			// Pas de `active` : un lieu désactivé à la main le reste, ce seeder tourne à chaque déploiement.
			Place::updateOrCreate(
				['source' => 'osm', 'external_id' => $id],
				['place_type_id' => $typeId, 'name' => $name, 'latitude' => $latitude, 'longitude' => $longitude, 'radius_m' => $radius, 'synced_at' => $now],
			);
		}
	}

	private function duplicates($manual, int $typeId, float $latitude, float $longitude): bool
	{
		$limit = config('places.osm.duplicate_distance_m');

		return $manual->contains(fn (Place $place) => $place->place_type_id === $typeId
			&& Geo::distanceInMeters($latitude, $longitude, $place->latitude, $place->longitude) <= $limit);
	}
}
