<?php

declare(strict_types=1);

namespace App\Http\Requests\Storefront;

class CustomerAddressRequest extends AuthenticatedStorefrontRequest
{
    protected function prepareForValidation(): void
    {
        $this->merge([
            'label' => trim((string) $this->input('label', 'Home')) ?: 'Home',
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
                'label' => ['required', 'string', 'max:50'],
                'is_default' => ['nullable', 'boolean'],
            ],
            $this->addressFieldsRules()
        );
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return $this->addressFieldMessages();
    }
}
