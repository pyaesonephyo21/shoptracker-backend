<?php

declare(strict_types=1);

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class ResolvePurchaseOrderShortageRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()->can('resolveShortage', $this->route('purchaseOrder'));
    }

    public function rules(): array
    {
        return [
            'submission_id' => ['required', 'uuid'],
            'items' => ['nullable', 'array', 'list'],
            'items.*' => ['required', 'array:id,quantity'],
            'items.*.id' => ['required', 'integer', 'distinct'],
            'items.*.quantity' => ['required', 'integer', 'min:1'],
            'refund_amount' => ['nullable', 'numeric', 'decimal:0,2', 'min:0', 'max:9999999999.99'],
            'close_refund' => ['nullable', 'boolean'],
            'reason' => ['nullable', 'string', 'max:255'],
        ];
    }
}
