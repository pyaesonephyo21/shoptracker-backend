<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Customer;
use App\Models\MyanmarState;
use App\Models\MyanmarTownship;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\SalesOrder;
use App\Models\SalesOrderItem;
use App\Models\Shop;
use App\Models\User;
use Database\Seeders\MyanmarGeoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class StorefrontAuthAndProfileTest extends TestCase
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

    public function test_customer_is_strictly_scoped_to_shop_and_same_phone_or_email_can_register_per_shop(): void
    {
        $shopA = Shop::create(['name' => 'Alpha Shop', 'slug' => 'alpha-shop']);
        $shopB = Shop::create(['name' => 'Beta Shop', 'slug' => 'beta-shop']);

        $this->post('/alpha-shop/register', [
            'name' => 'Aye Aye',
            'phone' => '+959 791-234-567',
            'email' => 'AYE@Example.com',
            'password' => 'secret123',
            'password_confirmation' => 'secret123',
        ])->assertRedirect('/alpha-shop/account/orders');

        $customerA = Customer::where('shop_id', $shopA->id)->firstOrFail();
        $this->assertSame('09791234567', $customerA->phone);
        $this->assertSame('aye@example.com', $customerA->email);

        // Alpha Shop sees authenticated customer; Beta Shop sees guest (null) and blocks account/mutations
        $this->get('/alpha-shop')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page->where('customer.id', $customerA->id));

        $this->get('/alpha-shop/account')->assertRedirect('/alpha-shop/account/orders');

        $this->get('/beta-shop')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page->where('customer', null));

        $this->get('/beta-shop/login')->assertOk();
        $this->get('/beta-shop/account')->assertRedirect('/beta-shop/login');
        $this->get('/beta-shop/account/orders')->assertRedirect('/beta-shop/login');
        $this->get('/beta-shop/account/addresses')->assertRedirect('/beta-shop/login');
        $this->get('/beta-shop/account/profile')->assertRedirect('/beta-shop/login');
        $this->put('/beta-shop/account/profile', ['name' => 'Hack'])->assertForbidden();
        $this->post('/beta-shop/account/addresses', ['label' => 'Home'])->assertForbidden();

        // Visiting /beta-shop/account/profile stored intended URL; registering on Beta Shop succeeds cleanly and returns there
        $this->post('/beta-shop/register', [
            'name' => 'Aye Aye Beta',
            'phone' => '09791234567',
            'email' => 'aye@example.com',
            'password' => 'otherpass123',
            'password_confirmation' => 'otherpass123',
        ])->assertRedirect('/beta-shop/account/profile');

        $customerB = Customer::where('shop_id', $shopB->id)->firstOrFail();
        $this->assertNotSame($customerA->id, $customerB->id);
        $this->assertSame(2, Customer::count());
    }

    public function test_customer_can_login_with_either_phone_or_email_and_burmese_digits_scoped_to_shop(): void
    {
        $shopA = Shop::create(['name' => 'Alpha Shop', 'slug' => 'alpha-shop']);
        $shopB = Shop::create(['name' => 'Beta Shop', 'slug' => 'beta-shop']);

        $customerA = Customer::create([
            'shop_id' => $shopA->id,
            'name' => 'Kyaw Kyaw',
            'phone' => '09987654321',
            'email' => 'kyaw@example.com',
            'password' => 'password123',
        ]);

        // Credentials from Alpha Shop cannot log in on Beta Shop
        $this->post('/beta-shop/login', [
            'identifier' => '09987654321',
            'password' => 'password123',
        ])->assertSessionHasErrors('identifier');
        $this->assertGuest('customer');

        // Bad password rejected on Alpha Shop
        $this->post('/alpha-shop/login', [
            'identifier' => '09987654321',
            'password' => 'wrongpass',
        ])->assertSessionHasErrors('identifier');
        $this->assertGuest('customer');

        // Login with Burmese digits phone on Alpha Shop
        $this->post('/alpha-shop/login', [
            'identifier' => '၀၉၉၈၇၆၅၄၃၂၁',
            'password' => 'password123',
        ])->assertRedirect('/alpha-shop/account/orders');
        $this->assertAuthenticatedAs($customerA, 'customer');

        $this->post('/alpha-shop/logout')->assertRedirect('/alpha-shop');
        $this->assertGuest('customer');

        // Login with uppercase email on Alpha Shop
        $this->post('/alpha-shop/login', [
            'identifier' => 'KYAW@example.com',
            'password' => 'password123',
        ])->assertRedirect('/alpha-shop/account/orders');
        $this->assertAuthenticatedAs($customerA, 'customer');
    }

    public function test_customer_guard_is_completely_isolated_from_staff_web_guard(): void
    {
        $shop = Shop::create(['name' => 'Alpha Shop', 'slug' => 'alpha-shop']);
        $staff = User::factory()->create(['shop_id' => $shop->id]);
        $customer = Customer::create([
            'shop_id' => $shop->id,
            'name' => 'Mya Mya',
            'phone' => '09111222333',
            'password' => 'secret123',
        ]);

        // Customer logged into customer guard cannot access admin dashboard (web guard)
        $this->actingAs($customer, 'customer')
            ->get('/dashboard')
            ->assertRedirect('/login');

        // Admin logged into web guard can also sign in/out on customer guard without losing admin session
        $this->actingAs($staff, 'web');
        $this->actingAs($customer, 'customer');
        $this->assertTrue(Auth::guard('web')->check());
        $this->assertTrue(Auth::guard('customer')->check());

        $this->post('/alpha-shop/logout')->assertRedirect('/alpha-shop');
        $this->assertFalse(Auth::guard('customer')->check());
        $this->assertTrue(Auth::guard('web')->check());
    }

    public function test_customer_address_crud_default_promotion_and_idor_protection(): void
    {
        $this->seed(MyanmarGeoSeeder::class);
        $this->assertSame(15, MyanmarState::count());
        $this->assertSame(491, MyanmarTownship::count());

        $yangon = MyanmarState::where('pcode', 'MMR013')->firstOrFail();
        $mandalay = MyanmarState::where('pcode', 'MMR010')->firstOrFail();
        $sanchaung = MyanmarTownship::where('myanmar_state_id', $yangon->id)->where('name_en', 'Sanchaung')->firstOrFail();
        $kamayut = MyanmarTownship::where('myanmar_state_id', $yangon->id)->where('name_en', 'Kamayut')->firstOrFail();
        $chanayethazan = MyanmarTownship::where('myanmar_state_id', $mandalay->id)->where('name_en', 'Chanayethazan')->firstOrFail();

        $shop = Shop::create(['name' => 'Alpha Shop', 'slug' => 'alpha-shop']);

        $customerA = Customer::create([
            'shop_id' => $shop->id,
            'name' => 'Buyer One',
            'phone' => '09222333444',
            'password' => 'secret123',
        ]);
        $customerB = Customer::create([
            'shop_id' => $shop->id,
            'name' => 'Buyer Two',
            'phone' => '09555666777',
            'password' => 'secret123',
        ]);

        $this->actingAs($customerA, 'customer');

        // Rejects township belonging to another state
        $this->post('/alpha-shop/account/addresses', [
            'label' => 'Home',
            'recipient_name' => 'Buyer One',
            'phone' => '09222333444',
            'myanmar_state_id' => $yangon->id,
            'myanmar_township_id' => $chanayethazan->id,
            'address_line' => 'No. 12, Baho Road',
        ])->assertSessionHasErrors('myanmar_township_id');

        // First address automatically becomes default even if is_default is omitted/false
        $this->post('/alpha-shop/account/addresses', [
            'label' => 'Home',
            'recipient_name' => 'Buyer One',
            'phone' => '+959222333444',
            'myanmar_state_id' => $yangon->id,
            'myanmar_township_id' => $sanchaung->id,
            'address_line' => 'No. 12, Baho Road',
            'is_default' => false,
        ])->assertSessionHasNoErrors();

        $firstAddress = $customerA->addresses()->firstOrFail();
        $this->assertTrue($firstAddress->is_default);
        $this->assertSame('09222333444', $firstAddress->phone);
        $this->assertSame($yangon->id, $firstAddress->myanmar_state_id);
        $this->assertSame($sanchaung->id, $firstAddress->myanmar_township_id);
        $this->assertSame($yangon->displayName(), $firstAddress->state_region);
        $this->assertSame($sanchaung->displayName(), $firstAddress->township);

        // Second address marked default unsets the first
        $this->post('/alpha-shop/account/addresses', [
            'label' => 'Work',
            'recipient_name' => 'Buyer One Office',
            'phone' => '09888999000',
            'myanmar_state_id' => $yangon->id,
            'myanmar_township_id' => $kamayut->id,
            'address_line' => 'Pyay Road Office Tower',
            'is_default' => true,
        ])->assertSessionHasNoErrors();

        $secondAddress = $customerA->addresses()->where('label', 'Work')->firstOrFail();
        $this->assertTrue($secondAddress->is_default);
        $this->assertFalse($firstAddress->fresh()->is_default);

        // Update first address
        $this->put("/alpha-shop/account/addresses/{$firstAddress->id}", [
            'label' => 'Home',
            'recipient_name' => 'Buyer One Updated',
            'phone' => '09222333444',
            'myanmar_state_id' => $yangon->id,
            'myanmar_township_id' => $sanchaung->id,
            'address_line' => 'No. 14, Baho Road',
            'is_default' => false,
        ])->assertSessionHasNoErrors();
        $this->assertSame('Buyer One Updated', $firstAddress->fresh()->recipient_name);

        // Deleting current default promotes the remaining address
        $this->delete("/alpha-shop/account/addresses/{$secondAddress->id}")
            ->assertSessionHasNoErrors();
        $this->assertDatabaseMissing('customer_addresses', ['id' => $secondAddress->id]);
        $this->assertTrue($firstAddress->fresh()->is_default);

        // IDOR check: Customer B cannot mutate or delete Customer A's address
        $this->actingAs($customerB, 'customer');

        $this->put("/alpha-shop/account/addresses/{$firstAddress->id}", [
            'label' => 'Work',
            'recipient_name' => 'Hijacked',
            'phone' => '09555666777',
            'myanmar_state_id' => $yangon->id,
            'myanmar_township_id' => $sanchaung->id,
            'address_line' => 'Evil street',
        ])->assertNotFound();

        $this->post("/alpha-shop/account/addresses/{$firstAddress->id}/default")
            ->assertNotFound();

        $this->delete("/alpha-shop/account/addresses/{$firstAddress->id}")
            ->assertNotFound();

        $this->assertDatabaseHas('customer_addresses', [
            'id' => $firstAddress->id,
            'recipient_name' => 'Buyer One Updated',
        ]);
    }

    public function test_profile_update_and_shop_orders_render_without_cross_shop_or_cost_leak(): void
    {
        $shopA = Shop::create(['name' => 'Alpha Shop', 'slug' => 'alpha-shop', 'currency_code' => 'MMK']);
        $shopB = Shop::create(['name' => 'Beta Shop', 'slug' => 'beta-shop', 'currency_code' => 'MMK']);

        $customer = Customer::create([
            'shop_id' => $shopA->id,
            'name' => 'Hla Hla',
            'phone' => '09444555666',
            'password' => 'oldpass123',
        ]);

        $productA = Product::create([
            'shop_id' => $shopA->id,
            'name' => 'Silk Scarf',
            'type' => 'local',
            'retail_price' => 15000,
            'is_active' => true,
            'is_published' => true,
        ]);
        $variantA = ProductVariant::create([
            'product_id' => $productA->id,
            'sku' => 'SCARF-RED',
            'attributes' => ['Color' => 'Red'],
            'stock_quantity' => 10,
        ]);

        $productB = Product::create([
            'shop_id' => $shopB->id,
            'name' => 'Canvas Tote',
            'type' => 'local',
            'retail_price' => 22000,
            'is_active' => true,
            'is_published' => true,
        ]);
        $variantB = ProductVariant::create([
            'product_id' => $productB->id,
            'sku' => 'TOTE-BLK',
            'attributes' => ['Color' => 'Black'],
            'stock_quantity' => 5,
        ]);

        $orderA = SalesOrder::create([
            'shop_id' => $shopA->id,
            'customer_id' => $customer->id,
            'customer_name' => 'Hla Hla',
            'customer_phone' => '09444555666',
            'delivery_address' => 'Sanchaung, Yangon',
            'status' => 'pending',
            'subtotal' => 15000,
            'customer_grand_total' => 15000,
            'total_cost' => 8000,
            'net_profit' => 7000,
        ]);
        SalesOrderItem::create([
            'sales_order_id' => $orderA->id,
            'product_variant_id' => $variantA->id,
            'quantity' => 1,
            'unit_price' => 15000,
            'line_total' => 15000,
            'unit_cost' => 8000,
        ]);

        $orderB = SalesOrder::create([
            'shop_id' => $shopB->id,
            'customer_id' => $customer->id,
            'customer_name' => 'Hla Hla',
            'customer_phone' => '09444555666',
            'delivery_address' => 'Sanchaung, Yangon',
            'status' => 'delivered',
            'subtotal' => 22000,
            'customer_grand_total' => 22000,
            'total_cost' => 10000,
            'net_profit' => 12000,
        ]);
        SalesOrderItem::create([
            'sales_order_id' => $orderB->id,
            'product_variant_id' => $variantB->id,
            'quantity' => 1,
            'unit_price' => 22000,
            'line_total' => 22000,
            'unit_cost' => 10000,
        ]);

        $this->actingAs($customer, 'customer');

        // Orders route renders paginated Shop A orders only without exposing internal cost/profit
        $this->get('/alpha-shop/account/orders')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Storefront/Account/Orders')
                ->has('orders.data', 1)
                ->where('orders.data.0.id', $orderA->id)
                ->missing('orders.data.0.total_cost')
                ->missing('orders.data.0.net_profit')
                ->missing('orders.data.0.items.0.unit_cost')
            );

        // Status filter on orders route supports valid statuses (e.g. delivered/completed) and ignores removed shipped status
        $this->get('/alpha-shop/account/orders?status=delivered')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Storefront/Account/Orders')
                ->has('orders.data', 0)
            );

        $this->get('/alpha-shop/account/orders?status=completed')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Storefront/Account/Orders')
                ->has('orders.data', 0)
            );

        $this->get('/alpha-shop/account/orders?status=shipped')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Storefront/Account/Orders')
                ->has('orders.data', 1)
            );

        // Order detail page shows Shop A order cleanly and enforces cross-shop IDOR protection
        $this->get("/alpha-shop/account/orders/{$orderA->id}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Storefront/Account/OrderDetail')
                ->where('order.id', $orderA->id)
                ->missing('order.total_cost')
                ->missing('order.net_profit')
                ->missing('order.courier_service_fee')
                ->missing('order.items.0.unit_cost')
            );

        $this->get("/alpha-shop/account/orders/{$orderB->id}")
            ->assertNotFound();

        // Dedicated Addresses & Profile routes render independently without orders payload
        $this->seed(MyanmarGeoSeeder::class);

        $this->get('/alpha-shop/account/addresses')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Storefront/Account/Addresses')
                ->has('addresses')
                ->has('myanmarStates', 15)
                ->missing('orders')
            );

        $this->get('/alpha-shop/account/profile')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Storefront/Account/Profile')
                ->missing('orders')
                ->missing('addresses')
            );

        // Changing password requires valid current_password when customer already has a password
        $this->put('/alpha-shop/account/profile', [
            'name' => 'Hla Hla',
            'phone' => '09444555666',
            'email' => 'hlahla@example.com',
            'current_password' => 'wrongpass',
            'password' => 'newpass123',
            'password_confirmation' => 'newpass123',
        ])->assertSessionHasErrors('current_password');

        // Valid update links email and updates password
        $this->put('/alpha-shop/account/profile', [
            'name' => 'Hla Hla Win',
            'phone' => '09444555666',
            'email' => 'hlahla@example.com',
            'current_password' => 'oldpass123',
            'password' => 'newpass123',
            'password_confirmation' => 'newpass123',
        ])->assertSessionHasNoErrors();

        $customer->refresh();
        $this->assertSame('Hla Hla Win', $customer->name);
        $this->assertSame('hlahla@example.com', $customer->email);
        $this->assertTrue(Hash::check('newpass123', (string) $customer->password));
    }

    public function test_google_oauth_callback_creates_independent_per_shop_customers(): void
    {
        $shopA = Shop::create(['name' => 'Alpha Shop', 'slug' => 'alpha-shop']);
        $shopB = Shop::create(['name' => 'Beta Shop', 'slug' => 'beta-shop']);

        Config::set('services.google.client_id', 'test-client-id');
        Config::set('services.google.client_secret', 'test-client-secret');

        Http::fake([
            'https://oauth2.googleapis.com/token' => Http::response([
                'access_token' => 'fake-google-access-token',
            ], 200),
            'https://www.googleapis.com/oauth2/v3/userinfo' => Http::response([
                'sub' => 'google-uid-999',
                'email' => 'MinThu@Gmail.com',
                'name' => 'Min Thu',
                'picture' => 'https://example.com/avatar.jpg',
            ], 200),
        ]);

        $this->get('/alpha-shop/auth/google/redirect')->assertRedirect();
        $stateA = session('storefront_oauth_state');

        $this->get('/auth/google/callback?state='.$stateA.'&code=auth-code-123')
            ->assertRedirect('/alpha-shop/account/orders');
        $this->assertAuthenticated('customer');

        $customerA = Customer::where('shop_id', $shopA->id)->where('google_id', 'google-uid-999')->firstOrFail();
        $this->assertSame('minthu@gmail.com', $customerA->email);
        $this->assertSame('https://example.com/avatar.jpg', $customerA->avatar_url);

        // Same Google account signing into Beta Shop creates a separate Beta Shop customer row
        $this->get('/beta-shop/auth/google/redirect')->assertRedirect();
        $stateB = session('storefront_oauth_state');

        $this->get('/auth/google/callback?state='.$stateB.'&code=auth-code-456')
            ->assertRedirect('/beta-shop/account/orders');

        $customerB = Customer::where('shop_id', $shopB->id)->where('google_id', 'google-uid-999')->firstOrFail();
        $this->assertNotSame($customerA->id, $customerB->id);
        $this->assertSame(2, Customer::count());
    }

    public function test_google_oauth_empty_picture_stores_null_for_custom_avatar_fallback(): void
    {
        $shop = Shop::create(['name' => 'Alpha Shop', 'slug' => 'alpha-shop']);

        Config::set('services.google.client_id', 'test-client-id');
        Config::set('services.google.client_secret', 'test-client-secret');

        Http::fake([
            'https://oauth2.googleapis.com/token' => Http::response([
                'access_token' => 'fake-google-access-token',
            ], 200),
            'https://www.googleapis.com/oauth2/v3/userinfo' => Http::response([
                'sub' => 'google-uid-no-pic',
                'email' => 'nopic@gmail.com',
                'name' => 'No Photo User',
                'picture' => '   ',
            ], 200),
        ]);

        $this->get('/alpha-shop/auth/google/redirect');
        $state = session('storefront_oauth_state');

        $this->get('/auth/google/callback?state='.$state.'&code=auth-code-456')
            ->assertRedirect('/alpha-shop/account/orders');

        $customer = Customer::where('shop_id', $shop->id)->where('google_id', 'google-uid-no-pic')->firstOrFail();
        $this->assertNull($customer->avatar_url);
    }
}
