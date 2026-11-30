<?php

declare(strict_types=1);

namespace App\Http\Requests\Storefront;

class StorefrontCheckoutRequest extends AuthenticatedStorefrontRequest
{
    protected function prepareForValidation(): void
    {
        $this->merge([
            'address_label' => trim((string) $this->input('address_label', 'Home')) ?: 'Home',
        ]);

        $this->prepareAddressFields();
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return array_merge(
            [
                'address_id' => ['nullable', 'integer'],
                'save_address' => ['nullable', 'boolean'],
                'address_label' => ['nullable', 'string', 'max:50'],
                'items' => ['required', 'array', 'min:1'],
                'items.*.product_variant_id' => ['required', 'integer', 'distinct'],
                'items.*.quantity' => ['required', 'integer', 'min:1'],
            ],
            $this->addressFieldsRules()
        );
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return array_merge($this->addressFieldMessages(), [
            'items.required' => 'Your cart is empty.',
            'items.min' => 'Add at least one item before placing an order.',
        ]);
    }
}
