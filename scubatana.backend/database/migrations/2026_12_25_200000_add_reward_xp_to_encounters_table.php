<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
	public function up(): void
	{
		Schema::table('encounters', function (Blueprint $table) {
			$table->unsignedInteger('user_reward_xp')->default(0)->after('zone');
			$table->unsignedInteger('other_reward_xp')->default(0)->after('user_reward_xp');
		});
	}

	public function down(): void
	{
		Schema::table('encounters', function (Blueprint $table) {
			$table->dropColumn(['user_reward_xp', 'other_reward_xp']);
		});
	}
};
