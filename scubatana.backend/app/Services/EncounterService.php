<?php

namespace App\Services;

use App\Models\Block;
use App\Models\Encounter;
use App\Models\Passage;
use App\Models\User;
use App\Models\UserPosition;
use App\Support\Geo;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Throwable;

class EncounterService
{
	public const INVALID_QR = "Ce QR code n'est plus valable. Demande à l'autre joueur de l'afficher à nouveau.";

	public const LOCATE_YOURSELF = 'Ta position manque ou est trop imprécise : active ta localisation, puis scanne à nouveau.';

	public const TOO_FAR = "Vous semblez trop loin l'un de l'autre : rapprochez-vous, puis scanne à nouveau.";

	public function __construct(
		private FriendQrService $qr,
		private PositionService $positions,
		private QuestEngine $quests,
		private CompanionProgressService $progress,
	) {}

	public function issueQr(User $player): array
	{
		return $this->qr->issue($player, FriendQrService::ENCOUNTER);
	}

	public function meetByQr(User $scanner, string $token, ?array $position): array
	{
		$other = $this->qr->resolve($token, FriendQrService::ENCOUNTER);

		if ($other === null || $other->is($scanner) || Block::between($scanner, $other)->exists()) {
			$this->refuse('token', self::INVALID_QR);
		}

		if ($position !== null) {
			$this->positions->record($scanner, $position['latitude'], $position['longitude'], $position['accuracy'], $position['mocked'], $position['recorded_at']);
		}

		$mine = $this->recentPosition($scanner);
		$theirs = $this->recentPosition($other);

		if ($mine === null) {
			$this->refuse('position', self::LOCATE_YOURSELF);
		}

		if ($theirs === null) {
			$this->refuse('position', "Demande à {$other->pseudo} d'ouvrir Scubanion avec sa localisation activée, puis scanne à nouveau.");
		}

		if ($this->cheating($scanner, $mine) || $this->cheating($other, $theirs) || ! $this->closeEnough($mine, $theirs)) {
			$this->refuse('position', self::TOO_FAR);
		}

		[$encounter, $new] = $this->record($scanner, $other, now()->toImmutable(), $this->zone(($mine->latitude + $theirs->latitude) / 2, ($mine->longitude + $theirs->longitude) / 2));

		if ($new) {
			$this->refresh($scanner);
			$this->refresh($other);
		}

		return [
			'player' => ['pseudo' => $other->pseudo],
			'met_at' => $encounter->met_at->toIso8601String(),
			'new' => $new,
			'reward_xp' => $new ? $encounter->rewardFor($scanner) : 0,
		];
	}

	public function meetAtTerminal(Passage $passage): void
	{
		$player = $passage->user;

		if ($player->isBannedFromLocationTasks()) {
			return;
		}

		$window = config('encounters.borne_window_minutes');
		$scannedAt = $passage->scanned_at->toImmutable();
		$place = $passage->terminal->place;
		$zone = $place === null ? null : $this->zone($place->latitude, $place->longitude);

		$others = Passage::where('terminal_id', $passage->terminal_id)
			->where('user_id', '!=', $player->id)
			->whereBetween('scanned_at', [$scannedAt->subMinutes($window), $scannedAt->addMinutes($window)])
			->with('user')
			->get()
			->pluck('user')
			->unique('id');

		$met = false;

		foreach ($others as $other) {
			if ($other->isBannedFromLocationTasks() || Block::between($player, $other)->exists()) {
				continue;
			}

			[, $new] = $this->record($player, $other, $scannedAt, $zone);

			if ($new) {
				$this->refresh($other);
				$met = true;
			}
		}

		if ($met) {
			$this->refresh($player);
		}
	}

	public function forgetOldZones(): int
	{
		return Encounter::whereNotNull('zone')
			->where('met_at', '<', now()->subDays(config('encounters.zone_retention_days')))
			->update(['zone' => null]);
	}

	private function record(User $player, User $other, CarbonImmutable $metAt, ?string $zone): array
	{
		return DB::transaction(function () use ($player, $other, $metAt, $zone): array {
			User::whereKey([$player->id, $other->id])->orderBy('id')->lockForUpdate()->get();

			$day = $metAt->setTimezone(config('app.timezone'));
			$existing = Encounter::between($player, $other)->whereBetween('met_at', [$day->startOfDay(), $day->endOfDay()])->first();

			if ($existing !== null) {
				return [$existing, false];
			}

			return [Encounter::create([
				'user_id' => $player->id,
				'other_user_id' => $other->id,
				'met_at' => $metAt,
				'zone' => $zone,
				'user_reward_xp' => $this->bonus($player, $day),
				'other_reward_xp' => $this->bonus($other, $day),
				'validated_at' => now(),
			]), true];
		});
	}

	private function bonus(User $player, CarbonImmutable $day): int
	{
		$rewarded = Encounter::rewarding($player)->whereBetween('met_at', [$day->startOfDay(), $day->endOfDay()])->count();

		return $rewarded < config('encounters.daily_rewards') ? config('encounters.reward_xp') : 0;
	}

	private function refresh(User $player): void
	{
		try {
			$this->progress->refresh($player);
			$this->quests->refreshPlayer($player);
		} catch (Throwable $error) {
			report($error);
		}
	}

	private function recentPosition(User $player): ?UserPosition
	{
		$position = $player->position()->first();

		return $position !== null && $position->recorded_at->gte(now()->subMinutes(config('encounters.position_max_age_minutes'))) ? $position : null;
	}

	private function cheating(User $player, UserPosition $position): bool
	{
		return $position->mocked || $player->isBannedFromLocationTasks();
	}

	private function closeEnough(UserPosition $mine, UserPosition $theirs): bool
	{
		$cap = config('encounters.max_accuracy_m');
		$allowed = config('encounters.max_distance_m') + min($mine->accuracy_m ?? 0, $cap) + min($theirs->accuracy_m ?? 0, $cap);

		return Geo::distanceInMeters($mine->latitude, $mine->longitude, $theirs->latitude, $theirs->longitude) <= $allowed;
	}

	private function zone(float $latitude, float $longitude): string
	{
		return Geo::geohash($latitude, $longitude, config('encounters.zone_precision'));
	}

	private function refuse(string $field, string $message): never
	{
		throw ValidationException::withMessages([$field => $message]);
	}
}
