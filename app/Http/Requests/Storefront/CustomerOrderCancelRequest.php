<?php

declare(strict_types=1);

namespace App\Http\Requests\Storefront;

class CustomerOrderCancelRequest extends AuthenticatedStorefrontRequest
{
    protected function prepareForValidation(): void
    {
        $this->merge([
            'reason' => $this->filled('reason') ? trim((string) $this->input('reason')) : null,
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'reason' => ['nullable', 'string', 'max:255'],
        ];
    }
}

