<?php

namespace App\Console\Commands;

use App\Services\EncounterService;
use Illuminate\Console\Command;

class ForgetEncounterZones extends Command
{
	protected $signature = 'rencontres:oublier-zones';

	protected $description = 'Efface la zone approximative des rencontres plus anciennes que la durée de conservation';

	public function handle(EncounterService $encounters): int
	{
		$this->info("Zone effacée pour {$encounters->forgetOldZones()} rencontre(s).");

		return self::SUCCESS;
	}
}
