<?php

namespace App\Console\Commands;

use App\Services\OsmPlaceImporter;
use Illuminate\Console\Command;
use RuntimeException;

class ImportOsmPlaces extends Command
{
	protected $signature = 'lieux:telecharger-osm';

	protected $description = "Télécharge les parcs et points d'intérêt de la région depuis OpenStreetMap dans le fichier lu par le seeder";

	public function handle(OsmPlaceImporter $importer): int
	{
		try {
			$rows = $importer->fetch(fn (string $message) => $this->line($message));
		} catch (RuntimeException $error) {
			$this->error($error->getMessage());

			return self::FAILURE;
		}

		$path = base_path(config('places.osm.file'));

		if (! is_dir(dirname($path))) {
			mkdir(dirname($path), 0755, true);
		}

		file_put_contents($path, "[\n".implode(",\n", array_map(fn (array $row) => json_encode($row, JSON_UNESCAPED_UNICODE), $rows))."\n]\n");
		$this->info(count($rows).' lieu(x) écrit(s) dans '.config('places.osm.file').'.');

		return self::SUCCESS;
	}
}
