<?php

namespace App\Http\Controllers;

use App\Enums\FriendshipStatus;
use App\Http\Requests\ReadConversationRequest;
use App\Http\Requests\SendMessageRequest;
use App\Http\Requests\ShowConversationRequest;
use App\Models\Friendship;
use App\Models\User;
use App\Services\ConversationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ConversationController extends Controller
{
	public function __construct(private ConversationService $conversations) {}

	public function index(Request $request): JsonResponse
	{
		return response()->json($this->conversations->overview($request->user()));
	}

	public function show(ShowConversationRequest $request, Friendship $friendship): JsonResponse
	{
		$player = $request->user();
		$this->ensureOpen($player, $friendship);

		return response()->json($this->conversations->thread($player, $friendship, $request->cursor()));
	}

	public function store(SendMessageRequest $request, Friendship $friendship): JsonResponse
	{
		$player = $request->user();
		$this->ensureOpen($player, $friendship);

		$message = $this->conversations->send($player, $friendship, $request->validated('body'));
		abort_if($message === null, 404);

		return response()->json($this->conversations->item($message, $player), 201);
	}

	public function read(ReadConversationRequest $request, Friendship $friendship): JsonResponse
	{
		$player = $request->user();
		$this->ensureOpen($player, $friendship);

		return response()->json(['unread' => $this->conversations->markRead($player, $friendship, (int) $request->validated('up_to'))]);
	}

	// Une conversation d'autres joueurs et un blocage donnent la même réponse : on ne révèle ni l'un ni l'autre.
	private function ensureOpen(User $player, Friendship $friendship): void
	{
		abort_unless(in_array($player->id, [$friendship->user_id, $friendship->friend_id], true), 404);
		abort_if($this->conversations->isBlocked($friendship), 404);
		abort_if($friendship->status !== FriendshipStatus::Accepted, 409, 'Vous devez être amis pour vous écrire.');
	}
}
