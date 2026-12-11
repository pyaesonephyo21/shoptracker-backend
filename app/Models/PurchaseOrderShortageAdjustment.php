<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PurchaseOrderShortageAdjustment extends Model
{
    protected $fillable = ['submission_id', 'refund_amount'];
}
