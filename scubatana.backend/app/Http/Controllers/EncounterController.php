<?php

namespace App\Http\Controllers;

use App\Http\Requests\MeetPlayerRequest;
use App\Services\EncounterService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class EncounterController extends Controller
{
	private const PROFILE_REQUIRED = 'Complète ton profil avant de valider une rencontre.';

	public function qr(Request $request, EncounterService $encounters): JsonResponse
	{
		if (! $request->user()->hasCompletedProfile()) {
			return response()->json(['message' => self::PROFILE_REQUIRED], 409);
		}

		return response()->json($encounters->issueQr($request->user()));
	}

	public function store(MeetPlayerRequest $request, EncounterService $encounters): JsonResponse
	{
		if (! $request->user()->hasCompletedProfile()) {
			return response()->json(['message' => self::PROFILE_REQUIRED], 409);
		}

		$encounter = $encounters->meetByQr($request->user(), $request->validated('token'), $request->position());

		return response()->json($encounter, $encounter['new'] ? 201 : 200);
	}
}
