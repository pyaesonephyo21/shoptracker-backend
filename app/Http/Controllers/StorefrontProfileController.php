<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Http\Requests\Storefront\CustomerAddressRequest;
use App\Http\Requests\Storefront\CustomerOrderCancelRequest;
use App\Http\Requests\Storefront\CustomerProfileUpdateRequest;
use App\Models\MyanmarState;
use App\Models\SalesOrder;
use App\Models\Shop;
use App\Services\SalesOrderService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

class StorefrontProfileController extends BaseStorefrontController
{
    public function __construct(private readonly SalesOrderService $salesOrderService) {}
    public function index(Shop $shop): RedirectResponse
    {
        if (! $this->currentCustomerForShop($shop)) {
            return redirect()->guest(route('storefront.login', ['shop' => $shop->slug]));
        }

        return redirect()->route('storefront.account.orders', ['shop' => $shop->slug]);
    }

    public function orders(Shop $shop, Request $request): Response|RedirectResponse
    {
        $customer = $this->currentCustomerForShop($shop);
        if (! $customer) {
            return redirect()->guest(route('storefront.login', ['shop' => $shop->slug]));
        }

        $status = trim((string) $request->query('status', ''));
        $search = ltrim(trim((string) $request->query('search', '')), '#');
        $allowedStatuses = ['pending', 'delivery_added', 'delivered', 'completed', 'cancelled'];

        $orders = SalesOrder::withoutGlobalScope('shop')
            ->where('shop_id', $shop->id)
            ->where('customer_id', $customer->id)
            ->when(in_array($status, $allowedStatuses, true), static function ($query) use ($status): void {
                $query->where('status', $status);
            })
            ->when($search !== '', static function ($query) use ($search, $shop): void {
                $query->where(function ($inner) use ($search, $shop): void {
                    $inner->where('delivery_address', 'like', "%{$search}%")
                        ->orWhereHas('items.productVariant.product', static function ($productQuery) use ($search, $shop): void {
                            $productQuery->withoutGlobalScope('shop')
                                ->where('shop_id', $shop->id)
                                ->where('name', 'like', "%{$search}%");
                        });

                    if (is_numeric($search)) {
                        $inner->orWhere('order_number', (int) $search)
                            ->orWhere('id', (int) $search);
                    }
                });
            })
            ->with($this->storefrontOrderRelations())
            ->latest()
            ->paginate(10)
            ->withQueryString()
            ->through(static fn (SalesOrder $order): array => $order->toStorefrontArray());

        return Inertia::render('Storefront/Account/Orders', [
            'shop' => $this->serializeShop($shop),
            'orders' => $orders,
            'filters' => [
                'status' => $status,
                'search' => $search,
            ],
        ]);
    }

    public function orderShow(Shop $shop, int $orderId): Response|RedirectResponse
    {
        $customer = $this->currentCustomerForShop($shop);
        if (! $customer) {
            return redirect()->guest(route('storefront.login', ['shop' => $shop->slug]));
        }

        $order = SalesOrder::withoutGlobalScope('shop')
            ->where('shop_id', $shop->id)
            ->where('customer_id', $customer->id)
            ->with($this->storefrontOrderRelations())
            ->findOrFail($orderId);

        return Inertia::render('Storefront/Account/OrderDetail', [
            'shop' => $this->serializeShop($shop),
            'order' => $order->toStorefrontArray(),
        ]);
    }

    public function cancelOrder(CustomerOrderCancelRequest $request, Shop $shop, int $orderId): RedirectResponse
    {
        $customer = $this->currentCustomerForShop($shop);
        if (! $customer) {
            abort(403, 'Please sign in to cancel your order.');
        }

        $validated = $request->validated();
        $rawReason = (string) ($validated['reason'] ?? '');
        $reason = $rawReason !== ''
            ? "Cancelled by customer: {$rawReason}"
            : 'Cancelled by customer';

        $this->salesOrderService->cancelCustomerOrder($shop, $customer, $orderId, $reason);

        return redirect()
            ->route('storefront.account.orders.show', [
                'shop' => $shop->slug,
                'orderId' => $orderId,
            ])
            ->with('success', 'Order cancelled successfully.');
    }

    /**
     * @return array<int|string, mixed>
     */
    private function storefrontOrderRelations(): array
    {
        return [
            'shop:id,name,slug,currency_code',
            'courier:id,name',
            'items.productVariant' => static fn ($q) => $q->withTrashed()->with('media'),
            'items.productVariant.product' => static fn ($q) => $q->withoutGlobalScope('shop')->select('id', 'name', 'shop_id')->with('media'),
        ];
    }

    public function addresses(Shop $shop): Response|RedirectResponse
    {
        $customer = $this->currentCustomerForShop($shop);
        if (! $customer) {
            return redirect()->guest(route('storefront.login', ['shop' => $shop->slug]));
        }

        return Inertia::render('Storefront/Account/Addresses', [
            'shop' => $this->serializeShop($shop),
            'addresses' => $customer->addresses()->get(),
            'myanmarStates' => MyanmarState::getCatalog(),
        ]);
    }

    public function profile(Shop $shop): Response|RedirectResponse
    {
        $customer = $this->currentCustomerForShop($shop);
        if (! $customer) {
            return redirect()->guest(route('storefront.login', ['shop' => $shop->slug]));
        }

        return Inertia::render('Storefront/Account/Profile', [
            'shop' => $this->serializeShop($shop),
        ]);
    }

    public function updateProfile(CustomerProfileUpdateRequest $request, Shop $shop): RedirectResponse
    {
        $customer = $this->currentCustomerForShop($shop);
        if (! $customer) {
            return redirect()->route('storefront.login', ['shop' => $shop->slug]);
        }

        $validated = $request->validated();

        $updates = [
            'name' => $validated['name'],
            'phone' => $validated['phone'] ?? null,
            'email' => $validated['email'] ?? null,
        ];

        if (! empty($validated['password'])) {
            $updates['password'] = $validated['password'];
        }

        $customer->update($updates);

        return back()->with('success', 'Profile updated successfully.');
    }

    public function storeAddress(CustomerAddressRequest $request, Shop $shop): RedirectResponse
    {
        $customer = $this->currentCustomerForShop($shop);
        if (! $customer) {
            return redirect()->route('storefront.login', ['shop' => $shop->slug]);
        }

        $validated = $request->validated();
        $addressAttributes = $request->resolvedAddressAttributes();

        DB::transaction(function () use ($customer, $validated, $addressAttributes): void {
            $hasExisting = $customer->addresses()->exists();
            $makeDefault = (bool) ($validated['is_default'] ?? false) || ! $hasExisting;

            if ($makeDefault) {
                $customer->addresses()->update(['is_default' => false]);
            }

            $customer->addresses()->create(array_merge($addressAttributes, [
                'label' => $validated['label'],
                'is_default' => $makeDefault,
            ]));
        });

        return back()->with('success', 'Address saved.');
    }

    public function updateAddress(CustomerAddressRequest $request, Shop $shop, int $addressId): RedirectResponse
    {
        $customer = $this->currentCustomerForShop($shop);
        if (! $customer) {
            return redirect()->route('storefront.login', ['shop' => $shop->slug]);
        }

        $address = $customer->addresses()->findOrFail($addressId);
        $validated = $request->validated();
        $addressAttributes = $request->resolvedAddressAttributes();

        DB::transaction(function () use ($customer, $address, $validated, $addressAttributes): void {
            $makeDefault = array_key_exists('is_default', $validated)
                ? (bool) $validated['is_default']
                : $address->is_default;

            if ($makeDefault) {
                $customer->addresses()->where('id', '!=', $address->id)->update(['is_default' => false]);
            }

            $address->update(array_merge($addressAttributes, [
                'label' => $validated['label'],
                'is_default' => $makeDefault,
            ]));
        });

        return back()->with('success', 'Address updated.');
    }

    public function destroyAddress(Shop $shop, int $addressId): RedirectResponse
    {
        $customer = $this->currentCustomerForShop($shop);
        if (! $customer) {
            return redirect()->route('storefront.login', ['shop' => $shop->slug]);
        }

        $address = $customer->addresses()->findOrFail($addressId);

        DB::transaction(function () use ($customer, $address): void {
            $wasDefault = $address->is_default;
            $address->delete();

            if ($wasDefault) {
                $fallback = $customer->addresses()->first();
                $fallback?->update(['is_default' => true]);
            }
        });

        return back()->with('success', 'Address removed.');
    }

    public function setDefaultAddress(Shop $shop, int $addressId): RedirectResponse
    {
        $customer = $this->currentCustomerForShop($shop);
        if (! $customer) {
            return redirect()->route('storefront.login', ['shop' => $shop->slug]);
        }

        $address = $customer->addresses()->findOrFail($addressId);

        DB::transaction(function () use ($customer, $address): void {
            $customer->addresses()->where('id', '!=', $address->id)->update(['is_default' => false]);
            $address->update(['is_default' => true]);
        });

        return back()->with('success', 'Default address updated.');
    }
}
