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
            $table->decimal('supplier_paid_amount', 12, 2)->nullable();
            $table->decimal('shortage_credit', 12, 2)->default(0);
            $table->decimal('supplier_refunded_amount', 12, 2)->default(0);
        });

        Schema::table('purchase_order_items', function (Blueprint $table): void {
            $table->unsignedInteger('cancelled_quantity')->default(0);
        });

        Schema::create('purchase_order_shortage_adjustments', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('purchase_order_id')->constrained()->cascadeOnDelete();
            $table->uuid('submission_id');
            $table->decimal('refund_amount', 12, 2);
            $table->timestamps();
            $table->unique(['purchase_order_id', 'submission_id'], 'po_shortage_adjustment_submission_unique');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('purchase_order_shortage_adjustments');

        Schema::table('purchase_order_items', function (Blueprint $table): void {
            $table->dropColumn('cancelled_quantity');
        });

        Schema::table('purchase_orders', function (Blueprint $table): void {
            $table->dropColumn(['supplier_paid_amount', 'shortage_credit', 'supplier_refunded_amount']);
        });
    }
};
