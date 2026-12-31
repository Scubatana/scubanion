<?php

namespace Tests\Unit\Models;

use App\Enums\FriendshipStatus;
use App\Models\Friendship;
use App\Models\Message;
use App\Models\Report;
use App\Models\User;
use App\Services\BlockService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use InvalidArgumentException;
use Tests\TestCase;

class MessageTest extends TestCase
{
	use RefreshDatabase;

	private User $lea;

	private User $yanis;

	private Friendship $friendship;

	protected function setUp(): void
	{
		parent::setUp();

		$this->lea = User::factory()->create(['pseudo' => 'Lea']);
		$this->yanis = User::factory()->create(['pseudo' => 'Yanis']);
		$this->friendship = Friendship::create([
			'user_id' => $this->lea->id,
			'friend_id' => $this->yanis->id,
			'status' => FriendshipStatus::Accepted,
			'accepted_at' => now(),
		]);
	}

	private function write(User $sender, string $body = 'On va au parc ?'): Message
	{
		return Message::create(['friendship_id' => $this->friendship->id, 'sender_id' => $sender->id, 'body' => $body]);
	}

	public function test_a_message_knows_its_conversation_and_its_sender(): void
	{
		$message = $this->write($this->lea, 'On va au parc ? 🎉')->fresh();

		$this->assertTrue($message->friendship->is($this->friendship));
		$this->assertTrue($message->sender->is($this->lea));
		$this->assertSame('On va au parc ? 🎉', $message->body);
		$this->assertNull($message->read_at);
	}

	public function test_a_stranger_cannot_write_in_the_conversation(): void
	{
		$tom = User::factory()->create(['pseudo' => 'Tom']);

		$this->expectException(InvalidArgumentException::class);

		$this->write($tom);
	}

	public function test_unread_messages_are_those_received_and_not_read_yet(): void
	{
		$this->write($this->lea);
		$this->write($this->yanis)->update(['read_at' => now()]);
		$unread = $this->write($this->yanis);

		$this->assertSame([$unread->id], Message::unreadBy($this->lea)->pluck('id')->all());
	}

	public function test_removing_a_friend_deletes_the_conversation(): void
	{
		$this->write($this->lea);
		$this->write($this->yanis);

		$this->friendship->delete();

		$this->assertSame(0, Message::count());
	}

	public function test_blocking_a_friend_deletes_the_conversation(): void
	{
		$this->write($this->lea);

		app(BlockService::class)->block($this->yanis, $this->lea);

		$this->assertSame(0, Message::count());
	}

	public function test_messages_are_deleted_with_the_account_of_either_player(): void
	{
		$this->write($this->lea);
		$this->write($this->yanis);

		$this->yanis->delete();

		$this->assertSame(0, Message::count());
	}

	public function test_a_report_keeps_the_text_of_a_deleted_message(): void
	{
		$message = $this->write($this->yanis, 'Message gênant');
		$report = Report::create([
			'user_id' => $this->lea->id,
			'reported_id' => $this->yanis->id,
			'reason' => 'behavior',
			'message_body' => $message->body,
		]);

		$this->friendship->delete();

		$this->assertSame(0, Message::count());
		$this->assertSame('Message gênant', $report->fresh()->message_body);
	}
}
