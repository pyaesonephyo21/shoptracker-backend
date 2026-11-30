import React, { useState } from 'react';
import { Link, useForm } from '@inertiajs/react';
import { StorefrontShop } from '@/Layouts/StorefrontLayout';
import StorefrontAccountLayout from '@/components/storefront/StorefrontAccountLayout';
import StorefrontOrderReceipt from '@/components/storefront/StorefrontOrderReceipt';
import { CustomerOrderSummary } from '@/types/storefront';
import { AlertTriangle, ArrowLeft, X } from 'lucide-react';

interface OrderDetailProps {
    shop: StorefrontShop;
    order: CustomerOrderSummary;
}

const CANCEL_REASONS = [
    'Changed my mind',
    'Ordered by mistake',
    'Need to change delivery address or phone',
    'Need to modify items',
] as const;

export default function OrderDetail({ shop, order }: OrderDetailProps) {
    const orderNumberLabel = order.order_number ? `#${order.order_number}` : `#${order.id}`;
    const [showCancelModal, setShowCancelModal] = useState(false);

    const { data, setData, post, processing, errors, reset, clearErrors } = useForm({
        reason: '',
    });

    const formErrors = errors as Record<string, string | undefined>;
    const canCancel = order.status === 'pending';

    const openCancelModal = () => {
        clearErrors();
        setShowCancelModal(true);
    };

    const closeCancelModal = () => {
        if (processing) {
            return;
        }
        setShowCancelModal(false);
    };

    const handleCancelSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        post(`/${shop.slug}/account/orders/${order.id}/cancel`, {
            preserveScroll: true,
            onSuccess: () => {
                setShowCancelModal(false);
                reset();
            },
        });
    };

    return (
        <StorefrontAccountLayout shop={shop} title={`Order ${orderNumberLabel}`}>
            <div className="space-y-3.5 sm:space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <Link
                            href={`/${shop.slug}/account/orders`}
                            className="inline-flex items-center gap-1 min-h-9 px-2.5 py-1.5 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 text-xs font-bold shrink-0"
                        >
                            <ArrowLeft className="w-3.5 h-3.5" />
                            <span>Orders</span>
                        </Link>
                        <h2 className="text-base sm:text-xl font-black tracking-tight truncate">
                            Order {orderNumberLabel}
                        </h2>
                    </div>

                    {order.created_at && (
                        <span className="text-[11px] sm:text-xs opacity-60">
                            {new Date(order.created_at).toLocaleString()}
                        </span>
                    )}
                </div>

                <StorefrontOrderReceipt order={order} />

                {canCancel && (
                    <div
                        style={{ backgroundColor: 'var(--store-card)' }}
                        className="rounded-2xl border border-white/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                        <div className="space-y-0.5">
                            <p className="text-sm font-bold">Need to cancel this order?</p>
                            <p className="text-xs opacity-65">
                                You can cancel while your order is still pending confirmation.
                            </p>
                        </div>

                        <button
                            type="button"
                            onClick={openCancelModal}
                            className="min-h-10 px-4 py-2 rounded-xl border border-red-500/35 bg-red-500/10 text-red-300 hover:bg-red-500/20 text-xs font-bold shrink-0 transition-colors"
                        >
                            Cancel Order
                        </button>
                    </div>
                )}
            </div>

            {showCancelModal && (
                <div
                    className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="cancel-order-title"
                >
                    <div
                        style={{ backgroundColor: 'var(--store-card)' }}
                        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-white/15 p-5 sm:p-6 space-y-4 shadow-2xl"
                    >
                        <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-2.5">
                                <div className="w-9 h-9 rounded-full bg-red-500/15 border border-red-500/30 text-red-400 flex items-center justify-center shrink-0">
                                    <AlertTriangle className="w-4 h-4" />
                                </div>
                                <div>
                                    <h3 id="cancel-order-title" className="text-base font-black">
                                        Cancel Order {orderNumberLabel}?
                                    </h3>
                                    <p className="text-xs opacity-65">
                                        Reserved items will be released immediately.
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={closeCancelModal}
                                className="p-1.5 rounded-full hover:bg-white/10 opacity-70 hover:opacity-100"
                                aria-label="Close modal"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <form onSubmit={handleCancelSubmit} className="space-y-4">
                            <div className="space-y-2">
                                <p className="text-xs font-bold uppercase tracking-wider opacity-65">
                                    Reason (Optional)
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                    {CANCEL_REASONS.map((preset) => {
                                        const selected = data.reason === preset;
                                        return (
                                            <button
                                                key={preset}
                                                type="button"
                                                onClick={() => setData('reason', selected ? '' : preset)}
                                                className={`px-3 py-1.5 rounded-full border text-xs font-semibold transition-colors ${
                                                    selected
                                                        ? 'bg-white text-zinc-950 border-white'
                                                        : 'bg-black/25 border-white/15 opacity-75 hover:opacity-100'
                                                }`}
                                            >
                                                {preset}
                                            </button>
                                        );
                                    })}
                                </div>

                                <input
                                    type="text"
                                    value={data.reason}
                                    onChange={(e) => setData('reason', e.target.value)}
                                    placeholder="Or enter a brief note..."
                                    maxLength={255}
                                    className="w-full min-h-10 px-3 py-2 rounded-xl bg-black/30 border border-white/15 text-xs sm:text-sm placeholder:text-white/35 focus:outline-none focus:border-white/50"
                                />

                                {(formErrors.order || formErrors.reason) && (
                                    <p className="text-xs text-red-400">
                                        {formErrors.order || formErrors.reason}
                                    </p>
                                )}
                            </div>

                            <div className="flex items-center gap-2.5 pt-1">
                                <button
                                    type="button"
                                    onClick={closeCancelModal}
                                    disabled={processing}
                                    className="flex-1 min-h-11 px-4 py-2 rounded-xl border border-white/15 hover:bg-white/10 text-xs sm:text-sm font-bold disabled:opacity-50"
                                >
                                    Keep Order
                                </button>
                                <button
                                    type="submit"
                                    disabled={processing}
                                    className="flex-1 min-h-11 px-4 py-2 rounded-xl bg-red-500 text-white hover:bg-red-600 text-xs sm:text-sm font-bold disabled:opacity-50"
                                >
                                    {processing ? 'Cancelling...' : 'Confirm Cancel'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </StorefrontAccountLayout>
    );
}
