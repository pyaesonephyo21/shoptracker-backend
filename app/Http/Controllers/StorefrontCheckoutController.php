<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Http\Requests\Storefront\StorefrontCheckoutRequest;
use App\Models\MyanmarState;
use App\Models\ProductVariant;
use App\Models\SalesOrder;
use App\Models\Shop;
use App\Services\ProductPricingService;
use App\Services\SalesOrderService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class StorefrontCheckoutController extends BaseStorefrontController
{
    public function __construct(
        private readonly SalesOrderService $salesOrderService,
        private readonly ProductPricingService $productPricingService,
    ) {}

    public function create(Shop $shop): Response|RedirectResponse
    {
        $customer = $this->currentCustomerForShop($shop);
        if (! $customer) {
            return redirect()->guest(route('storefront.login', ['shop' => $shop->slug]));
        }

        return Inertia::render('Storefront/Checkout', [
            'shop' => $this->serializeShop($shop),
            'addresses' => $customer->addresses()->get(),
            'myanmarStates' => MyanmarState::getCatalog(),
        ]);
    }

    public function store(StorefrontCheckoutRequest $request, Shop $shop): RedirectResponse
    {
        $customer = $this->currentCustomerForShop($shop);
        if (! $customer) {
            return redirect()->guest(route('storefront.login', ['shop' => $shop->slug]));
        }

        $validated = $request->validated();
        $requestedItems = $validated['items'];

        $variantIds = array_map(
            static fn (array $item): int => (int) $item['product_variant_id'],
            $requestedItems
        );

        $variants = ProductVariant::query()
            ->whereIn('id', $variantIds)
            ->whereHas('product', static function ($query) use ($shop): void {
                $query->withoutGlobalScope('shop')
                    ->where('shop_id', $shop->id)
                    ->where('is_active', true)
                    ->where('is_published', true);
            })
            ->with(['product' => static fn ($query) => $query->withoutGlobalScope('shop')])
            ->get()
            ->keyBy('id');

        if ($variants->count() !== count($variantIds)) {
            throw ValidationException::withMessages([
                'items' => 'One or more items in your cart are no longer available in this shop.',
            ]);
        }

        foreach ($requestedItems as $item) {
            $variant = $variants->get((int) $item['product_variant_id']);
            $qty = (int) $item['quantity'];
            $available = $variant ? ((int) $variant->stock_quantity + (int) $variant->pending_stock) : 0;

            if (! $variant || $available < $qty) {
                $productName = $variant?->product?->name ?? 'Product';
                throw ValidationException::withMessages([
                    'items' => "Insufficient stock for {$productName} ({$available} remaining).",
                ]);
            }
        }

        $pricedItems = $this->productPricingService->applyProductPromotionsToCartItems($shop->id, $requestedItems);

        $addressAttributes = $request->resolvedAddressAttributes();

        $hasExistingAddresses = $customer->addresses()->exists();
        $shouldSaveAddress = empty($validated['address_id'])
            && ((bool) ($validated['save_address'] ?? false) || ! $hasExistingAddresses);

        if ($shouldSaveAddress) {
            $customer->addresses()->create(array_merge($addressAttributes, [
                'label' => $validated['address_label'] ?? 'Home',
                'is_default' => ! $hasExistingAddresses,
            ]));
        }

        $formattedAddress = implode(', ', array_filter([
            $addressAttributes['address_line'],
            $addressAttributes['township'] ?? null,
            $addressAttributes['state_region'] ?? null,
        ], static fn (?string $part): bool => $part !== null && $part !== ''));

        $order = $this->salesOrderService->createOrder([
            'shop_id' => $shop->id,
            'customer_id' => $customer->id,
            'customer_name' => $addressAttributes['recipient_name'],
            'customer_phone' => $addressAttributes['phone'],
            'delivery_address' => $formattedAddress,
            'delivery_note' => $addressAttributes['delivery_notes'] ?? '',
            'note' => 'Storefront Order (COD)',
            'money_collected_by' => 'courier',
            'is_deli_prepaid' => false,
            'paid_amount' => 0,
        ], $pricedItems);

        return redirect()
            ->route('storefront.checkout.confirmation', [
                'shop' => $shop->slug,
                'orderId' => $order->id,
            ])
            ->with('success', 'Order placed! Thank you for shopping with '.$shop->name.'.');
    }

    public function confirmation(Shop $shop, int $orderId): Response|RedirectResponse
    {
        $customer = $this->currentCustomerForShop($shop);
        if (! $customer) {
            return redirect()->guest(route('storefront.login', ['shop' => $shop->slug]));
        }

        $order = SalesOrder::withoutGlobalScope('shop')
            ->where('shop_id', $shop->id)
            ->where('customer_id', $customer->id)
            ->with([
                'shop:id,name,slug,currency_code',
                'items.productVariant' => static fn ($q) => $q->withTrashed()->with('media'),
                'items.productVariant.product' => static fn ($q) => $q->withoutGlobalScope('shop')->select('id', 'name', 'shop_id')->with('media'),
            ])
            ->findOrFail($orderId);

        return Inertia::render('Storefront/OrderConfirmation', [
            'shop' => $this->serializeShop($shop),
            'order' => $order->toStorefrontArray(),
        ]);
    }
}

