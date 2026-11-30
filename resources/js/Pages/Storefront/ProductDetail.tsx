import React, { useMemo, useState } from 'react';
import { Head, Link } from '@inertiajs/react';
import StorefrontLayout, { StorefrontShop } from '@/Layouts/StorefrontLayout';
import StorefrontProductCard from '@/components/storefront/StorefrontProductCard';
import { Product, ProductVariant } from '@/types/inventory';
import {
    calculateCartPromotions,
    calculateLineTotal,
    getProductAvailability,
    getProductDisplayPrice,
    getVariantAvailability,
    normalizeBundleTiers,
} from '@/lib/pricing';
import { useStorefrontCart } from '@/lib/storefrontCart';
import { ArrowLeft, Check, Minus, Plus, ShoppingBag, Sparkles, Tag } from 'lucide-react';
import { motion } from 'motion/react';

interface StorefrontMediaItem {
    id?: number;
    original_url: string;
}

interface StorefrontProduct extends Product {
    media?: StorefrontMediaItem[];
    variants_sum_stock_quantity?: number | string | null;
    variants_sum_pending_stock?: number | string | null;
    variants?: Array<ProductVariant & { media?: StorefrontMediaItem[] }>;
}

interface ProductDetailProps {
    shop: StorefrontShop;
    product: StorefrontProduct;
    relatedProducts: StorefrontProduct[];
}

export default function ProductDetail({ shop, product, relatedProducts }: ProductDetailProps) {
    const currency = shop.currency_code || 'MMK';
    const activeVariants = useMemo(
        () => (product.variants || []).filter((v) => !v.deleted_at),
        [product.variants]
    );

    const initialVariant = useMemo(() => {
        if (activeVariants.length === 0) return null;
        return activeVariants.find((v) => getVariantAvailability(v).totalAvailable > 0) || activeVariants[0];
    }, [activeVariants]);

    const [selectedVariantId, setSelectedVariantId] = useState<number | null>(initialVariant?.id ?? null);
    const [manualImage, setManualImage] = useState<string | null>(null);
    const [quantity, setQuantity] = useState<number>(1);
    const [addedFeedback, setAddedFeedback] = useState<boolean>(false);
    const { addItem, openDrawer } = useStorefrontCart(shop.slug);

    const selectedVariant = useMemo(
        () => activeVariants.find((v) => v.id === selectedVariantId) || initialVariant,
        [activeVariants, selectedVariantId, initialVariant]
    );

    const selectedAttributes = useMemo(
        () => selectedVariant?.attributes || {},
        [selectedVariant]
    );

    const galleryImages = useMemo(() => {
        const urls = new Set<string>();
        if (product.image_url) urls.add(product.image_url);
        for (const m of product.media || []) {
            if (m.original_url) urls.add(m.original_url);
        }
        for (const v of activeVariants) {
            if (v.image_url) urls.add(v.image_url);
        }
        return Array.from(urls);
    }, [product, activeVariants]);

    const activeImage =
        manualImage ||
        selectedVariant?.image_url ||
        product.image_url ||
        product.media?.[0]?.original_url ||
        null;

    const availability = useMemo(
        () => (selectedVariant ? getVariantAvailability(selectedVariant) : getProductAvailability(product)),
        [selectedVariant, product]
    );

    const maxAllowed = availability.totalAvailable;
    const { regularPrice, effectivePrice, hasPromo, bundleTiersAsc } = useMemo(
        () => getProductDisplayPrice(product, selectedVariant),
        [product, selectedVariant]
    );

    const { liveTotal, regularTotal, totalSavings, appliedReason } = useMemo(() => {
        const safeQty = Math.max(1, quantity);
        if (!selectedVariant) {
            return {
                liveTotal: effectivePrice * safeQty,
                regularTotal: regularPrice * safeQty,
                totalSavings: Math.max(0, (regularPrice - effectivePrice) * safeQty),
                appliedReason: hasPromo ? 'Promo Price' : '',
            };
        }

        const [pricedItem] = calculateCartPromotions(
            [
                {
                    product_variant_id: selectedVariant.id,
                    quantity: safeQty,
                    discount_type: 'none',
                    discount_value: '',
                    discount_reason: '',
                    unit_price_snapshot: regularPrice,
                },
            ],
            [product]
        );

        const total = calculateLineTotal(
            regularPrice,
            safeQty,
            pricedItem.discount_type,
            Number(pricedItem.discount_value) || 0
        );
        const fullTotal = regularPrice * safeQty;

        return {
            liveTotal: total,
            regularTotal: fullTotal,
            totalSavings: Math.max(0, fullTotal - total),
            appliedReason: pricedItem.discount_reason || '',
        };
    }, [selectedVariant, quantity, regularPrice, effectivePrice, hasPromo, product]);

    const handleSelectOptionValue = (optionName: string, value: string) => {
        const nextAttrs = { ...selectedAttributes, [optionName]: value };

        let matched = activeVariants.find((v) => {
            const attrs = v.attributes || {};
            return Object.keys(nextAttrs).every((k) => attrs[k] === nextAttrs[k]);
        });

        if (!matched) {
            matched = activeVariants.find((v) => v.attributes?.[optionName] === value);
        }

        if (matched) {
            handleSelectVariant(matched);
        }
    };

    const handleSelectVariant = (variant: ProductVariant) => {
        setSelectedVariantId(variant.id);
        setManualImage(null);
        setAddedFeedback(false);
        const nextAvail = getVariantAvailability(variant);
        setQuantity((prev) => (nextAvail.totalAvailable > 0 ? Math.min(Math.max(1, prev), nextAvail.totalAvailable) : 1));
    };

    const handleQuantityChange = (nextQty: number) => {
        if (maxAllowed <= 0) return;
        const clamped = Math.min(Math.max(1, nextQty), maxAllowed);
        setQuantity(clamped);
        setAddedFeedback(false);
    };

    const isOptionValueAvailable = (optionName: string, value: string): boolean => {
        return activeVariants.some(
            (v) => v.attributes?.[optionName] === value && getVariantAvailability(v).totalAvailable > 0
        );
    };

    const hasVariantOptions = Boolean(product.variant_options && product.variant_options.length > 0);
    const showFlatVariantList = !hasVariantOptions && activeVariants.length > 1;

    const handleAddToCart = () => {
        if (!selectedVariant || maxAllowed <= 0) {
            return;
        }

        const attrValues = selectedVariant.attributes ? Object.values(selectedVariant.attributes).filter(Boolean) : [];
        const variantLabel = attrValues.length > 0 ? attrValues.join(' / ') : (selectedVariant.sku || '');

        addItem(
            {
                productId: product.id,
                productName: product.name,
                variantId: selectedVariant.id,
                variantLabel,
                sku: selectedVariant.sku || '',
                imageUrl: activeImage,
                unitPrice: regularPrice,
                productRetailPrice: Number(product.retail_price || regularPrice),
                promoPrice: product.promo_price !== null && product.promo_price !== undefined ? Number(product.promo_price) : null,
                bundleTiers: normalizeBundleTiers(product.bundle_tiers),
                inStock: availability.inStock,
                maxAvailable: maxAllowed,
            },
            quantity
        );
        setAddedFeedback(true);
    };

    return (
        <StorefrontLayout shop={shop}>
            <Head title={`${product.name} | ${shop.name}`} />

            <div className="pt-24 sm:pt-32 pb-20 px-4 sm:px-6 md:px-12 max-w-7xl mx-auto w-full">
                {/* Back Navigation */}
                <div className="mb-6">
                    <Link
                        href={`/${shop.slug}/products`}
                        className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold opacity-75 hover:opacity-100 transition-opacity text-[var(--store-text)]"
                    >
                        <ArrowLeft className="w-4 h-4" />
                        <span>Back to Shop</span>
                    </Link>
                </div>

                {/* Main Product Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
                    {/* Left: Image Gallery */}
                    <div className="lg:col-span-6 flex flex-col gap-3">
                        <motion.div
                            key={activeImage || 'fallback'}
                            initial={{ opacity: 0.7 }}
                            animate={{ opacity: 1 }}
                            transition={{ duration: 0.2 }}
                            style={{ backgroundColor: 'var(--store-card)' }}
                            className="relative aspect-[4/5] w-full rounded-3xl overflow-hidden border border-white/10 flex items-center justify-center shadow-xl"
                        >
                            {activeImage ? (
                                <img
                                    src={activeImage}
                                    alt={product.name}
                                    className={`w-full h-full object-cover object-center ${
                                        availability.status === 'sold_out' ? 'opacity-60 grayscale-[35%]' : ''
                                    }`}
                                />
                            ) : (
                                <ShoppingBag className="w-20 h-20 opacity-30 text-[var(--store-text)]" />
                            )}

                            <div className="absolute top-4 left-4 right-4 flex flex-wrap items-start justify-between gap-2 pointer-events-none">
                                <div className="flex flex-wrap gap-2">
                                    {availability.status === 'in_stock' && (
                                        <span className="bg-emerald-500/90 text-black text-[11px] font-black px-3 py-1 rounded-full uppercase tracking-wider shadow-xs">
                                            In Stock ({availability.inStock})
                                        </span>
                                    )}
                                    {availability.status === 'preorder' && (
                                        <span className="bg-amber-500/95 text-black text-[11px] font-black px-3 py-1 rounded-full uppercase tracking-wider shadow-xs">
                                            Pre-Order ({availability.availablePreorder} left)
                                        </span>
                                    )}
                                    {availability.status === 'sold_out' && (
                                        <span className="bg-zinc-900/90 text-zinc-200 border border-white/15 text-[11px] font-black px-3 py-1 rounded-full uppercase tracking-wider shadow-xs">
                                            Sold Out
                                        </span>
                                    )}
                                </div>

                                {hasPromo && (
                                    <span className="bg-rose-600 text-white text-[11px] font-black px-3 py-1 rounded-full uppercase tracking-wider shadow-xs">
                                        SALE
                                    </span>
                                )}
                            </div>
                        </motion.div>

                        {/* Thumbnail Strip */}
                        {galleryImages.length > 1 && (
                            <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar py-1">
                                {galleryImages.map((imgUrl, idx) => {
                                    const isActive = activeImage === imgUrl;
                                    return (
                                        <button
                                            key={idx}
                                            type="button"
                                            onClick={() => setManualImage(imgUrl)}
                                            style={{ backgroundColor: 'var(--store-card)' }}
                                            className={`w-16 h-20 rounded-xl overflow-hidden shrink-0 border-2 transition-all ${
                                                isActive
                                                    ? 'border-[var(--store-accent)] scale-95 shadow-md'
                                                    : 'border-white/10 opacity-70 hover:opacity-100'
                                            }`}
                                        >
                                            <img src={imgUrl} alt={`${product.name} view ${idx + 1}`} className="w-full h-full object-cover" />
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* Right: Product Info & Purchase Controls */}
                    <div className="lg:col-span-6 flex flex-col gap-6">
                        <div>
                            <div className="flex flex-wrap items-center gap-2 mb-2">
                                {product.category && (
                                    <Link
                                        href={`/${shop.slug}/products?category=${product.category.id}`}
                                        className="text-xs font-black uppercase tracking-widest opacity-70 hover:opacity-100 text-[var(--store-text)]"
                                    >
                                        {product.category.name}
                                    </Link>
                                )}
                                {selectedVariant?.sku && (
                                    <span className="text-[11px] font-mono opacity-50 text-[var(--store-text)]">
                                        • SKU: {selectedVariant.sku}
                                    </span>
                                )}
                            </div>

                            <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-[var(--store-text)] leading-tight">
                                {product.name}
                            </h1>

                            {/* Price Header */}
                            <div className="flex items-baseline flex-wrap gap-3 mt-4">
                                <span className="text-2xl sm:text-3xl font-black text-[var(--store-text)]">
                                    {Math.round(effectivePrice).toLocaleString()} {currency}
                                </span>
                                {hasPromo && (
                                    <>
                                        <span className="text-base sm:text-lg line-through opacity-50 text-[var(--store-text)]">
                                            {Math.round(regularPrice).toLocaleString()} {currency}
                                        </span>
                                        <span className="text-xs font-black px-2.5 py-0.5 rounded-full bg-rose-600 text-white">
                                            Save {Math.round(regularPrice - effectivePrice).toLocaleString()} {currency}
                                        </span>
                                    </>
                                )}
                            </div>
                        </div>

                        {/* Bundle Deals Callout */}
                        {bundleTiersAsc.length > 0 && (
                            <div
                                style={{ backgroundColor: 'var(--store-card)' }}
                                className="p-4 rounded-2xl border border-white/15 flex flex-col gap-3"
                            >
                                <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[var(--store-accent)]">
                                    <Sparkles className="w-4 h-4" />
                                    <span>Mix &amp; Match Bundle Deals</span>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    {bundleTiersAsc.map((tier, idx) => {
                                        const canSelectTier = maxAllowed >= tier.quantity;
                                        const isCurrentTier = quantity === tier.quantity;
                                        return (
                                            <button
                                                key={idx}
                                                type="button"
                                                disabled={!canSelectTier}
                                                onClick={() => handleQuantityChange(tier.quantity)}
                                                style={
                                                    isCurrentTier
                                                        ? { backgroundColor: 'var(--store-accent)', color: 'var(--store-bg)' }
                                                        : undefined
                                                }
                                                className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 ${
                                                    isCurrentTier
                                                        ? 'border-transparent shadow-md'
                                                        : canSelectTier
                                                          ? 'border-white/15 bg-white/5 hover:bg-white/10 text-[var(--store-text)]'
                                                          : 'border-white/10 opacity-40 cursor-not-allowed text-[var(--store-text)]'
                                                }`}
                                            >
                                                <Tag className="w-3.5 h-3.5" />
                                                <span>
                                                    Buy {tier.quantity} for {Math.round(tier.price).toLocaleString()} {currency}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                                <p className="text-[11px] opacity-65 text-[var(--store-text)]">
                                    Any variants of this product combine automatically toward bundle tiers.
                                </p>
                            </div>
                        )}

                        {/* Variant Options Selector */}
                        {hasVariantOptions && (
                            <div className="flex flex-col gap-4">
                                {product.variant_options!.map((opt) => (
                                    <div key={opt.name} className="flex flex-col gap-2">
                                        <div className="flex items-center justify-between">
                                            <span className="text-xs font-bold uppercase tracking-wider opacity-70 text-[var(--store-text)]">
                                                {opt.name}
                                            </span>
                                            {selectedAttributes[opt.name] && (
                                                <span className="text-xs font-bold text-[var(--store-text)]">
                                                    {selectedAttributes[opt.name]}
                                                </span>
                                            )}
                                        </div>
                                        <div className="flex flex-wrap gap-2">
                                            {opt.values.map((val) => {
                                                const isSelected = selectedAttributes[opt.name] === val;
                                                const inStock = isOptionValueAvailable(opt.name, val);
                                                return (
                                                    <button
                                                        key={val}
                                                        type="button"
                                                        onClick={() => handleSelectOptionValue(opt.name, val)}
                                                        style={
                                                            isSelected
                                                                ? { backgroundColor: 'var(--store-accent)', color: 'var(--store-bg)' }
                                                                : { backgroundColor: 'var(--store-card)', color: 'var(--store-text)' }
                                                        }
                                                        className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold border transition-all active:scale-95 ${
                                                            isSelected
                                                                ? 'border-transparent shadow-md'
                                                                : 'border-white/15 hover:border-white/40'
                                                        } ${!inStock ? 'opacity-45 line-through' : ''}`}
                                                    >
                                                        {val}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}

                        {/* Fallback Flat Variant Selector (if variants exist without variant_options) */}
                        {showFlatVariantList && (
                            <div className="flex flex-col gap-2">
                                <span className="text-xs font-bold uppercase tracking-wider opacity-70 text-[var(--store-text)]">
                                    Select Option
                                </span>
                                <div className="flex flex-wrap gap-2">
                                    {activeVariants.map((v) => {
                                        const isSelected = selectedVariant?.id === v.id;
                                        const label = Object.values(v.attributes || {}).join(' / ') || v.sku || 'Option';
                                        const vAvail = getVariantAvailability(v);
                                        return (
                                            <button
                                                key={v.id}
                                                type="button"
                                                onClick={() => handleSelectVariant(v)}
                                                style={
                                                    isSelected
                                                        ? { backgroundColor: 'var(--store-accent)', color: 'var(--store-bg)' }
                                                        : { backgroundColor: 'var(--store-card)', color: 'var(--store-text)' }
                                                }
                                                className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold border transition-all active:scale-95 ${
                                                    isSelected ? 'border-transparent shadow-md' : 'border-white/15 hover:border-white/40'
                                                } ${vAvail.totalAvailable <= 0 ? 'opacity-45 line-through' : ''}`}
                                            >
                                                {label}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        {/* Quantity Stepper + Add to Cart CTA */}
                        <div className="flex flex-col gap-3 pt-2">
                            <div className="flex items-center gap-3">
                                <div
                                    style={{ backgroundColor: 'var(--store-card)' }}
                                    className="inline-flex items-center rounded-full border border-white/15 p-1 shrink-0"
                                >
                                    <button
                                        type="button"
                                        disabled={quantity <= 1 || maxAllowed <= 0}
                                        onClick={() => handleQuantityChange(quantity - 1)}
                                        className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-white/10 disabled:opacity-30 transition-colors text-[var(--store-text)]"
                                        aria-label="Decrease quantity"
                                    >
                                        <Minus className="w-4 h-4" />
                                    </button>
                                    <span className="w-10 text-center font-black text-sm text-[var(--store-text)]">
                                        {maxAllowed <= 0 ? 0 : quantity}
                                    </span>
                                    <button
                                        type="button"
                                        disabled={quantity >= maxAllowed || maxAllowed <= 0}
                                        onClick={() => handleQuantityChange(quantity + 1)}
                                        className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-white/10 disabled:opacity-30 transition-colors text-[var(--store-text)]"
                                        aria-label="Increase quantity"
                                    >
                                        <Plus className="w-4 h-4" />
                                    </button>
                                </div>

                                <button
                                    type="button"
                                    disabled={!selectedVariant || maxAllowed <= 0}
                                    onClick={handleAddToCart}
                                    style={
                                        selectedVariant && maxAllowed > 0
                                            ? { backgroundColor: 'var(--store-accent)', color: 'var(--store-bg)' }
                                            : undefined
                                    }
                                    className={`flex-1 h-12 px-6 rounded-full font-black text-sm sm:text-base transition-all flex items-center justify-center gap-2 shadow-xl ${
                                        selectedVariant && maxAllowed > 0
                                            ? 'hover:scale-[1.02] active:scale-[0.98]'
                                            : 'bg-zinc-800 text-zinc-400 cursor-not-allowed opacity-60'
                                    }`}
                                >
                                    {!selectedVariant || maxAllowed <= 0 ? (
                                        <span>Sold Out</span>
                                    ) : availability.status === 'preorder' ? (
                                        <span>Pre-Order — {Math.round(liveTotal).toLocaleString()} {currency}</span>
                                    ) : (
                                        <span>Add to Cart — {Math.round(liveTotal).toLocaleString()} {currency}</span>
                                    )}
                                </button>
                            </div>

                            {/* Live Promo / Bundle Savings Summary */}
                            {totalSavings > 0 && maxAllowed > 0 && (
                                <div className="flex items-center justify-between text-xs px-2">
                                    <span className="font-bold text-emerald-400">
                                        {appliedReason || 'Discount Applied'}
                                    </span>
                                    <span className="text-[var(--store-text)] opacity-80">
                                        <span className="line-through mr-1.5 opacity-60">
                                            {Math.round(regularTotal).toLocaleString()} {currency}
                                        </span>
                                        <strong className="text-emerald-400">
                                            Save {Math.round(totalSavings).toLocaleString()} {currency}
                                        </strong>
                                    </span>
                                </div>
                            )}

                            {addedFeedback && (
                                <div
                                    style={{ backgroundColor: 'var(--store-card)' }}
                                    className="p-3.5 rounded-2xl border border-emerald-500/40 text-xs font-semibold flex items-center justify-between gap-2 text-emerald-400"
                                >
                                    <div className="flex items-center gap-2">
                                        <Check className="w-4 h-4 shrink-0" />
                                        <span>
                                            Added {quantity} &times; {product.name} to your bag.
                                        </span>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={openDrawer}
                                        className="underline underline-offset-4 font-bold shrink-0"
                                    >
                                        View Bag
                                    </button>
                                </div>
                            )}
                        </div>

                        {/* Product Description */}
                        {product.description && (
                            <div className="pt-4 border-t border-white/10">
                                <h2 className="text-xs font-black uppercase tracking-widest opacity-60 mb-2 text-[var(--store-text)]">
                                    Product Details
                                </h2>
                                <p className="text-sm leading-relaxed opacity-85 whitespace-pre-line text-[var(--store-text)]">
                                    {product.description}
                                </p>
                            </div>
                        )}
                    </div>
                </div>

                {/* Related Products */}
                {relatedProducts.length > 0 && (
                    <section className="mt-16 sm:mt-24 pt-12 border-t border-white/10">
                        <div className="flex justify-between items-end mb-8">
                            <div>
                                <span className="text-xs font-black uppercase tracking-widest opacity-60 text-[var(--store-text)] block mb-1">
                                    You Might Also Like
                                </span>
                                <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-[var(--store-text)]">
                                    Related Products
                                </h2>
                            </div>
                            <Link
                                href={`/${shop.slug}/products`}
                                className="text-xs sm:text-sm font-bold hover:underline text-[var(--store-text)]"
                            >
                                View All
                            </Link>
                        </div>

                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6 lg:gap-8">
                            {relatedProducts.map((rel, i) => (
                                <StorefrontProductCard key={rel.id} shop={shop} product={rel} index={i} />
                            ))}
                        </div>
                    </section>
                )}
            </div>
        </StorefrontLayout>
    );
}

