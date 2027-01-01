<?php

namespace App\Services;

use App\Enums\FriendshipStatus;
use App\Models\Block;
use App\Models\Friendship;
use App\Models\User;
use App\Support\FriendCode;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class FriendshipService
{
	public function __construct(private StepService $steps, private CheerService $cheers) {}

	public function invite(User $player, string $code): Friendship
	{
		$other = User::where('friend_code', FriendCode::normalize($code))->whereNotNull('pseudo')->first();

		if ($other === null) {
			$this->refuse("Aucun joueur n'a ce code.");
		}

		if ($other->is($player)) {
			$this->refuse("C'est ton propre code : partage-le à tes amis.");
		}

		return DB::transaction(function () use ($player, $other): Friendship {
			$this->lockPair($player, $other);

			if (Block::between($player, $other)->exists()) {
				$this->refuse("Aucun joueur n'a ce code.");
			}

			$existing = Friendship::between($player, $other)->first();

			if ($existing?->status === FriendshipStatus::Accepted) {
				$this->refuse('Vous êtes déjà amis.');
			}

			if ($existing !== null && $existing->friend_id === $player->id) {
				return $this->accept($existing);
			}

			if ($existing !== null) {
				$this->refuse('Invitation déjà envoyée.');
			}

			return Friendship::create(['user_id' => $player->id, 'friend_id' => $other->id, 'status' => FriendshipStatus::Pending]);
		});
	}

	public function addByQr(User $player, ?User $other): Friendship
	{
		$invalid = "Ce QR code n'est plus valable. Demande à ton ami de l'afficher à nouveau.";

		if ($other === null) {
			$this->refuse($invalid, 'token');
		}

		if ($other->is($player)) {
			$this->refuse("C'est ton propre QR code : fais-le scanner par ton ami.", 'token');
		}

		return DB::transaction(function () use ($player, $other, $invalid): Friendship {
			$this->lockPair($player, $other);

			if (Block::between($player, $other)->exists()) {
				$this->refuse($invalid, 'token');
			}

			$existing = Friendship::between($player, $other)->first();

			if ($existing?->status === FriendshipStatus::Accepted) {
				$this->refuse('Vous êtes déjà amis.', 'token');
			}

			if ($existing !== null) {
				return $this->accept($existing);
			}

			return Friendship::create([
				'user_id' => $other->id,
				'friend_id' => $player->id,
				'status' => FriendshipStatus::Accepted,
				'accepted_at' => now(),
			]);
		});
	}

	public function accept(Friendship $friendship): Friendship
	{
		$friendship->update(['status' => FriendshipStatus::Accepted, 'accepted_at' => now()]);

		return $friendship;
	}

	public function overview(User $player): array
	{
		$friendships = Friendship::involving($player)->with(['requester.companion', 'invitee.companion'])->orderBy('id')->get();
		$pending = $friendships->where('status', FriendshipStatus::Pending);
		$cheers = $this->cheers->todayFor($player);
		$exchanges = $this->cheers->exchangeDaysFor($player);

		return [
			'code' => $player->friend_code,
			'friends' => $friendships->where('status', FriendshipStatus::Accepted)->map(function (Friendship $friendship) use ($player, $cheers, $exchanges) {
				$friend = $friendship->otherThan($player);

				return [
					'id' => $friendship->id,
					'since' => $friendship->accepted_at->toDateString(),
					'player' => $this->friendCard($friend),
					'cheer' => [
						'sent' => in_array($friend->id, $cheers['sent'], true),
						'received' => in_array($friend->id, $cheers['received'], true),
						'streak' => $this->cheers->streak($exchanges[$friend->id] ?? [], CarbonImmutable::instance($friendship->accepted_at)),
					],
				];
			})->values()->all(),
			'received' => $pending->where('friend_id', $player->id)->map(fn (Friendship $friendship) => $this->invitation($friendship, $friendship->requester))->values()->all(),
			'sent' => $pending->where('user_id', $player->id)->map(fn (Friendship $friendship) => $this->invitation($friendship, $friendship->invitee))->values()->all(),
		];
	}

	public function friendsCount(User $player): int
	{
		return Friendship::involving($player)->accepted()->count();
	}

	// Ce qu'on montre toujours d'un ami, quels que soient ses réglages de partage.
	public function identity(User $friend): array
	{
		$companion = $friend->companion;

		return [
			'id' => $friend->id,
			'pseudo' => $friend->pseudo,
			'companion' => $companion === null ? null : [
				'name' => $companion->name,
				'species' => $companion->species,
				'color' => $companion->color,
				'accessories' => $companion->accessories ?? [],
				'level' => $companion->level,
			],
		];
	}

	private function friendCard(User $friend): array
	{
		return [
			...$this->identity($friend),
			'today' => $friend->share_steps ? $this->steps->today($friend) : null,
			'streak' => $friend->share_streak ? $this->steps->streak($friend) : null,
		];
	}

	private function invitation(Friendship $friendship, User $other): array
	{
		return [
			'id' => $friendship->id,
			'sent_at' => $friendship->created_at->toIso8601String(),
			'player' => ['id' => $other->id, 'pseudo' => $other->pseudo],
		];
	}

	// Toujours dans le même ordre, pour que deux joueurs qui s'invitent en même temps passent l'un après l'autre.
	private function lockPair(User $player, User $other): void
	{
		User::whereKey([$player->id, $other->id])->orderBy('id')->lockForUpdate()->get();
	}

	private function refuse(string $message, string $field = 'code'): never
	{
		throw ValidationException::withMessages([$field => $message]);
	}
}
