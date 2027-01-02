<?php

namespace Tests\Feature\Friends;

use App\Enums\FriendshipStatus;
use App\Models\Friendship;
use App\Models\User;
use App\Services\FriendshipService;
use Illuminate\Foundation\Testing\DatabaseTruncation;
use PHPUnit\Framework\Attributes\Group;
use Tests\RunsConcurrently;
use Tests\TestCase;

#[Group('mariadb')]
class InvitationConcurrencyTest extends TestCase
{
	use DatabaseTruncation;
	use RunsConcurrently;

	private const ROUNDS = 5;

	protected $exceptTables = ['migrations', 'place_types', 'task_types', 'accessories'];

	protected function setUp(): void
	{
		$this->requireConcurrency();

		parent::setUp();
	}

	public function test_two_players_inviting_each_other_at_the_same_time_become_friends_once(): void
	{
		foreach (range(1, self::ROUNDS) as $round) {
			$lea = User::factory()->create(['pseudo' => "Lea{$round}"]);
			$yanis = User::factory()->create(['pseudo' => "Yanis{$round}"]);
			$invite = fn (User $from, User $to) => fn () => app(FriendshipService::class)->invite($from, $to->friend_code)->status->value;

			$results = $this->simultaneously($invite($lea, $yanis), $invite($yanis, $lea));
			sort($results);

			$this->assertSame([FriendshipStatus::Accepted->value, FriendshipStatus::Pending->value], $results, "Round {$round}");
			$this->assertSame(FriendshipStatus::Accepted, Friendship::between($lea, $yanis)->sole()->status, "Round {$round}");
		}
	}
}
