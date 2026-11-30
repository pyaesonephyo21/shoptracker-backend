import React from 'react';
import { Link } from '@inertiajs/react';
import { motion } from 'motion/react';
import { ShoppingBag } from 'lucide-react';
import { StorefrontShop } from '@/Layouts/StorefrontLayout';
import { Product } from '@/types/inventory';
import { getProductAvailability, getProductDisplayPrice } from '@/lib/pricing';

interface StorefrontProductCardProps {
    shop: StorefrontShop;
    product: Product & {
        media?: Array<{ original_url: string }>;
        variants_sum_stock_quantity?: number | string | null;
        variants_sum_pending_stock?: number | string | null;
    };
    index?: number;
}

export default function StorefrontProductCard({ shop, product, index = 0 }: StorefrontProductCardProps) {
    const img = product.image_url || product.media?.[0]?.original_url;
    const currency = shop.currency_code || 'MMK';
    const { regularPrice, effectivePrice, hasPromo, bundleTiersAsc } = getProductDisplayPrice(product);
    const availability = getProductAvailability(product);
    const firstBundle = bundleTiersAsc[0];

    return (
        <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.35, delay: Math.min(index, 8) * 0.04 }}
            className="group flex flex-col"
        >
            <Link
                href={`/${shop.slug}/products/${product.id}`}
                style={{ backgroundColor: 'var(--store-card)' }}
                className="relative aspect-[4/5] rounded-2xl overflow-hidden mb-3 border border-white/10 flex items-center justify-center shadow-md"
            >
                {img ? (
                    <img
                        src={img}
                        alt={product.name}
                        className={`w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500 ${
                            availability.status === 'sold_out' ? 'opacity-60 grayscale-[35%]' : ''
                        }`}
                    />
                ) : (
                    <div className="w-full h-full flex items-center justify-center opacity-40 text-white">
                        <ShoppingBag className="w-10 h-10" />
                    </div>
                )}

                <div className="absolute top-2.5 left-2.5 right-2.5 flex flex-wrap items-start justify-between gap-1.5 pointer-events-none">
                    <div className="flex flex-wrap gap-1.5">
                        {product.category && (
                            <span className="bg-black/65 backdrop-blur-md text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                                {product.category.name}
                            </span>
                        )}
                        {availability.status === 'preorder' && (
                            <span className="bg-amber-500/95 text-black text-[10px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider shadow-xs">
                                Pre-Order
                            </span>
                        )}
                        {availability.status === 'sold_out' && (
                            <span className="bg-zinc-900/90 text-zinc-200 border border-white/15 text-[10px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider shadow-xs">
                                Sold Out
                            </span>
                        )}
                    </div>

                    {hasPromo && (
                        <span className="bg-rose-600 text-white text-[10px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider shadow-xs">
                            SALE
                        </span>
                    )}
                </div>

                {firstBundle && (
                    <div className="absolute bottom-2.5 left-2.5 right-2.5 pointer-events-none">
                        <span
                            style={{ backgroundColor: 'var(--store-accent)', color: 'var(--store-bg)' }}
                            className="inline-block text-[10px] font-black px-2.5 py-1 rounded-full shadow-md max-w-full truncate"
                        >
                            🔥 {firstBundle.quantity} for {Math.round(firstBundle.price).toLocaleString()} {currency}
                        </span>
                    </div>
                )}
            </Link>

            <div className="flex flex-col gap-1">
                <Link
                    href={`/${shop.slug}/products/${product.id}`}
                    className="font-bold text-sm sm:text-base hover:underline truncate text-[var(--store-text)]"
                >
                    {product.name}
                </Link>
                <div className="flex items-baseline gap-2 flex-wrap">
                    <span className="text-xs sm:text-sm font-black text-[var(--store-text)]">
                        {Math.round(effectivePrice).toLocaleString()} {currency}
                    </span>
                    {hasPromo && (
                        <span className="text-[11px] sm:text-xs line-through opacity-50 text-[var(--store-text)]">
                            {Math.round(regularPrice).toLocaleString()} {currency}
                        </span>
                    )}
                </div>
            </div>
        </motion.div>
    );
}

