import React, { createContext, useCallback, useContext, useMemo, useSyncExternalStore } from 'react';
import { calculateCartPromotions, calculateLineTotal } from '@/lib/pricing';
import { Product, ProductVariant } from '@/types/inventory';
import { SaleItemInput } from '@/types/sales';
import { StorefrontCartItem, StorefrontPricedCartItem } from '@/types/storefront';

interface StorefrontCartSnapshot {
    cartsBySlug: Record<string, StorefrontCartItem[]>;
    isDrawerOpen: boolean;
}

const listeners = new Set<() => void>();

let storeSnapshot: StorefrontCartSnapshot = {
    cartsBySlug: {},
    isDrawerOpen: false,
};

function emitChange(): void {
    listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

function getSnapshot(): StorefrontCartSnapshot {
    return storeSnapshot;
}

function storageKeyFor(shopSlug: string): string {
    return `storefront_cart_${shopSlug}`;
}

function readCartFromStorage(shopSlug: string): StorefrontCartItem[] {
    if (typeof window === 'undefined' || !shopSlug) {
        return [];
    }

    try {
        const raw = window.localStorage.getItem(storageKeyFor(shopSlug));
        if (!raw) {
            return [];
        }
        const parsed: unknown = JSON.parse(raw);
        if (!Array.isArray(parsed)) {
            return [];
        }

        return parsed.filter(
            (entry): entry is StorefrontCartItem =>
                typeof entry === 'object' &&
                entry !== null &&
                typeof (entry as StorefrontCartItem).variantId === 'number' &&
                typeof (entry as StorefrontCartItem).productId === 'number' &&
                typeof (entry as StorefrontCartItem).quantity === 'number' &&
                (entry as StorefrontCartItem).quantity > 0
        );
    } catch {
        return [];
    }
}

function getShopItems(snapshot: StorefrontCartSnapshot, shopSlug: string): StorefrontCartItem[] {
    if (!shopSlug) {
        return [];
    }
    if (shopSlug in snapshot.cartsBySlug) {
        return snapshot.cartsBySlug[shopSlug];
    }

    const loaded = readCartFromStorage(shopSlug);
    storeSnapshot = {
        ...storeSnapshot,
        cartsBySlug: {
            ...storeSnapshot.cartsBySlug,
            [shopSlug]: loaded,
        },
    };
    return loaded;
}

function updateShopItems(
    shopSlug: string,
    updater: (prev: StorefrontCartItem[]) => StorefrontCartItem[],
    nextDrawerOpen?: boolean
): void {
    const current = getShopItems(storeSnapshot, shopSlug);
    const updated = updater(current);

    if (typeof window !== 'undefined' && shopSlug) {
        try {
            window.localStorage.setItem(storageKeyFor(shopSlug), JSON.stringify(updated));
        } catch {
            // Ignore storage quota errors cleanly.
        }
    }

    storeSnapshot = {
        cartsBySlug: {
            ...storeSnapshot.cartsBySlug,
            [shopSlug]: updated,
        },
        isDrawerOpen: nextDrawerOpen !== undefined ? nextDrawerOpen : storeSnapshot.isDrawerOpen,
    };
    emitChange();
}

const ShopSlugContext = createContext<string>('');

interface StorefrontCartProviderProps {
    shopSlug: string;
    children: React.ReactNode;
}

export function StorefrontCartProvider({ shopSlug, children }: StorefrontCartProviderProps) {
    return <ShopSlugContext.Provider value={shopSlug}>{children}</ShopSlugContext.Provider>;
}

export interface StorefrontCartApi {
    items: StorefrontCartItem[];
    pricedItems: StorefrontPricedCartItem[];
    totalItemsCount: number;
    regularSubtotal: number;
    finalSubtotal: number;
    totalSavings: number;
    isDrawerOpen: boolean;
    openDrawer: () => void;
    closeDrawer: () => void;
    addItem: (item: Omit<StorefrontCartItem, 'quantity'>, qty?: number) => void;
    updateQuantity: (variantId: number, qty: number) => void;
    removeItem: (variantId: number) => void;
    clearCart: () => void;
}

export function useStorefrontCart(explicitShopSlug?: string): StorefrontCartApi {
    const contextShopSlug = useContext(ShopSlugContext);
    const shopSlug = explicitShopSlug || contextShopSlug;
    const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
    const items = getShopItems(snapshot, shopSlug);

    const openDrawer = useCallback(() => {
        storeSnapshot = { ...storeSnapshot, isDrawerOpen: true };
        emitChange();
    }, []);

    const closeDrawer = useCallback(() => {
        storeSnapshot = { ...storeSnapshot, isDrawerOpen: false };
        emitChange();
    }, []);

    const addItem = useCallback(
        (incoming: Omit<StorefrontCartItem, 'quantity'>, qty = 1) => {
            if (!shopSlug) return;
            const requestedQty = Math.max(1, Math.floor(qty));
            const maxQty = Math.max(1, incoming.maxAvailable);

            updateShopItems(
                shopSlug,
                (prev) => {
                    const existingIndex = prev.findIndex((item) => item.variantId === incoming.variantId);
                    if (existingIndex === -1) {
                        return [...prev, { ...incoming, quantity: Math.min(requestedQty, maxQty) }];
                    }

                    return prev.map((item, idx) =>
                        idx === existingIndex
                            ? { ...incoming, quantity: Math.min(item.quantity + requestedQty, maxQty) }
                            : item
                    );
                },
                true
            );
        },
        [shopSlug]
    );

    const updateQuantity = useCallback(
        (variantId: number, qty: number) => {
            if (!shopSlug) return;
            const nextQty = Math.floor(qty);
            if (nextQty <= 0) {
                updateShopItems(shopSlug, (prev) => prev.filter((item) => item.variantId !== variantId));
                return;
            }

            updateShopItems(shopSlug, (prev) =>
                prev.map((item) =>
                    item.variantId === variantId
                        ? { ...item, quantity: Math.min(nextQty, Math.max(1, item.maxAvailable)) }
                        : item
                )
            );
        },
        [shopSlug]
    );

    const removeItem = useCallback(
        (variantId: number) => {
            if (!shopSlug) return;
            updateShopItems(shopSlug, (prev) => prev.filter((item) => item.variantId !== variantId));
        },
        [shopSlug]
    );

    const clearCart = useCallback(() => {
        if (!shopSlug) return;
        updateShopItems(shopSlug, () => [], false);
    }, [shopSlug]);

    const { pricedItems, totalItemsCount, regularSubtotal, finalSubtotal, totalSavings } = useMemo(() => {
        if (items.length === 0) {
            return {
                pricedItems: [] as StorefrontPricedCartItem[],
                totalItemsCount: 0,
                regularSubtotal: 0,
                finalSubtotal: 0,
                totalSavings: 0,
            };
        }

        const productMap = new Map<number, Product>();

        for (const item of items) {
            const variant: ProductVariant = {
                id: item.variantId,
                product_id: item.productId,
                sku: item.sku,
                attributes: {},
                stock_quantity: item.inStock,
                pending_stock: Math.max(0, item.maxAvailable - item.inStock),
                retail_price: item.unitPrice,
                effective_retail_price: item.unitPrice,
            };

            const existingProduct = productMap.get(item.productId);
            if (existingProduct) {
                existingProduct.variants = [...(existingProduct.variants || []), variant];
            } else {
                productMap.set(item.productId, {
                    id: item.productId,
                    name: item.productName,
                    retail_price: item.productRetailPrice,
                    promo_price: item.promoPrice,
                    bundle_tiers: item.bundleTiers,
                    base_cost: 0,
                    type: 'local',
                    status: 'in_stock',
                    product_variant_id: item.variantId,
                    variant_options: null,
                    variants: [variant],
                });
            }
        }

        const saleInputs: SaleItemInput[] = items.map((item) => ({
            product_variant_id: item.variantId,
            quantity: item.quantity,
            discount_type: 'none',
            discount_value: '',
            discount_reason: '',
            unit_price_snapshot: item.unitPrice,
        }));

        const promoted = calculateCartPromotions(saleInputs, Array.from(productMap.values()));

        let regTotal = 0;
        let netTotal = 0;
        let qtySum = 0;

        const computedItems: StorefrontPricedCartItem[] = items.map((item, idx) => {
            const promo = promoted[idx];
            const regularLine = item.unitPrice * item.quantity;
            const discountedLine = calculateLineTotal(
                item.unitPrice,
                item.quantity,
                promo.discount_type,
                Number(promo.discount_value) || 0
            );
            const savings = Math.max(0, regularLine - discountedLine);

            regTotal += regularLine;
            netTotal += discountedLine;
            qtySum += item.quantity;

            return {
                ...item,
                regularTotal: regularLine,
                lineTotal: discountedLine,
                savings,
                discountReason: promo.discount_reason || '',
                isPreorder: item.quantity > Math.max(0, item.inStock),
            };
        });

        return {
            pricedItems: computedItems,
            totalItemsCount: qtySum,
            regularSubtotal: regTotal,
            finalSubtotal: netTotal,
            totalSavings: Math.max(0, regTotal - netTotal),
        };
    }, [items]);

    return {
        items,
        pricedItems,
        totalItemsCount,
        regularSubtotal,
        finalSubtotal,
        totalSavings,
        isDrawerOpen: snapshot.isDrawerOpen,
        openDrawer,
        closeDrawer,
        addItem,
        updateQuantity,
        removeItem,
        clearCart,
    };
}
