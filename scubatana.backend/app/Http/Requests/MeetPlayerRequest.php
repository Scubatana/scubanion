<?php

namespace App\Http\Requests;

use App\Services\EncounterService;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Http\FormRequest;

class MeetPlayerRequest extends FormRequest
{
	public function rules(): array
	{
		return [
			'token' => ['required', 'string', 'max:1000'],
			'latitude' => ['nullable', 'required_with:longitude', 'numeric', 'between:-90,90'],
			'longitude' => ['nullable', 'required_with:latitude', 'numeric', 'between:-180,180'],
			'accuracy_m' => ['nullable', 'numeric', 'min:0'],
			'mocked' => ['sometimes', 'boolean'],
			'recorded_at' => ['nullable', 'date', 'before_or_equal:'.now()->addMinutes(5)->toIso8601String()],
		];
	}

	public function messages(): array
	{
		return [
			'token.required' => "Scanne le QR code de l'autre joueur.",
			'token.string' => EncounterService::INVALID_QR,
			'token.max' => EncounterService::INVALID_QR,
		];
	}

	public function position(): ?array
	{
		if ($this->validated('latitude') === null) {
			return null;
		}

		return [
			'latitude' => (float) $this->validated('latitude'),
			'longitude' => (float) $this->validated('longitude'),
			'accuracy' => $this->validated('accuracy_m') === null ? null : (int) round((float) $this->validated('accuracy_m')),
			'mocked' => $this->boolean('mocked'),
			'recorded_at' => $this->validated('recorded_at') === null ? CarbonImmutable::now() : CarbonImmutable::parse($this->validated('recorded_at'))->setTimezone(config('app.timezone')),
		];
	}
}
