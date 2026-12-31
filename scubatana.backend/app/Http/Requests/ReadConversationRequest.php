<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class ReadConversationRequest extends FormRequest
{
	public function rules(): array
	{
		return [
			'up_to' => ['required', 'integer', 'min:1'],
		];
	}

	public function messages(): array
	{
		return [
			'up_to.required' => 'Indique le dernier message lu.',
		];
	}
}
