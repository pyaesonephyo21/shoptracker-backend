<?php

declare(strict_types=1);

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateProductRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $shopId = $this->user()?->shop_id;
        $product = $this->route('product');
        $productId = $product ? $product->id : null;

        return [
            'name' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:5000'],
            'category_id' => [
                'nullable',
                Rule::exists('categories', 'id')->where(function ($query) use ($shopId) {
                    $query->where('shop_id', $shopId);
                }),
            ],
            'type' => ['required', 'in:local,global'],
            'is_published' => ['nullable', 'boolean'],
            'base_cost' => ['nullable', 'numeric', 'min:0'],
            'retail_price' => ['nullable', 'numeric', 'min:0'],
            'promo_price' => ['nullable', 'numeric', 'min:0'],
            'bundle_tiers' => ['nullable', 'array'],
            'bundle_tiers.*.quantity' => ['required_with:bundle_tiers', 'integer', 'min:2'],
            'bundle_tiers.*.price' => ['required_with:bundle_tiers', 'numeric', 'min:0'],
            'variant_options' => ['nullable', 'array'],
            'variants' => ['required', 'array', 'min:1'],
            'variants.*.id' => [
                'nullable',
                Rule::exists('product_variants', 'id')->where(function ($query) use ($productId) {
                    if ($productId) {
                        $query->where('product_id', $productId);
                    }
                }),
            ],
            'variants.*.sku' => ['nullable', 'string', 'max:255'],
            'variants.*.attributes' => ['nullable', 'array'],
            'variants.*.retail_price' => ['nullable', 'numeric', 'min:0'],
            'variants.*.image' => ['nullable', 'image', 'max:5120'],
            'variants.*.remove_image' => ['nullable', 'boolean'],
            'image' => ['nullable', 'image', 'max:5120'],
            'remove_image' => ['nullable', 'boolean'],
        ];
    }
}
