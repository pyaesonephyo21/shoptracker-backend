<?php

namespace App\Models;

use App\Traits\BelongsToShop;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\MorphMany;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Auth;
use Spatie\Activitylog\LogOptions;
use Spatie\Activitylog\Traits\LogsActivity;

class PurchaseOrder extends Model
{
    use BelongsToShop, HasFactory, LogsActivity;

    // 1. Allow Mass Assignment
    // This lets us do PurchaseOrder::create($data) safely
    protected $guarded = ['id'];

    // Disable automatic Spatie logging since we manually call logAction()
    protected static $recordEvents = [];

    protected $casts = [
        'exchange_rate' => 'float',
        'total_goods_cost' => 'float',
        'foreign_deli_fee' => 'float',
        'total_discount' => 'float',
        'supplier_fee_percentage' => 'float',
        'supplier_fee' => 'float',
        'cargo_fee' => 'float',
        'local_deli_fee' => 'float',
        'grand_total' => 'float',
        'paid_amount' => 'float',
        'supplier_paid_amount' => 'float',
        'shortage_credit' => 'float',
        'supplier_refunded_amount' => 'float',
        'shortage_refund_closed_at' => 'datetime',
        'adjustment_amount' => 'float',
        'is_paid' => 'boolean',
    ];

    protected $appends = ['supplier_name'];

    public function getSupplierNameAttribute()
    {
        return $this->supplier_id ? $this->supplier->name : $this->local_shop_name;
    }

    // ==========================
    // RELATIONSHIPS
    // ==========================

    // This is what allows $po->items() to work
    public function items()
    {
        return $this->hasMany(PurchaseOrderItem::class);
    }

    public function shortageAdjustments(): HasMany
    {
        return $this->hasMany(PurchaseOrderShortageAdjustment::class);
    }

    public function shortageLossExpense(): BelongsTo
    {
        return $this->belongsTo(Expense::class, 'shortage_loss_expense_id');
    }

    public function cashTransactions(): MorphMany
    {
        return $this->morphMany(CashTransaction::class, 'reference');
    }

    public function supplierPaymentAmount(): float
    {
        if ($this->supplier_paid_amount !== null) {
            return $this->supplier_paid_amount;
        }

        // Older partial receipts stored shipping and supplier payments in the same total.
        $recordedShipmentPayments = -(float) $this->cashTransactions()
            ->where('shop_id', $this->shop_id)
            ->where('type', 'purchase')
            ->where('description', 'like', 'Partial Shipment Cargo & Delivery Fee for PO %')
            ->sum('amount');
        $shipmentPayments = max($recordedShipmentPayments, $this->cargo_fee + $this->local_deli_fee + $this->adjustment_amount, 0);

        return max(0, round($this->paid_amount - $shipmentPayments, 2));
    }

    public function supplierRefundLimit(): float
    {
        if ($this->shortage_refund_closed_at !== null || $this->shortage_credit <= $this->supplier_refunded_amount) {
            return 0.0;
        }

        $available = min($this->shortage_credit, $this->supplierPaymentAmount());

        return max(0, round($available - $this->supplier_refunded_amount, 2));
    }

    /** @param Collection<int, PurchaseOrderItem> $items */
    public function refreshReceivingStatus(Collection $items): void
    {
        if ($items->contains(fn (PurchaseOrderItem $item): bool => $item->outstandingQuantity() > 0)) {
            $this->status = 'partially_arrived';

            return;
        }

        $this->status = $items->contains(fn (PurchaseOrderItem $item): bool => $item->cancelled_quantity > 0)
            ? 'closed_with_shortage'
            : 'arrived';
    }

    public function refreshPaymentStatus(): void
    {
        $netPaid = round($this->paid_amount - $this->supplier_refunded_amount, 2);
        $this->payment_status = match (true) {
            $netPaid >= $this->grand_total => 'paid',
            $netPaid > 0 => 'partial',
            default => 'unpaid',
        };
    }

    public function logAction($action, $details = [])
    {
        // Wrap Spatie's activity log to maintain backwards compatibility
        activity()
            ->performedOn($this)
            ->causedBy(Auth::user())
            ->withProperties([
                'by' => Auth::user()->name ?? 'System',
                'details' => $details,
            ])
            ->log($action);
    }

    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()
            ->logOnly(['status', 'payment_status', 'total_goods_cost', 'total_discount', 'paid_amount', 'grand_total'])
            ->logOnlyDirty()
            ->dontSubmitEmptyLogs();
    }

    public function shop()
    {
        return $this->belongsTo(Shop::class);
    }

    public function supplier()
    {
        return $this->belongsTo(Supplier::class);
    }

    public function scopeFilter($query, array $filters)
    {
        $query->when($filters['search'] ?? null, function ($query, $search) {
            $query->where(function ($q) use ($search) {
                $q->where('batch_name', 'like', "%{$search}%")
                    ->orWhere('local_shop_name', 'like', "%{$search}%")
                    ->orWhereHas('supplier', function ($sq) use ($search) {
                        $sq->where('name', 'like', "%{$search}%");
                    });
            });
        })->when($filters['status'] ?? null, function ($query, $status) {
            $query->where('status', $status);
        })->when($filters['payment_status'] ?? null, function ($query, $paymentStatus) {
            $query->where('payment_status', $paymentStatus);
        })->when($filters['start_date'] ?? null, function ($query, $startDate) {
            $query->whereDate('created_at', '>=', $startDate);
        })->when($filters['end_date'] ?? null, function ($query, $endDate) {
            $query->whereDate('created_at', '<=', $endDate);
        });
    }
}
