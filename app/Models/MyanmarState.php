<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class MyanmarState extends Model
{
    /**
     * @var list<string>
     */
    protected $fillable = [
        'pcode',
        'name_en',
        'name_mm',
        'type',
        'sort_order',
    ];

    public function townships(): HasMany
    {
        return $this->hasMany(MyanmarTownship::class)
            ->orderBy('name_en');
    }

    /**
     * @return Collection<int, MyanmarState>
     */
    public static function getCatalog(): Collection
    {
        return static::query()
            ->select(['id', 'pcode', 'name_en', 'name_mm', 'type', 'sort_order'])
            ->with([
                'townships:id,myanmar_state_id,pcode,name_en,name_mm,is_subtown',
            ])
            ->orderBy('sort_order')
            ->orderBy('name_en')
            ->get();
    }

    public function displayName(): string
    {
        return "{$this->name_en} ({$this->name_mm})";
    }
}

