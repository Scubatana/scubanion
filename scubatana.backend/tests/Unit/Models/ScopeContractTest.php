<?php

namespace Tests\Unit\Models;

use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Builder;
use PHPUnit\Framework\Attributes\DataProvider;
use ReflectionClass;
use ReflectionMethod;
use Tests\TestCase;

class ScopeContractTest extends TestCase
{
	public static function scopes(): array
	{
		$scopes = [];

		foreach (glob(dirname(__DIR__, 3).'/app/Models/*.php') as $file) {
			$model = new ReflectionClass('App\\Models\\'.basename($file, '.php'));

			foreach ($model->getMethods() as $method) {
				if ($method->getAttributes(Scope::class) !== []) {
					$scopes["{$model->getShortName()}::{$method->getName()}"] = [$method];
				}
			}
		}

		return $scopes;
	}

	#[DataProvider('scopes')]
	public function test_a_scope_returns_the_query_it_restricts(ReflectionMethod $scope): void
	{
		$this->assertSame(Builder::class, (string) $scope->getReturnType());
	}
}
