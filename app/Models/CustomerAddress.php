<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CustomerAddress extends Model
{
    use HasFactory;

    /**
     * @var list<string>
     */
    protected $fillable = [
        'customer_id',
        'label',
        'recipient_name',
        'phone',
        'myanmar_state_id',
        'myanmar_township_id',
        'state_region',
        'township',
        'address_line',
        'delivery_notes',
        'is_default',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'is_default' => 'boolean',
        ];
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function state(): BelongsTo
    {
        return $this->belongsTo(MyanmarState::class, 'myanmar_state_id');
    }

    public function townshipRecord(): BelongsTo
    {
        return $this->belongsTo(MyanmarTownship::class, 'myanmar_township_id');
    }
}

