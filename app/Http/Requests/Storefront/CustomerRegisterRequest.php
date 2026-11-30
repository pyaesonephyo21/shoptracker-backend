<?php

declare(strict_types=1);

namespace App\Http\Requests\Storefront;

use App\Models\Customer;
use App\Models\Shop;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class CustomerRegisterRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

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
        $shop = $this->route('shop');
        $shopId = $shop instanceof Shop ? $shop->id : null;

        return [
            'name' => ['required', 'string', 'max:255'],
            'phone' => [
                'nullable',
                'required_without:email',
                'string',
                'regex:/^09\d{7,9}$/',
                Rule::unique('customers', 'phone')->where('shop_id', $shopId),
            ],
            'email' => [
                'nullable',
                'required_without:phone',
                'email',
                'max:255',
                Rule::unique('customers', 'email')->where('shop_id', $shopId),
            ],
            'password' => ['required', 'string', 'min:6', 'confirmed'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'phone.regex' => 'Enter a valid Myanmar mobile number starting with 09 (e.g. 09123456789).',
            'phone.required_without' => 'Provide either a phone number or an email address.',
            'email.required_without' => 'Provide either an email address or a phone number.',
        ];
    }
}

