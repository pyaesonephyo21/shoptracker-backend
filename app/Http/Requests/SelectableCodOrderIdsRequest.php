<?php

declare(strict_types=1);

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SelectableCodOrderIdsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null && $this->user()->shop_id !== null;
    }

    public function rules(): array
    {
        return [
            'target_status' => ['required', 'string', Rule::in(['pending', 'delivery_added', 'delivered'])],
            'status' => ['nullable', 'string', 'max:50'],
            'settlement_status' => ['nullable', 'string', 'max:50'],
            'payment_method' => ['nullable', 'string', 'max:50'],
            'search' => ['nullable', 'string', 'max:255'],
            'start_date' => ['nullable', 'date'],
            'end_date' => ['nullable', 'date'],
        ];
    }

    /** @return array<string, mixed> */
    public function filterInputs(): array
    {
        return $this->only([
            'status',
            'settlement_status',
            'payment_method',
            'search',
            'start_date',
            'end_date',
        ]);
    }
}

