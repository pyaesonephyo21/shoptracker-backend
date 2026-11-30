<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Product;
use App\Models\ProductBatch;
use App\Models\ProductVariant;
use App\Models\Shop;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class StockAdjustmentTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        if (! extension_loaded('pdo_sqlite')) {
            $this->markTestSkipped('The pdo_sqlite extension is not available in the current PHP environment.');
        }

        parent::setUp();
    }

    public function test_can_adjust_multiple_variants_at_once_with_new_batch_and_auto_fallback_pricing(): void
    {
        $shop = Shop::create(['name' => 'Adjust Shop']);
        $user = User::factory()->create(['shop_id' => $shop->id]);

        $product = Product::create([
            'shop_id' => $shop->id,
            'name' => 'Cotton Tee',
            'type' => 'local',
            'retail_price' => 10000,
        ]);

        $red = ProductVariant::create([
            'product_id' => $product->id,
            'sku' => 'TEE-RED',
            'stock_quantity' => 2,
            'retail_price' => 10000,
        ]);
        $blue = ProductVariant::create([
            'product_id' => $product->id,
            'sku' => 'TEE-BLU',
            'stock_quantity' => 5,
            'retail_price' => 12000,
        ]);

        // Existing latest batch for Red so blank cost falls back to 6000
        ProductBatch::create([
            'shop_id' => $shop->id,
            'product_variant_id' => $red->id,
            'initial_quantity' => 2,
            'remaining_quantity' => 2,
            'unit_cost' => 6000,
            'retail_price' => 10000,
        ]);

        $response = $this->actingAs($user)->post("/inventory/{$product->id}/adjust", [
            'reason' => 'correction',
            'action_type' => 'add',
            'batch_pricing_mode' => 'new',
            'note' => 'Stocktake restock',
            'items' => [
                ['product_variant_id' => $red->id, 'quantity' => 4],
                ['product_variant_id' => $blue->id, 'quantity' => 3],
            ],
        ]);

        $response->assertRedirect("/inventory/{$product->id}");

        $this->assertSame(6, $red->fresh()->stock_quantity);
        $this->assertSame(8, $blue->fresh()->stock_quantity);

        $this->assertDatabaseHas('product_batches', [
            'product_variant_id' => $red->id,
            'initial_quantity' => 4,
            'remaining_quantity' => 4,
            'unit_cost' => 6000,
            'retail_price' => 10000,
        ]);

        $this->assertDatabaseHas('product_batches', [
            'product_variant_id' => $blue->id,
            'initial_quantity' => 3,
            'remaining_quantity' => 3,
            'unit_cost' => 0,
            'retail_price' => 12000,
        ]);
    }

    public function test_multi_variant_removal_rolls_back_atomically_if_one_variant_lacks_stock(): void
    {
        $shop = Shop::create(['name' => 'Rollback Shop']);
        $user = User::factory()->create(['shop_id' => $shop->id]);

        $product = Product::create([
            'shop_id' => $shop->id,
            'name' => 'Hoodie',
            'type' => 'local',
            'retail_price' => 25000,
        ]);

        $small = ProductVariant::create([
            'product_id' => $product->id,
            'sku' => 'HD-S',
            'stock_quantity' => 5,
        ]);
        $medium = ProductVariant::create([
            'product_id' => $product->id,
            'sku' => 'HD-M',
            'stock_quantity' => 1,
        ]);

        $response = $this->actingAs($user)->post("/inventory/{$product->id}/adjust", [
            'reason' => 'damage',
            'action_type' => 'remove',
            'items' => [
                ['product_variant_id' => $small->id, 'quantity' => 2],
                ['product_variant_id' => $medium->id, 'quantity' => 3], // Exceeds stock of 1
            ],
        ]);

        $response->assertSessionHasErrors(['items']);
        // Both variants remain untouched because the transaction rolled back
        $this->assertSame(5, $small->fresh()->stock_quantity);
        $this->assertSame(1, $medium->fresh()->stock_quantity);
        $this->assertDatabaseCount('stock_adjustments', 0);
    }

    public function test_rejects_default_mode_and_rejects_existing_mode_with_multiple_variants(): void
    {
        $shop = Shop::create(['name' => 'Validation Shop']);
        $user = User::factory()->create(['shop_id' => $shop->id]);

        $product = Product::create([
            'shop_id' => $shop->id,
            'name' => 'Cap',
            'type' => 'local',
            'retail_price' => 8000,
        ]);

        $v1 = ProductVariant::create(['product_id' => $product->id, 'sku' => 'CAP-1', 'stock_quantity' => 1]);
        $v2 = ProductVariant::create(['product_id' => $product->id, 'sku' => 'CAP-2', 'stock_quantity' => 1]);

        $batch = ProductBatch::create([
            'shop_id' => $shop->id,
            'product_variant_id' => $v1->id,
            'initial_quantity' => 1,
            'remaining_quantity' => 1,
            'unit_cost' => 4000,
        ]);

        // 1. Default mode is no longer accepted
        $this->actingAs($user)->post("/inventory/{$product->id}/adjust", [
            'reason' => 'correction',
            'action_type' => 'add',
            'batch_pricing_mode' => 'default',
            'items' => [['product_variant_id' => $v1->id, 'quantity' => 2]],
        ])->assertSessionHasErrors(['batch_pricing_mode']);

        // 2. Existing batch mode cannot be used with multiple variants
        $this->actingAs($user)->post("/inventory/{$product->id}/adjust", [
            'reason' => 'correction',
            'action_type' => 'add',
            'batch_pricing_mode' => 'existing',
            'selected_batch_id' => $batch->id,
            'items' => [
                ['product_variant_id' => $v1->id, 'quantity' => 2],
                ['product_variant_id' => $v2->id, 'quantity' => 2],
            ],
        ])->assertSessionHasErrors(['batch_pricing_mode']);

        // 3. Existing batch mode succeeds for a single variant
        $this->actingAs($user)->post("/inventory/{$product->id}/adjust", [
            'reason' => 'correction',
            'action_type' => 'add',
            'batch_pricing_mode' => 'existing',
            'selected_batch_id' => $batch->id,
            'items' => [['product_variant_id' => $v1->id, 'quantity' => 2]],
        ])->assertRedirect("/inventory/{$product->id}");

        $this->assertSame(3, $v1->fresh()->stock_quantity);
        $this->assertSame(3, $batch->fresh()->remaining_quantity);
    }

    public function test_adjust_page_renders_safely_when_variant_has_legacy_batch_reference_type(): void
    {
        $shop = Shop::create(['name' => 'Legacy Shop']);
        $user = User::factory()->create(['shop_id' => $shop->id]);

        $product = Product::create([
            'shop_id' => $shop->id,
            'name' => 'Legacy Product',
            'type' => 'local',
            'retail_price' => 5000,
        ]);

        $variant = ProductVariant::create([
            'product_id' => $product->id,
            'sku' => 'LEG-01',
            'stock_quantity' => 2,
        ]);

        ProductBatch::create([
            'shop_id' => $shop->id,
            'product_variant_id' => $variant->id,
            'reference_type' => 'legacy',
            'reference_id' => 0,
            'initial_quantity' => 2,
            'remaining_quantity' => 2,
            'unit_cost' => 2500,
        ]);

        $this->actingAs($user)
            ->get("/inventory/{$product->id}/adjust")
            ->assertOk();
    }
}

