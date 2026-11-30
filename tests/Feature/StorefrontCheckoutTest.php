<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Customer;
use App\Models\MyanmarState;
use App\Models\MyanmarTownship;
use App\Models\Product;
use App\Models\ProductBatch;
use App\Models\ProductVariant;
use App\Models\SalesOrder;
use App\Models\SalesOrderItem;
use App\Models\Shop;
use App\Models\User;
use Database\Seeders\MyanmarGeoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Config;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class StorefrontCheckoutTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        if (! extension_loaded('pdo_sqlite')) {
            $this->markTestSkipped('The pdo_sqlite extension is not available in the current PHP environment.');
        }

        parent::setUp();

        Config::set('inertia.pages.paths', [resource_path('js/Pages')]);
    }

    public function test_guest_is_redirected_to_login_on_checkout_and_returned_after_register_or_login(): void
    {
        Shop::create(['name' => 'Alpha Shop', 'slug' => 'alpha-shop']);

        $this->get('/alpha-shop/checkout')
            ->assertRedirect('/alpha-shop/login');

        // Registering returns user to intended checkout page
        $this->post('/alpha-shop/register', [
            'name' => 'Nilar',
            'phone' => '09791234567',
            'password' => 'secret123',
            'password_confirmation' => 'secret123',
        ])->assertRedirect('/alpha-shop/checkout');

        $this->post('/alpha-shop/logout');

        // Guest POST to checkout is rejected (403)
        $this->post('/alpha-shop/checkout', [
            'recipient_name' => 'Guest',
            'phone' => '09123456789',
            'address_line' => 'Sanchaung',
            'items' => [['product_variant_id' => 1, 'quantity' => 1]],
        ])->assertForbidden();
    }

    public function test_logged_in_customer_cod_checkout_applies_mix_and_match_bundle_and_deducts_fifo_stock(): void
    {
        $this->seed(MyanmarGeoSeeder::class);
        $yangon = MyanmarState::where('pcode', 'MMR013')->firstOrFail();
        $sanchaung = MyanmarTownship::where('myanmar_state_id', $yangon->id)->where('name_en', 'Sanchaung')->firstOrFail();

        $shop = Shop::create(['name' => 'Alpha Shop', 'slug' => 'alpha-shop', 'currency_code' => 'MMK']);

        $customer = Customer::create([
            'shop_id' => $shop->id,
            'name' => 'Su Su',
            'phone' => '09111222333',
            'password' => 'secret123',
        ]);

        $product = Product::create([
            'shop_id' => $shop->id,
            'name' => 'Velvet Lip Tint',
            'type' => 'local',
            'retail_price' => 8000,
            'bundle_tiers' => [['quantity' => 2, 'price' => 15000]],
            'base_cost' => 4500,
            'is_active' => true,
            'is_published' => true,
        ]);

        $red = ProductVariant::create([
            'product_id' => $product->id,
            'sku' => 'VLT-RED',
            'attributes' => ['Color' => 'Red'],
            'stock_quantity' => 5,
            'pending_stock' => 0,
            'retail_price' => 8000,
        ]);

        $blue = ProductVariant::create([
            'product_id' => $product->id,
            'sku' => 'VLT-BLUE',
            'attributes' => ['Color' => 'Blue'],
            'stock_quantity' => 5,
            'pending_stock' => 0,
            'retail_price' => 8000,
        ]);

        $batchRed = ProductBatch::create([
            'shop_id' => $shop->id,
            'product_variant_id' => $red->id,
            'initial_quantity' => 5,
            'remaining_quantity' => 5,
            'unit_cost' => 4500,
            'retail_price' => 8000,
        ]);

        $batchBlue = ProductBatch::create([
            'shop_id' => $shop->id,
            'product_variant_id' => $blue->id,
            'initial_quantity' => 5,
            'remaining_quantity' => 5,
            'unit_cost' => 4500,
            'retail_price' => 8000,
        ]);

        $this->actingAs($customer, 'customer');

        $response = $this->post('/alpha-shop/checkout', [
            'save_address' => true,
            'address_label' => 'Home',
            'recipient_name' => 'Su Su',
            'phone' => '+959111222333',
            'myanmar_state_id' => $yangon->id,
            'myanmar_township_id' => $sanchaung->id,
            'address_line' => 'No. 88, Baho Road',
            'delivery_notes' => 'Call before arriving',
            'items' => [
                ['product_variant_id' => $red->id, 'quantity' => 1],
                ['product_variant_id' => $blue->id, 'quantity' => 1],
            ],
        ]);

        $order = SalesOrder::withoutGlobalScopes()->firstOrFail();

        $response->assertRedirect("/alpha-shop/orders/{$order->id}/confirmation");

        $this->assertSame($shop->id, $order->shop_id);
        $this->assertSame($customer->id, $order->customer_id);
        $this->assertSame('courier', $order->money_collected_by);
        $this->assertSame(0.0, (float) $order->paid_amount);
        $this->assertSame('unpaid', $order->payment_status);
        $this->assertSame('pending', $order->status);
        $this->assertEquals(15000.0, (float) $order->subtotal);
        $this->assertEquals(15000.0, (float) $order->customer_grand_total);
        $this->assertSame('09111222333', $order->customer_phone);
        $this->assertSame("No. 88, Baho Road, {$sanchaung->displayName()}, {$yangon->displayName()}", $order->delivery_address);

        $this->assertSame(4, $red->fresh()->stock_quantity);
        $this->assertSame(4, $blue->fresh()->stock_quantity);
        $this->assertSame(4, $batchRed->fresh()->remaining_quantity);
        $this->assertSame(4, $batchBlue->fresh()->remaining_quantity);

        $this->assertDatabaseHas('customer_addresses', [
            'customer_id' => $customer->id,
            'label' => 'Home',
            'phone' => '09111222333',
            'myanmar_state_id' => $yangon->id,
            'myanmar_township_id' => $sanchaung->id,
            'is_default' => true,
        ]);

        $this->get("/alpha-shop/orders/{$order->id}/confirmation")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Storefront/OrderConfirmation')
                ->where('order.id', $order->id)
                ->where('order.customer_grand_total', 15000)
                ->has('order.items', 2)
                ->missing('order.total_cost')
                ->missing('order.net_profit')
            );
    }

    public function test_checkout_blocks_unpublished_cross_shop_or_out_of_stock_variants(): void
    {
        $shopA = Shop::create(['name' => 'Alpha Shop', 'slug' => 'alpha-shop']);
        $shopB = Shop::create(['name' => 'Beta Shop', 'slug' => 'beta-shop']);

        $customer = Customer::create([
            'shop_id' => $shopA->id,
            'name' => 'Kyaw Kyaw',
            'phone' => '09444555666',
            'password' => 'secret123',
        ]);

        $unpublishedInShopA = Product::create([
            'shop_id' => $shopA->id,
            'name' => 'Hidden Item',
            'type' => 'local',
            'retail_price' => 10000,
            'is_active' => true,
            'is_published' => false,
        ]);
        $hiddenVariant = ProductVariant::create([
            'product_id' => $unpublishedInShopA->id,
            'sku' => 'HID-1',
            'stock_quantity' => 5,
        ]);

        $publishedInShopB = Product::create([
            'shop_id' => $shopB->id,
            'name' => 'Other Shop Item',
            'type' => 'local',
            'retail_price' => 10000,
            'is_active' => true,
            'is_published' => true,
        ]);
        $shopBVariant = ProductVariant::create([
            'product_id' => $publishedInShopB->id,
            'sku' => 'BET-1',
            'stock_quantity' => 5,
        ]);

        $publishedInShopA = Product::create([
            'shop_id' => $shopA->id,
            'name' => 'Low Stock Item',
            'type' => 'local',
            'retail_price' => 10000,
            'is_active' => true,
            'is_published' => true,
        ]);
        $lowStockVariant = ProductVariant::create([
            'product_id' => $publishedInShopA->id,
            'sku' => 'LOW-1',
            'stock_quantity' => 1,
            'pending_stock' => 0,
        ]);

        $this->actingAs($customer, 'customer');

        // Hidden product rejected
        $this->post('/alpha-shop/checkout', [
            'recipient_name' => 'Kyaw Kyaw',
            'phone' => '09444555666',
            'address_line' => 'Test Address',
            'items' => [['product_variant_id' => $hiddenVariant->id, 'quantity' => 1]],
        ])->assertSessionHasErrors('items');

        // Other shop's variant rejected
        $this->post('/alpha-shop/checkout', [
            'recipient_name' => 'Kyaw Kyaw',
            'phone' => '09444555666',
            'address_line' => 'Test Address',
            'items' => [['product_variant_id' => $shopBVariant->id, 'quantity' => 1]],
        ])->assertSessionHasErrors('items');

        // Insufficient stock rejected cleanly without 500
        $this->post('/alpha-shop/checkout', [
            'recipient_name' => 'Kyaw Kyaw',
            'phone' => '09444555666',
            'address_line' => 'Test Address',
            'items' => [['product_variant_id' => $lowStockVariant->id, 'quantity' => 3]],
        ])->assertSessionHasErrors('items');

        $this->assertSame(0, SalesOrder::withoutGlobalScopes()->count());
        $this->assertSame(5, $hiddenVariant->fresh()->stock_quantity);
        $this->assertSame(1, $lowStockVariant->fresh()->stock_quantity);
    }

    public function test_confirmation_page_enforces_customer_and_shop_idor_protection(): void
    {
        $shopA = Shop::create(['name' => 'Alpha Shop', 'slug' => 'alpha-shop']);
        $shopB = Shop::create(['name' => 'Beta Shop', 'slug' => 'beta-shop']);

        $customerA = Customer::create([
            'shop_id' => $shopA->id,
            'name' => 'Customer A',
            'phone' => '09111000111',
            'password' => 'secret123',
        ]);
        $customerB = Customer::create([
            'shop_id' => $shopA->id,
            'name' => 'Customer B',
            'phone' => '09222000222',
            'password' => 'secret123',
        ]);

        $order = SalesOrder::create([
            'shop_id' => $shopA->id,
            'customer_id' => $customerA->id,
            'customer_name' => 'Customer A',
            'customer_phone' => '09111000111',
            'delivery_address' => 'Yangon',
            'subtotal' => 12000,
            'customer_grand_total' => 12000,
        ]);

        // Customer B in the same shop cannot view Customer A's order confirmation
        $this->actingAs($customerB, 'customer')
            ->get("/alpha-shop/orders/{$order->id}/confirmation")
            ->assertNotFound();

        // Customer A logged into Shop A is treated as unauthenticated on Shop B for checkout and confirmation
        $this->actingAs($customerA, 'customer')
            ->get('/beta-shop/checkout')
            ->assertRedirect('/beta-shop/login');

        $this->actingAs($customerA, 'customer')
            ->post('/beta-shop/checkout', [
                'recipient_name' => 'Customer A',
                'phone' => '09111000111',
                'address_line' => 'Yangon',
                'items' => [['product_variant_id' => 1, 'quantity' => 1]],
            ])
            ->assertForbidden();

        $this->actingAs($customerA, 'customer')
            ->get("/beta-shop/orders/{$order->id}/confirmation")
            ->assertRedirect('/beta-shop/login');
    }

    public function test_fifo_split_batch_bundle_order_groups_items_and_computes_savings_for_storefront_and_admin(): void
    {
        $shop = Shop::create(['name' => 'Alpha Shop', 'slug' => 'alpha-shop', 'currency_code' => 'MMK']);
        $admin = User::factory()->create(['shop_id' => $shop->id]);

        $customer = Customer::create([
            'shop_id' => $shop->id,
            'name' => 'Hla Hla',
            'phone' => '09555666777',
            'password' => 'secret123',
        ]);

        $otherCustomer = Customer::create([
            'shop_id' => $shop->id,
            'name' => 'Mya Mya',
            'phone' => '09888999000',
            'password' => 'secret123',
        ]);

        $product = Product::create([
            'shop_id' => $shop->id,
            'name' => 'Silk Scarf',
            'type' => 'local',
            'retail_price' => 10000,
            'bundle_tiers' => [['quantity' => 3, 'price' => 26000]],
            'base_cost' => 5000,
            'is_active' => true,
            'is_published' => true,
        ]);

        $variant = ProductVariant::create([
            'product_id' => $product->id,
            'sku' => 'SCARF-IVORY',
            'attributes' => ['Color' => 'Ivory'],
            'stock_quantity' => 5,
            'pending_stock' => 0,
            'retail_price' => 10000,
        ]);

        ProductBatch::create([
            'shop_id' => $shop->id,
            'product_variant_id' => $variant->id,
            'initial_quantity' => 2,
            'remaining_quantity' => 2,
            'unit_cost' => 5000,
            'retail_price' => 10000,
        ]);

        ProductBatch::create([
            'shop_id' => $shop->id,
            'product_variant_id' => $variant->id,
            'initial_quantity' => 3,
            'remaining_quantity' => 3,
            'unit_cost' => 6000,
            'retail_price' => 10000,
        ]);

        $this->actingAs($customer, 'customer')
            ->post('/alpha-shop/checkout', [
                'recipient_name' => 'Hla Hla',
                'phone' => '09555666777',
                'address_line' => 'No. 12 Inya Road',
                'items' => [
                    ['product_variant_id' => $variant->id, 'quantity' => 3],
                ],
            ])
            ->assertRedirect();

        $order = SalesOrder::withoutGlobalScopes()->firstOrFail();

        // Two FIFO SalesOrderItem rows are created internally for two batches, adding up to 26,000 MMK
        $this->assertSame(2, SalesOrderItem::where('sales_order_id', $order->id)->count());
        $this->assertEquals(26000.0, (float) $order->subtotal);
        $this->assertEquals(26000.0, (float) $order->customer_grand_total);

        // Storefront Order Detail merges matching FIFO lines and surfaces full bundle savings
        $this->get("/alpha-shop/account/orders/{$order->id}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Storefront/Account/OrderDetail')
                ->where('order.id', $order->id)
                ->where('order.items_count', 3)
                ->where('order.regular_subtotal', 30000)
                ->where('order.items_discount_total', 4000)
                ->where('order.subtotal', 26000)
                ->where('order.total_savings', 4000)
                ->where('order.customer_grand_total', 26000)
                ->has('order.items', 1)
                ->where('order.items.0.quantity', 3)
                ->where('order.items.0.unit_price', 10000)
                ->where('order.items.0.regular_line_total', 30000)
                ->where('order.items.0.discount_amount', 4000)
                ->where('order.items.0.line_total', 26000)
                ->missing('order.total_cost')
                ->missing('order.net_profit')
                ->missing('order.items.0.unit_cost')
            );

        // Compact Orders listing also receives grouped count and savings
        $this->get('/alpha-shop/account/orders?search=Silk')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Storefront/Account/Orders')
                ->has('orders.data', 1)
                ->where('orders.data.0.items_count', 3)
                ->where('orders.data.0.total_savings', 4000)
                ->has('orders.data.0.items', 1)
            );

        // Same-shop another customer cannot view this order detail
        $this->actingAs($otherCustomer, 'customer')
            ->get("/alpha-shop/account/orders/{$order->id}")
            ->assertNotFound();

        // Admin Sales Detail receives accurate subtotal, grand total, and item pricing/discounts
        $this->actingAs($admin, 'web')
            ->get("/sales/{$order->id}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Sales/SalesDetail')
                ->where('order.financials.subtotal', 26000)
                ->where('order.financials.grand_total', 26000)
                ->has('order.items', 2)
            );
    }

    public function test_customer_can_cancel_pending_order_restoring_fifo_batches_and_blocking_non_pending_or_idor(): void
    {
        $shopA = Shop::create(['name' => 'Alpha Shop', 'slug' => 'alpha-shop', 'currency_code' => 'MMK']);
        $shopB = Shop::create(['name' => 'Beta Shop', 'slug' => 'beta-shop', 'currency_code' => 'MMK']);

        // Simulate a staff user logged into another shop on the web guard simultaneously
        $shopBStaff = User::factory()->create(['shop_id' => $shopB->id]);
        $this->actingAs($shopBStaff, 'web');

        $customer = Customer::create([
            'shop_id' => $shopA->id,
            'name' => 'Aye Chan',
            'phone' => '09666777888',
            'password' => 'secret123',
        ]);

        $otherCustomer = Customer::create([
            'shop_id' => $shopA->id,
            'name' => 'Other Buyer',
            'phone' => '09777888999',
            'password' => 'secret123',
        ]);

        $product = Product::create([
            'shop_id' => $shopA->id,
            'name' => 'Matte Cushion',
            'type' => 'local',
            'retail_price' => 15000,
            'base_cost' => 8000,
            'is_active' => true,
            'is_published' => true,
        ]);

        $variant = ProductVariant::create([
            'product_id' => $product->id,
            'sku' => 'CUSH-01',
            'stock_quantity' => 5,
            'pending_stock' => 0,
            'retail_price' => 15000,
        ]);

        $batch1 = ProductBatch::create([
            'shop_id' => $shopA->id,
            'product_variant_id' => $variant->id,
            'initial_quantity' => 2,
            'remaining_quantity' => 2,
            'unit_cost' => 8000,
            'retail_price' => 15000,
        ]);

        $batch2 = ProductBatch::create([
            'shop_id' => $shopA->id,
            'product_variant_id' => $variant->id,
            'initial_quantity' => 3,
            'remaining_quantity' => 3,
            'unit_cost' => 8500,
            'retail_price' => 15000,
        ]);

        // Place pending COD order taking 2 from batch1 + 1 from batch2
        $this->actingAs($customer, 'customer')
            ->post('/alpha-shop/checkout', [
                'recipient_name' => 'Aye Chan',
                'phone' => '09666777888',
                'address_line' => 'Parami Road',
                'items' => [
                    ['product_variant_id' => $variant->id, 'quantity' => 3],
                ],
            ])
            ->assertRedirect();

        $order = SalesOrder::withoutGlobalScopes()->firstOrFail();
        $this->assertSame(2, $variant->fresh()->stock_quantity);
        $this->assertSame(0, $batch1->fresh()->remaining_quantity);
        $this->assertSame(2, $batch2->fresh()->remaining_quantity);

        // Other customer in the same shop gets 404 on cancel
        $this->actingAs($otherCustomer, 'customer')
            ->post("/alpha-shop/account/orders/{$order->id}/cancel", ['reason' => 'Not mine'])
            ->assertNotFound();

        // Owner customer cancels pending order cleanly -> restores variant stock & both batches
        $this->actingAs($customer, 'customer')
            ->post("/alpha-shop/account/orders/{$order->id}/cancel", [
                'reason' => 'Changed my mind',
            ])
            ->assertRedirect("/alpha-shop/account/orders/{$order->id}");

        $order->refresh();
        $this->assertSame('cancelled', $order->status);
        $this->assertSame('Cancelled by customer: Changed my mind', $order->cancel_reason);
        $this->assertEquals(0.0, (float) $order->customer_grand_total);
        $this->assertSame(5, $variant->fresh()->stock_quantity);
        $this->assertSame(2, $batch1->fresh()->remaining_quantity);
        $this->assertSame(3, $batch2->fresh()->remaining_quantity);

        // Re-cancelling or cancelling non-pending order is blocked with validation error
        $this->post("/alpha-shop/account/orders/{$order->id}/cancel", ['reason' => 'Again'])
            ->assertSessionHasErrors('order');

        $dispatchedOrder = SalesOrder::withoutGlobalScopes()->create([
            'shop_id' => $shopA->id,
            'customer_id' => $customer->id,
            'customer_name' => 'Aye Chan',
            'customer_phone' => '09666777888',
            'delivery_address' => 'Parami Road',
            'status' => 'delivery_added',
            'subtotal' => 15000,
            'customer_grand_total' => 15000,
        ]);

        $this->post("/alpha-shop/account/orders/{$dispatchedOrder->id}/cancel", ['reason' => 'Too late'])
            ->assertSessionHasErrors('order');

        $this->assertSame('delivery_added', $dispatchedOrder->fresh()->status);

        // Customer on wrong shop cannot cancel Shop A order (403 from AuthenticatedStorefrontRequest)
        $this->post("/beta-shop/account/orders/{$dispatchedOrder->id}/cancel", ['reason' => 'Wrong shop'])
            ->assertForbidden();
    }
}

