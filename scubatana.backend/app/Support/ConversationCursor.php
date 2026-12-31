<?php

namespace App\Support;

use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use Illuminate\Contracts\Database\Eloquent\Builder;

// Une place dans le fil d'une conversation. Messages et coups de patte viennent de deux tables :
// à la même seconde, le type puis l'identifiant les départagent, pour ne sauter ni répéter personne.
final readonly class ConversationCursor
{
	public const CHEER = 0;

	public const MESSAGE = 1;

	private const FORMAT = 'YmdHis';

	public function __construct(public CarbonImmutable $at, public int $rank, public int $id) {}

	public static function of(CarbonInterface $at, int $rank, int $id): self
	{
		return new self(CarbonImmutable::instance($at), $rank, $id);
	}

	public static function parse(string $value): ?self
	{
		if (preg_match('/\A(\d{14})-([01])-(\d{1,18})\z/', $value, $parts) !== 1) {
			return null;
		}

		$at = CarbonImmutable::createFromFormat(self::FORMAT, $parts[1]);

		return $at?->format(self::FORMAT) === $parts[1] ? new self($at, (int) $parts[2], (int) $parts[3]) : null;
	}

	public function __toString(): string
	{
		return "{$this->at->format(self::FORMAT)}-{$this->rank}-{$this->id}";
	}

	public function compare(self $other): int
	{
		return [$this->at->format(self::FORMAT), $this->rank, $this->id] <=> [$other->at->format(self::FORMAT), $other->rank, $other->id];
	}

	// Garde les lignes de ce type placées avant le curseur.
	public function restrict(Builder $query, int $rank): void
	{
		$query->where(function (Builder $older) use ($rank): void {
			$older->where('created_at', '<', $this->at);

			if ($rank < $this->rank) {
				$older->orWhere('created_at', $this->at);
			} elseif ($rank === $this->rank) {
				$older->orWhere(fn (Builder $same) => $same->where('created_at', $this->at)->where('id', '<', $this->id));
			}
		});
	}
}
