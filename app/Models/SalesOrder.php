<?php

namespace App\Models;

use App\Traits\BelongsToShop;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Auth;
use Spatie\Activitylog\LogOptions;
use Spatie\Activitylog\Traits\LogsActivity;

class SalesOrder extends Model
{
    use BelongsToShop, HasFactory;
    use LogsActivity;

    protected $guarded = ['id'];

    // Disable automatic Spatie logging since we manually call logAction()
    protected static $recordEvents = [];

    protected $casts = [
        'order_number' => 'integer',
        'is_deli_prepaid' => 'boolean',
        'created_at' => 'datetime',
        // Cast decimals to ensure math accuracy in PHP
        'subtotal' => 'float',
        'discount_value' => 'float',
        'delivery_fee' => 'float',
        'courier_service_fee' => 'float',
        'extra_fee' => 'float',
        'paid_amount' => 'float',
    ];

    protected static function booted(): void
    {
        static::creating(function (SalesOrder $order) {
            if (empty($order->order_number) && ! empty($order->shop_id)) {
                $max = static::withoutGlobalScopes()
                    ->where('shop_id', $order->shop_id)
                    ->lockForUpdate()
                    ->max('order_number');
                $order->order_number = ($max ?? 0) + 1;
            }
        });
    }

    public function items()
    {
        return $this->hasMany(SalesOrderItem::class);
    }

    public function getTargetCollectionAttribute(): float
    {
        if (! $this->courier_id) {
            return (float) $this->customer_grand_total;
        }

        if ($this->money_collected_by === 'seller') {
            return (float) ($this->is_deli_prepaid
                ? $this->customer_grand_total
                : (($this->subtotal - $this->discount_total) + $this->extra_fee));
        }

        // COD: Courier collects from customer and remits net revenue to seller
        return (float) $this->net_revenue;
    }

    public function getBalanceAttribute(): float
    {
        return (float) ($this->target_collection - $this->paid_amount);
    }

    public function getIsCodAttribute(): bool
    {
        if ((float) $this->paid_amount > 0) {
            return false;
        }

        if (in_array($this->payment_status, ['paid', 'partial'])) {
            return false;
        }

        if ($this->courier_id && ($this->money_collected_by === 'seller' || $this->is_deli_prepaid)) {
            return false;
        }

        return true;
    }

    /**
     * Scope queries to orders eligible for COD bulk actions, matching getIsCodAttribute().
     */
    public function scopeCodEligible(Builder $query): Builder
    {
        return $query
            ->where(function (Builder $q): void {
                $q->whereNull('paid_amount')
                    ->orWhere('paid_amount', '<=', 0);
            })
            ->where(function (Builder $q): void {
                $q->whereNull('payment_status')
                    ->orWhereNotIn('payment_status', ['paid', 'partial']);
            })
            ->where(function (Builder $q): void {
                $q->whereNull('courier_id')
                    ->orWhere(function (Builder $q2): void {
                        $q2->where(function (Builder $q3): void {
                            $q3->whereNull('money_collected_by')
                                ->orWhere('money_collected_by', '!=', 'seller');
                        })->where(function (Builder $q3): void {
                            $q3->whereNull('is_deli_prepaid')
                                ->orWhere('is_deli_prepaid', false);
                        });
                    });
            });
    }

    // FIX: Relationship must point to Courier, not Item
    public function courier()
    {
        return $this->belongsTo(Courier::class);
    }

    // Helper to log changes cleanly
    public function logAction($action, $details = [])
    {
        // Wrap Spatie's activity log to maintain backwards compatibility
        // with all existing Service classes that call this method.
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
            ->logOnly(['status', 'payment_status', 'delivery_fee', 'discount_total', 'paid_amount', 'net_revenue'])
            ->logOnlyDirty()
            ->dontSubmitEmptyLogs();
    }

    public function payments()
    {
        return $this->hasMany(SalesOrderPayment::class);
    }

    public function scopeFilter($query, array $filters)
    {
        $query->when($filters['status'] ?? null, function ($query, $status) {
            $query->where('status', $status);
        })->when($filters['settlement_status'] ?? null, function ($query, $settlementStatus) {
            $query->where('payment_status', $settlementStatus);
        })->when($filters['payment_method'] ?? null, function ($query, $paymentMethod) {
            $query->whereHas('payments', function ($pq) use ($paymentMethod) {
                $pq->where('payment_method', $paymentMethod)
                    ->whereRaw('sales_order_payments.id = (select max(id) from sales_order_payments as sop where sop.sales_order_id = sales_orders.id)');
            });
        })->when($filters['search'] ?? null, function ($query, $search) {
            $trimmedSearch = ltrim(trim((string) $search), '#');
            $query->where(function ($q) use ($search, $trimmedSearch) {
                $q->where('customer_name', 'like', "%{$search}%")
                    ->orWhere('customer_phone', 'like', "%{$search}%")
                    ->orWhere('delivery_address', 'like', "%{$search}%")
                    ->orWhere('id', 'like', "%{$search}%");
                if (is_numeric($trimmedSearch)) {
                    $q->orWhere('order_number', (int) $trimmedSearch);
                }
            });
        })->when($filters['start_date'] ?? null, function ($query, $startDate) {
            $query->whereDate('created_at', '>=', $startDate);
        })->when($filters['end_date'] ?? null, function ($query, $endDate) {
            $query->whereDate('created_at', '<=', $endDate);
        });
    }
}
