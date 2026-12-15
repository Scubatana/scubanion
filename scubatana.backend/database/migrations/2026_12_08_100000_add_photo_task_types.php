<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
	private const TYPES = [
		['photo_place', 'Prendre une photo dans un lieu'],
		['photo_place_type', 'Prendre une photo dans un type de lieu'],
	];

	public function up(): void
	{
		$now = now();

		DB::table('task_types')->insert(array_map(fn (array $type) => [
			'code' => $type[0],
			'label' => $type[1],
			'app_action' => 'photo',
			'params_schema' => null,
			'active' => true,
			'created_at' => $now,
			'updated_at' => $now,
		], self::TYPES));
	}

	public function down(): void
	{
		DB::table('task_types')->whereIn('code', array_column(self::TYPES, 0))->delete();
	}
};
