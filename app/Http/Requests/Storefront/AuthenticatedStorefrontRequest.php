<?php

declare(strict_types=1);

namespace App\Http\Requests\Storefront;

use App\Models\Customer;
use App\Models\MyanmarState;
use App\Models\MyanmarTownship;
use App\Models\Shop;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\Rule;

abstract class AuthenticatedStorefrontRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->currentShopCustomer() !== null;
    }

    protected function routeShop(): ?Shop
    {
        $shop = $this->route('shop');

        return $shop instanceof Shop ? $shop : null;
    }

    protected function currentShopCustomer(): ?Customer
    {
        $customer = Auth::guard('customer')->user();
        $shop = $this->routeShop();

        if (! ($customer instanceof Customer) || ! $shop || (int) $customer->shop_id !== (int) $shop->id) {
            return null;
        }

        return $customer;
    }

    protected function prepareAddressFields(): void
    {
        $normalizedPhone = Customer::normalizePhone($this->filled('phone') ? (string) $this->input('phone') : null);
        $stateId = $this->filled('myanmar_state_id') ? (int) $this->input('myanmar_state_id') : null;
        $townshipId = $this->filled('myanmar_township_id') ? (int) $this->input('myanmar_township_id') : null;

        $this->merge([
            'recipient_name' => trim((string) $this->input('recipient_name', '')),
            'phone' => $normalizedPhone ?? trim((string) $this->input('phone', '')),
            'myanmar_state_id' => $stateId ?: null,
            'myanmar_township_id' => $townshipId ?: null,
            'state_region' => $this->filled('state_region') ? trim((string) $this->input('state_region')) : null,
            'township' => $this->filled('township') ? trim((string) $this->input('township')) : null,
            'address_line' => trim((string) $this->input('address_line', '')),
            'delivery_notes' => $this->filled('delivery_notes') ? trim((string) $this->input('delivery_notes')) : null,
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    protected function addressFieldsRules(): array
    {
        $hasGeoCatalog = MyanmarState::query()->exists();
        $stateRule = $hasGeoCatalog ? 'required' : 'nullable';
        $stateId = $this->input('myanmar_state_id');

        return [
            'recipient_name' => ['required', 'string', 'max:255'],
            'phone' => ['required', 'string', 'max:32'],
            'myanmar_state_id' => [$stateRule, 'integer', 'exists:myanmar_states,id'],
            'myanmar_township_id' => [
                $stateRule,
                'integer',
                Rule::exists('myanmar_townships', 'id')->where('myanmar_state_id', $stateId),
            ],
            'state_region' => ['nullable', 'string', 'max:150'],
            'township' => ['nullable', 'string', 'max:150'],
            'address_line' => ['required', 'string', 'max:1000'],
            'delivery_notes' => ['nullable', 'string', 'max:500'],
        ];
    }

    /**
     * @return array<string, string>
     */
    protected function addressFieldMessages(): array
    {
        return [
            'myanmar_state_id.required' => 'Please select a State or Region.',
            'myanmar_township_id.required' => 'Please select a Township.',
            'myanmar_township_id.exists' => 'Selected township does not match the chosen State or Region.',
        ];
    }

    /**
     * @return array{
     *     recipient_name: string,
     *     phone: string,
     *     myanmar_state_id: int|null,
     *     myanmar_township_id: int|null,
     *     state_region: string|null,
     *     township: string|null,
     *     address_line: string,
     *     delivery_notes: string|null,
     * }
     */
    public function resolvedAddressAttributes(): array
    {
        $validated = $this->validated();

        $state = ! empty($validated['myanmar_state_id'])
            ? MyanmarState::find((int) $validated['myanmar_state_id'])
            : null;
        $township = ! empty($validated['myanmar_township_id'])
            ? MyanmarTownship::find((int) $validated['myanmar_township_id'])
            : null;

        return [
            'recipient_name' => $validated['recipient_name'],
            'phone' => $validated['phone'],
            'myanmar_state_id' => $state?->id,
            'myanmar_township_id' => $township?->id,
            'state_region' => $state ? $state->displayName() : ($validated['state_region'] ?? null),
            'township' => $township ? $township->displayName() : ($validated['township'] ?? null),
            'address_line' => $validated['address_line'],
            'delivery_notes' => $validated['delivery_notes'] ?? null,
        ];
    }
}
