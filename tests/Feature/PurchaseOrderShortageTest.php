<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\CashTransaction;
use App\Models\Expense;
use App\Models\Product;
use App\Models\ProductBatch;
use App\Models\ProductVariant;
use App\Models\PurchaseOrder;
use App\Models\Shop;
use App\Models\User;
use App\Services\PurchaseOrderService;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use PhpOffice\PhpSpreadsheet\IOFactory;
use Tests\TestCase;

class PurchaseOrderShortageTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        if (! extension_loaded('pdo_sqlite')) {
            $this->markTestSkipped('The pdo_sqlite extension is not available in the current PHP environment.');
        }

        parent::setUp();
    }

    public function test_pending_local_order_can_be_cancelled_with_a_partial_refund(): void
    {
        [$order, $variant] = $this->localOrder(1000);

        $this->post(route('purchase-orders.cancel', $order), [
            'cancel_reason' => 'Local supplier is out of stock',
            'refund_amount' => '750.00',
        ])->assertRedirect()->assertSessionHasNoErrors();

        $this->assertSame('cancelled', $order->refresh()->status);
        $this->assertEquals(0, $variant->refresh()->pending_stock);
        $this->assertDatabaseHas('cash_transactions', [
            'shop_id' => $order->shop_id,
            'reference_type' => PurchaseOrder::class,
            'reference_id' => $order->id,
            'type' => 'refund',
            'amount' => 750,
        ]);
        $this->assertDatabaseHas('expenses', ['shop_id' => $order->shop_id, 'category' => 'PO Sunk Cost', 'amount' => 250]);
    }

    public function test_shortage_can_be_refunded_in_parts_with_another_shipment_in_between(): void
    {
        [$order, $variant] = $this->partiallyReceivedOrder();
        $item = $order->items()->firstOrFail();
        $url = route('purchase-orders.shortage', $order);
        $shipmentUrl = route('purchase-orders.arrive', $order);
        $submission = [
            'submission_id' => Str::uuid()->toString(),
            'items' => [['id' => $item->id, 'quantity' => 2]],
            'refund_amount' => '150.00',
        ];

        $this->post($url, $submission)->assertRedirect()->assertSessionHasNoErrors();
        $this->post($url, $submission)->assertRedirect()->assertSessionHasNoErrors();
        $this->assertEquals(2, $item->refresh()->cancelled_quantity);
        $this->assertEquals(2, $variant->refresh()->pending_stock);
        $this->assertEquals(6, $variant->stock_quantity);
        $this->assertEquals(800, $order->refresh()->grand_total);
        $this->assertEquals(150, $order->supplier_refunded_amount);
        $this->assertSame('partially_arrived', $order->status);

        $this->post($shipmentUrl, ['received_items' => [['id' => $item->id, 'received_quantity' => 3]]])
            ->assertSessionHasErrors('received_items');
        $this->post($shipmentUrl, [
            'cargo_fee' => 10,
            'received_items' => [['id' => $item->id, 'received_quantity' => 2, 'previous_received_quantity' => 6]],
        ])->assertRedirect()->assertSessionHasNoErrors();
        $this->assertEquals(8, ProductBatch::where('reference_id', $order->id)->sum('initial_quantity'));
        $this->assertEquals(0, $variant->refresh()->pending_stock);
        $this->assertSame('closed_with_shortage', $order->refresh()->status);
        $this->assertEquals(1010, $order->paid_amount);
        $this->assertEquals(810, $order->grand_total);

        $this->post($url, ['submission_id' => Str::uuid()->toString(), 'refund_amount' => '50.01'])
            ->assertSessionHasErrors('refund_amount');
        $this->post($url, ['submission_id' => Str::uuid()->toString(), 'refund_amount' => '50.00'])
            ->assertRedirect()->assertSessionHasNoErrors();
        $this->assertEquals(200, $order->refresh()->supplier_refunded_amount);
        $this->assertSame('paid', $order->payment_status);
        $this->assertDatabaseCount('purchase_order_shortage_adjustments', 2);
        $this->assertEquals(200, CashTransaction::where('type', 'refund')->sum('amount'));
        $this->assertEquals(-810, CashTransaction::sum('amount'));
    }

    public function test_shortage_rejects_preorder_deficits_and_refunds_are_capped_by_supplier_payment(): void
    {
        [$order, $variant] = $this->partiallyReceivedOrder(0, 30);
        $item = $order->items()->firstOrFail();
        $url = route('purchase-orders.shortage', $order);
        $data = [
            'submission_id' => Str::uuid()->toString(),
            'items' => [['id' => $item->id, 'quantity' => 2]],
        ];
        $variant->update(['stock_quantity' => -3]);
        $this->post($url, $data)->assertSessionHasErrors('items');
        $this->assertEquals(0, $item->refresh()->cancelled_quantity);
        $this->assertEquals(4, $variant->refresh()->pending_stock);

        $variant->update(['stock_quantity' => 0]);
        $this->post($url, $data + ['refund_amount' => 10])->assertSessionHasErrors('refund_amount');
        $this->assertEquals(0, $item->refresh()->cancelled_quantity);
        $this->assertDatabaseCount('purchase_order_shortage_adjustments', 0);
        $this->assertDatabaseMissing('cash_transactions', ['type' => 'refund']);
        $this->post($url, $data)->assertRedirect()->assertSessionHasNoErrors();
        $this->assertEquals(200, $order->refresh()->shortage_credit);
        $this->assertEquals(2, $variant->refresh()->pending_stock);
    }

    public function test_shortage_endpoint_enforces_role_shop_and_purchase_order_line_ownership(): void
    {
        [$order] = $this->partiallyReceivedOrder();
        $admin = auth()->user();
        $url = route('purchase-orders.shortage', $order);
        $data = [
            'submission_id' => Str::uuid()->toString(),
            'items' => [['id' => $order->items()->value('id'), 'quantity' => 1]],
        ];

        $staff = User::factory()->create(['shop_id' => $order->shop_id, 'role' => 'staff']);
        $this->actingAs($staff)->post($url, $data)->assertForbidden();

        [$otherOrder] = $this->partiallyReceivedOrder();
        $this->post($url, $data)->assertNotFound();
        $this->actingAs($admin)->post($url, [
            'submission_id' => Str::uuid()->toString(),
            'items' => [['id' => $otherOrder->items()->value('id'), 'quantity' => 1]],
        ])->assertSessionHasErrors('items.0.quantity');
        $this->assertDatabaseCount('purchase_order_shortage_adjustments', 0);
    }

    public function test_po_detail_exposes_shortage_actions_to_admins_on_the_migrated_role_schema(): void
    {
        [$order] = $this->partiallyReceivedOrder();
        $admin = auth()->user();
        $staff = User::factory()->create(['shop_id' => $order->shop_id, 'role' => 'staff']);

        Schema::create('roles', function (Blueprint $table): void {
            $table->id();
            $table->string('name');
            $table->string('guard_name');
        });
        Schema::create('model_has_roles', function (Blueprint $table): void {
            $table->unsignedBigInteger('role_id');
            $table->string('model_type');
            $table->unsignedBigInteger('model_id');
        });
        Schema::table('users', fn (Blueprint $table) => $table->dropColumn('role'));

        $webAdmin = DB::table('roles')->insertGetId(['name' => 'admin', 'guard_name' => 'web']);
        $customerAdmin = DB::table('roles')->insertGetId(['name' => 'admin', 'guard_name' => 'customer']);
        DB::table('model_has_roles')->insert([
            ['role_id' => $webAdmin, 'model_type' => $admin->getMorphClass(), 'model_id' => $admin->id],
            ['role_id' => $customerAdmin, 'model_type' => $staff->getMorphClass(), 'model_id' => $staff->id],
        ]);

        $this->withoutVite();
        $url = route('purchase-orders.show', $order);
        $headers = ['X-Inertia' => 'true'];
        $this->actingAs($staff->refresh())->get($url, $headers)
            ->assertOk()->assertJsonPath('props.shortageSubmissionId', null);
        $this->actingAs($admin->refresh())->get($url, $headers)
            ->assertOk()->assertJsonPath('props.canManageSupplierPayments', true)
            ->assertJsonPath('props.shortageSubmissionId', fn (mixed $id): bool => Str::isUuid($id));
    }

    public function test_legacy_partial_receipt_can_refund_later_and_cash_backfill_preserves_the_refund(): void
    {
        [$order] = $this->partiallyReceivedOrder(120, 30);
        $order->update(['supplier_paid_amount' => null]);
        $url = route('purchase-orders.shortage', $order);
        $this->post($url, [
            'submission_id' => Str::uuid()->toString(),
            'items' => [['id' => $order->items()->value('id'), 'quantity' => 4]],
        ])->assertRedirect()->assertSessionHasNoErrors();
        $this->post($url, ['submission_id' => Str::uuid()->toString(), 'refund_amount' => 121])
            ->assertSessionHasErrors('refund_amount');
        $this->post($url, ['submission_id' => Str::uuid()->toString(), 'refund_amount' => 120])
            ->assertRedirect()->assertSessionHasNoErrors();

        $refund = CashTransaction::where('type', 'refund')->firstOrFail();
        $this->artisan('app:setup-cash-flow')->assertSuccessful();
        $this->assertDatabaseHas('cash_transactions', [
            'id' => $refund->id,
            'reference_id' => $order->id,
            'amount' => 120,
        ]);
        $this->assertEquals(-30, CashTransaction::sum('amount'));
        $this->assertSame('closed_with_shortage', $order->refresh()->status);
        $this->assertSame('partial', $order->payment_status);
    }

    public function test_receiving_records_only_entered_payments_and_rejects_a_replayed_shipment(): void
    {
        [$order] = $this->partiallyReceivedOrder(0);
        $itemId = $order->items()->value('id');
        $url = route('purchase-orders.arrive', $order);
        $receipt = [
            'supplier_payment' => 400,
            'cargo_fee' => 40,
            'received_items' => [['id' => $itemId, 'received_quantity' => 1, 'previous_received_quantity' => 6]],
        ];

        $this->post($url, $receipt)->assertRedirect()->assertSessionHasNoErrors();
        $this->post($url, $receipt)->assertSessionHasErrors('received_items');
        $this->post($url, [
            'received_items' => [['id' => $itemId, 'received_quantity' => 3, 'previous_received_quantity' => 7]],
        ])->assertRedirect()->assertSessionHasNoErrors();

        $this->assertSame('arrived', $order->refresh()->status);
        $this->assertSame('partial', $order->payment_status);
        $this->assertEquals(440, $order->paid_amount);
        $this->assertEquals(400, $order->supplier_paid_amount);
        $this->assertEquals(-440, CashTransaction::sum('amount'));
    }

    public function test_cash_flow_and_excel_report_the_supplier_refund(): void
    {
        [$order] = $this->partiallyReceivedOrder();
        $this->post(route('purchase-orders.shortage', $order), [
            'submission_id' => Str::uuid()->toString(),
            'items' => [['id' => $order->items()->value('id'), 'quantity' => 4]],
            'refund_amount' => 400,
        ])->assertRedirect()->assertSessionHasNoErrors();

        $this->withoutVite();
        $this->get(route('finance.cash-flow.index', ['type' => 'refund']), ['X-Inertia' => 'true'])
            ->assertOk()
            ->assertJsonPath('props.transactions.data.0.purchase_order_url', route('purchase-orders.show', $order))
            ->assertJsonPath('props.transactions.data.0.amount', '400.00');

        $download = $this->get(route('purchase-orders.export', ['status' => 'closed_with_shortage']));
        $download->assertDownload();
        $workbook = IOFactory::load($download->baseResponse->getFile()->getPathname());
        $sheet = $workbook->getActiveSheet();

        $this->assertEquals([4, 1000, 400, 400, 600], $sheet->rangeToArray('R2:V2', formatData: false)[0]);
        $this->assertEquals([4, 1000, 400, 400, 600], $sheet->rangeToArray('R3:V3', formatData: false)[0]);
    }

    public function test_marking_all_remaining_items_undelivered_with_zero_refund_completes_po_with_shortage(): void
    {
        [$order, $variant] = $this->partiallyReceivedOrder();
        $item = $order->items()->firstOrFail();

        $this->post(route('purchase-orders.shortage', $order), [
            'submission_id' => Str::uuid()->toString(),
            'items' => [['id' => $item->id, 'quantity' => 4]],
            'refund_amount' => 0,
            'reason' => 'Supplier could not refund remaining items',
        ])->assertRedirect()->assertSessionHasNoErrors();

        $order->refresh();
        $this->assertSame('closed_with_shortage', $order->status);
        $this->assertEquals(400, $order->shortage_credit);
        $this->assertEquals(0, $order->supplier_refunded_amount);
        $this->assertEquals(600, $order->grand_total);
        $this->assertEquals(0, $variant->refresh()->pending_stock);
        $this->assertDatabaseMissing('cash_transactions', ['type' => 'refund']);

        $this->withoutVite();
        $headers = ['X-Inertia' => 'true'];
        $this->get(route('purchase-orders.show', $order), $headers)
            ->assertOk()
            ->assertJsonPath('props.supplierPaidAmount', 1000)
            ->assertJsonPath('props.supplierRefundLimit', 400);

        $this->get(route('purchase-orders.index'), $headers)
            ->assertOk()
            ->assertJsonPath('props.orders.data.0.cancelled_units', 4)
            ->assertJsonPath('props.orders.data.0.shortage_credit', 400);
    }

    public function test_closing_refund_during_shortage_resolution_logs_po_sunk_cost_expense_without_extra_cash_outflow(): void
    {
        [$order] = $this->partiallyReceivedOrder();
        $item = $order->items()->firstOrFail();

        $this->post(route('purchase-orders.shortage', $order), [
            'submission_id' => Str::uuid()->toString(),
            'items' => [['id' => $item->id, 'quantity' => 4]],
            'refund_amount' => 150,
            'close_refund' => true,
            'reason' => 'Supplier closed after partial refund',
        ])->assertRedirect()->assertSessionHasNoErrors();

        $order->refresh();
        $this->assertSame('closed_with_shortage', $order->status);
        $this->assertEquals(400, $order->shortage_credit);
        $this->assertEquals(150, $order->supplier_refunded_amount);
        $this->assertNotNull($order->shortage_refund_closed_at);
        $this->assertNotNull($order->shortage_loss_expense_id);
        $this->assertEquals(0, $order->supplierRefundLimit());

        $expense = Expense::findOrFail($order->shortage_loss_expense_id);
        $this->assertSame($order->shop_id, $expense->shop_id);
        $this->assertSame('PO Sunk Cost', $expense->category);
        $this->assertEquals(250, $expense->amount);

        // Only the 1000 PO payment outflow and 150 refund inflow exist; no extra CashTransaction for the sunk cost expense.
        $this->assertSame(1, CashTransaction::where('type', 'refund')->count());
        $this->assertDatabaseMissing('cash_transactions', [
            'reference_type' => Expense::class,
            'reference_id' => $expense->id,
        ]);

        // Further refund attempts fail while refund recovery is closed.
        $this->post(route('purchase-orders.shortage', $order), [
            'submission_id' => Str::uuid()->toString(),
            'items' => [],
            'refund_amount' => 50,
        ])->assertSessionHasErrors('refund_amount');
    }

    public function test_standalone_close_and_reopen_shortage_refund_manages_sunk_cost_expense_and_authorization(): void
    {
        [$order] = $this->partiallyReceivedOrder();
        $item = $order->items()->firstOrFail();

        $this->post(route('purchase-orders.shortage', $order), [
            'submission_id' => Str::uuid()->toString(),
            'items' => [['id' => $item->id, 'quantity' => 4]],
            'refund_amount' => 0,
        ])->assertRedirect()->assertSessionHasNoErrors();

        $staff = User::factory()->create(['shop_id' => $order->shop_id, 'role' => 'staff']);
        $this->actingAs($staff)
            ->post(route('purchase-orders.shortage.close', $order), ['reason' => 'Unauthorized close'])
            ->assertForbidden();

        $owner = User::factory()->create(['shop_id' => $order->shop_id, 'role' => 'owner']);
        $this->actingAs($owner)
            ->post(route('purchase-orders.shortage.close', $order), ['reason' => 'Write off shortage'])
            ->assertRedirect()
            ->assertSessionHasNoErrors();

        $order->refresh();
        $expenseId = $order->shortage_loss_expense_id;
        $this->assertNotNull($order->shortage_refund_closed_at);
        $this->assertNotNull($expenseId);
        $this->assertDatabaseHas('expenses', [
            'id' => $expenseId,
            'shop_id' => $order->shop_id,
            'category' => 'PO Sunk Cost',
            'amount' => 400,
        ]);
        $this->assertEquals(0, $order->supplierRefundLimit());

        $this->actingAs($staff)
            ->post(route('purchase-orders.shortage.reopen', $order))
            ->assertForbidden();

        $this->actingAs($owner)
            ->post(route('purchase-orders.shortage.reopen', $order))
            ->assertRedirect()
            ->assertSessionHasNoErrors();

        $order->refresh();
        $this->assertNull($order->shortage_refund_closed_at);
        $this->assertNull($order->shortage_loss_expense_id);
        $this->assertDatabaseMissing('expenses', ['id' => $expenseId]);
        $this->assertEquals(400, $order->supplierRefundLimit());

        // Late refund is accepted after reopening.
        $this->post(route('purchase-orders.shortage', $order), [
            'submission_id' => Str::uuid()->toString(),
            'items' => [],
            'refund_amount' => 400,
            'reason' => 'Late refund received',
        ])->assertRedirect()->assertSessionHasNoErrors();

        $order->refresh();
        $this->assertEquals(400, $order->supplier_refunded_amount);
        $this->assertEquals(0, $order->supplierRefundLimit());
    }

    /** @return array{PurchaseOrder, ProductVariant} */
    private function partiallyReceivedOrder(int $paid = 1000, int $cargo = 0): array
    {
        [$order, $variant] = $this->localOrder($paid);

        $this->post(route('purchase-orders.arrive', $order), [
            'cargo_fee' => $cargo,
            'received_items' => [['id' => $order->items()->value('id'), 'received_quantity' => 6]],
        ])->assertRedirect()->assertSessionHasNoErrors();

        return [$order->refresh(), $variant->refresh()];
    }

    /** @return array{PurchaseOrder, ProductVariant} */
    private function localOrder(int $paid): array
    {
        $shop = Shop::create(['name' => 'Shop '.Str::uuid()]);
        $this->actingAs(User::factory()->create(['shop_id' => $shop->id, 'role' => 'owner']));
        $product = Product::create(['shop_id' => $shop->id, 'name' => 'Tea', 'type' => 'local']);
        $variant = $product->variants()->create(['sku' => 'TEA-'.Str::uuid()]);
        $order = app(PurchaseOrderService::class)->createOrder([
            'batch_name' => 'PO-1',
            'supplier_id' => null,
            'order_type' => 'local',
            'exchange_rate' => 1,
            'paid_amount' => $paid,
            'items' => [['product_variant_id' => $variant->id, 'quantity' => 10, 'unit_cost' => 100]],
        ]);

        return [$order->refresh(), $variant->refresh()];
    }
}
