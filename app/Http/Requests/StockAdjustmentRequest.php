<?php

declare(strict_types=1);

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class StockAdjustmentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        if (! $this->has('items') && $this->filled('product_variant_id')) {
            $this->merge([
                'items' => [
                    [
                        'product_variant_id' => $this->input('product_variant_id'),
                        'quantity' => $this->input('quantity'),
                    ],
                ],
            ]);
        }
    }

    public function rules(): array
    {
        $product = $this->route('product');
        $items = $this->input('items', []);
        $singleVariantId = is_array($items) && count($items) === 1
            ? ($items[0]['product_variant_id'] ?? null)
            : null;
        $isAdd = $this->input('action_type') === 'add';
        $isExistingBatch = $this->input('batch_pricing_mode') === 'existing';

        return [
            'items' => ['required', 'array', 'min:1'],
            'items.*.product_variant_id' => [
                'required',
                'integer',
                'distinct',
                Rule::exists('product_variants', 'id')->where(function ($query) use ($product): void {
                    if ($product) {
                        $query->where('product_id', $product->id);
                    }
                }),
            ],
            'items.*.quantity' => ['required', 'integer', 'min:1'],
            'action_type' => ['required', 'in:add,remove'],
            'reason' => ['required', 'string', 'in:damage,loss,return,correction'],
            'note' => ['nullable', 'string', 'max:1000'],
            'batch_pricing_mode' => ['nullable', 'in:existing,new'],
            'selected_batch_id' => [
                Rule::requiredIf($isAdd && $isExistingBatch && count((array) $items) === 1),
                'nullable',
                'integer',
                Rule::exists('product_batches', 'id')->where(function ($query) use ($singleVariantId): void {
                    if ($singleVariantId) {
                        $query->where('product_variant_id', $singleVariantId);
                    }
                }),
            ],
            'unit_cost' => ['nullable', 'numeric', 'min:0'],
            'retail_price' => ['nullable', 'numeric', 'min:0'],
            'update_variant_retail_price' => ['nullable', 'boolean'],
        ];
    }

    public function after(): array
    {
        return [
            function (Validator $validator): void {
                $items = $this->input('items', []);
                if (
                    $this->input('action_type') === 'add'
                    && $this->input('batch_pricing_mode') === 'existing'
                    && is_array($items)
                    && count($items) > 1
                ) {
                    $validator->errors()->add(
                        'batch_pricing_mode',
                        'Existing Batch mode can only be used when adjusting a single variant.'
                    );
                }
            },
        ];
    }
}
