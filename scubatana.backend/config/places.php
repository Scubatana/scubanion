<?php

return [

	'default_radius_m' => (int) env('PLACE_DEFAULT_RADIUS_M', 100),

	'max_accuracy_margin_m' => (int) env('PLACE_MAX_ACCURACY_MARGIN_M', 50),

	'osm' => [
		'overpass_url' => env('OVERPASS_URL', 'https://overpass-api.de/api/interpreter'),
		'region' => 'FR-PAC',
		'file' => 'database/data/osm-paca.json',
		'min_radius_m' => 40,
		'max_radius_m' => 300,
		'duplicate_distance_m' => 150,
		'attempts' => 5,
		'retry_delay_ms' => 10000,
	],

];
