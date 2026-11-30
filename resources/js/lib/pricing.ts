import { BundleTier, Product, ProductVariant } from '@/types/inventory';
import { SaleItemInput } from '@/types/sales';

export type { BundleTier };

export type StockStatus = 'in_stock' | 'preorder' | 'sold_out';

export interface StockAvailability {
    inStock: number;
    availablePreorder: number;
    totalAvailable: number;
    status: StockStatus;
}

export function getVariantAvailability(variant?: {
    stock_quantity?: number | null;
    pending_stock?: number | null;
} | null): StockAvailability {
    const rawStock = Number(variant?.stock_quantity || 0);
    const rawPending = Number(variant?.pending_stock || 0);
    const inStock = Math.max(0, rawStock);
    const availablePreorder = rawStock < 0 ? Math.max(0, rawPending + rawStock) : Math.max(0, rawPending);
    const totalAvailable = inStock + availablePreorder;
    const status: StockStatus = inStock > 0 ? 'in_stock' : availablePreorder > 0 ? 'preorder' : 'sold_out';

    return {
        inStock,
        availablePreorder,
        totalAvailable,
        status,
    };
}

export function getProductAvailability(
    product?: (Product & {
        variants_sum_stock_quantity?: number | string | null;
        variants_sum_pending_stock?: number | string | null;
    }) | null,
): StockAvailability {
    if (!product) {
        return { inStock: 0, availablePreorder: 0, totalAvailable: 0, status: 'sold_out' };
    }

    if (product.variants && product.variants.length > 0) {
        let inStock = 0;
        let availablePreorder = 0;

        for (const variant of product.variants) {
            if (variant.deleted_at) continue;
            const avail = getVariantAvailability(variant);
            inStock += avail.inStock;
            availablePreorder += avail.availablePreorder;
        }

        const totalAvailable = inStock + availablePreorder;
        const status: StockStatus = inStock > 0 ? 'in_stock' : availablePreorder > 0 ? 'preorder' : 'sold_out';

        return { inStock, availablePreorder, totalAvailable, status };
    }

    return getVariantAvailability({
        stock_quantity: Number(product.variants_sum_stock_quantity || 0),
        pending_stock: Number(product.variants_sum_pending_stock || 0),
    });
}

export function getProductDisplayPrice(product: Product, variant?: ProductVariant | null): {
    regularPrice: number;
    effectivePrice: number;
    hasPromo: boolean;
    bundleTiersAsc: BundleTier[];
} {
    const variantPrice = Number(variant?.retail_price || 0);
    const firstActiveVariant = product.variants?.find((v) => !v.deleted_at);
    const fallbackVariantPrice = Number(firstActiveVariant?.retail_price || 0);
    const regularPrice =
        variantPrice > 0
            ? variantPrice
            : Number(product.retail_price || 0) > 0
              ? Number(product.retail_price || 0)
              : fallbackVariantPrice;

    const effectivePrice = resolveSinglePromoPrice(product, regularPrice);
    const hasPromo = effectivePrice < regularPrice && effectivePrice > 0;
    const bundleTiersAsc = normalizeBundleTiers(product.bundle_tiers).sort((a, b) => a.quantity - b.quantity);

    return {
        regularPrice,
        effectivePrice,
        hasPromo,
        bundleTiersAsc,
    };
}

export function normalizeBundleTiers(rawTiers?: BundleTier[] | null): BundleTier[] {
    if (!rawTiers || !Array.isArray(rawTiers)) return [];

    return rawTiers
        .map((tier) => ({
            quantity: Number(tier.quantity) || 0,
            price: Number(tier.price) || 0,
        }))
        .filter((tier) => tier.quantity >= 2 && tier.price > 0)
        .sort((a, b) => b.quantity - a.quantity || a.price - b.price);
}

export function resolveSinglePromoPrice(product: Product, regularPrice: number): number {
    const promo = product.promo_price !== null && product.promo_price !== undefined ? Number(product.promo_price) : 0;
    if (promo > 0 && promo < regularPrice) {
        return promo;
    }
    return regularPrice;
}

export function calculateLineTotal(
    unitPrice: number,
    qty: number,
    discountType: 'none' | 'fixed' | 'percent',
    discountValue: number,
): number {
    if (qty <= 0) return 0;
    const clampedPerUnit =
        discountType === 'fixed'
            ? Math.min(Math.max(0, discountValue), unitPrice)
            : discountType === 'percent'
              ? Math.min(Math.max(0, unitPrice * (discountValue / 100)), unitPrice)
              : 0;

    let totalDiscount = clampedPerUnit * qty;
    if (discountType === 'fixed' && Math.abs(totalDiscount - Math.round(totalDiscount)) <= 0.05) {
        totalDiscount = Math.round(totalDiscount);
        return Math.max(0, unitPrice * qty - totalDiscount);
    }

    return Math.max(0, (unitPrice - clampedPerUnit) * qty);
}

export function productHasPromotions(product?: Product | null): boolean {
    if (!product) return false;
    const hasPromo = product.promo_price !== null && product.promo_price !== undefined && Number(product.promo_price) > 0;
    const hasBundles = normalizeBundleTiers(product.bundle_tiers).length > 0;
    return hasPromo || hasBundles;
}

export function calculateCartPromotions(cartItems: SaleItemInput[], products: Product[]): SaleItemInput[] {
    if (cartItems.length === 0) return cartItems;

    const variantLookup = new Map<number, { product: Product; variant: ProductVariant }>();
    for (const product of products) {
        for (const variant of product.variants || []) {
            variantLookup.set(variant.id, { product, variant });
        }
    }

    const nextCart = cartItems.map((item) => ({ ...item }));
    const groupedIndices = new Map<number, number[]>();

    nextCart.forEach((item, index) => {
        if (item.is_manual_discount) return;
        const qty = Number(item.quantity) || 0;
        if (qty <= 0) return;

        const match = variantLookup.get(item.product_variant_id);
        if (!match) return;

        const list = groupedIndices.get(match.product.id) || [];
        list.push(index);
        groupedIndices.set(match.product.id, list);
    });

    for (const indices of groupedIndices.values()) {
        const firstMatch = variantLookup.get(nextCart[indices[0]].product_variant_id);
        if (!firstMatch) continue;

        const product = firstMatch.product;
        const tiers = normalizeBundleTiers(product.bundle_tiers);

        let totalQty = 0;
        const itemInfo = new Map<number, { qty: number; regularPrice: number; singlePrice: number }>();

        for (const index of indices) {
            const match = variantLookup.get(nextCart[index].product_variant_id);
            const qty = Number(nextCart[index].quantity) || 0;
            const variantPrice = Number(match?.variant.retail_price || 0);
            const regularPrice = variantPrice > 0 ? variantPrice : Number(product.retail_price || nextCart[index].unit_price_snapshot || 0);
            const singlePrice = resolveSinglePromoPrice(product, regularPrice);

            totalQty += qty;
            itemInfo.set(index, { qty, regularPrice, singlePrice });
        }

        let remaining = totalQty;
        let bundleTargetTotal = 0;
        const appliedLabels: string[] = [];

        for (const tier of tiers) {
            if (remaining >= tier.quantity) {
                const count = Math.floor(remaining / tier.quantity);
                bundleTargetTotal += count * tier.price;
                remaining -= count * tier.quantity;
                const formattedPrice = Math.round(tier.price).toLocaleString();
                appliedLabels.push(`${count > 1 ? `${count}x ` : ''}${tier.quantity} for ${formattedPrice}`);
            }
        }

        let bundledUnitsCount = totalQty - remaining;
        let regularOfBundledUnits = 0;
        let singlePromoOfBundledUnits = 0;

        if (bundledUnitsCount > 0) {
            let unitsToCount = bundledUnitsCount;
            for (const index of indices) {
                if (unitsToCount <= 0) break;
                const info = itemInfo.get(index)!;
                const take = Math.min(info.qty, unitsToCount);
                regularOfBundledUnits += take * info.regularPrice;
                singlePromoOfBundledUnits += take * info.singlePrice;
                unitsToCount -= take;
            }
        }

        if (bundledUnitsCount > 0 && bundleTargetTotal >= singlePromoOfBundledUnits) {
            bundledUnitsCount = 0;
            appliedLabels.length = 0;
        }

        const bundleSavings = bundledUnitsCount > 0 ? Math.max(0, regularOfBundledUnits - bundleTargetTotal) : 0;
        let bundledLeft = bundledUnitsCount;
        const bundleLabel = appliedLabels.length > 0 ? `Bundle (${appliedLabels.join(', ')})` : null;

        for (const index of indices) {
            const info = itemInfo.get(index)!;
            const bundledInItem = Math.min(info.qty, bundledLeft);
            bundledLeft -= bundledInItem;
            const remainderInItem = info.qty - bundledInItem;

            const itemBundleSavings =
                bundledInItem > 0 && regularOfBundledUnits > 0
                    ? bundleSavings * ((bundledInItem * info.regularPrice) / regularOfBundledUnits)
                    : 0;
            const itemPromoSavings = remainderInItem * Math.max(0, info.regularPrice - info.singlePrice);
            const itemTotalSavings = Math.min(info.qty * info.regularPrice, itemBundleSavings + itemPromoSavings);

            if (itemTotalSavings > 0.009) {
                const hasPromoRemainder = remainderInItem > 0 && info.singlePrice < info.regularPrice;
                let reason = 'Promo Price';
                if (bundledInItem > 0 && hasPromoRemainder && bundleLabel) {
                    reason = `${bundleLabel} + Promo`;
                } else if (bundledInItem > 0 && bundleLabel) {
                    reason = bundleLabel;
                }

                nextCart[index] = {
                    ...nextCart[index],
                    discount_type: 'fixed',
                    discount_value: Number((itemTotalSavings / info.qty).toFixed(2)),
                    discount_reason: reason,
                };
            } else {
                nextCart[index] = {
                    ...nextCart[index],
                    discount_type: 'none',
                    discount_value: '',
                    discount_reason: '',
                };
            }
        }
    }

    return nextCart;
}
