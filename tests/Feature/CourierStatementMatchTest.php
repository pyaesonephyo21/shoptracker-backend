<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\SalesOrder;
use App\Models\Shop;
use App\Models\User;
use App\Services\CourierStatementMatcherService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class CourierStatementMatchTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        if (! extension_loaded('pdo_sqlite')) {
            $this->markTestSkipped('The pdo_sqlite extension is not available in the current PHP environment.');
        }

        parent::setUp();
    }

    public function test_match_rows_prioritizes_name_then_subtotal_skips_completed_and_deduplicates_tracking(): void
    {
        $shop = Shop::create(['name' => 'Shop A']);
        $otherShop = Shop::create(['name' => 'Shop B']);

        $orderWai = $this->createOrder($shop->id, [
            'customer_name' => 'Wai Yan Ko Ko',
            'subtotal' => 25500,
            'customer_grand_total' => 28500,
            'status' => 'pending',
        ]);
        $orderThazin = $this->createOrder($shop->id, [
            'customer_name' => 'သဇင်ဖူးလှိုင်',
            'subtotal' => 22500,
            'customer_grand_total' => 25000,
            'status' => 'delivery_added',
        ]);
        // Completed order must never be offered
        $this->createOrder($shop->id, [
            'customer_name' => 'Completed Customer',
            'subtotal' => 15000,
            'status' => 'completed',
        ]);
        // Other shop order must never be included in candidateOrders query
        $this->createOrder($otherShop->id, [
            'customer_name' => 'Ghost Customer',
            'subtotal' => 10000,
            'status' => 'pending',
        ]);

        // Duplicate identical orders -> ambiguous
        $dup1 = $this->createOrder($shop->id, [
            'customer_name' => 'Repeat Buyer',
            'subtotal' => 12000,
            'status' => 'pending',
        ]);
        $dup2 = $this->createOrder($shop->id, [
            'customer_name' => 'Repeat Buyer',
            'subtotal' => 12000,
            'status' => 'delivery_added',
        ]);

        $candidates = SalesOrder::withoutGlobalScopes()
            ->where('shop_id', $shop->id)
            ->codEligible()
            ->whereIn('status', ['pending', 'delivery_added', 'delivered'])
            ->get();

        $matcher = app(CourierStatementMatcherService::class);
        $result = $matcher->matchRows([
            [
                'source_file' => 'statement1.pdf',
                'tracking_number' => 'WE796822076914',
                'receiver_name' => 'Wai Yan Ko Ko',
                'receiver_city' => 'Mandalay',
                'collection_amount' => 25500,
                'picked_up_date' => '10-12-26',
            ],
            [
                // Duplicate tracking number from overlapping PDF
                'source_file' => 'statement2.pdf',
                'tracking_number' => 'WE796822076914',
                'receiver_name' => 'Wai Yan Ko Ko',
                'receiver_city' => 'Mandalay',
                'collection_amount' => 25500,
                'picked_up_date' => '10-12-26',
            ],
            [
                'source_file' => 'statement1.pdf',
                'tracking_number' => 'WE796995044636',
                'receiver_name' => 'မသဇင်ဖူးလှိုင်',
                'receiver_city' => 'Yangon',
                'collection_amount' => 22500,
                'picked_up_date' => '12-12-26',
            ],
            [
                'source_file' => 'statement2.pdf',
                'tracking_number' => 'WE999',
                'receiver_name' => 'Repeat Buyer',
                'receiver_city' => 'Yangon',
                'collection_amount' => 12000,
                'picked_up_date' => '13-12-26',
            ],
            [
                'source_file' => 'statement2.pdf',
                'tracking_number' => 'WE888',
                'receiver_name' => 'Completed Customer',
                'receiver_city' => 'Yangon',
                'collection_amount' => 15000,
                'picked_up_date' => '13-12-26',
            ],
        ], $candidates);

        $this->assertSame(4, $result['summary']['total_rows']);
        $this->assertSame(2, $result['summary']['matched_count']);
        $this->assertSame(1, $result['summary']['ambiguous_count']);
        $this->assertSame(1, $result['summary']['unmatched_count']);
        $this->assertEquals(75000, $result['summary']['statement_total']);
        $this->assertEquals(48000, $result['summary']['matched_total']);

        $this->assertSame($orderWai->id, $result['rows'][0]['matched_order']['id']);
        $this->assertSame($orderThazin->id, $result['rows'][1]['matched_order']['id']);
        $this->assertSame('ambiguous', $result['rows'][2]['match_status']);
        $this->assertEqualsCanonicalizing(
            [$dup1->id, $dup2->id],
            array_column($result['rows'][2]['candidates'], 'id')
        );
        $this->assertSame('unmatched', $result['rows'][3]['match_status']);
    }

    public function test_match_statement_endpoint_accepts_multiple_pdfs_and_scopes_to_shop(): void
    {
        Config::set('services.gemini.api_key', 'test-gemini-key');
        Config::set('services.gemini.models', ['gemini-3-flash-preview']);

        $shop = Shop::create(['name' => 'Shop A']);
        $otherShop = Shop::create(['name' => 'Shop B']);
        $user = User::factory()->create(['shop_id' => $shop->id, 'role' => 'owner']);

        $order1 = $this->createOrder($shop->id, [
            'customer_name' => 'Wai Yan Ko Ko',
            'subtotal' => 25500,
            'status' => 'pending',
        ]);
        $this->createOrder($otherShop->id, [
            'customer_name' => 'မသဇင်ဖူးလှိုင်',
            'subtotal' => 22500,
            'status' => 'pending',
        ]);

        Http::fakeSequence('https://generativelanguage.googleapis.com/*')
            ->push([
                'candidates' => [['content' => ['parts' => [['text' => json_encode([
                    'rows' => [[
                        'tracking_number' => 'WE1',
                        'receiver_name' => 'Wai Yan Ko Ko',
                        'receiver_city' => 'Mandalay',
                        'collection_amount' => 25500,
                        'picked_up_date' => '10-12-26',
                    ]],
                ])]]]]],
            ], 200)
            ->push([
                'candidates' => [['content' => ['parts' => [['text' => json_encode([
                    'rows' => [[
                        'tracking_number' => 'WE2',
                        'receiver_name' => 'မသဇင်ဖူးလှိုင်',
                        'receiver_city' => 'Yangon',
                        'collection_amount' => 22500,
                        'picked_up_date' => '12-12-26',
                    ]],
                ])]]]]],
            ], 200);

        $pdf1 = UploadedFile::fake()->createWithContent('stmt1.pdf', "%PDF-1.4\nfake1");
        $pdf2 = UploadedFile::fake()->createWithContent('stmt2.pdf', "%PDF-1.4\nfake2");

        $this->actingAs($user)
            ->postJson(route('sales.match-statement'), ['files' => [$pdf1, $pdf2]])
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('summary.total_rows', 2)
            ->assertJsonPath('summary.matched_count', 1)
            ->assertJsonPath('summary.unmatched_count', 1)
            ->assertJsonPath('rows.0.matched_order.id', $order1->id)
            ->assertJsonPath('rows.1.matched_order', null);

        // Non-PDF rejected
        $txt = UploadedFile::fake()->create('notes.txt', 10, 'text/plain');
        $this->actingAs($user)
            ->postJson(route('sales.match-statement'), ['files' => [$txt]])
            ->assertUnprocessable();
    }

    public function test_courier_settlement_rejects_cross_shop_order_ids(): void
    {
        $shopA = Shop::create(['name' => 'Shop A']);
        $shopB = Shop::create(['name' => 'Shop B']);
        $userA = User::factory()->create(['shop_id' => $shopA->id, 'role' => 'owner']);

        $otherOrder = $this->createOrder($shopB->id, [
            'status' => 'delivered',
            'subtotal' => 10000,
        ]);

        $this->actingAs($userA)
            ->postJson(route('sales.settlements.process'), [
                'order_ids' => [$otherOrder->id],
                'payment_method' => 'cash',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['order_ids.0']);
    }

    public function test_unique_exact_name_auto_matches_handling_fee_and_flags_unexpected_diff(): void
    {
        $shop = Shop::create(['name' => 'Shop A']);
        $handlingFeeOrder = $this->createOrder($shop->id, [
            'customer_name' => 'k3y_hvcx',
            'subtotal' => 22000,
            'customer_grand_total' => 24000,
            'status' => 'pending',
        ]);
        $unexpectedDiffOrder = $this->createOrder($shop->id, [
            'customer_name' => 'Ko Zin',
            'subtotal' => 22000,
            'customer_grand_total' => 24000,
            'status' => 'pending',
        ]);

        // Repeat buyer with both exact subtotal and subtotal+500 -> exact subtotal wins
        $exactOrder = $this->createOrder($shop->id, [
            'customer_name' => 'Aye Aye',
            'subtotal' => 22500,
            'customer_grand_total' => 22500,
            'status' => 'pending',
        ]);
        $this->createOrder($shop->id, [
            'customer_name' => 'Aye Aye',
            'subtotal' => 22000,
            'customer_grand_total' => 22000,
            'status' => 'pending',
        ]);

        $candidates = SalesOrder::withoutGlobalScopes()
            ->where('shop_id', $shop->id)
            ->codEligible()
            ->get();

        $result = app(CourierStatementMatcherService::class)->matchRows([
            [
                'source_file' => 'stmt.pdf',
                'tracking_number' => 'WE796660604237',
                'receiver_name' => 'k3y_hvcx',
                'receiver_city' => 'Yangon',
                'collection_amount' => 22500,
                'picked_up_date' => '14-12-26',
            ],
            [
                'source_file' => 'stmt.pdf',
                'tracking_number' => 'WE796660604238',
                'receiver_name' => 'Ko Zin',
                'receiver_city' => 'Yangon',
                'collection_amount' => 23500,
                'picked_up_date' => '14-12-26',
            ],
            [
                'source_file' => 'stmt.pdf',
                'tracking_number' => 'WE796660604239',
                'receiver_name' => 'Aye Aye',
                'receiver_city' => 'Yangon',
                'collection_amount' => 22500,
                'picked_up_date' => '14-12-26',
            ],
        ], $candidates);

        // +500 handling fee counts as expected match
        $this->assertSame('matched', $result['rows'][0]['match_status']);
        $this->assertTrue($result['rows'][0]['amount_matches']);
        $this->assertTrue($result['rows'][0]['handling_fee_applied']);
        $this->assertSame($handlingFeeOrder->id, $result['rows'][0]['matched_order']['id']);

        // Unexpected +1500 difference stays amber (amount_matches = false)
        $this->assertSame('matched', $result['rows'][1]['match_status']);
        $this->assertFalse($result['rows'][1]['amount_matches']);
        $this->assertFalse($result['rows'][1]['handling_fee_applied']);
        $this->assertSame($unexpectedDiffOrder->id, $result['rows'][1]['matched_order']['id']);

        // Exact subtotal tie-breaker beats subtotal+500 when both exist
        $this->assertSame('matched', $result['rows'][2]['match_status']);
        $this->assertTrue($result['rows'][2]['amount_matches']);
        $this->assertFalse($result['rows'][2]['handling_fee_applied']);
        $this->assertSame($exactOrder->id, $result['rows'][2]['matched_order']['id']);
    }

    /** @param array<string, mixed> $overrides */
    private function createOrder(int $shopId, array $overrides = []): SalesOrder
    {
        return SalesOrder::withoutGlobalScopes()->create(array_merge([
            'shop_id' => $shopId,
            'customer_name' => 'Customer',
            'status' => 'pending',
            'subtotal' => 10000,
            'delivery_fee' => 0,
            'courier_service_fee' => 0,
            'is_deli_prepaid' => false,
            'money_collected_by' => 'courier',
            'customer_grand_total' => 10000,
            'paid_amount' => 0,
            'payment_status' => 'unpaid',
            'net_revenue' => 10000,
            'settlement_status' => 'unpaid',
        ], $overrides));
    }
}

