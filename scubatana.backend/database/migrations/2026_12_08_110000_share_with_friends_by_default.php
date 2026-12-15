<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
	public function up(): void
	{
		Schema::table('users', function (Blueprint $table) {
			$table->boolean('share_steps')->default(true)->change();
			$table->boolean('share_streak')->default(true)->change();
		});
	}

	public function down(): void
	{
		Schema::table('users', function (Blueprint $table) {
			$table->boolean('share_steps')->default(false)->change();
			$table->boolean('share_streak')->default(false)->change();
		});
	}
};
