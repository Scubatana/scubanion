<?php

namespace Tests\Feature\Friends;

use App\Enums\FriendshipStatus;
use App\Models\Block;
use App\Models\Cheer;
use App\Models\Companion;
use App\Models\Friendship;
use App\Models\Message;
use App\Models\Report;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ConversationsTest extends TestCase
{
	use RefreshDatabase;

	private User $lea;

	private User $yanis;

	private User $tom;

	private Friendship $friendship;

	protected function setUp(): void
	{
		parent::setUp();

		$this->travelTo('2026-12-31 18:00:00');
		$this->lea = User::factory()->create(['pseudo' => 'Lea']);
		$this->yanis = User::factory()->create(['pseudo' => 'Yanis']);
		$this->tom = User::factory()->create(['pseudo' => 'Tom']);
		$this->friendship = $this->befriend($this->lea, $this->yanis);
	}

	private function befriend(User $player, User $friend, FriendshipStatus $status = FriendshipStatus::Accepted): Friendship
	{
		return Friendship::create([
			'user_id' => $player->id,
			'friend_id' => $friend->id,
			'status' => $status,
			'accepted_at' => $status === FriendshipStatus::Accepted ? now() : null,
		]);
	}

	private function as(User $player): static
	{
		Sanctum::actingAs($player);

		return $this;
	}

	private function url(string $suffix = '', ?Friendship $friendship = null): string
	{
		return '/api/me/conversations/'.($friendship ?? $this->friendship)->id.$suffix;
	}

	private function send(User $from, mixed $body = 'On va au parc ?', ?Friendship $friendship = null): TestResponse
	{
		return $this->as($from)->postJson($this->url('/messages', $friendship), ['body' => $body]);
	}

	private function thread(User $player, ?string $before = null): TestResponse
	{
		return $this->as($player)->getJson($this->url($before === null ? '' : '?before='.urlencode($before)));
	}

	private function cheer(User $from, User $to): Cheer
	{
		return Cheer::create(['user_id' => $from->id, 'friend_id' => $to->id, 'day' => now()->toDateString()]);
	}

	public function test_every_route_requires_a_token(): void
	{
		$this->getJson('/api/me/conversations')->assertUnauthorized();
		$this->getJson($this->url())->assertUnauthorized();
		$this->postJson($this->url('/messages'), ['body' => 'Coucou'])->assertUnauthorized();
		$this->postJson($this->url('/read'), ['up_to' => 1])->assertUnauthorized();
	}

	public function test_a_sent_message_shows_on_both_sides(): void
	{
		$id = $this->send($this->lea, '  On va au parc ? 🎉  ')->assertCreated()->json('id');
		$message = ['type' => 'message', 'id' => $id, 'mine' => true, 'body' => 'On va au parc ? 🎉', 'sent_at' => '2026-12-31T18:00:00+01:00'];

		$this->thread($this->lea)->assertOk()->assertExactJson(['items' => [$message], 'before' => null]);
		$this->thread($this->yanis)->assertOk()->assertExactJson(['items' => [[...$message, 'mine' => false]], 'before' => null]);
	}

	public function test_it_refuses_an_empty_or_too_long_message(): void
	{
		$this->send($this->lea, '   ')->assertUnprocessable()->assertJsonValidationErrors(['body' => 'Écris un message.']);
		$this->send($this->lea, ['texte'])->assertUnprocessable()->assertJsonValidationErrors('body');
		$this->send($this->lea, str_repeat('é', 501))
			->assertUnprocessable()
			->assertJsonValidationErrors(['body' => 'Ton message ne doit pas dépasser 500 caractères.']);
		$this->send($this->lea, str_repeat('é', 500))->assertCreated();

		$this->assertSame(1, Message::count());
	}

	public function test_a_stranger_cannot_read_nor_write_in_a_conversation(): void
	{
		$id = $this->send($this->lea)->json('id');

		$this->thread($this->tom)->assertNotFound();
		$this->send($this->tom)->assertNotFound();
		$this->as($this->tom)->postJson($this->url('/read'), ['up_to' => $id])->assertNotFound();
		$this->as($this->tom)->getJson('/api/me/conversations')->assertExactJson(['unread' => 0, 'conversations' => []]);

		$this->assertSame(1, Message::count());
		$this->assertNull(Message::sole()->read_at);
	}

	public function test_an_invitation_is_not_a_conversation_yet(): void
	{
		$pending = $this->befriend($this->tom, $this->lea, FriendshipStatus::Pending);

		$this->send($this->tom, friendship: $pending)->assertConflict()->assertJsonPath('message', 'Vous devez être amis pour vous écrire.');
		$this->as($this->lea)->getJson($this->url(friendship: $pending))->assertConflict();
		$this->as($this->lea)->getJson('/api/me/conversations')->assertJsonCount(1, 'conversations');
	}

	public function test_a_block_closes_the_conversation_in_both_directions(): void
	{
		$this->send($this->lea)->assertCreated();
		$this->as($this->yanis)->postJson('/api/me/blocks', ['player_id' => $this->lea->id])->assertOk();

		$this->send($this->lea)->assertNotFound();
		$this->send($this->yanis)->assertNotFound();
		$this->assertSame(0, Message::count());
	}

	public function test_a_block_wins_even_if_the_friendship_is_still_there(): void
	{
		Block::create(['user_id' => $this->yanis->id, 'blocked_id' => $this->lea->id]);

		$this->send($this->lea)->assertNotFound();
		$this->thread($this->lea)->assertNotFound();
		$this->assertSame(0, Message::count());
	}

	public function test_the_thread_mixes_messages_and_cheers_in_order(): void
	{
		$first = $this->send($this->lea, 'Un')->json('id');
		$this->travel(1)->minutes();
		$cheer = $this->cheer($this->yanis, $this->lea);
		$this->travel(1)->minutes();
		$second = $this->send($this->yanis, 'Deux')->json('id');
		$this->cheer($this->lea, $this->tom);

		$items = $this->thread($this->lea)->assertOk()->json('items');

		$this->assertSame([['message', $first, true], ['cheer', $cheer->id, false], ['message', $second, false]], array_map(fn (array $item) => [$item['type'], $item['id'], $item['mine']], $items));
	}

	public function test_cheers_from_a_previous_friendship_do_not_come_back(): void
	{
		$this->cheer($this->lea, $this->yanis);
		$this->friendship->delete();
		$this->travel(1)->hours();
		$this->friendship = $this->befriend($this->yanis, $this->lea);

		$this->thread($this->lea)->assertExactJson(['items' => [], 'before' => null]);
		$this->as($this->lea)->getJson('/api/me/conversations')->assertJsonPath('conversations.0.last', null);
	}

	public function test_pages_neither_skip_nor_repeat_anything_even_within_the_same_second(): void
	{
		$expected = [];

		foreach (range(1, 70) as $number) {
			if ($number === 35) {
				$expected[] = 'cheer-'.$this->cheer($this->lea, $this->yanis)->id;
				$expected[] = 'cheer-'.$this->cheer($this->yanis, $this->lea)->id;
			}

			$expected[] = 'message-'.Message::create(['friendship_id' => $this->friendship->id, 'sender_id' => $this->lea->id, 'body' => "n° {$number}"])->id;
		}

		$seen = [];
		$before = null;
		$sizes = [];

		do {
			$page = $this->thread($this->lea, $before)->assertOk();
			$keys = array_map(fn (array $item) => "{$item['type']}-{$item['id']}", $page->json('items'));
			$seen = [...$keys, ...$seen];
			$sizes[] = count($keys);
			$before = $page->json('before');
		} while ($before !== null && count($sizes) < 10);

		$this->assertSame([30, 30, 12], $sizes);
		$this->assertCount(72, array_unique($seen));
		$this->assertEqualsCanonicalizing($expected, $seen);
	}

	public function test_a_message_arriving_while_scrolling_does_not_shift_the_older_page(): void
	{
		$ids = [];

		foreach (range(1, 40) as $number) {
			$this->travel(1)->seconds();
			$ids[] = Message::create(['friendship_id' => $this->friendship->id, 'sender_id' => $this->lea->id, 'body' => "n° {$number}"])->id;
		}

		$before = $this->thread($this->lea)->json('before');
		$this->travel(1)->seconds();
		$this->send($this->yanis)->assertCreated();

		$this->assertSame(array_slice($ids, 0, 10), array_column($this->thread($this->lea, $before)->json('items'), 'id'));
	}

	public function test_it_refuses_an_invalid_cursor(): void
	{
		$this->thread($this->lea, 'hier')->assertUnprocessable()->assertJsonValidationErrors('before');
	}

	public function test_the_list_shows_every_friend_with_the_latest_conversation_first(): void
	{
		Companion::factory()->for($this->yanis)->create(['name' => 'Bulle']);
		$nina = User::factory()->create(['pseudo' => 'Nina']);
		$this->befriend($nina, $this->lea);
		$withTom = $this->befriend($this->lea, $this->tom);

		$this->travel(1)->minutes();
		$this->send($this->tom, 'Bravo', $withTom);
		$this->travel(1)->minutes();
		$this->send($this->yanis, 'Un');
		$this->send($this->yanis, 'Deux');
		$this->travel(1)->minutes();
		$this->cheer($this->lea, $this->yanis);

		$list = $this->as($this->lea)->getJson('/api/me/conversations')->assertOk()->assertJsonPath('unread', 3)->json('conversations');

		$this->assertSame(['Yanis', 'Tom', 'Nina'], array_column(array_column($list, 'player'), 'pseudo'));
		$this->assertSame([2, 1, 0], array_column($list, 'unread'));
		$this->assertSame('cheer', $list[0]['last']['type']);
		$this->assertTrue($list[0]['last']['mine']);
		$this->assertSame('Bravo', $list[1]['last']['body']);
		$this->assertNull($list[2]['last']);
		$this->assertSame('Bulle', $list[0]['player']['companion']['name']);
		$this->assertArrayNotHasKey('today', $list[0]['player']);
	}

	public function test_the_list_does_not_run_more_queries_with_more_friends(): void
	{
		$count = function (): int {
			DB::flushQueryLog();
			DB::enableQueryLog();
			$this->as($this->lea)->getJson('/api/me/conversations')->assertOk();
			DB::disableQueryLog();

			return count(DB::getQueryLog());
		};

		$this->send($this->yanis);
		$before = $count();

		foreach (User::factory()->count(5)->create() as $friend) {
			$this->send($friend, friendship: $this->befriend($friend, $this->lea))->assertCreated();
		}

		$this->assertSame($before, $count());
	}

	public function test_reading_marks_received_messages_up_to_the_given_one(): void
	{
		$mine = $this->send($this->lea, 'Le mien')->json('id');
		$seen = $this->send($this->yanis, 'Vu')->json('id');
		$late = $this->send($this->yanis, 'Arrivé entre-temps')->json('id');

		$this->as($this->lea)->postJson($this->url('/read'), ['up_to' => $seen])->assertOk()->assertExactJson(['unread' => 1]);

		$this->assertNull(Message::find($mine)->read_at);
		$this->assertNotNull(Message::find($seen)->read_at);
		$this->assertNull(Message::find($late)->read_at);
		$this->as($this->lea)->getJson('/api/me/conversations')->assertJsonPath('unread', 1);
	}

	public function test_reading_does_not_touch_other_conversations_and_needs_a_message(): void
	{
		$withTom = $this->befriend($this->lea, $this->tom);
		$this->send($this->tom, friendship: $withTom);
		$last = $this->send($this->yanis)->json('id');

		$this->as($this->lea)->postJson($this->url('/read'), ['up_to' => $last])->assertExactJson(['unread' => 0]);
		$this->as($this->lea)->getJson('/api/me/conversations')->assertJsonPath('unread', 1);

		$this->as($this->lea)->postJson($this->url('/read'))->assertUnprocessable()->assertJsonValidationErrors('up_to');
		$this->as($this->lea)->postJson($this->url('/read'), ['up_to' => 'tout'])->assertUnprocessable()->assertJsonValidationErrors('up_to');
	}

	public function test_a_player_can_send_twenty_messages_per_minute(): void
	{
		for ($i = 0; $i < 20; $i++) {
			$this->send($this->lea)->assertCreated();
		}

		$this->send($this->lea)->assertTooManyRequests();
		$this->send($this->yanis)->assertCreated();
		$this->assertSame(21, Message::count());

		$this->travel(61)->seconds();
		$this->send($this->lea)->assertCreated();
	}

	public function test_refreshing_the_thread_does_not_use_up_the_limits_of_other_routes(): void
	{
		for ($i = 0; $i < 40; $i++) {
			$this->thread($this->lea)->assertOk();
		}

		$this->as($this->lea)->postJson("/api/me/friends/{$this->friendship->id}/cheer")->assertOk();
		$this->send($this->lea)->assertCreated();
	}

	public function test_a_received_message_can_be_reported_and_its_text_is_kept(): void
	{
		$id = $this->send($this->yanis, 'Message gênant')->json('id');

		$this->as($this->lea)->postJson('/api/me/reports', ['player_id' => $this->yanis->id, 'reason' => 'behavior', 'message_id' => $id])->assertCreated();
		$this->as($this->lea)->postJson('/api/me/blocks', ['player_id' => $this->yanis->id])->assertOk();

		$this->assertSame(0, Message::count());
		$this->assertSame('Message gênant', Report::sole()->message_body);
	}

	public function test_only_a_message_received_from_the_reported_player_can_be_reported(): void
	{
		$received = $this->send($this->yanis)->json('id');
		$mine = $this->send($this->lea)->json('id');
		$report = fn (User $from, User $reported, mixed $message) => $this->as($from)
			->postJson('/api/me/reports', ['player_id' => $reported->id, 'reason' => 'behavior', 'message_id' => $message]);

		$report($this->lea, $this->yanis, $mine)->assertUnprocessable()->assertJsonValidationErrors(['message_id' => "Ce message n'existe plus."]);
		$report($this->lea, $this->tom, $received)->assertUnprocessable()->assertJsonValidationErrors('message_id');
		$report($this->tom, $this->yanis, $received)->assertUnprocessable()->assertJsonValidationErrors('message_id');

		$this->assertSame(0, Report::count());
	}
}
