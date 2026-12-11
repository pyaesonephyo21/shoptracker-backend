<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class PurchaseOrderItem extends Model
{
    use HasFactory;

    // Allow everything to be filled (controlled by Controller validation)
    protected $guarded = ['id'];

    protected $casts = [
        'original_cost' => 'float',
        'unit_cost' => 'float',
        'line_total' => 'float',
        'retail_price' => 'float',
        'cancelled_quantity' => 'integer',
    ];

    public function outstandingQuantity(): int
    {
        return max(0, $this->quantity - (int) $this->received_quantity - (int) $this->cancelled_quantity);
    }

    public function scopeOutstanding(Builder $query): Builder
    {
        return $query->whereRaw('quantity > COALESCE(received_quantity, 0) + cancelled_quantity');
    }

    // ==========================
    // RELATIONSHIPS
    // ==========================

    // Allows $item->product->increment(...) to work
    public function productVariant()
    {
        return $this->belongsTo(ProductVariant::class)->withTrashed();
    }

    // Link back to the parent order
    public function purchaseOrder()
    {
        return $this->belongsTo(PurchaseOrder::class);
    }
}
