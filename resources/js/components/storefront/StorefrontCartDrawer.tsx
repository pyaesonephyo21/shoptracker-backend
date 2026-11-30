import React from 'react';
import { Link } from '@inertiajs/react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, Minus, Plus, ShoppingBag, Sparkles, Trash2, X } from 'lucide-react';
import { useStorefrontCart } from '@/lib/storefrontCart';

interface StorefrontCartDrawerProps {
    shopSlug: string;
    shopName: string;
    currency: string;
    isAuthenticatedCustomer: boolean;
}

export default function StorefrontCartDrawer({
    shopSlug,
    shopName,
    currency,
    isAuthenticatedCustomer,
}: StorefrontCartDrawerProps) {
    const {
        pricedItems,
        totalItemsCount,
        regularSubtotal,
        finalSubtotal,
        totalSavings,
        isDrawerOpen,
        closeDrawer,
        updateQuantity,
        removeItem,
    } = useStorefrontCart();

    return (
        <AnimatePresence>
            {isDrawerOpen && (
                <div className="fixed inset-0 z-50 flex justify-end">
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={closeDrawer}
                        className="fixed inset-0 bg-black/70 backdrop-blur-xs"
                    />

                    <motion.aside
                        initial={{ x: '100%' }}
                        animate={{ x: 0 }}
                        exit={{ x: '100%' }}
                        transition={{ type: 'spring', damping: 28, stiffness: 280 }}
                        style={{ backgroundColor: 'var(--store-bg)', color: 'var(--store-text)' }}
                        className="relative z-10 w-full max-w-md h-full border-l border-white/10 shadow-2xl flex flex-col"
                    >
                        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                                <ShoppingBag className="w-5 h-5" />
                                <h2 className="font-black text-lg tracking-tight">
                                    Your Bag ({totalItemsCount})
                                </h2>
                            </div>
                            <button
                                type="button"
                                onClick={closeDrawer}
                                className="p-2 rounded-full hover:bg-white/10 transition-colors"
                                aria-label="Close cart drawer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
                            {pricedItems.length === 0 ? (
                                <div className="h-full min-h-64 flex flex-col items-center justify-center text-center space-y-4 py-12">
                                    <div className="w-16 h-16 rounded-full bg-white/5 border border-white/10 flex items-center justify-center">
                                        <ShoppingBag className="w-7 h-7 opacity-40" />
                                    </div>
                                    <div className="space-y-1">
                                        <p className="font-bold text-base">Your bag is empty</p>
                                        <p className="text-xs opacity-60 max-w-xs">
                                            Explore {shopName} and add items to see mix-and-match bundle savings automatically applied.
                                        </p>
                                    </div>
                                    <Link
                                        href={`/${shopSlug}/products`}
                                        onClick={closeDrawer}
                                        style={{ backgroundColor: 'var(--store-accent)', color: 'var(--store-bg)' }}
                                        className="px-5 py-2.5 rounded-full font-bold text-xs hover:opacity-90"
                                    >
                                        Browse Products
                                    </Link>
                                </div>
                            ) : (
                                pricedItems.map((item) => (
                                    <div
                                        key={item.variantId}
                                        style={{ backgroundColor: 'var(--store-card)' }}
                                        className="rounded-2xl border border-white/10 p-3.5 flex gap-3.5"
                                    >
                                        <div className="w-20 h-24 rounded-xl overflow-hidden bg-black/30 border border-white/10 shrink-0 flex items-center justify-center">
                                            {item.imageUrl ? (
                                                <img
                                                    src={item.imageUrl}
                                                    alt={item.productName}
                                                    className="w-full h-full object-cover"
                                                />
                                            ) : (
                                                <ShoppingBag className="w-6 h-6 opacity-35" />
                                            )}
                                        </div>

                                        <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="min-w-0">
                                                    <Link
                                                        href={`/${shopSlug}/products/${item.productId}`}
                                                        onClick={closeDrawer}
                                                        className="font-bold text-sm hover:underline truncate block"
                                                    >
                                                        {item.productName}
                                                    </Link>
                                                    {item.variantLabel && (
                                                        <p className="text-xs opacity-65 truncate">
                                                            {item.variantLabel}
                                                        </p>
                                                    )}
                                                    <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                                        {item.isPreorder && (
                                                            <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-bold uppercase">
                                                                Pre-Order
                                                            </span>
                                                        )}
                                                        {item.discountReason && (
                                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                                                                <Sparkles className="w-2.5 h-2.5" />
                                                                {item.discountReason}
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>

                                                <button
                                                    type="button"
                                                    onClick={() => removeItem(item.variantId)}
                                                    className="p-1.5 rounded-lg opacity-55 hover:opacity-100 hover:bg-red-500/15 hover:text-red-300 transition-colors shrink-0"
                                                    aria-label={`Remove ${item.productName}`}
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            </div>

                                            <div className="flex items-center justify-between gap-2 pt-1">
                                                <div className="inline-flex items-center rounded-full border border-white/15 bg-black/25 p-0.5">
                                                    <button
                                                        type="button"
                                                        onClick={() => updateQuantity(item.variantId, item.quantity - 1)}
                                                        className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-white/10"
                                                        aria-label="Decrease quantity"
                                                    >
                                                        <Minus className="w-3.5 h-3.5" />
                                                    </button>
                                                    <span className="w-7 text-center text-xs font-bold">
                                                        {item.quantity}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        disabled={item.quantity >= item.maxAvailable}
                                                        onClick={() => updateQuantity(item.variantId, item.quantity + 1)}
                                                        className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-white/10 disabled:opacity-30"
                                                        aria-label="Increase quantity"
                                                    >
                                                        <Plus className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>

                                                <div className="text-right">
                                                    <div className="font-black text-sm">
                                                        {Math.round(item.lineTotal).toLocaleString()} {currency}
                                                    </div>
                                                    {item.savings > 0 && (
                                                        <div className="text-[11px] line-through opacity-50">
                                                            {Math.round(item.regularTotal).toLocaleString()} {currency}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>

                        {pricedItems.length > 0 && (
                            <div
                                style={{ backgroundColor: 'var(--store-card)' }}
                                className="p-5 border-t border-white/10 space-y-4"
                            >
                                <div className="space-y-2 text-sm">
                                    {totalSavings > 0 && (
                                        <>
                                            <div className="flex justify-between text-xs opacity-65">
                                                <span>Regular Price</span>
                                                <span>{Math.round(regularSubtotal).toLocaleString()} {currency}</span>
                                            </div>
                                            <div className="flex justify-between text-xs font-bold text-emerald-400">
                                                <span>Bundle & Promo Savings</span>
                                                <span>-{Math.round(totalSavings).toLocaleString()} {currency}</span>
                                            </div>
                                        </>
                                    )}

                                    <div className="flex justify-between items-baseline pt-1">
                                        <span className="font-bold">Estimated Total</span>
                                        <span className="text-xl font-black">
                                            {Math.round(finalSubtotal).toLocaleString()} {currency}
                                        </span>
                                    </div>
                                    <p className="text-[11px] opacity-55">
                                        Cash on Delivery (COD) — paid to the courier upon delivery.
                                    </p>
                                </div>

                                <Link
                                    href={`/${shopSlug}/checkout`}
                                    onClick={closeDrawer}
                                    style={{ backgroundColor: 'var(--store-accent)', color: 'var(--store-bg)' }}
                                    className="w-full min-h-12 px-5 py-3 rounded-full font-black text-sm flex items-center justify-center gap-2 hover:opacity-90 active:scale-[0.99] transition-all shadow-lg"
                                >
                                    <span>
                                        {isAuthenticatedCustomer ? 'Proceed to Checkout' : 'Sign In to Checkout'}
                                    </span>
                                    <ArrowRight className="w-4 h-4" />
                                </Link>
                            </div>
                        )}
                    </motion.aside>
                </div>
            )}
        </AnimatePresence>
    );
}

