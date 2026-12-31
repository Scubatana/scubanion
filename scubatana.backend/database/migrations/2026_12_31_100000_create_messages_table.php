<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
	public function up(): void
	{
		Schema::create('messages', function (Blueprint $table) {
			$table->id();
			// Retirer un ami, le bloquer ou supprimer un compte supprime l'amitié, donc la conversation.
			$table->foreignId('friendship_id')->constrained()->cascadeOnDelete();
			$table->foreignId('sender_id')->constrained('users')->cascadeOnDelete();
			$table->string('body', 500);
			$table->timestamp('read_at')->nullable();
			$table->timestamps();
			$table->index(['friendship_id', 'created_at']);
		});
	}

	public function down(): void
	{
		Schema::dropIfExists('messages');
	}
};
