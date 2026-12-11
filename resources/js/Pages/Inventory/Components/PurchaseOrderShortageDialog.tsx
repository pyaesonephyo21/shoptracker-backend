import { useState } from 'react';
import type { FormEvent } from 'react';
import { useForm } from '@inertiajs/react';
import { AlertTriangle, Banknote, CheckCircle2, EyeOff, PackageX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { FormattedNumberInput } from '@/components/ui/formatted-number-input';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { outstandingPurchaseQuantity } from '@/lib/purchaseOrders';
import type { PurchaseOrder } from '@/types/inventory';

interface Props {
    order: PurchaseOrder;
    submissionId: string;
    refundLimit: number;
    supplierPaidAmount: number;
}

interface ShortageForm {
    quantities: Record<number, string>;
    refund_amount: string;
    close_refund: boolean;
    reason: string;
}

type DialogMode = 'cancel' | 'refund' | 'close';

const formatMMK = (value: number): string =>
    Math.round(value * 100) / 100 === Math.trunc(value)
        ? Math.trunc(value).toLocaleString()
        : value.toLocaleString(undefined, { maximumFractionDigits: 2 });

export default function PurchaseOrderShortageDialog({ order, submissionId, refundLimit, supplierPaidAmount }: Props) {
    const [mode, setMode] = useState<DialogMode | null>(null);
    const { data, setData, transform, post, reset, clearErrors, errors, processing } = useForm<ShortageForm>({
        quantities: {},
        refund_amount: '',
        close_refund: false,
        reason: '',
    });

    const items = (order.items ?? []).filter(item => outstandingPurchaseQuantity(item) > 0);
    const isCancelling = mode === 'cancel';
    const isClosingRefund = mode === 'close';
    const isClosedWithShortage = order.status === 'closed_with_shortage';
    const selected = isCancelling ? items.filter(item => Number(data.quantities[item.id]) > 0) : [];

    // Mirrors backend ResolvePurchaseOrderShortage::recordShortage() proration math
    const goodsAfterDiscount = Math.max(0, order.total_goods_cost - (order.total_discount ?? 0));
    const unitCreditFactor = order.total_goods_cost > 0
        ? (goodsAfterDiscount / order.total_goods_cost) * order.exchange_rate
        : 0;

    const totalSelectedUnits = selected.reduce((sum, item) => sum + (Number(data.quantities[item.id]) || 0), 0);
    const totalExpectedUnits = items.reduce((sum, item) => sum + outstandingPurchaseQuantity(item), 0);
    const willCloseOrder = isCancelling && totalExpectedUnits > 0 && totalSelectedUnits >= totalExpectedUnits;

    const estimatedCredit = Math.round(
        selected.reduce((sum, item) => sum + item.original_cost * (Number(data.quantities[item.id]) || 0) * unitCreditFactor, 0) * 100,
    ) / 100;

    const projectedMaxRefundable = isCancelling
        ? Math.max(
            0,
            Math.round(
                (Math.min(order.shortage_credit + estimatedCredit, supplierPaidAmount) - order.supplier_refunded_amount) * 100,
            ) / 100,
        )
        : refundLimit;

    const enteredRefund = Number(data.refund_amount) || 0;
    const remainingAfterAction = Math.max(0, Math.round((projectedMaxRefundable - enteredRefund) * 100) / 100);
    const refundExceedsCap = !isClosingRefund && enteredRefund > projectedMaxRefundable;
    const canSubmit = isClosingRefund
        ? true
        : isCancelling
            ? selected.length > 0 && !refundExceedsCap
            : enteredRefund > 0 && !refundExceedsCap;

    function openDialog(nextMode: DialogMode) {
        reset();
        clearErrors();
        setMode(nextMode);
    }

    function setItemQuantity(itemId: number, rawValue: string, maxQty: number) {
        if (rawValue === '') {
            setData('quantities', { ...data.quantities, [itemId]: '' });
            return;
        }
        const parsed = Math.max(0, Math.min(maxQty, Math.floor(Number(rawValue) || 0)));
        setData('quantities', { ...data.quantities, [itemId]: parsed === 0 ? '' : String(parsed) });
    }

    function selectAllOutstanding() {
        setData('quantities', Object.fromEntries(
            items.map(item => [item.id, String(outstandingPurchaseQuantity(item))]),
        ));
    }

    function clearAllQuantities() {
        setData('quantities', {});
    }

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        if (isClosingRefund) {
            transform(({ reason }) => ({ reason }));
            post(`/inventory/purchase-orders/${order.id}/shortage/close`, {
                preserveScroll: true,
                onSuccess: () => setMode(null),
            });
            return;
        }

        transform(({ refund_amount, close_refund, reason, quantities }) => ({
            submission_id: submissionId,
            items: selected.map(item => ({ id: item.id, quantity: Number(quantities[item.id]) })),
            refund_amount: refund_amount === '' ? null : refund_amount,
            close_refund: willCloseOrder && remainingAfterAction > 0 ? close_refund : false,
            reason,
        }));
        post(`/inventory/purchase-orders/${order.id}/shortage`, {
            preserveScroll: true,
            onSuccess: () => setMode(null),
        });
    }

    return (
        <Dialog open={mode !== null} onOpenChange={open => { if (!open && !processing) setMode(null); }}>
            <div className="flex flex-col gap-3 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/60 p-4">
                <div className="flex items-start justify-between gap-3">
                    <div>
                        <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-400 block">
                            Shortage &amp; Supplier Refunds
                        </span>
                        <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">
                            {refundLimit > 0
                                ? `${formatMMK(refundLimit)} MMK refund is available to record from the supplier.`
                                : 'Mark undelivered items as cancelled to close remaining stock and record any refund received.'}
                        </p>
                    </div>
                    {refundLimit > 0 && (
                        <span className="shrink-0 rounded-full bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                            Refund Due
                        </span>
                    )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {refundLimit > 0 && (
                        <Button
                            type="button"
                            onClick={() => openDialog('refund')}
                            className={`h-11 w-full gap-2 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs uppercase tracking-wider ${items.length === 0 && !isClosedWithShortage ? 'sm:col-span-2' : ''}`}
                        >
                            <Banknote className="w-4 h-4 shrink-0" />
                            Record Refund ({formatMMK(refundLimit)} MMK)
                        </Button>
                    )}
                    {isClosedWithShortage && refundLimit > 0 && (
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => openDialog('close')}
                            className="h-11 w-full gap-2 font-bold text-xs uppercase tracking-wider border-zinc-300 dark:border-zinc-700"
                        >
                            <EyeOff className="w-4 h-4 shrink-0" />
                            No More Refund
                        </Button>
                    )}
                    {items.length > 0 && (
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => openDialog('cancel')}
                            className={`h-11 w-full gap-2 font-bold text-xs uppercase tracking-wider border-zinc-300 dark:border-zinc-700 ${refundLimit <= 0 ? 'sm:col-span-2' : ''}`}
                        >
                            <PackageX className="w-4 h-4 shrink-0" />
                            Mark Undelivered Items
                        </Button>
                    )}
                </div>
            </div>

            <DialogContent className="w-[calc(100%-1.5rem)] sm:max-w-lg max-h-[88dvh] overflow-y-auto rounded-2xl p-4 sm:p-6">
                <DialogHeader>
                    <DialogTitle className="text-lg font-black tracking-tight">
                        {isClosingRefund
                            ? 'Close Remaining Refund'
                            : isCancelling
                                ? 'Mark Undelivered Items'
                                : 'Record Supplier Refund'}
                    </DialogTitle>
                    <DialogDescription className="text-xs leading-relaxed">
                        {isClosingRefund
                            ? `Close the remaining ${formatMMK(refundLimit)} MMK shortage refund, log it as a PO Sunk Cost expense, and hide the refund prompt. You can reopen it later if needed.`
                            : isCancelling
                                ? 'Mark items the supplier cannot deliver. Received items stay in inventory. Enter the refund received now, or leave it at 0 if unpaid or partial.'
                                : 'Record cash refunded by the supplier for previously cancelled shortage items.'}
                    </DialogDescription>
                </DialogHeader>

                <form onSubmit={submit} className="grid gap-4 mt-1">
                    {isCancelling && (
                        <div className="grid gap-3">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-400">
                                    Expected Items ({totalExpectedUnits} pcs left)
                                </span>
                                <div className="flex items-center gap-1.5">
                                    <button
                                        type="button"
                                        onClick={selectAllOutstanding}
                                        className="px-2.5 py-1 rounded-lg bg-zinc-900 text-white dark:bg-white dark:text-black text-[11px] font-bold transition-colors"
                                    >
                                        All ({totalExpectedUnits})
                                    </button>
                                    {totalSelectedUnits > 0 && (
                                        <button
                                            type="button"
                                            onClick={clearAllQuantities}
                                            className="px-2 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 text-[11px] font-bold"
                                        >
                                            Clear
                                        </button>
                                    )}
                                </div>
                            </div>

                            <div className="flex flex-col gap-2.5">
                                {items.map(item => {
                                    const maxQty = outstandingPurchaseQuantity(item);
                                    const currentQty = Number(data.quantities[item.id]) || 0;
                                    const variantLabel = Object.values(item.product_variant?.attributes || {}).join(' / ') || 'Default';
                                    const lineCredit = Math.round(item.original_cost * currentQty * unitCreditFactor);

                                    return (
                                        <div
                                            key={item.id}
                                            className={`rounded-xl border p-3 transition-colors ${
                                                currentQty > 0
                                                    ? 'border-zinc-900 dark:border-zinc-200 bg-zinc-50 dark:bg-zinc-900'
                                                    : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950'
                                            }`}
                                        >
                                            <div className="flex items-start justify-between gap-2 mb-2.5">
                                                <div className="min-w-0">
                                                    <div className="font-bold text-sm text-black dark:text-white leading-snug">
                                                        {item.product_variant?.product?.name ?? 'Item'}
                                                    </div>
                                                    <div className="text-xs text-zinc-500 mt-0.5">
                                                        {variantLabel} · {item.product_variant?.sku}
                                                    </div>
                                                </div>
                                                <span className="shrink-0 rounded-full bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 text-[10px] font-bold text-zinc-600 dark:text-zinc-300">
                                                    {maxQty} left
                                                </span>
                                            </div>

                                            <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                                                <div className="flex items-center gap-1.5">
                                                    <button
                                                        type="button"
                                                        aria-label={`Decrease quantity for ${item.product_variant?.sku}`}
                                                        onClick={() => setItemQuantity(item.id, String(Math.max(0, currentQty - 1)), maxQty)}
                                                        className="w-9 h-9 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 font-bold text-sm flex items-center justify-center"
                                                    >
                                                        -
                                                    </button>
                                                    <Input
                                                        id={`undelivered-${item.id}`}
                                                        type="number"
                                                        inputMode="numeric"
                                                        min={0}
                                                        max={maxQty}
                                                        value={data.quantities[item.id] ?? ''}
                                                        onChange={event => setItemQuantity(item.id, event.target.value, maxQty)}
                                                        placeholder="0"
                                                        className="w-16 h-9 text-center font-bold text-sm"
                                                    />
                                                    <button
                                                        type="button"
                                                        aria-label={`Increase quantity for ${item.product_variant?.sku}`}
                                                        onClick={() => setItemQuantity(item.id, String(Math.min(maxQty, currentQty + 1)), maxQty)}
                                                        className="w-9 h-9 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 font-bold text-sm flex items-center justify-center"
                                                    >
                                                        +
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setItemQuantity(item.id, String(maxQty), maxQty)}
                                                        className="ml-1 px-2.5 h-9 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-[11px] font-bold text-zinc-700 dark:text-zinc-200"
                                                    >
                                                        Max
                                                    </button>
                                                </div>

                                                {currentQty > 0 && (
                                                    <span className="text-xs font-bold text-amber-700 dark:text-amber-400">
                                                        -{formatMMK(lineCredit)} MMK
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>

                            {totalSelectedUnits > 0 && (
                                <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/80 dark:bg-amber-950/30 p-3 flex flex-col gap-1.5">
                                    <div className="flex justify-between items-center text-xs">
                                        <span className="font-semibold text-amber-900 dark:text-amber-200">
                                            Shortage Credit ({totalSelectedUnits} pcs)
                                        </span>
                                        <span className="font-black text-amber-900 dark:text-amber-100">
                                            {formatMMK(estimatedCredit)} MMK
                                        </span>
                                    </div>
                                    {willCloseOrder && (
                                        <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                            All remaining units marked — PO will be completed as Closed with Shortage.
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    )}

                    {(mode === 'refund' || isClosingRefund) && (
                        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 p-3 grid grid-cols-3 gap-2 text-center">
                            <div>
                                <span className="text-[10px] font-bold uppercase text-zinc-400 block">Shortage</span>
                                <span className="text-xs font-black text-black dark:text-white">{formatMMK(order.shortage_credit)}</span>
                            </div>
                            <div>
                                <span className="text-[10px] font-bold uppercase text-zinc-400 block">Refunded</span>
                                <span className="text-xs font-black text-emerald-600 dark:text-emerald-400">{formatMMK(order.supplier_refunded_amount)}</span>
                            </div>
                            <div>
                                <span className="text-[10px] font-bold uppercase text-zinc-400 block">
                                    {isClosingRefund ? 'PO Sunk Cost' : 'Available'}
                                </span>
                                <span className="text-xs font-black text-amber-600 dark:text-amber-400">{formatMMK(refundLimit)}</span>
                            </div>
                        </div>
                    )}

                    {!isClosingRefund && (
                        isCancelling && supplierPaidAmount <= 0 ? (
                            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 p-3 text-xs text-zinc-600 dark:text-zinc-400">
                                No supplier payment has been recorded on this PO yet. Marking these items undelivered will reduce the unpaid PO balance without logging a cash refund.
                            </div>
                        ) : (
                            <div className="grid gap-2">
                                <div className="flex items-center justify-between gap-2">
                                    <Label htmlFor="supplier-refund-amount" className="text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
                                        Refund Received (MMK)
                                    </Label>
                                    <div className="flex items-center gap-1.5">
                                        {isCancelling && (
                                            <button
                                                type="button"
                                                onClick={() => setData('refund_amount', '0')}
                                                className="px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-[10px] font-bold text-zinc-600 dark:text-zinc-300"
                                            >
                                                No Refund (0)
                                            </button>
                                        )}
                                        {projectedMaxRefundable > 0 && (
                                            <button
                                                type="button"
                                                onClick={() => setData('refund_amount', String(projectedMaxRefundable))}
                                                className="px-2 py-0.5 rounded bg-zinc-900 text-white dark:bg-white dark:text-black text-[10px] font-bold"
                                            >
                                                Fill Max ({formatMMK(projectedMaxRefundable)})
                                            </button>
                                        )}
                                    </div>
                                </div>
                                <FormattedNumberInput
                                    id="supplier-refund-amount"
                                    value={data.refund_amount}
                                    onChange={value => setData('refund_amount', value)}
                                    placeholder={isCancelling ? '0 (if no refund yet or partial)' : 'Enter amount received'}
                                    className="h-11"
                                />
                                <p className="text-[11px] text-zinc-500">
                                    {isCancelling
                                        ? `Enter 0 / leave blank if not refunded yet, or enter a partial refund up to ${formatMMK(projectedMaxRefundable)} MMK.`
                                        : `Maximum refundable right now: ${formatMMK(refundLimit)} MMK. Partial refunds can be recorded in parts.`}
                                </p>
                                {refundExceedsCap && (
                                    <p className="text-xs font-semibold text-red-600 dark:text-red-400 flex items-center gap-1">
                                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                        Amount exceeds refundable limit ({formatMMK(projectedMaxRefundable)} MMK).
                                    </p>
                                )}
                            </div>
                        )
                    )}

                    {isCancelling && willCloseOrder && remainingAfterAction > 0 && (
                        <label className="flex items-start gap-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 p-3 cursor-pointer">
                            <Checkbox
                                checked={data.close_refund}
                                onCheckedChange={checked => setData('close_refund', Boolean(checked))}
                                className="mt-0.5"
                            />
                            <span className="text-xs text-zinc-700 dark:text-zinc-300 leading-snug">
                                <span className="font-bold block">No further refund expected ({formatMMK(remainingAfterAction)} MMK)</span>
                                <span className="text-[11px] text-zinc-500">
                                    Hide the refund button after completion and record the remaining {formatMMK(remainingAfterAction)} MMK as a PO Sunk Cost expense.
                                </span>
                            </span>
                        </label>
                    )}

                    <div className="grid gap-1.5">
                        <Label htmlFor="supplier-shortage-reason" className="text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
                            Note (optional)
                        </Label>
                        <Input
                            id="supplier-shortage-reason"
                            value={data.reason}
                            maxLength={255}
                            placeholder={isClosingRefund ? 'e.g. Supplier refused remaining refund' : 'e.g. Supplier out of stock, partial KPay refund'}
                            onChange={event => setData('reason', event.target.value)}
                            className="h-11"
                        />
                    </div>

                    {Object.values(errors).length > 0 && (
                        <ul role="alert" className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-3 grid gap-1 text-xs text-red-600 dark:text-red-400">
                            {Object.entries(errors).map(([field, error]) => <li key={field}>{error}</li>)}
                        </ul>
                    )}

                    <DialogFooter className="gap-2 sm:gap-2 pt-2">
                        <Button type="button" variant="outline" onClick={() => setMode(null)} disabled={processing} className="h-11">
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            disabled={processing || !canSubmit}
                            variant={isClosingRefund ? 'destructive' : 'default'}
                            className="h-11 font-bold"
                        >
                            {processing
                                ? 'Saving…'
                                : isClosingRefund
                                    ? 'Close Refund & Log Loss'
                                    : isCancelling
                                        ? (willCloseOrder ? 'Complete PO with Shortage' : 'Confirm Shortage')
                                        : 'Record Refund'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
