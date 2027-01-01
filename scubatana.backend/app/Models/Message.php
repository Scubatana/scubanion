<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use InvalidArgumentException;

#[Fillable(['friendship_id', 'sender_id', 'body', 'read_at'])]
class Message extends Model
{
	public const MAX_LENGTH = 500;

	protected static function booted(): void
	{
		static::creating(function (Message $message): void {
			$friendship = $message->friendship;

			if ($friendship !== null && ! in_array($message->sender_id, [$friendship->user_id, $friendship->friend_id], true)) {
				throw new InvalidArgumentException('Only the two friends can write in their conversation.');
			}
		});
	}

	protected function casts(): array
	{
		return [
			'friendship_id' => 'integer',
			'sender_id' => 'integer',
			'read_at' => 'datetime',
		];
	}

	public function friendship(): BelongsTo
	{
		return $this->belongsTo(Friendship::class);
	}

	public function sender(): BelongsTo
	{
		return $this->belongsTo(User::class, 'sender_id');
	}

	#[Scope]
	protected function unreadBy(Builder $query, User $player): Builder
	{
		return $query->whereNull('read_at')->where('sender_id', '!=', $player->id);
	}
}
