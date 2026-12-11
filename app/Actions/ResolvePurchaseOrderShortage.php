<?php

declare(strict_types=1);

namespace App\Actions;

use App\Models\Expense;
use App\Models\ProductVariant;
use App\Models\PurchaseOrder;
use App\Models\PurchaseOrderItem;
use App\Services\CashFlowService;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class ResolvePurchaseOrderShortage
{
    public function __construct(private readonly CashFlowService $cashFlow) {}

    public function execute(PurchaseOrder $order, array $data): void
    {
        DB::transaction(function () use ($order, $data): void {
            $order = PurchaseOrder::where('shop_id', $order->shop_id)->lockForUpdate()->findOrFail($order->id);
            if ($order->shortageAdjustments()->where('submission_id', $data['submission_id'])->exists()) {
                return;
            }

            $shortages = $data['items'] ?? [];
            $refund = (float) ($data['refund_amount'] ?? 0);

            if ($shortages === [] && $refund <= 0) {
                throw ValidationException::withMessages(['items' => 'Enter an undelivered quantity or a refund amount.']);
            }

            if (! in_array($order->status, ['partially_arrived', 'closed_with_shortage'], true)) {
                throw ValidationException::withMessages(['items' => 'The purchase order must have a partial delivery to record a shortage refund.']);
            }

            if ($refund > 0 && $order->shortage_refund_closed_at !== null) {
                throw ValidationException::withMessages(['refund_amount' => 'Shortage refunds are closed for this purchase order. Reopen refunds first to record a payment.']);
            }

            if ($shortages !== []) {
                $this->recordShortage($order, $shortages, $data['reason'] ?? null);
            }

            if ($refund > 0) {
                $limit = $order->supplierRefundLimit();
                if ($refund > $limit) {
                    throw ValidationException::withMessages(['refund_amount' => 'The maximum refundable amount is '.number_format($limit, 2).' MMK.']);
                }

                $this->cashFlow->recordInflow($order->shop_id, $refund, 'refund', 'Supplier refund for PO '.$order->batch_name, PurchaseOrder::class, $order->id);
                $order->supplier_refunded_amount = round($order->supplier_refunded_amount + $refund, 2);
                $order->logAction('supplier_refund_received', [
                    'amount_mmk' => $refund,
                    'reason' => $data['reason'] ?? null,
                ]);
            }

            if ((bool) ($data['close_refund'] ?? false)) {
                if ($order->status !== 'closed_with_shortage') {
                    throw ValidationException::withMessages(['close_refund' => 'Only completed purchase orders can close remaining shortage refunds.']);
                }
                $this->applyRefundClosure($order, $data['reason'] ?? null);
            }

            $order->refreshPaymentStatus();
            $order->save();
            $order->shortageAdjustments()->create(['submission_id' => $data['submission_id'], 'refund_amount' => $refund]);
        }, 3);
    }

    public function closeRefund(PurchaseOrder $order, ?string $reason = null): void
    {
        DB::transaction(function () use ($order, $reason): void {
            $order = PurchaseOrder::where('shop_id', $order->shop_id)->lockForUpdate()->findOrFail($order->id);
            if ($order->status !== 'closed_with_shortage') {
                throw ValidationException::withMessages(['close_refund' => 'Only completed purchase orders can close remaining shortage refunds.']);
            }

            if ($order->shortage_refund_closed_at !== null) {
                return;
            }

            $this->applyRefundClosure($order, $reason);
            $order->save();
        }, 3);
    }

    public function reopenRefund(PurchaseOrder $order): void
    {
        DB::transaction(function () use ($order): void {
            $order = PurchaseOrder::where('shop_id', $order->shop_id)->lockForUpdate()->findOrFail($order->id);
            if ($order->shortage_refund_closed_at === null) {
                return;
            }

            if ($order->shortage_loss_expense_id !== null) {
                Expense::where('shop_id', $order->shop_id)
                    ->whereKey($order->shortage_loss_expense_id)
                    ->delete();
            }

            $order->shortage_refund_closed_at = null;
            $order->shortage_loss_expense_id = null;
            $order->save();
            $order->logAction('shortage_refund_reopened');
        }, 3);
    }

    private function applyRefundClosure(PurchaseOrder $order, ?string $reason): void
    {
        if ($order->shortage_refund_closed_at !== null) {
            return;
        }

        $unrecovered = $order->supplierRefundLimit();
        if ($unrecovered > 0) {
            $expense = Expense::create([
                'shop_id' => $order->shop_id,
                'title' => "PO Shortage Loss ({$order->batch_name})",
                'amount' => $unrecovered,
                'incurred_at' => now(),
                'category' => 'PO Sunk Cost',
                'note' => $reason ?: 'Unrecovered supplier shortage refund.',
            ]);
            $order->shortage_loss_expense_id = $expense->id;
        }

        $order->shortage_refund_closed_at = now();
        $order->logAction('shortage_refund_closed', [
            'unrecovered_mmk' => $unrecovered,
            'reason' => $reason,
        ]);
    }

    private function recordShortage(PurchaseOrder $order, array $shortages, ?string $reason): void
    {
        $items = $order->items()->lockForUpdate()->get()->keyBy('id');
        $quantityByVariant = [];

        foreach ($shortages as $index => $shortage) {
            $item = $items->get($shortage['id']);
            $quantity = (int) $shortage['quantity'];
            if (! $item || $quantity > $item->outstandingQuantity()) {
                throw ValidationException::withMessages(["items.{$index}.quantity" => 'Enter a quantity that is still outstanding on this purchase order.']);
            }

            $variantId = $item->product_variant_id;
            $quantityByVariant[$variantId] = ($quantityByVariant[$variantId] ?? 0) + $quantity;
            $item->cancelled_quantity += $quantity;
            $item->save();
        }

        $variants = ProductVariant::withTrashed()
            ->whereHas('product', fn ($query) => $query->where('shop_id', $order->shop_id))
            ->whereKey(array_keys($quantityByVariant))
            ->orderBy('id')
            ->lockForUpdate()
            ->get()
            ->keyBy('id');

        $affectedItems = [];
        foreach ($quantityByVariant as $variantId => $quantity) {
            $variant = $variants->get($variantId);
            if (! $variant || $quantity > $variant->pending_stock) {
                throw ValidationException::withMessages(['items' => 'Incoming stock does not match the outstanding PO quantities.']);
            }

            $remaining = $variant->pending_stock - $quantity;
            if ($remaining < max(0, -$variant->stock_quantity)) {
                throw ValidationException::withMessages(['items' => "Preorders for {$variant->sku} rely on these units. Resolve those preorders before removing the units from incoming stock."]);
            }

            $variant->update(['pending_stock' => $remaining]);
            $affectedItems[] = "{$variant->sku} × {$quantity}";
        }

        $previousCredit = $order->shortage_credit;
        $undeliveredGoods = $items->sum(fn (PurchaseOrderItem $item): float => $item->original_cost * $item->cancelled_quantity);
        // Prorate the goods discount by value. Delivery and service fees remain part of the PO.
        $goodsAfterDiscount = max(0, $order->total_goods_cost - $order->total_discount);
        $credit = $order->total_goods_cost > 0
            ? $undeliveredGoods * ($goodsAfterDiscount / $order->total_goods_cost) * $order->exchange_rate
            : 0;

        $order->shortage_credit = round($credit, 2);
        $order->grand_total = round($order->grand_total + $previousCredit - $order->shortage_credit, 2);
        $order->refreshReceivingStatus($items);
        $order->logAction('undelivered_items_recorded', [
            'items' => implode(', ', $affectedItems),
            'credit_mmk' => round($order->shortage_credit - $previousCredit, 2),
            'reason' => $reason,
        ]);
    }
}
