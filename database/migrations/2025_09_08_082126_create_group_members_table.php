<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('group_members', function (Blueprint $table) {
            $table->id();
            $table->string('group_id');
            $table->string('local_user_id');
            $table->string('name');
            $table->timestamp('joined_at');
            $table->timestamps();

            // Foreign key constraint
            $table->foreign('group_id')->references('id')->on('groups')->onDelete('cascade');

            // Unique constraint to prevent duplicate names within a group
            $table->unique(['group_id', 'name']);

            // Index for efficient lookups
            $table->index(['group_id', 'local_user_id']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('group_members');
    }
};
