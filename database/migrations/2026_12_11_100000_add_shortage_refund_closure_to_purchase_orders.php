<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('purchase_orders', function (Blueprint $table): void {
            $table->timestamp('shortage_refund_closed_at')->nullable();
            $table->foreignId('shortage_loss_expense_id')->nullable()->constrained('expenses')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('purchase_orders', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('shortage_loss_expense_id');
            $table->dropColumn('shortage_refund_closed_at');
        });
    }
};

