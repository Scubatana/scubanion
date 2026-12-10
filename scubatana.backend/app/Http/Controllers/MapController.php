<?php

namespace App\Http\Controllers;

use App\Models\Place;
use App\Models\PlacePoint;
use App\Models\PlaceType;
use App\Models\TaskType;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;

class MapController extends Controller
{
	public function index(): JsonResponse
	{
		$places = Place::with(['type', 'points'])
			->where('active', true)
			->whereHas('type', fn (Builder $type) => $type->where('on_map', true)->where('active', true))
			->orderBy('id')
			->get();

		return response()->json([
			'places' => $places->map(fn (Place $place) => [
				'id' => $place->id,
				'name' => $place->name,
				'type' => $place->type->code,
				'latitude' => $place->latitude,
				'longitude' => $place->longitude,
				'radius_m' => $place->points->isEmpty() ? $place->effectiveRadius() : null,
				'outline' => $place->points->isEmpty() ? null : $place->points->map(fn (PlacePoint $point) => [$point->latitude, $point->longitude])->all(),
			])->all(),
		]);
	}

	public function types(): JsonResponse
	{
		return response()->json([
			'place_types' => PlaceType::where('active', true)->orderBy('id')->get()
				->map(fn (PlaceType $type) => $type->only(['code', 'label', 'icon', 'color', 'on_map']))->all(),
			'task_types' => TaskType::where('active', true)->orderBy('id')->get()
				->map(fn (TaskType $type) => ['code' => $type->code, 'label' => $type->label, 'app_action' => $type->app_action->value])->all(),
		]);
	}
}
