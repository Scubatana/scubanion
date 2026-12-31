<?php

namespace App\Http\Requests;

use App\Enums\ReportReason;
use App\Models\Friendship;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ReportPlayerRequest extends FormRequest
{
	public function rules(): array
	{
		return [
			'player_id' => [
				'required',
				'integer',
				Rule::exists('users', 'id')->where(fn ($query) => $query->whereNotNull('pseudo')),
				Rule::notIn([$this->user()->id]),
			],
			'reason' => ['required', Rule::enum(ReportReason::class)],
			'comment' => ['nullable', 'string', 'max:500'],
			// Seulement un message reçu du joueur signalé, dans une conversation de celui qui signale.
			'message_id' => [
				'bail',
				'nullable',
				'integer',
				Rule::exists('messages', 'id')->where(fn ($query) => $query
					->where('sender_id', $this->integer('player_id'))
					->whereIn('friendship_id', Friendship::involving($this->user())->select('id'))),
			],
		];
	}

	public function messages(): array
	{
		return [
			'player_id.required' => 'Indique le joueur à signaler.',
			'player_id.exists' => "Ce joueur n'existe pas.",
			'player_id.not_in' => 'Tu ne peux pas te signaler toi-même.',
			'reason.required' => 'Choisis le motif du signalement.',
			'reason.enum' => "Ce motif n'existe pas.",
			'comment.max' => 'Ton commentaire ne doit pas dépasser 500 caractères.',
			'message_id.exists' => "Ce message n'existe plus.",
		];
	}
}
