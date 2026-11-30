<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('myanmar_states', function (Blueprint $table) {
            $table->id();
            $table->string('pcode', 16)->unique();
            $table->string('name_en', 100);
            $table->string('name_mm', 150);
            $table->string('type', 32)->default('Region');
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->timestamps();

            $table->index('sort_order');
        });

        Schema::create('myanmar_townships', function (Blueprint $table) {
            $table->id();
            $table->foreignId('myanmar_state_id')->constrained('myanmar_states')->cascadeOnDelete();
            $table->string('pcode', 24)->unique();
            $table->string('name_en', 120);
            $table->string('name_mm', 150);
            $table->boolean('is_subtown')->default(false);
            $table->timestamps();

            $table->index(['myanmar_state_id', 'name_en']);
        });

        Schema::table('customer_addresses', function (Blueprint $table) {
            $table->foreignId('myanmar_state_id')
                ->nullable()
                ->after('phone')
                ->constrained('myanmar_states')
                ->nullOnDelete();
            $table->foreignId('myanmar_township_id')
                ->nullable()
                ->after('myanmar_state_id')
                ->constrained('myanmar_townships')
                ->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('customer_addresses', function (Blueprint $table) {
            $table->dropConstrainedForeignId('myanmar_township_id');
            $table->dropConstrainedForeignId('myanmar_state_id');
        });

        Schema::dropIfExists('myanmar_townships');
        Schema::dropIfExists('myanmar_states');
    }
};

