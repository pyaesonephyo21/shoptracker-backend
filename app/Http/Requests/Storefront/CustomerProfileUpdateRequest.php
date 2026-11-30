<?php

declare(strict_types=1);

namespace App\Http\Requests\Storefront;

use App\Models\Customer;
use Illuminate\Validation\Rule;

class CustomerProfileUpdateRequest extends AuthenticatedStorefrontRequest
{
    protected function prepareForValidation(): void
    {
        $rawEmail = trim((string) $this->input('email', ''));

        $this->merge([
            'name' => trim((string) $this->input('name', '')),
            'phone' => Customer::normalizePhone($this->filled('phone') ? (string) $this->input('phone') : null),
            'email' => $rawEmail !== '' ? strtolower($rawEmail) : null,
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $customer = $this->currentShopCustomer();
        $customerId = $customer?->id;
        $shopId = $this->routeShop()?->id;

        return [
            'name' => ['required', 'string', 'max:255'],
            'phone' => [
                'nullable',
                'required_without:email',
                'string',
                'regex:/^09\d{7,9}$/',
                Rule::unique('customers', 'phone')->where('shop_id', $shopId)->ignore($customerId),
            ],
            'email' => [
                'nullable',
                'required_without:phone',
                'email',
                'max:255',
                Rule::unique('customers', 'email')->where('shop_id', $shopId)->ignore($customerId),
            ],
            'current_password' => ($customer && ! empty($customer->password) && $this->filled('password'))
                ? ['required', 'string', 'current_password:customer']
                : ['nullable', 'string'],
            'password' => ['nullable', 'string', 'min:6', 'confirmed'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'phone.regex' => 'Enter a valid Myanmar mobile number starting with 09 (e.g. 09123456789).',
            'phone.required_without' => 'Keep at least a phone number or an email address on your account.',
            'email.required_without' => 'Keep at least an email address or a phone number on your account.',
        ];
    }
}

