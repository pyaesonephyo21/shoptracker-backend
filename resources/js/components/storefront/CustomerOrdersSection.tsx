import React from 'react';
import { Link } from '@inertiajs/react';
import {
    formatOrderMoney,
    formatOrderStatusLabel,
    orderStatusBadgeClasses,
} from '@/components/storefront/StorefrontOrderReceipt';
import { CustomerOrderSummary } from '@/types/storefront';
import { ChevronRight, MapPin, Package, ShoppingBag, Tag } from 'lucide-react';

interface CustomerOrdersSectionProps {
    currentShopName: string;
    currentShopSlug: string;
    orders: CustomerOrderSummary[];
}

const MAX_PREVIEW_THUMBNAILS = 3;

export default function CustomerOrdersSection({
    currentShopName,
    currentShopSlug,
    orders,
}: CustomerOrdersSectionProps) {
    if (orders.length === 0) {
        return (
            <div
                style={{ backgroundColor: 'var(--store-card)' }}
                className="rounded-2xl border border-white/10 p-7 sm:p-10 text-center space-y-3.5"
            >
                <Package className="w-9 h-9 mx-auto opacity-45" />
                <div className="space-y-1">
                    <p className="font-bold text-sm sm:text-base">No orders found yet</p>
                    <p className="text-xs opacity-65 max-w-sm mx-auto">
                        Once you place an order while signed in, its delivery status and receipt will appear here.
                    </p>
                </div>
                <Link
                    href={`/${currentShopSlug}/products`}
                    style={{ backgroundColor: 'var(--store-accent)', color: 'var(--store-bg)' }}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs hover:opacity-90"
                >
                    <ShoppingBag className="w-4 h-4" />
                    <span>Browse {currentShopName}</span>
                </Link>
            </div>
        );
    }

    return (
        <div className="space-y-2.5">
            {orders.map((order) => {
                const currency = order.shop?.currency_code || 'MMK';
                const orderLabel = order.order_number ? `#${order.order_number}` : `#${order.id}`;
                const previewItems = order.items.slice(0, MAX_PREVIEW_THUMBNAILS);
                const remainingLines = Math.max(0, order.items.length - MAX_PREVIEW_THUMBNAILS);
                const totalUnits =
                    order.items_count > 0
                        ? order.items_count
                        : order.items.reduce((sum, item) => sum + item.quantity, 0);
                const totalSavings =
                    order.total_savings > 0
                        ? order.total_savings
                        : order.items.reduce(
                              (sum, item) => sum + (item.discount_amount || 0),
                              0
                          ) + (order.discount_total || 0);
                const firstItem = order.items[0];
                const extraLinesCount = Math.max(0, order.items.length - 1);

                return (
                    <Link
                        key={order.id}
                        href={`/${currentShopSlug}/account/orders/${order.id}`}
                        style={{ backgroundColor: 'var(--store-card)' }}
                        className="block rounded-xl sm:rounded-2xl border border-white/10 hover:border-white/25 transition-colors p-3 sm:p-3.5 space-y-2"
                    >
                        <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0 flex-wrap">
                                <span className="font-black text-xs sm:text-sm">{orderLabel}</span>
                                {order.created_at && (
                                    <span className="text-[11px] opacity-55">
                                        {new Date(order.created_at).toLocaleDateString()}
                                    </span>
                                )}
                                {order.is_preorder && (
                                    <span className="px-1.5 py-0.5 rounded-full bg-violet-500/15 border border-violet-400/30 text-violet-200 text-[9px] font-bold uppercase tracking-wider">
                                        Pre-order
                                    </span>
                                )}
                            </div>

                            <span
                                className={`px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase tracking-wider shrink-0 ${orderStatusBadgeClasses(order.status)}`}
                            >
                                {formatOrderStatusLabel(order.status)}
                            </span>
                        </div>

                        <div className="flex items-center gap-2.5">
                            <div className="flex items-center gap-1.5 shrink-0">
                                {previewItems.map((item) =>
                                    item.image_url ? (
                                        <img
                                            key={item.id}
                                            src={item.image_url}
                                            alt={item.product_name}
                                            className="w-10 h-10 rounded-lg object-cover border border-white/10 bg-black/20"
                                        />
                                    ) : (
                                        <div
                                            key={item.id}
                                            className="w-10 h-10 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center"
                                        >
                                            <Package className="w-4 h-4 opacity-40" />
                                        </div>
                                    )
                                )}

                                {remainingLines > 0 && (
                                    <div className="w-10 h-10 rounded-lg bg-white/10 border border-white/15 flex items-center justify-center text-[11px] font-black">
                                        +{remainingLines}
                                    </div>
                                )}
                            </div>

                            <div className="min-w-0 flex-1 space-y-0.5">
                                <p className="text-xs sm:text-sm font-semibold truncate">
                                    {firstItem ? firstItem.product_name : 'Order items'}
                                    {extraLinesCount > 0
                                        ? ` + ${extraLinesCount} more product${extraLinesCount === 1 ? '' : 's'}`
                                        : ''}
                                </p>
                                <p className="text-[11px] opacity-60 truncate">
                                    {totalUnits} unit{totalUnits === 1 ? '' : 's'}
                                    {extraLinesCount === 0 && firstItem?.variant_label
                                        ? ` · ${firstItem.variant_label}`
                                        : ''}
                                    {order.courier_name ? ` · ${order.courier_name}` : ''}
                                </p>
                            </div>
                        </div>

                        <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-1.5 min-w-0">
                                {totalSavings > 0 ? (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/25 text-emerald-300 text-[10px] font-bold truncate">
                                        <Tag className="w-3 h-3 shrink-0" />
                                        <span className="truncate">
                                            Saved {formatOrderMoney(totalSavings, currency)}
                                        </span>
                                    </span>
                                ) : order.delivery_address ? (
                                    <span className="inline-flex items-center gap-1 text-[11px] opacity-55 truncate">
                                        <MapPin className="w-3 h-3 shrink-0" />
                                        <span className="truncate">{order.delivery_address}</span>
                                    </span>
                                ) : (
                                    <span className="text-[11px] opacity-55">
                                        {order.money_collected_by === 'courier' ? 'Cash on Delivery' : ''}
                                    </span>
                                )}
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                                <span className="text-xs sm:text-sm font-black tabular-nums">
                                    {formatOrderMoney(order.customer_grand_total, currency)}
                                </span>
                                <ChevronRight className="w-3.5 h-3.5 opacity-50" />
                            </div>
                        </div>
                    </Link>
                );
            })}
        </div>
    );
}
