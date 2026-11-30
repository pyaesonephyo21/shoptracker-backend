import React, { useEffect } from 'react';
import { Head, Link } from '@inertiajs/react';
import StorefrontLayout, { StorefrontShop } from '@/Layouts/StorefrontLayout';
import StorefrontOrderReceipt from '@/components/storefront/StorefrontOrderReceipt';
import { useStorefrontCart } from '@/lib/storefrontCart';
import { CustomerOrderSummary } from '@/types/storefront';
import { Banknote, CheckCircle2, FileText, Package, ShoppingBag } from 'lucide-react';

interface OrderConfirmationProps {
    shop: StorefrontShop;
    order: CustomerOrderSummary;
}

export default function OrderConfirmation({ shop, order }: OrderConfirmationProps) {
    const { clearCart } = useStorefrontCart(shop.slug);
    const orderLabel = order.order_number ? `#${order.order_number}` : `#${order.id}`;

    useEffect(() => {
        clearCart();
    }, [clearCart]);

    return (
        <StorefrontLayout shop={shop}>
            <Head title={`Order ${orderLabel} Confirmed - ${shop.name}`} />

            <div className="max-w-3xl mx-auto w-full px-4 sm:px-6 pt-28 pb-16 space-y-6">
                <div
                    style={{ backgroundColor: 'var(--store-card)' }}
                    className="rounded-3xl border border-white/10 p-6 sm:p-8 text-center space-y-4 shadow-2xl"
                >
                    <div className="w-16 h-16 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-400 flex items-center justify-center mx-auto">
                        <CheckCircle2 className="w-8 h-8" />
                    </div>

                    <div className="space-y-1.5">
                        <span className="inline-block px-3 py-1 rounded-full bg-white/10 text-xs font-bold uppercase tracking-widest">
                            Order {orderLabel}
                        </span>
                        <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
                            Thank you! Order Received
                        </h1>
                        <p className="text-xs sm:text-sm opacity-75 max-w-md mx-auto">
                            {shop.name} has received your order and will arrange delivery via courier.
                        </p>
                    </div>

                    <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-xs font-bold text-emerald-300">
                        <Banknote className="w-4 h-4" />
                        <span>Cash on Delivery (COD) — Pay courier on arrival</span>
                    </div>
                </div>

                <StorefrontOrderReceipt order={order} />

                <div className="flex flex-col sm:flex-row gap-3">
                    <Link
                        href={`/${shop.slug}/account/orders/${order.id}`}
                        className="flex-1 min-h-11 px-5 py-3 rounded-full border border-white/20 hover:bg-white/10 font-bold text-sm text-center flex items-center justify-center gap-2"
                    >
                        <FileText className="w-4 h-4" />
                        <span>Order Details</span>
                    </Link>
                    <Link
                        href={`/${shop.slug}/account/orders`}
                        className="flex-1 min-h-11 px-5 py-3 rounded-full border border-white/20 hover:bg-white/10 font-bold text-sm text-center flex items-center justify-center gap-2"
                    >
                        <Package className="w-4 h-4" />
                        <span>View in My Orders</span>
                    </Link>
                    <Link
                        href={`/${shop.slug}/products`}
                        style={{ backgroundColor: 'var(--store-accent)', color: 'var(--store-bg)' }}
                        className="flex-1 min-h-11 px-5 py-3 rounded-full font-black text-sm text-center flex items-center justify-center gap-2 hover:opacity-90"
                    >
                        <ShoppingBag className="w-4 h-4" />
                        <span>Continue Shopping</span>
                    </Link>
                </div>
            </div>
        </StorefrontLayout>
    );
}
