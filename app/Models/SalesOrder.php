<?php

namespace App\Models;

use App\Models\Customer;
use App\Traits\BelongsToShop;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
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

    public function courier()
    {
        return $this->belongsTo(Courier::class);
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function logAction($action, $details = [])
    {
        $causer = Auth::guard('web')->user() ?? Auth::guard('customer')->user();

        activity()
            ->performedOn($this)
            ->causedBy($causer)
            ->withProperties([
                'by' => $causer->name ?? $this->customer_name ?? 'System',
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

    /**
     * Serialize an order for storefront customer views without internal cost or profit fields.
     *
     * @return array<string, mixed>
     */
    public function toStorefrontArray(): array
    {
        $groupedItems = [];

        foreach ($this->items as $item) {
            $variant = $item->productVariant;
            $unitPrice = (float) $item->unit_price;
            $discountType = (string) ($item->discount_type ?? 'none');
            $discountValue = (float) ($item->discount_value ?? 0);
            $discountReason = $item->discount_reason;

            $groupKey = implode('|', [
                (string) $item->product_variant_id,
                number_format($unitPrice, 4, '.', ''),
                $discountType,
                number_format($discountValue, 4, '.', ''),
                (string) ($discountReason ?? ''),
            ]);

            if (! isset($groupedItems[$groupKey])) {
                $variantAttributes = is_array($variant?->attributes)
                    ? implode(' / ', array_filter($variant->attributes, static fn ($v): bool => is_string($v) && $v !== ''))
                    : '';

                $groupedItems[$groupKey] = [
                    'id' => $item->id,
                    'product_id' => $variant?->product_id,
                    'product_name' => $variant?->product?->name ?? 'Product',
                    'variant_label' => $variantAttributes !== '' ? $variantAttributes : ($variant?->sku ?? ''),
                    'quantity' => 0,
                    'unit_price' => $unitPrice,
                    'regular_line_total' => 0.0,
                    'discount_type' => $discountType,
                    'discount_value' => $discountValue,
                    'discount_amount' => 0.0,
                    'discount_reason' => $discountReason,
                    'line_total' => 0.0,
                    'image_url' => $variant?->image_url,
                ];
            }

            $groupedItems[$groupKey]['quantity'] += (int) $item->quantity;
            $groupedItems[$groupKey]['discount_amount'] += (float) $item->discount_amount;
            $groupedItems[$groupKey]['line_total'] += (float) $item->line_total;
        }

        $items = array_map(static function (array $group): array {
            $regularLineTotal = round($group['unit_price'] * $group['quantity'], 2);
            $lineTotal = round($group['line_total'], 2);
            $discountAmount = round(max($group['discount_amount'], max(0.0, $regularLineTotal - $lineTotal)), 2);

            $group['regular_line_total'] = $regularLineTotal;
            $group['line_total'] = $lineTotal;
            $group['discount_amount'] = $discountAmount;

            return $group;
        }, array_values($groupedItems));

        $regularSubtotal = round(array_sum(array_column($items, 'regular_line_total')), 2);
        $subtotal = round((float) $this->subtotal, 2);
        $itemsDiscountTotal = round(max(0.0, $regularSubtotal - $subtotal), 2);
        $orderDiscountTotal = round((float) $this->discount_total, 2);
        $totalSavings = round($itemsDiscountTotal + $orderDiscountTotal, 2);
        $itemsCount = (int) array_sum(array_column($items, 'quantity'));

        return [
            'id' => $this->id,
            'order_number' => $this->order_number,
            'status' => $this->status,
            'payment_status' => $this->payment_status,
            'is_preorder' => (bool) $this->is_preorder,
            'money_collected_by' => $this->money_collected_by,
            'courier_name' => $this->relationLoaded('courier') ? $this->courier?->name : null,
            'tracking_number' => $this->tracking_number,
            'cancel_reason' => $this->cancel_reason,
            'customer_name' => $this->customer_name,
            'customer_phone' => $this->customer_phone,
            'delivery_address' => $this->delivery_address,
            'delivery_note' => $this->delivery_note,
            'note' => $this->note,
            'regular_subtotal' => $regularSubtotal,
            'items_discount_total' => $itemsDiscountTotal,
            'subtotal' => $subtotal,
            'discount_type' => $this->discount_type ?? 'none',
            'discount_value' => (float) ($this->discount_value ?? 0),
            'discount_reason' => $this->discount_reason,
            'discount_total' => $orderDiscountTotal,
            'total_savings' => $totalSavings,
            'delivery_fee' => (float) $this->delivery_fee,
            'extra_fee' => (float) $this->extra_fee,
            'overcharge' => (float) $this->overcharge,
            'customer_grand_total' => (float) $this->customer_grand_total,
            'items_count' => $itemsCount,
            'created_at' => $this->created_at?->toIso8601String(),
            'shop' => $this->shop ? [
                'id' => $this->shop->id,
                'name' => $this->shop->name,
                'slug' => $this->shop->slug,
                'currency_code' => $this->shop->currency_code,
            ] : null,
            'items' => $items,
        ];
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
