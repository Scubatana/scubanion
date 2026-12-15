<?php

namespace Tests\Unit\Support;

use App\Support\FriendCode;
use Illuminate\Support\Facades\DB;
use Mockery;
use Tests\TestCase;

class FriendCodeTest extends TestCase
{
	// Lettres et chiffres sans I, O, 0 ni 1, qu'on confond à l'écran.
	private const CODE_PATTERN = '/^[A-HJ-NP-Z2-9]{8}$/';

	public function test_a_typed_code_is_cleaned_and_put_in_capitals(): void
	{
		$this->assertSame('ABCD2345', FriendCode::normalize('abcd-2345'));
		$this->assertSame('ABCD2345', FriendCode::normalize(' ab cd 23 45 '));
		$this->assertSame('ABCD2345', FriendCode::normalize('ABCD.2345'));
	}

	public function test_a_generated_code_has_eight_easy_to_read_characters(): void
	{
		$this->mockUsersTable(alreadyTaken: [false]);

		$this->assertMatchesRegularExpression(self::CODE_PATTERN, FriendCode::generate());
	}

	public function test_a_code_already_taken_by_a_player_is_drawn_again(): void
	{
		// La base simulée répond « déjà pris » au premier code, puis « libre » au second.
		$checked = $this->mockUsersTable(alreadyTaken: [true, false]);

		$code = FriendCode::generate();

		$this->assertCount(2, $checked);
		$this->assertSame($checked[1], $code);
		$this->assertMatchesRegularExpression(self::CODE_PATTERN, $code);
	}

	/**
	 * Remplace la table users par un mock : chaque appel à exists() renvoie la réponse suivante.
	 *
	 * @param  list<bool>  $alreadyTaken
	 * @return \ArrayObject<int, string> les codes vérifiés, dans l'ordre
	 */
	private function mockUsersTable(array $alreadyTaken): \ArrayObject
	{
		$checked = new \ArrayObject;
		$query = Mockery::mock();

		$query->shouldReceive('where')
			->times(count($alreadyTaken))
			->andReturnUsing(function (string $column, string $code) use ($checked, $query) {
				$this->assertSame('friend_code', $column);
				$checked[] = $code;

				return $query;
			});
		$query->shouldReceive('exists')
			->times(count($alreadyTaken))
			->andReturn(...$alreadyTaken);

		DB::shouldReceive('table')
			->with('users')
			->times(count($alreadyTaken))
			->andReturn($query);

		return $checked;
	}
}
