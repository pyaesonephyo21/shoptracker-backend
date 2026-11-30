import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { FormattedNumberInput } from '@/components/ui/formatted-number-input';
import { ChevronDown, ChevronUp, Plus, Tag, Trash2 } from 'lucide-react';

export interface BundleTierFormItem {
    quantity: number | string;
    price: number | string;
}

interface ProductPromoFieldsProps {
    promoPrice: number | string;
    onPromoPriceChange: (value: string) => void;
    promoPriceError?: string;
    bundleTiers: BundleTierFormItem[];
    onBundleTiersChange: (tiers: BundleTierFormItem[]) => void;
    errors?: Record<string, string>;
}

export default function ProductPromoFields({
    promoPrice,
    onPromoPriceChange,
    promoPriceError,
    bundleTiers,
    onBundleTiersChange,
    errors = {},
}: ProductPromoFieldsProps) {
    const hasInitialPromo = Boolean(promoPrice) || bundleTiers.length > 0;
    const [isExpanded, setIsExpanded] = useState(hasInitialPromo);

    const handleAddTier = () => {
        setIsExpanded(true);
        const maxQty = bundleTiers.reduce((max, t) => Math.max(max, Number(t.quantity) || 0), 1);
        onBundleTiersChange([
            ...bundleTiers,
            { quantity: maxQty + 1, price: '' },
        ]);
    };

    const handleUpdateTier = (index: number, field: keyof BundleTierFormItem, value: string) => {
        const next = [...bundleTiers];
        next[index] = { ...next[index], [field]: value };
        onBundleTiersChange(next);
    };

    const handleRemoveTier = (index: number) => {
        onBundleTiersChange(bundleTiers.filter((_, i) => i !== index));
    };

    return (
        <div className="mt-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/40 overflow-hidden">
            <button
                type="button"
                onClick={() => setIsExpanded((prev) => !prev)}
                className="w-full px-4 py-3.5 flex items-center justify-between text-left hover:bg-zinc-100/70 dark:hover:bg-zinc-800/40 transition-colors"
            >
                <div className="flex items-center gap-2.5 min-w-0">
                    <Tag className="w-4 h-4 text-zinc-500 shrink-0" />
                    <div className="flex flex-col min-w-0">
                        <span className="text-xs font-bold uppercase tracking-wider text-zinc-900 dark:text-zinc-100">
                            Promotions &amp; Bundle Pricing (Optional)
                        </span>
                        <span className="text-[11px] text-zinc-500 truncate">
                            {hasInitialPromo
                                ? `${promoPrice ? `Promo: ${Number(promoPrice).toLocaleString()} MMK` : ''}${promoPrice && bundleTiers.length > 0 ? ' • ' : ''}${bundleTiers.length > 0 ? `${bundleTiers.length} bundle tier(s)` : ''}`
                                : 'Add single-item sale price or mix-and-match bundle deals'}
                        </span>
                    </div>
                </div>
                {isExpanded ? <ChevronUp className="w-4 h-4 text-zinc-400 shrink-0" /> : <ChevronDown className="w-4 h-4 text-zinc-400 shrink-0" />}
            </button>

            {isExpanded && (
                <div className="px-4 pb-4 pt-2 border-t border-zinc-200 dark:border-zinc-800 flex flex-col gap-5">
                    <div className="flex flex-col gap-1.5">
                        <Label htmlFor="promo_price">Promo / Sale Price (Optional)</Label>
                        <FormattedNumberInput
                            id="promo_price"
                            min="0"
                            placeholder="e.g. 7,000"
                            value={promoPrice}
                            onChange={onPromoPriceChange}
                            className="bg-white dark:bg-zinc-950"
                        />
                        <span className="text-[11px] text-zinc-500">
                            Shows regular price crossed out on the storefront and auto-applies to single-unit orders.
                        </span>
                        {promoPriceError && <span className="text-red-500 text-xs">{promoPriceError}</span>}
                    </div>

                    <div className="flex flex-col gap-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div>
                                <Label>Quantity Bundle Deals (Mix &amp; Match Variants)</Label>
                                <p className="text-[11px] text-zinc-500 mt-0.5">
                                    Automatically combines variants of this product (e.g. 2 for 15,000 MMK).
                                </p>
                            </div>
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={handleAddTier}
                                className="h-8 text-xs font-bold shrink-0 self-start sm:self-auto"
                            >
                                <Plus className="w-3.5 h-3.5 mr-1" /> Add Bundle Tier
                            </Button>
                        </div>

                        {bundleTiers.length > 0 && (
                            <div className="flex flex-col gap-2.5">
                                {bundleTiers.map((tier, index) => {
                                    const qtyErr = errors[`bundle_tiers.${index}.quantity`];
                                    const priceErr = errors[`bundle_tiers.${index}.price`];

                                    return (
                                        <div key={index} className="flex flex-col gap-1 p-3 rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
                                            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                                                <div className="w-24 shrink-0">
                                                    <Input
                                                        type="number"
                                                        min="2"
                                                        placeholder="Qty"
                                                        value={tier.quantity}
                                                        onChange={(e) => handleUpdateTier(index, 'quantity', e.target.value)}
                                                        aria-label={`Bundle tier ${index + 1} quantity`}
                                                    />
                                                </div>
                                                <span className="text-xs font-semibold text-zinc-500 whitespace-nowrap">
                                                    items for
                                                </span>
                                                <div className="flex-1 min-w-[120px]">
                                                    <FormattedNumberInput
                                                        min="0"
                                                        placeholder="Total price (MMK)"
                                                        value={tier.price}
                                                        onChange={(val) => handleUpdateTier(index, 'price', val)}
                                                        aria-label={`Bundle tier ${index + 1} price`}
                                                    />
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemoveTier(index)}
                                                    className="p-2 text-zinc-400 hover:text-red-500 rounded-md hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors shrink-0"
                                                    title="Remove tier"
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            </div>
                                            {(qtyErr || priceErr) && (
                                                <div className="flex flex-col gap-0.5 mt-1">
                                                    {qtyErr && <span className="text-red-500 text-xs">{qtyErr}</span>}
                                                    {priceErr && <span className="text-red-500 text-xs">{priceErr}</span>}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                        {errors.bundle_tiers && <span className="text-red-500 text-xs">{errors.bundle_tiers}</span>}
                    </div>
                </div>
            )}
        </div>
    );
}

