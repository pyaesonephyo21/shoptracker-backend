<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class MyanmarTownship extends Model
{
    /**
     * @var list<string>
     */
    protected $fillable = [
        'myanmar_state_id',
        'pcode',
        'name_en',
        'name_mm',
        'is_subtown',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'is_subtown' => 'boolean',
        ];
    }

    public function state(): BelongsTo
    {
        return $this->belongsTo(MyanmarState::class, 'myanmar_state_id');
    }

    public function displayName(): string
    {
        return "{$this->name_en} ({$this->name_mm})";
    }
}

