<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('products', function (Blueprint $table): void {
            $table->text('description')->nullable()->after('name');
            $table->boolean('is_published')->default(true)->after('is_active');
            $table->decimal('promo_price', 12, 2)->nullable()->after('retail_price');
            $table->json('bundle_tiers')->nullable()->after('promo_price');
        });
    }

    public function down(): void
    {
        Schema::table('products', function (Blueprint $table): void {
            $table->dropColumn(['description', 'is_published', 'promo_price', 'bundle_tiers']);
        });
    }
};

