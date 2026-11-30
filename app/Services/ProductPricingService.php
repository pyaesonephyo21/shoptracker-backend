<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\Product;
use App\Models\ProductVariant;

class ProductPricingService
{
    /**
     * Apply product-level single-item promos and greedy mix-and-match bundle deals
     * to cart items that do not already carry a manual discount.
     *
     * @param  array<int, array<string, mixed>>  $items
     * @return array<int, array<string, mixed>>
     */
    public function applyProductPromotionsToCartItems(int $shopId, array $items): array
    {
        if (empty($items)) {
            return $items;
        }

        $variantIds = array_values(array_unique(array_filter(array_map(
            static fn (array $item): int => (int) ($item['product_variant_id'] ?? 0),
            $items
        ))));

        if (empty($variantIds)) {
            return $items;
        }

        $variants = ProductVariant::query()
            ->with(['product' => static fn ($query) => $query->withoutGlobalScope('shop')])
            ->whereIn('id', $variantIds)
            ->get()
            ->keyBy('id');

        $groupedIndices = [];

        foreach ($items as $index => $item) {
            $hasExplicitDiscount = ! empty($item['discount_type']) && $item['discount_type'] !== 'none';
            if ($hasExplicitDiscount) {
                continue;
            }

            $qty = (int) ($item['quantity'] ?? 0);
            if ($qty <= 0) {
                continue;
            }

            $variantId = (int) ($item['product_variant_id'] ?? 0);
            $variant = $variants->get($variantId);

            if (! $variant || ! $variant->product || (int) $variant->product->shop_id !== $shopId) {
                continue;
            }

            $groupedIndices[$variant->product_id][] = $index;
        }

        foreach ($groupedIndices as $indices) {
            $firstVariant = $variants->get((int) $items[$indices[0]]['product_variant_id']);
            if (! $firstVariant || ! $firstVariant->product) {
                continue;
            }

            /** @var Product $product */
            $product = $firstVariant->product;
            $tiers = $this->normalizeBundleTiers($product->bundle_tiers);

            $totalQty = 0;
            $itemPricing = [];

            foreach ($indices as $index) {
                $variant = $variants->get((int) $items[$index]['product_variant_id']);
                $qty = (int) ($items[$index]['quantity'] ?? 0);
                $regularPrice = (float) ($variant?->effective_retail_price ?? 0);
                $singlePrice = $this->resolveSinglePromoPrice($product, $regularPrice);

                $totalQty += $qty;
                $itemPricing[$index] = [
                    'qty' => $qty,
                    'regular_price' => $regularPrice,
                    'single_price' => $singlePrice,
                ];
            }

            $remaining = $totalQty;
            $bundleTargetTotal = 0.0;
            $appliedLabels = [];

            foreach ($tiers as $tier) {
                if ($remaining >= $tier['quantity']) {
                    $count = intdiv($remaining, $tier['quantity']);
                    $bundleTargetTotal += $count * $tier['price'];
                    $remaining -= $count * $tier['quantity'];
                    $formattedPrice = number_format($tier['price'], 0, '.', ',');
                    $appliedLabels[] = ($count > 1 ? "{$count}x " : '')."{$tier['quantity']} for {$formattedPrice}";
                }
            }

            $bundledUnitsCount = $totalQty - $remaining;
            $regularOfBundledUnits = 0.0;
            $singlePromoOfBundledUnits = 0.0;

            if ($bundledUnitsCount > 0) {
                $unitsToCount = $bundledUnitsCount;
                foreach ($indices as $index) {
                    if ($unitsToCount <= 0) {
                        break;
                    }
                    $info = $itemPricing[$index];
                    $take = min($info['qty'], $unitsToCount);
                    $regularOfBundledUnits += $take * $info['regular_price'];
                    $singlePromoOfBundledUnits += $take * $info['single_price'];
                    $unitsToCount -= $take;
                }
            }

            if ($bundledUnitsCount > 0 && $bundleTargetTotal >= $singlePromoOfBundledUnits) {
                $bundledUnitsCount = 0;
                $appliedLabels = [];
            }

            $bundleSavings = $bundledUnitsCount > 0
                ? max(0.0, $regularOfBundledUnits - $bundleTargetTotal)
                : 0.0;

            $bundledLeft = $bundledUnitsCount;
            $bundleLabel = ! empty($appliedLabels) ? 'Bundle ('.implode(', ', $appliedLabels).')' : null;

            foreach ($indices as $index) {
                $info = $itemPricing[$index];
                $qty = $info['qty'];
                $regularPrice = $info['regular_price'];
                $singlePrice = $info['single_price'];

                $bundledInItem = min($qty, $bundledLeft);
                $bundledLeft -= $bundledInItem;
                $remainderInItem = $qty - $bundledInItem;

                $itemBundleSavings = ($bundledInItem > 0 && $regularOfBundledUnits > 0)
                    ? $bundleSavings * (($bundledInItem * $regularPrice) / $regularOfBundledUnits)
                    : 0.0;
                $itemPromoSavings = $remainderInItem * max(0.0, $regularPrice - $singlePrice);
                $itemTotalSavings = min($qty * $regularPrice, $itemBundleSavings + $itemPromoSavings);

                if ($itemTotalSavings > 0.009) {
                    $hasPromoRemainder = $remainderInItem > 0 && $singlePrice < $regularPrice;
                    if ($bundledInItem > 0 && $hasPromoRemainder && $bundleLabel !== null) {
                        $reason = "{$bundleLabel} + Promo";
                    } elseif ($bundledInItem > 0 && $bundleLabel !== null) {
                        $reason = $bundleLabel;
                    } else {
                        $reason = 'Promo Price';
                    }

                    $items[$index]['discount_type'] = 'fixed';
                    $items[$index]['discount_value'] = round($itemTotalSavings / $qty, 2);
                    $items[$index]['discount_amount'] = round($itemTotalSavings, 2);
                    $items[$index]['discount_reason'] = $reason;
                } else {
                    $items[$index]['discount_type'] = 'none';
                    $items[$index]['discount_value'] = 0;
                    $items[$index]['discount_amount'] = 0;
                    $items[$index]['discount_reason'] = null;
                }
            }
        }

        return $items;
    }

    private function resolveSinglePromoPrice(Product $product, float $regularPrice): float
    {
        if ($product->promo_price !== null && (float) $product->promo_price > 0 && (float) $product->promo_price < $regularPrice) {
            return (float) $product->promo_price;
        }

        return $regularPrice;
    }

    /**
     * @param  array<int, mixed>|null  $rawTiers
     * @return array<int, array{quantity: int, price: float}>
     */
    private function normalizeBundleTiers(?array $rawTiers): array
    {
        if (empty($rawTiers)) {
            return [];
        }

        $normalized = [];
        foreach ($rawTiers as $tier) {
            if (! is_array($tier)) {
                continue;
            }
            $qty = (int) ($tier['quantity'] ?? 0);
            $price = (float) ($tier['price'] ?? 0);
            if ($qty >= 2 && $price > 0) {
                $normalized[] = [
                    'quantity' => $qty,
                    'price' => $price,
                ];
            }
        }

        usort(
            $normalized,
            static fn (array $a, array $b): int => ($b['quantity'] <=> $a['quantity']) ?: ($a['price'] <=> $b['price'])
        );

        return $normalized;
    }
}

