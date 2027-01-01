<?php

namespace Tests;

use Illuminate\Support\Facades\DB;

trait RunsConcurrently
{
	private function requireConcurrency(): void
	{
		if (getenv('RUN_CONCURRENCY_TESTS') !== '1' || ! in_array(getenv('DB_CONNECTION'), ['mysql', 'mariadb'], true) || ! function_exists('pcntl_fork')) {
			$this->markTestSkipped('Concurrency tests need RUN_CONCURRENCY_TESTS=1, a MariaDB database and the pcntl extension.');
		}
	}

	private function simultaneously(callable ...$requests): array
	{
		$start = microtime(true) + 0.5;
		$files = [];
		$children = [];
		DB::disconnect();

		foreach ($requests as $index => $request) {
			$files[$index] = tempnam(sys_get_temp_dir(), 'scubanion-race-');
			$pid = pcntl_fork();

			if ($pid === 0) {
				DB::purge();
				time_sleep_until($start);

				try {
					$result = $request();
				} catch (\Throwable $error) {
					$result = 'exception: '.$error::class;
				}

				file_put_contents($files[$index], serialize($result));
				posix_kill(posix_getpid(), SIGKILL);
			}

			$children[] = $pid;
		}

		foreach ($children as $pid) {
			pcntl_waitpid($pid, $status);
		}

		DB::reconnect();

		return array_map(function (string $file): mixed {
			$result = unserialize((string) file_get_contents($file));
			unlink($file);

			return $result;
		}, $files);
	}
}
