<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Models\Customer;
use App\Models\Shop;
use Illuminate\Support\Facades\Auth;

abstract class BaseStorefrontController extends Controller
{
    protected function currentCustomerForShop(Shop $shop): ?Customer
    {
        /** @var Customer|null $customer */
        $customer = Auth::guard('customer')->user();

        if (! $customer || (int) $customer->shop_id !== (int) $shop->id) {
            return null;
        }

        return $customer;
    }

    /**
     * @return array<string, mixed>
     */
    protected function serializeShop(Shop $shop): array
    {
        return $shop->only('id', 'name', 'slug', 'currency_code', 'settings');
    }
}

