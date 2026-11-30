<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Models\Product;
use App\Models\ProductBatch;
use App\Models\ProductVariant;
use App\Models\Shop;
use App\Services\ProductPricingService;
use App\Services\SalesOrderService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ProductPricingServiceTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        if (! extension_loaded('pdo_sqlite')) {
            $this->markTestSkipped('The pdo_sqlite extension is not available in the current PHP environment.');
        }

        parent::setUp();
    }

    public function test_applies_single_item_promo_price(): void
    {
        $shop = Shop::create(['name' => 'Promo Shop']);
        $product = Product::create([
            'shop_id' => $shop->id,
            'name' => 'Serum',
            'type' => 'local',
            'retail_price' => 8000,
            'promo_price' => 7000,
            'is_active' => true,
        ]);
        $variant = ProductVariant::create([
            'product_id' => $product->id,
            'sku' => 'SRM-DEF',
            'stock_quantity' => 10,
        ]);

        $service = new ProductPricingService;
        $priced = $service->applyProductPromotionsToCartItems($shop->id, [
            ['product_variant_id' => $variant->id, 'quantity' => 1],
        ]);

        $this->assertSame('fixed', $priced[0]['discount_type']);
        $this->assertEquals(1000.0, $priced[0]['discount_value']);
        $this->assertSame('Promo Price', $priced[0]['discount_reason']);
    }

    public function test_applies_greedy_mix_and_match_bundle_across_variants_and_exact_sales_order_total(): void
    {
        $shop = Shop::create(['name' => 'Bundle Shop']);
        $product = Product::create([
            'shop_id' => $shop->id,
            'name' => 'Lip Tint',
            'type' => 'local',
            'base_cost' => 4000,
            'retail_price' => 8000,
            'bundle_tiers' => [
                ['quantity' => 2, 'price' => 15000],
            ],
            'is_active' => true,
        ]);

        $red = ProductVariant::create([
            'product_id' => $product->id,
            'sku' => 'LIP-RED',
            'attributes' => ['Color' => 'Red'],
            'stock_quantity' => 10,
        ]);
        $blue = ProductVariant::create([
            'product_id' => $product->id,
            'sku' => 'LIP-BLU',
            'attributes' => ['Color' => 'Blue'],
            'stock_quantity' => 10,
        ]);

        ProductBatch::create([
            'shop_id' => $shop->id,
            'product_variant_id' => $red->id,
            'initial_quantity' => 10,
            'remaining_quantity' => 10,
            'unit_cost' => 4000,
        ]);
        ProductBatch::create([
            'shop_id' => $shop->id,
            'product_variant_id' => $blue->id,
            'initial_quantity' => 10,
            'remaining_quantity' => 10,
            'unit_cost' => 4000,
        ]);

        $pricing = new ProductPricingService;
        $salesService = new SalesOrderService;

        // Case 1: 1 Red + 1 Blue = 15,000 MMK
        $mixItems = $pricing->applyProductPromotionsToCartItems($shop->id, [
            ['product_variant_id' => $red->id, 'quantity' => 1],
            ['product_variant_id' => $blue->id, 'quantity' => 1],
        ]);
        $mixOrder = $salesService->createOrder(['shop_id' => $shop->id, 'customer_name' => 'Mix Buyer'], $mixItems);
        $this->assertEquals(15000.0, (float) $mixOrder->customer_grand_total);

        // Case 2: Single variant qty 3 (1 for 8,000 + 2 for 15,000) = 23,000 MMK exact (no 0.01 rounding drift)
        $oddItems = $pricing->applyProductPromotionsToCartItems($shop->id, [
            ['product_variant_id' => $red->id, 'quantity' => 3],
        ]);
        $oddOrder = $salesService->createOrder(['shop_id' => $shop->id, 'customer_name' => 'Odd Buyer'], $oddItems);
        $this->assertEquals(23000.0, (float) $oddOrder->customer_grand_total);
    }

    public function test_applies_largest_bundle_tier_greedily_for_multi_tier_deals(): void
    {
        $shop = Shop::create(['name' => 'Tier Shop']);
        $product = Product::create([
            'shop_id' => $shop->id,
            'name' => 'Mask Pack',
            'type' => 'local',
            'retail_price' => 8000,
            'bundle_tiers' => [
                ['quantity' => 2, 'price' => 15000],
                ['quantity' => 4, 'price' => 28000],
            ],
            'is_active' => true,
        ]);
        $variant = ProductVariant::create([
            'product_id' => $product->id,
            'sku' => 'MSK-DEF',
            'stock_quantity' => 20,
        ]);
        ProductBatch::create([
            'shop_id' => $shop->id,
            'product_variant_id' => $variant->id,
            'initial_quantity' => 20,
            'remaining_quantity' => 20,
            'unit_cost' => 3000,
        ]);

        $pricing = new ProductPricingService;
        $salesService = new SalesOrderService;

        // Qty 6 = 4 for 28,000 + 2 for 15,000 = 43,000 exact
        $items = $pricing->applyProductPromotionsToCartItems($shop->id, [
            ['product_variant_id' => $variant->id, 'quantity' => 6],
        ]);
        $order = $salesService->createOrder(['shop_id' => $shop->id, 'customer_name' => 'Tier Buyer'], $items);

        $this->assertEquals(43000.0, (float) $order->customer_grand_total);
        $this->assertSame('Bundle (4 for 28,000, 2 for 15,000)', $items[0]['discount_reason']);
    }

    public function test_preserves_explicit_manual_discount_without_overwriting(): void
    {
        $shop = Shop::create(['name' => 'Manual Shop']);
        $product = Product::create([
            'shop_id' => $shop->id,
            'name' => 'Cream',
            'type' => 'local',
            'retail_price' => 10000,
            'promo_price' => 8000,
            'is_active' => true,
        ]);
        $variant = ProductVariant::create([
            'product_id' => $product->id,
            'sku' => 'CRM-DEF',
            'stock_quantity' => 10,
        ]);

        $pricing = new ProductPricingService;
        $priced = $pricing->applyProductPromotionsToCartItems($shop->id, [
            [
                'product_variant_id' => $variant->id,
                'quantity' => 1,
                'discount_type' => 'fixed',
                'discount_value' => 3000,
                'discount_reason' => 'VIP Gift',
            ],
        ]);

        $this->assertSame('fixed', $priced[0]['discount_type']);
        $this->assertSame(3000, $priced[0]['discount_value']);
        $this->assertSame('VIP Gift', $priced[0]['discount_reason']);
    }
}
