<?php

namespace App\Http\Requests;

use App\Support\ConversationCursor;
use Closure;
use Illuminate\Foundation\Http\FormRequest;

class ShowConversationRequest extends FormRequest
{
	public function rules(): array
	{
		return [
			'before' => ['bail', 'nullable', 'string', function (string $attribute, mixed $value, Closure $fail): void {
				if (ConversationCursor::parse($value) === null) {
					$fail('Impossible de charger la suite de la conversation.');
				}
			}],
		];
	}

	public function cursor(): ?ConversationCursor
	{
		$before = $this->validated('before');

		return $before === null ? null : ConversationCursor::parse($before);
	}
}
