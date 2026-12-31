<?php

namespace App\Services;

use App\Models\Block;
use App\Models\Cheer;
use App\Models\Friendship;
use App\Models\Message;
use App\Models\User;
use App\Support\ConversationCursor;
use Illuminate\Contracts\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class ConversationService
{
	public const PAGE_SIZE = 30;

	public function __construct(private FriendshipService $friends) {}

	// Tous les amis, la conversation la plus récente en premier, ceux sans échange à la fin.
	public function overview(User $player): array
	{
		$friendships = Friendship::involving($player)->accepted()->with(['requester.companion', 'invitee.companion'])->orderBy('id')->get();
		$ids = $friendships->modelKeys();
		$messages = Message::whereIn('id', Message::selectRaw('max(id)')->whereIn('friendship_id', $ids)->groupBy('friendship_id'))->get()->keyBy('friendship_id');
		$unread = Message::unreadBy($player)->whereIn('friendship_id', $ids)->groupBy('friendship_id')->selectRaw('friendship_id, count(*) as total')->pluck('total', 'friendship_id');
		$cheers = $this->lastCheers($player);

		$conversations = $friendships->map(function (Friendship $friendship) use ($player, $messages, $unread, $cheers): array {
			$friend = $friendship->otherThan($player);
			$cheer = $cheers->get($friend->id);

			$last = collect([
				$messages->get($friendship->id),
				$cheer?->created_at->gte($friendship->accepted_at) ? $cheer : null,
			])->filter()->sort($this->newestFirst(...))->first();

			return [
				'last' => $last,
				'view' => [
					'id' => $friendship->id,
					'unread' => (int) ($unread[$friendship->id] ?? 0),
					'player' => $this->friends->identity($friend),
					'last' => $last === null ? null : $this->item($last, $player),
				],
			];
		})->sort(fn (array $a, array $b) => match (true) {
			$a['last'] === null || $b['last'] === null => ($a['last'] === null) <=> ($b['last'] === null),
			default => $this->newestFirst($a['last'], $b['last']),
		});

		return [
			'unread' => (int) $unread->sum(),
			'conversations' => $conversations->pluck('view')->values()->all(),
		];
	}

	// Une page du fil, du plus ancien au plus récent. `before` ouvre la page précédente.
	public function thread(User $player, Friendship $friendship, ?ConversationCursor $before = null): array
	{
		$messages = Message::where('friendship_id', $friendship->id);
		$cheers = Cheer::where('created_at', '>=', $friendship->accepted_at)
			->where(fn (Builder $pair) => $pair
				->where(fn (Builder $ours) => $ours->where('user_id', $friendship->user_id)->where('friend_id', $friendship->friend_id))
				->orWhere(fn (Builder $theirs) => $theirs->where('user_id', $friendship->friend_id)->where('friend_id', $friendship->user_id)));

		$found = $this->newest($messages, ConversationCursor::MESSAGE, $before)
			->concat($this->newest($cheers, ConversationCursor::CHEER, $before))
			->sort($this->newestFirst(...))
			->values();
		$page = $found->take(self::PAGE_SIZE);

		return [
			'items' => $page->reverse()->map(fn (Message|Cheer $entry) => $this->item($entry, $player))->values()->all(),
			'before' => $found->count() > self::PAGE_SIZE ? (string) $this->cursor($page->last()) : null,
		];
	}

	// Null si l'amitié vient d'être supprimée ou si l'un des deux a bloqué l'autre.
	public function send(User $player, Friendship $friendship, string $body): ?Message
	{
		return DB::transaction(function () use ($player, $friendship, $body): ?Message {
			// Les joueurs d'abord, comme BlockService : dans un autre ordre, un envoi et un blocage simultanés se bloqueraient l'un l'autre.
			User::whereKey([$friendship->user_id, $friendship->friend_id])->orderBy('id')->lockForUpdate()->get();
			$current = Friendship::whereKey($friendship->id)->lockForUpdate()->first();

			if ($current === null || $this->isBlocked($current)) {
				return null;
			}

			return Message::create(['friendship_id' => $current->id, 'sender_id' => $player->id, 'body' => $body]);
		});
	}

	// Marque comme lus les messages reçus jusqu'à celui-ci, et renvoie le nombre de ceux qui restent non lus.
	public function markRead(User $player, Friendship $friendship, int $upTo): int
	{
		Message::unreadBy($player)->where('friendship_id', $friendship->id)->where('id', '<=', $upTo)->update(['read_at' => now()]);

		return Message::unreadBy($player)->where('friendship_id', $friendship->id)->count();
	}

	public function isBlocked(Friendship $friendship): bool
	{
		return Block::between($friendship->requester, $friendship->invitee)->exists();
	}

	public function item(Message|Cheer $entry, User $player): array
	{
		if ($entry instanceof Cheer) {
			return [
				'type' => 'cheer',
				'id' => $entry->id,
				'mine' => $entry->user_id === $player->id,
				'sent_at' => $entry->created_at->toIso8601String(),
			];
		}

		return [
			'type' => 'message',
			'id' => $entry->id,
			'mine' => $entry->sender_id === $player->id,
			'body' => $entry->body,
			'sent_at' => $entry->created_at->toIso8601String(),
		];
	}

	// Le dernier coup de patte échangé avec chaque joueur, dans un sens ou dans l'autre.
	private function lastCheers(User $player): Collection
	{
		$latest = Cheer::selectRaw('max(id)')
			->where(fn (Builder $either) => $either->where('user_id', $player->id)->orWhere('friend_id', $player->id))
			->groupBy('user_id', 'friend_id');

		return Cheer::whereIn('id', $latest)
			->orderBy('id')
			->get()
			->keyBy(fn (Cheer $cheer) => $cheer->user_id === $player->id ? $cheer->friend_id : $cheer->user_id);
	}

	// Une ligne de plus que la page, pour savoir s'il reste plus ancien.
	private function newest(Builder $query, int $rank, ?ConversationCursor $before): Collection
	{
		$before?->restrict($query, $rank);

		return $query->orderByDesc('created_at')->orderByDesc('id')->limit(self::PAGE_SIZE + 1)->get()->toBase();
	}

	private function newestFirst(Message|Cheer $a, Message|Cheer $b): int
	{
		return $this->cursor($b)->compare($this->cursor($a));
	}

	private function cursor(Message|Cheer $entry): ConversationCursor
	{
		return ConversationCursor::of($entry->created_at, $entry instanceof Cheer ? ConversationCursor::CHEER : ConversationCursor::MESSAGE, $entry->id);
	}
}
