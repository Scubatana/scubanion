<?php

namespace App\Http\Requests;

use App\Models\Message;
use Illuminate\Foundation\Http\FormRequest;

class SendMessageRequest extends FormRequest
{
	public function rules(): array
	{
		return [
			'body' => ['required', 'string', 'max:'.Message::MAX_LENGTH],
		];
	}

	public function messages(): array
	{
		return [
			'body.required' => 'Écris un message.',
			'body.string' => 'Écris un message.',
			'body.max' => 'Ton message ne doit pas dépasser :max caractères.',
		];
	}
}
