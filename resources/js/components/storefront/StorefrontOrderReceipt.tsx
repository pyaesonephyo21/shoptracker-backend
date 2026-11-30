import React from 'react';
import { CustomerOrderSummary } from '@/types/storefront';
import {
    AlertCircle,
    Banknote,
    CheckCircle2,
    Clock,
    MapPin,
    Package,
    Phone,
    Tag,
    Truck,
    User,
} from 'lucide-react';

interface StorefrontOrderReceiptProps {
    order: CustomerOrderSummary;
}

export function formatOrderMoney(amount: number, currency: string): string {
    return `${Math.round(amount).toLocaleString()} ${currency}`;
}

export function formatOrderStatusLabel(status: string): string {
    switch (status) {
        case 'pending':
            return 'Pending';
        case 'delivery_added':
            return 'Courier Assigned';
        case 'delivered':
            return 'Delivered';
        case 'completed':
            return 'Completed';
        case 'cancelled':
            return 'Cancelled';
        default:
            return status.replaceAll('_', ' ');
    }
}

export function orderStatusBadgeClasses(status: string): string {
    switch (status) {
        case 'delivered':
            return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
        case 'completed':
            return 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40';
        case 'delivery_added':
            return 'bg-sky-500/15 text-sky-300 border-sky-500/30';
        case 'cancelled':
            return 'bg-red-500/15 text-red-300 border-red-500/30';
        case 'pending':
        default:
            return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
    }
}

export function formatPaymentStatusLabel(status: string): string {
    switch (status) {
        case 'paid':
            return 'Paid';
        case 'partial':
            return 'Partial';
        case 'unpaid':
        default:
            return 'Unpaid';
    }
}

export function paymentStatusBadgeClasses(status: string): string {
    switch (status) {
        case 'paid':
            return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
        case 'partial':
            return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
        case 'unpaid':
        default:
            return 'bg-white/10 text-white/75 border-white/15';
    }
}

export default function StorefrontOrderReceipt({ order }: StorefrontOrderReceiptProps) {
    const currency = order.shop?.currency_code || 'MMK';
    const itemsRegularSubtotal =
        order.regular_subtotal > 0
            ? order.regular_subtotal
            : order.items.reduce((sum, item) => sum + item.unit_price * item.quantity, 0);
    const itemsDiscountTotal =
        order.items_discount_total > 0
            ? order.items_discount_total
            : Math.max(0, itemsRegularSubtotal - order.subtotal);
    const orderDiscountTotal = Math.max(0, order.discount_total || 0);
    const totalSavings =
        order.total_savings > 0 ? order.total_savings : itemsDiscountTotal + orderDiscountTotal;
    const totalUnits =
        order.items_count > 0
            ? order.items_count
            : order.items.reduce((sum, item) => sum + item.quantity, 0);

    return (
        <div className="space-y-4 sm:space-y-5">
            {order.status === 'cancelled' && order.cancel_reason && (
                <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-4 flex items-start gap-3 text-xs sm:text-sm text-red-200">
                    <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                        <p className="font-bold text-red-100">Order Cancelled</p>
                        <p className="opacity-85">{order.cancel_reason}</p>
                    </div>
                </div>
            )}

            {/* Delivery & Logistics Summary */}
            <div
                style={{ backgroundColor: 'var(--store-card)' }}
                className="rounded-2xl border border-white/10 p-4 sm:p-5 space-y-4"
            >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
                    <h3 className="text-xs font-bold uppercase tracking-widest opacity-60">
                        Delivery & Payment
                    </h3>
                    <div className="flex flex-wrap items-center gap-1.5">
                        {order.is_preorder && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-violet-400/30 bg-violet-500/15 text-violet-200 text-[11px] font-bold">
                                <Clock className="w-3 h-3" />
                                Pre-order
                            </span>
                        )}
                        <span
                            className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold uppercase tracking-wider ${orderStatusBadgeClasses(order.status)}`}
                        >
                            {formatOrderStatusLabel(order.status)}
                        </span>
                        <span
                            className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold uppercase tracking-wider ${paymentStatusBadgeClasses(order.payment_status)}`}
                        >
                            {formatPaymentStatusLabel(order.payment_status)}
                        </span>
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs sm:text-sm">
                    <div className="space-y-2">
                        {order.customer_name && (
                            <div className="flex items-start gap-2.5">
                                <User className="w-4 h-4 opacity-50 shrink-0 mt-0.5" />
                                <span className="font-semibold">{order.customer_name}</span>
                            </div>
                        )}
                        {order.customer_phone && (
                            <div className="flex items-start gap-2.5">
                                <Phone className="w-4 h-4 opacity-50 shrink-0 mt-0.5" />
                                <span className="opacity-85">{order.customer_phone}</span>
                            </div>
                        )}
                        {order.delivery_address && (
                            <div className="flex items-start gap-2.5">
                                <MapPin className="w-4 h-4 opacity-50 shrink-0 mt-0.5" />
                                <span className="opacity-85 leading-relaxed">{order.delivery_address}</span>
                            </div>
                        )}
                    </div>

                    <div className="space-y-2">
                        <div className="flex items-start gap-2.5">
                            <Banknote className="w-4 h-4 opacity-50 shrink-0 mt-0.5" />
                            <div>
                                <p className="font-semibold">
                                    {order.money_collected_by === 'courier'
                                        ? 'Cash on Delivery (COD)'
                                        : 'Direct / Store Payment'}
                                </p>
                                <p className="text-xs opacity-60">
                                    Payment status: {formatPaymentStatusLabel(order.payment_status)}
                                </p>
                            </div>
                        </div>

                        {(order.courier_name || order.tracking_number) && (
                            <div className="flex items-start gap-2.5">
                                <Truck className="w-4 h-4 opacity-50 shrink-0 mt-0.5" />
                                <div className="space-y-0.5">
                                    {order.courier_name && (
                                        <p className="font-semibold">{order.courier_name}</p>
                                    )}
                                    {order.tracking_number && (
                                        <p className="text-xs opacity-70 font-mono">
                                            Tracking: {order.tracking_number}
                                        </p>
                                    )}
                                </div>
                            </div>
                        )}

                        {order.delivery_note && (
                            <div className="rounded-xl bg-black/25 border border-white/10 px-3 py-2 text-xs opacity-80">
                                <span className="font-bold opacity-70">Note: </span>
                                {order.delivery_note}
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Order Items */}
            <div
                style={{ backgroundColor: 'var(--store-card)' }}
                className="rounded-2xl border border-white/10 overflow-hidden"
            >
                <div className="px-4 sm:px-5 py-3.5 border-b border-white/10 flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-widest opacity-60">
                        Items ({totalUnits})
                    </h3>
                    <span className="text-xs opacity-55">
                        {order.items.length} line{order.items.length === 1 ? '' : 's'}
                    </span>
                </div>

                <div className="divide-y divide-white/10">
                    {order.items.map((item) => {
                        const regularLine =
                            item.regular_line_total > 0
                                ? item.regular_line_total
                                : item.unit_price * item.quantity;
                        const discountAmount = Math.max(
                            0,
                            item.discount_amount > 0 ? item.discount_amount : regularLine - item.line_total
                        );
                        const hasDiscount = discountAmount > 0;

                        return (
                            <div key={item.id} className="p-4 sm:px-5 flex items-start justify-between gap-3">
                                <div className="flex items-start gap-3 min-w-0 flex-1">
                                    {item.image_url ? (
                                        <img
                                            src={item.image_url}
                                            alt={item.product_name}
                                            className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl object-cover border border-white/10 shrink-0"
                                        />
                                    ) : (
                                        <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center shrink-0">
                                            <Package className="w-5 h-5 opacity-40" />
                                        </div>
                                    )}

                                    <div className="min-w-0 space-y-1">
                                        <p className="font-bold text-sm leading-snug break-words">
                                            {item.product_name}
                                        </p>
                                        {item.variant_label && (
                                            <p className="text-xs opacity-60 truncate">{item.variant_label}</p>
                                        )}
                                        <p className="text-xs opacity-70">
                                            {item.quantity} &times; {formatOrderMoney(item.unit_price, currency)}
                                        </p>

                                        {hasDiscount && (
                                            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[11px] font-bold">
                                                    <Tag className="w-3 h-3 shrink-0" />
                                                    <span>
                                                        {item.discount_reason || 'Promo'} &middot; -
                                                        {formatOrderMoney(discountAmount, currency)}
                                                    </span>
                                                </span>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                <div className="text-right shrink-0 space-y-0.5">
                                    {hasDiscount && regularLine > item.line_total && (
                                        <p className="text-xs line-through opacity-45 tabular-nums">
                                            {formatOrderMoney(regularLine, currency)}
                                        </p>
                                    )}
                                    <p className="text-sm sm:text-base font-black tabular-nums">
                                        {formatOrderMoney(item.line_total, currency)}
                                    </p>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* Financial Receipt Summary */}
            <div
                style={{ backgroundColor: 'var(--store-card)' }}
                className="rounded-2xl border border-white/10 p-4 sm:p-5 space-y-3"
            >
                <h3 className="text-xs font-bold uppercase tracking-widest opacity-60">
                    Price Breakdown
                </h3>

                <div className="space-y-2 text-xs sm:text-sm">
                    {itemsDiscountTotal > 0 ? (
                        <>
                            <div className="flex items-center justify-between gap-2">
                                <span className="opacity-70">Items Regular Total</span>
                                <span className="font-semibold tabular-nums">
                                    {formatOrderMoney(itemsRegularSubtotal, currency)}
                                </span>
                            </div>
                            <div className="flex items-center justify-between gap-2 text-emerald-300">
                                <span>Item &amp; Bundle Discounts</span>
                                <span className="font-bold tabular-nums">
                                    -{formatOrderMoney(itemsDiscountTotal, currency)}
                                </span>
                            </div>
                            <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
                                <span className="font-semibold">Subtotal</span>
                                <span className="font-bold tabular-nums">
                                    {formatOrderMoney(order.subtotal, currency)}
                                </span>
                            </div>
                        </>
                    ) : (
                        <div className="flex items-center justify-between gap-2">
                            <span className="opacity-70">Subtotal</span>
                            <span className="font-semibold tabular-nums">
                                {formatOrderMoney(order.subtotal, currency)}
                            </span>
                        </div>
                    )}

                    {orderDiscountTotal > 0 && (
                        <div className="flex items-center justify-between gap-2 text-emerald-300">
                            <span>
                                Order Discount
                                {order.discount_reason ? ` (${order.discount_reason})` : ''}
                            </span>
                            <span className="font-bold tabular-nums">
                                -{formatOrderMoney(orderDiscountTotal, currency)}
                            </span>
                        </div>
                    )}

                    <div className="flex items-center justify-between gap-2">
                        <span className="opacity-70">Delivery Fee</span>
                        {order.delivery_fee > 0 ? (
                            <span className="font-semibold tabular-nums">
                                {formatOrderMoney(order.delivery_fee, currency)}
                            </span>
                        ) : (
                            <span className="text-xs opacity-60">
                                {order.status === 'pending' ? 'To be confirmed' : formatOrderMoney(0, currency)}
                            </span>
                        )}
                    </div>

                    {order.extra_fee > 0 && (
                        <div className="flex items-center justify-between gap-2">
                            <span className="opacity-70">Extra Fee</span>
                            <span className="font-semibold tabular-nums">
                                +{formatOrderMoney(order.extra_fee, currency)}
                            </span>
                        </div>
                    )}

                    {order.overcharge > 0 && (
                        <div className="flex items-center justify-between gap-2">
                            <span className="opacity-70">Delivery Adjustment</span>
                            <span className="font-semibold tabular-nums">
                                +{formatOrderMoney(order.overcharge, currency)}
                            </span>
                        </div>
                    )}
                </div>

                <div className="pt-3 border-t border-white/15 flex items-center justify-between gap-2">
                    <span className="text-sm sm:text-base font-bold">Total</span>
                    <span className="text-lg sm:text-xl font-black tabular-nums">
                        {formatOrderMoney(order.customer_grand_total, currency)}
                    </span>
                </div>

                {totalSavings > 0 && (
                    <div className="rounded-xl bg-emerald-500/12 border border-emerald-500/25 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-emerald-300">
                        <span className="inline-flex items-center gap-1.5 font-bold">
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                            Total Saved on This Order
                        </span>
                        <span className="font-black tabular-nums">
                            {formatOrderMoney(totalSavings, currency)}
                        </span>
                    </div>
                )}
            </div>
        </div>
    );
}

