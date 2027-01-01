<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use InvalidArgumentException;

#[Fillable(['user_id', 'other_user_id', 'met_at', 'zone', 'user_reward_xp', 'other_reward_xp', 'validated_at'])]
class Encounter extends Model
{
	use HasFactory;

	protected static function booted(): void
	{
		static::saving(function (Encounter $encounter): void {
			$first = (int) $encounter->user_id;
			$second = (int) $encounter->other_user_id;

			if ($first === $second) {
				throw new InvalidArgumentException('A player cannot meet themselves.');
			}

			if ($first > $second) {
				[$encounter->user_reward_xp, $encounter->other_reward_xp] = [(int) $encounter->other_reward_xp, (int) $encounter->user_reward_xp];
			}

			$encounter->user_id = min($first, $second);
			$encounter->other_user_id = max($first, $second);
		});
	}

	protected function casts(): array
	{
		return [
			'user_id' => 'integer',
			'other_user_id' => 'integer',
			'met_at' => 'datetime',
			'user_reward_xp' => 'integer',
			'other_reward_xp' => 'integer',
			'validated_at' => 'datetime',
		];
	}

	public function user(): BelongsTo
	{
		return $this->belongsTo(User::class);
	}

	public function otherUser(): BelongsTo
	{
		return $this->belongsTo(User::class, 'other_user_id');
	}

	#[Scope]
	protected function involving(Builder $query, User $player): Builder
	{
		return $query->where(fn (Builder $either) => $either->where('user_id', $player->id)->orWhere('other_user_id', $player->id));
	}

	#[Scope]
	protected function between(Builder $query, User $player, User $other): Builder
	{
		return $query->where('user_id', min($player->id, $other->id))->where('other_user_id', max($player->id, $other->id));
	}

	#[Scope]
	protected function rewarding(Builder $query, User $player): Builder
	{
		return $query->where(fn (Builder $either) => $either
			->where(fn (Builder $side) => $side->where('user_id', $player->id)->where('user_reward_xp', '>', 0))
			->orWhere(fn (Builder $side) => $side->where('other_user_id', $player->id)->where('other_reward_xp', '>', 0)));
	}

	public function rewardFor(User $player): int
	{
		return $this->user_id === $player->id ? $this->user_reward_xp : $this->other_reward_xp;
	}

	public function isValidated(): bool
	{
		return $this->validated_at !== null;
	}
}
