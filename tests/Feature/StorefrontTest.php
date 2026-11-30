<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\Shop;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Config;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class StorefrontTest extends TestCase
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

    public function test_storefront_home_and_products_filter_unpublished_and_ignore_other_shop_auth_scope(): void
    {
        $shopA = Shop::create(['name' => 'Alpha Store', 'slug' => 'alpha-store']);
        $shopB = Shop::create(['name' => 'Beta Store', 'slug' => 'beta-store']);
        $userFromShopB = User::factory()->create(['shop_id' => $shopB->id]);

        $category = Category::create(['shop_id' => $shopA->id, 'name' => 'Lipsticks']);

        $published = Product::create([
            'shop_id' => $shopA->id,
            'category_id' => $category->id,
            'name' => 'Velvet Lip Tint',
            'description' => 'Long-lasting matte tint.',
            'type' => 'local',
            'retail_price' => 8000,
            'promo_price' => 7000,
            'bundle_tiers' => [['quantity' => 2, 'price' => 15000]],
            'is_active' => true,
            'is_published' => true,
        ]);
        ProductVariant::create([
            'product_id' => $published->id,
            'sku' => 'VLT-RED',
            'stock_quantity' => 5,
            'pending_stock' => 0,
        ]);

        $unpublished = Product::create([
            'shop_id' => $shopA->id,
            'name' => 'Internal Test Item',
            'type' => 'local',
            'retail_price' => 5000,
            'is_active' => true,
            'is_published' => false,
        ]);

        $archived = Product::create([
            'shop_id' => $shopA->id,
            'name' => 'Discontinued Item',
            'type' => 'local',
            'retail_price' => 5000,
            'is_active' => false,
            'is_published' => true,
        ]);

        // Even when logged in as a user from Shop B, Shop A's public storefront shows Shop A's published active items only
        $homeResponse = $this->actingAs($userFromShopB)->get('/alpha-store');
        $homeResponse->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('Storefront/Home')
            ->has('featuredProducts', 1)
            ->where('featuredProducts.0.id', $published->id)
            ->has('categories', 1)
        );

        $productsResponse = $this->actingAs($userFromShopB)->get('/alpha-store/products');
        $productsResponse->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('Storefront/Products')
            ->has('products.data', 1)
            ->where('products.data.0.id', $published->id)
        );

        $this->assertNotEquals($published->id, $unpublished->id);
        $this->assertNotEquals($published->id, $archived->id);
    }

    public function test_storefront_product_detail_returns_published_product_and_404_for_hidden_or_other_shop(): void
    {
        $shopA = Shop::create(['name' => 'Alpha Store', 'slug' => 'alpha-store']);
        $shopB = Shop::create(['name' => 'Beta Store', 'slug' => 'beta-store']);

        $published = Product::create([
            'shop_id' => $shopA->id,
            'name' => 'Silk Scarf',
            'description' => '100% silk.',
            'type' => 'local',
            'retail_price' => 12000,
            'is_active' => true,
            'is_published' => true,
        ]);
        ProductVariant::create([
            'product_id' => $published->id,
            'sku' => 'SCF-01',
            'stock_quantity' => 3,
        ]);

        $unpublished = Product::create([
            'shop_id' => $shopA->id,
            'name' => 'Hidden Scarf',
            'type' => 'local',
            'retail_price' => 12000,
            'is_active' => true,
            'is_published' => false,
        ]);

        $otherShopProduct = Product::create([
            'shop_id' => $shopB->id,
            'name' => 'Other Shop Item',
            'type' => 'local',
            'retail_price' => 9000,
            'is_active' => true,
            'is_published' => true,
        ]);

        $this->get("/alpha-store/products/{$published->id}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Storefront/ProductDetail')
                ->where('product.id', $published->id)
                ->where('product.description', '100% silk.')
            );

        $this->get("/alpha-store/products/{$unpublished->id}")->assertNotFound();
        $this->get("/alpha-store/products/{$otherShopProduct->id}")->assertNotFound();
    }

    public function test_storefront_settings_contact_normalization_and_dynamic_contact_page(): void
    {
        $shopA = Shop::create(['name' => 'Alpha Store', 'slug' => 'alpha-store']);
        $shopB = Shop::create(['name' => 'Beta Store', 'slug' => 'beta-store']);
        $adminA = User::factory()->create(['shop_id' => $shopA->id]);

        // Reject unsafe javascript: URL scheme in social contact fields
        $this->actingAs($adminA, 'web')
            ->post('/management/storefront', [
                'name' => 'Alpha Store',
                'slug' => 'alpha-store',
                'settings' => [
                    'contact' => [
                        'telegram' => 'javascript:alert(1)',
                    ],
                ],
            ])
            ->assertSessionHasErrors('settings.contact.telegram');

        // Shop A configures only Phone, Telegram (@handle), TikTok (bare domain) and leaves Facebook empty
        $this->actingAs($adminA, 'web')
            ->post('/management/storefront', [
                'name' => 'Alpha Store',
                'slug' => 'alpha-store',
                'currency_code' => 'MMK',
                'settings' => [
                    'contact' => [
                        'phone' => '09 123 456 789',
                        'telegram' => '@alpha_official',
                        'facebook' => '',
                        'tiktok' => 'tiktok.com/@alpha.tok',
                        'address' => 'Sanchaung, Yangon',
                        'hours' => '9 AM - 8 PM',
                    ],
                ],
            ])
            ->assertRedirect();

        $shopA->refresh();
        $this->assertSame('09 123 456 789', $shopA->settings['contact']['phone']);
        $this->assertSame('https://t.me/alpha_official', $shopA->settings['contact']['telegram']);
        $this->assertNull($shopA->settings['contact']['facebook']);
        $this->assertSame('https://tiktok.com/@alpha.tok', $shopA->settings['contact']['tiktok']);

        // Storefront Contact page exposes Shop A dynamic channels only
        $this->get('/alpha-store/contact')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Storefront/Contact')
                ->where('shop.settings.contact.phone', '09 123 456 789')
                ->where('shop.settings.contact.telegram', 'https://t.me/alpha_official')
                ->where('shop.settings.contact.facebook', null)
                ->where('shop.settings.contact.tiktok', 'https://tiktok.com/@alpha.tok')
                ->where('shop.settings.contact.address', 'Sanchaung, Yangon')
                ->where('shop.settings.contact.hours', '9 AM - 8 PM')
            );

        // Beta Store has independent (unconfigured) contact settings
        $this->get('/beta-store/contact')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Storefront/Contact')
                ->where('shop.slug', 'beta-store')
                ->missing('shop.settings.contact.telegram')
            );
    }
}

