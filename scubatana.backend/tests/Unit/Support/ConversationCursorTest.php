<?php

namespace Tests\Unit\Support;

use App\Support\ConversationCursor;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

class ConversationCursorTest extends TestCase
{
	public function test_a_cursor_reads_back_what_it_wrote(): void
	{
		$cursor = ConversationCursor::parse('20261231182400-1-48');

		$this->assertSame('2026-12-31 18:24:00', $cursor->at->toDateTimeString());
		$this->assertSame(ConversationCursor::MESSAGE, $cursor->rank);
		$this->assertSame(48, $cursor->id);
		$this->assertSame('20261231182400-1-48', (string) $cursor);
	}

	#[DataProvider('invalidCursors')]
	public function test_it_refuses_an_invalid_cursor(string $value): void
	{
		$this->assertNull(ConversationCursor::parse($value));
	}

	public static function invalidCursors(): array
	{
		return [
			'vide' => [''],
			'texte' => ['hier'],
			'date impossible' => ['20261399182400-1-48'],
			'type inconnu' => ['20261231182400-2-48'],
			'suite ajoutée' => ["20261231182400-1-48\n"],
		];
	}
}
