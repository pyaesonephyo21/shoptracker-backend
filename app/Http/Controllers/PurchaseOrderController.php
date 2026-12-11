<?php

namespace App\Http\Controllers;

use App\Actions\ResolvePurchaseOrderShortage;
use App\Exports\PurchaseOrderExport;
use App\Http\Requests\MarkPurchaseOrderArrivedRequest;
use App\Http\Requests\ResolvePurchaseOrderShortageRequest;
use App\Http\Requests\StorePurchaseOrderRequest;
use App\Http\Requests\UpdatePurchaseOrderRequest;
use App\Models\Product;
use App\Models\ProductBatch;
use App\Models\PurchaseOrder;
use App\Models\PurchaseOrderItem;
use App\Models\Supplier;
use App\Services\PurchaseOrderService;
use Exception;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Maatwebsite\Excel\Facades\Excel;

class PurchaseOrderController extends Controller
{
    public function index(Request $request)
    {
        $query = PurchaseOrder::with(['supplier'])
            ->withSum('items as cancelled_units', 'cancelled_quantity')
            ->filter($request->only(['search', 'status', 'payment_status', 'start_date', 'end_date']));

        $orders = $query->latest()->paginate(15)->withQueryString();

        return Inertia::render('Inventory/PurchaseOrderList', [
            'orders' => $orders,
            'filters' => [
                'search' => $request->search ?? '',
                'status' => $request->status ?? '',
                'payment_status' => $request->payment_status ?? '',
                'start_date' => $request->start_date ?? '',
                'end_date' => $request->end_date ?? '',
            ],
        ]);
    }

    public function export(Request $request)
    {
        $query = PurchaseOrder::with(['supplier', 'items.productVariant.product'])
            ->filter($request->only(['search', 'status', 'payment_status', 'start_date', 'end_date']));

        // Pass the query builder directly for FromQuery chunking
        $query->latest();
        $date = now()->format('Y_m_d');

        return Excel::download(new PurchaseOrderExport($query), "purchase_orders_{$date}.xlsx");
    }

    public function create()
    {
        $products = Product::with('variants')->where('is_active', true)->get();
        $products = $this->attachLatestPricesToProducts($products);
        $suppliers = Supplier::all();

        return Inertia::render('Inventory/AddPurchaseOrder', [
            'products' => $products,
            'suppliers' => $suppliers,
            'currencyLabel' => 'CNY',
            'isForeignOrder' => true,
        ]);
    }

    public function store(StorePurchaseOrderRequest $request, PurchaseOrderService $service): RedirectResponse
    {
        $service->createOrder($request->preparedData());

        return redirect('/inventory/purchase-orders')->with('success', 'Purchase order created successfully.');
    }

    public function show(PurchaseOrder $purchaseOrder)
    {
        $order = $purchaseOrder->load(['items.productVariant.product', 'supplier', 'activities']);

        $batches = collect();
        if (in_array($order->status, ['partially_arrived', 'arrived', 'closed_with_shortage'], true)) {
            $batches = ProductBatch::where('reference_type', PurchaseOrder::class)
                ->where('reference_id', $order->id)
                ->latest('id')
                ->get()
                ->unique('product_variant_id')
                ->keyBy('product_variant_id');
        }

        foreach ($order->items as $item) {
            if ($batches->has($item->product_variant_id)) {
                $batch = $batches->get($item->product_variant_id);
                $item->batch_retail_price = $batch->retail_price;
                $item->batch_unit_cost = $batch->unit_cost;
            }

            // Fetch pricing history
            $historicalBatches = ProductBatch::where('product_variant_id', $item->product_variant_id)
                ->whereNotNull('retail_price')
                ->latest('created_at')
                ->take(3)
                ->get();

            $item->latest_retail_price = $historicalBatches->first()?->retail_price;
            $item->previous_retail_prices = $historicalBatches->slice(1, 2)->pluck('retail_price')->toArray();

            // Fetch pending retail price from other pending POs
            $pendingItem = PurchaseOrderItem::where('product_variant_id', $item->product_variant_id)
                ->outstanding()
                ->whereHas('purchaseOrder', function ($q) {
                    $q->whereIn('status', ['pending', 'partially_arrived']);
                })
                ->whereNotNull('retail_price')
                ->where('purchase_order_id', '!=', $order->id)
                ->latest('created_at')
                ->first();

            $item->pending_retail_price = $pendingItem ? $pendingItem->retail_price : null;
        }

        $canManageSupplierPayments = Gate::allows('resolveShortage', $order);

        return Inertia::render('Inventory/PurchaseOrderDetail', [
            'order' => $order,
            'canManageSupplierPayments' => $canManageSupplierPayments,
            'shortageSubmissionId' => $canManageSupplierPayments ? Str::uuid()->toString() : null,
            'supplierRefundLimit' => $order->supplierRefundLimit(),
            'supplierPaidAmount' => $order->supplierPaymentAmount(),
        ]);
    }

    public function edit(PurchaseOrder $purchaseOrder)
    {
        $order = $purchaseOrder->load('items.productVariant.product');

        if ($order->status !== 'pending') {
            return redirect("/inventory/purchase-orders/{$order->id}")->with('error', 'Only pending purchase orders can be edited.');
        }

        $products = Product::with('variants')->get();
        $products = $this->attachLatestPricesToProducts($products);
        $suppliers = Supplier::all();

        return Inertia::render('Inventory/EditPurchaseOrder', [
            'order' => $order,
            'products' => $products,
            'suppliers' => $suppliers,
            'currencyLabel' => 'CNY',
            'isForeignOrder' => true,
        ]);
    }

    public function update(UpdatePurchaseOrderRequest $request, PurchaseOrder $purchaseOrder, PurchaseOrderService $service): RedirectResponse
    {
        try {
            $service->updateOrder($purchaseOrder->id, $request->preparedData());

            return redirect("/inventory/purchase-orders/{$purchaseOrder->id}")->with('success', 'Purchase order updated successfully.');
        } catch (Exception $e) {
            return back()->withErrors(['error' => $e->getMessage()]);
        }
    }

    public function markAsArrived(MarkPurchaseOrderArrivedRequest $request, PurchaseOrder $purchaseOrder, PurchaseOrderService $service): RedirectResponse
    {
        $service->markAsArrived($purchaseOrder, $request->validated());

        return back()->with('success', 'Shipment arrival processed successfully.');
    }

    public function resolveShortage(ResolvePurchaseOrderShortageRequest $request, PurchaseOrder $purchaseOrder, ResolvePurchaseOrderShortage $action): RedirectResponse
    {
        $action->execute($purchaseOrder, $request->validated());

        return back()->with('success', 'Supplier shortage or refund recorded.');
    }

    public function closeShortageRefund(Request $request, PurchaseOrder $purchaseOrder, ResolvePurchaseOrderShortage $action): RedirectResponse
    {
        Gate::authorize('resolveShortage', $purchaseOrder);
        $validated = $request->validate([
            'reason' => ['nullable', 'string', 'max:255'],
        ]);

        $action->closeRefund($purchaseOrder, $validated['reason'] ?? null);

        return back()->with('success', 'Remaining shortage refund closed.');
    }

    public function reopenShortageRefund(PurchaseOrder $purchaseOrder, ResolvePurchaseOrderShortage $action): RedirectResponse
    {
        Gate::authorize('resolveShortage', $purchaseOrder);
        $action->reopenRefund($purchaseOrder);

        return back()->with('success', 'Shortage refund reopened.');
    }

    public function cancel(Request $request, PurchaseOrder $purchaseOrder, PurchaseOrderService $service): RedirectResponse
    {
        $validated = $request->validate([
            'cancel_reason' => 'nullable|string',
            'refund_amount' => 'nullable|numeric|min:0',
        ]);

        try {
            $service->cancelOrder($purchaseOrder, $validated['cancel_reason'] ?? 'Manual Cancellation', $validated['refund_amount'] ?? null);

            return back()->with('success', 'Purchase order cancelled successfully.');
        } catch (Exception $e) {
            return back()->withErrors(['error' => $e->getMessage()]);
        }
    }

    private function attachLatestPricesToProducts($products)
    {
        $variantIds = $products->flatMap->variants->pluck('id');

        $latestPoItems = PurchaseOrderItem::whereIn('product_variant_id', $variantIds)
            ->orderBy('id', 'desc')
            ->get()
            ->unique('product_variant_id')
            ->keyBy('product_variant_id');

        $products->each(function ($product) use ($latestPoItems) {
            $latestItem = null;
            foreach ($product->variants as $variant) {
                if ($latestPoItems->has($variant->id)) {
                    $item = $latestPoItems->get($variant->id);
                    if (! $latestItem || $item->id > $latestItem->id) {
                        $latestItem = $item;
                    }
                }
            }

            if ($latestItem) {
                $product->base_cost = (float) $latestItem->original_cost;
                $product->retail_price = (float) $latestItem->retail_price;
            } else {
                // Fallback to original product values if no batches exist
                $product->base_cost = (float) $product->getOriginal('base_cost');
                $product->retail_price = (float) ($product->variants->first()?->retail_price ?: $product->getOriginal('retail_price'));
            }
        });

        return $products;
    }
}
