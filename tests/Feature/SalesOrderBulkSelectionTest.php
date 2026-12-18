<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Courier;
use App\Models\PaymentMethod;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\SalesOrder;
use App\Models\Shop;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class SalesOrderBulkSelectionTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        if (! extension_loaded('pdo_sqlite')) {
            $this->markTestSkipped('The pdo_sqlite extension is not available in the current PHP environment.');
        }

        parent::setUp();
    }

    public function test_sales_index_returns_cross_page_cod_stage_counts_and_respects_filters(): void
    {
        [$shop, $user, $courier] = $this->createShopContext();
        $otherShop = Shop::create(['name' => 'Other Shop']);

        for ($i = 1; $i <= 18; $i++) {
            $this->createOrder($shop->id, [
                'status' => 'pending',
                'customer_name' => $i === 18 ? 'TargetVipCustomer' : "Pending Customer {$i}",
            ]);
        }

        $this->createOrder($shop->id, ['status' => 'delivery_added', 'courier_id' => $courier->id]);
        $this->createOrder($shop->id, ['status' => 'delivery_added', 'courier_id' => $courier->id]);
        $this->createOrder($shop->id, ['status' => 'delivered', 'courier_id' => $courier->id]);

        // Non-COD / terminal orders that must be excluded from COD stage counts
        $this->createOrder($shop->id, ['status' => 'pending', 'paid_amount' => 1000, 'payment_status' => 'paid']);
        $this->createOrder($shop->id, ['status' => 'pending', 'payment_status' => 'partial']);
        $this->createOrder($shop->id, ['status' => 'delivery_added', 'courier_id' => $courier->id, 'money_collected_by' => 'seller']);
        $this->createOrder($shop->id, ['status' => 'delivery_added', 'courier_id' => $courier->id, 'is_deli_prepaid' => true]);
        $this->createOrder($shop->id, ['status' => 'completed', 'courier_id' => $courier->id]);

        // Other shop isolation
        $this->createOrder($otherShop->id, ['status' => 'pending']);

        $this->withoutVite();
        $headers = ['X-Inertia' => 'true'];

        $this->actingAs($user)
            ->get(route('sales.index'), $headers)
            ->assertOk()
            ->assertJsonPath('props.selectable_cod_counts.pending', 18)
            ->assertJsonPath('props.selectable_cod_counts.delivery_added', 2)
            ->assertJsonPath('props.selectable_cod_counts.delivered', 1);

        $this->actingAs($user)
            ->get(route('sales.index', ['search' => 'TargetVipCustomer']), $headers)
            ->assertOk()
            ->assertJsonPath('props.selectable_cod_counts.pending', 1)
            ->assertJsonPath('props.selectable_cod_counts.delivery_added', 0)
            ->assertJsonPath('props.selectable_cod_counts.delivered', 0);
    }

    public function test_selectable_ids_returns_all_matching_ids_across_pages_with_tenant_and_validation_guards(): void
    {
        [$shop, $user, $courier] = $this->createShopContext();
        $otherShop = Shop::create(['name' => 'Other Shop']);

        $expectedPendingIds = [];
        for ($i = 1; $i <= 18; $i++) {
            $expectedPendingIds[] = $this->createOrder($shop->id, [
                'status' => 'pending',
                'customer_name' => $i <= 2 ? 'Special Filter Customer' : "Pending {$i}",
            ])->id;
        }

        $deliveryAddedOrder = $this->createOrder($shop->id, [
            'status' => 'delivery_added',
            'courier_id' => $courier->id,
        ]);

        // Non-COD or other shop orders
        $this->createOrder($shop->id, ['status' => 'pending', 'paid_amount' => 500, 'payment_status' => 'partial']);
        $otherShopOrder = $this->createOrder($otherShop->id, ['status' => 'pending']);

        $this->actingAs($user);

        $response = $this->getJson(route('sales.selectable-ids', ['target_status' => 'pending']))
            ->assertOk()
            ->assertJsonPath('status', 'pending');

        $returnedIds = $response->json('ids');
        sort($expectedPendingIds);
        sort($returnedIds);
        $this->assertSame($expectedPendingIds, $returnedIds);
        $this->assertNotContains($otherShopOrder->id, $returnedIds);

        // Respects active search filter
        $filteredIds = $this->getJson(route('sales.selectable-ids', [
            'target_status' => 'pending',
            'search' => 'Special Filter',
        ]))
            ->assertOk()
            ->json('ids');
        $this->assertCount(2, $filteredIds);

        // Returns delivery_added IDs
        $this->getJson(route('sales.selectable-ids', ['target_status' => 'delivery_added']))
            ->assertOk()
            ->assertJsonPath('ids', [$deliveryAddedOrder->id]);

        // Rejects non-actionable target statuses
        $this->getJson(route('sales.selectable-ids', ['target_status' => 'completed']))
            ->assertUnprocessable();
    }

    public function test_cross_page_cod_ids_can_progress_through_fulfill_deliver_and_settle(): void
    {
        [$shop, $user, $courier, $variant] = $this->createShopContext();
        PaymentMethod::create([
            'shop_id' => $shop->id,
            'name' => 'Cash',
            'code' => 'cash',
            'is_active' => true,
        ]);

        for ($i = 1; $i <= 18; $i++) {
            $order = $this->createOrder($shop->id, [
                'status' => 'pending',
                'subtotal' => 10000,
                'customer_grand_total' => 10000,
                'net_revenue' => 10000,
            ]);
            $order->items()->create([
                'product_variant_id' => $variant->id,
                'quantity' => 1,
                'unit_price' => 10000,
                'line_total' => 10000,
                'unit_cost' => 6000,
            ]);
        }

        $this->actingAs($user);

        $ids = $this->getJson(route('sales.selectable-ids', ['target_status' => 'pending']))
            ->assertOk()
            ->json('ids');
        $this->assertCount(18, $ids);

        $this->post(route('sales.bulk-fulfill'), [
            'order_ids' => $ids,
            'courier_id' => $courier->id,
            'delivery_fee' => 2000,
            'courier_service_fee' => 2000,
        ])->assertRedirect()->assertSessionHasNoErrors()->assertSessionMissing('error');

        $this->assertSame(18, SalesOrder::whereIn('id', $ids)->where('status', 'delivery_added')->count());

        $this->post(route('sales.bulk-deliver'), [
            'order_ids' => $ids,
        ])->assertRedirect()->assertSessionHasNoErrors()->assertSessionMissing('error');

        $this->assertSame(18, SalesOrder::whereIn('id', $ids)->where('status', 'delivered')->count());

        $this->post(route('sales.bulk-settle'), [
            'order_ids' => $ids,
            'payment_method' => 'cash',
        ])->assertRedirect()->assertSessionHasNoErrors()->assertSessionMissing('error');

        $this->assertSame(18, SalesOrder::whereIn('id', $ids)->where('status', 'completed')->count());
    }

    /** @return array{Shop, User, Courier, ProductVariant} */
    private function createShopContext(): array
    {
        $shop = Shop::create(['name' => 'Test Shop']);
        $user = User::factory()->create(['shop_id' => $shop->id, 'role' => 'owner']);
        $courier = Courier::create([
            'shop_id' => $shop->id,
            'name' => 'Royal Express',
            'default_service_fee' => 2000,
            'default_overcharge' => 0,
        ]);
        $product = Product::create(['shop_id' => $shop->id, 'name' => 'Test Item', 'type' => 'local']);
        $variant = $product->variants()->create(['sku' => 'ITEM-'.Str::uuid(), 'retail_price' => 10000]);

        return [$shop, $user, $courier, $variant];
    }

    /** @param array<string, mixed> $overrides */
    private function createOrder(int $shopId, array $overrides = []): SalesOrder
    {
        return SalesOrder::withoutGlobalScopes()->create(array_merge([
            'shop_id' => $shopId,
            'customer_name' => 'Customer',
            'status' => 'pending',
            'subtotal' => 5000,
            'delivery_fee' => 0,
            'courier_service_fee' => 0,
            'is_deli_prepaid' => false,
            'money_collected_by' => 'courier',
            'customer_grand_total' => 5000,
            'paid_amount' => 0,
            'payment_status' => 'unpaid',
            'net_revenue' => 5000,
            'settlement_status' => 'unpaid',
        ], $overrides));
    }
}
