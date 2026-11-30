import React, { useMemo, useState } from 'react';
import AppLayout from '../../Layouts/AppLayout';
import { Head, router, useForm } from '@inertiajs/react';
import { Product } from '@/types/inventory';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { FormattedNumberInput } from '@/components/ui/formatted-number-input';
import { Checkbox } from '@/components/ui/checkbox';
import { twMerge } from 'tailwind-merge';
import { ChevronLeft } from 'lucide-react';

interface VariantAdjustmentRow {
    product_variant_id: number;
    selected: boolean;
    quantity: string;
}

export default function StockAdjustment({ product }: { product: Product }) {
    const allVariants = product.variants || [];
    const activeVariants = useMemo(
        () => allVariants.filter((v) => !v.deleted_at),
        [allVariants]
    );
    const defaultVariantId = activeVariants[0]?.id ?? allVariants[0]?.id ?? null;

    const { data, setData, post, transform, processing, errors, clearErrors } = useForm({
        rows: allVariants.map((v): VariantAdjustmentRow => ({
            product_variant_id: v.id,
            selected: v.id === defaultVariantId,
            quantity: '',
        })),
        reason: 'correction' as 'damage' | 'loss' | 'return' | 'correction',
        action_type: 'add' as 'add' | 'remove',
        note: '',
        batch_pricing_mode: 'new' as 'existing' | 'new',
        selected_batch_id: '',
        unit_cost: '',
        retail_price: '',
        update_variant_retail_price: false,
    });

    const [bulkQuantity, setBulkQuantity] = useState<string>('');

    const selectedRows = useMemo(
        () => data.rows.filter((r) => r.selected),
        [data.rows]
    );
    const isSingleVariantSelected = selectedRows.length === 1;
    const singleSelectedRow = isSingleVariantSelected ? selectedRows[0] : null;
    const singleSelectedVariant = singleSelectedRow
        ? allVariants.find((v) => v.id === singleSelectedRow.product_variant_id)
        : null;

    const variantBatches = singleSelectedVariant?.batches || [];
    const latestBatch = variantBatches[0];
    const defaultUnitCost = latestBatch?.unit_cost ?? 0;
    const defaultRetailPrice =
        latestBatch?.retail_price ?? singleSelectedVariant?.retail_price ?? product.retail_price ?? 0;
    const selectedExistingBatch = variantBatches.find((b) => b.id.toString() === data.selected_batch_id);

    const totalSelectedQty = selectedRows.reduce((sum, r) => sum + (parseInt(r.quantity || '0', 10) || 0), 0);
    const isActionLocked = data.reason !== 'correction';
    const hasAllValidQuantities =
        selectedRows.length > 0 && selectedRows.every((r) => (parseInt(r.quantity || '0', 10) || 0) >= 1);

    const errorBag = errors as Record<string, string>;

    const updateRowsAndSyncMode = (nextRows: VariantAdjustmentRow[]) => {
        const nextSelected = nextRows.filter((r) => r.selected);
        setData((prev) => ({
            ...prev,
            rows: nextRows,
            batch_pricing_mode: nextSelected.length > 1 ? 'new' : prev.batch_pricing_mode,
            selected_batch_id: nextSelected.length === 1 && prev.selected_batch_id ? prev.selected_batch_id : '',
        }));
    };

    const handleReasonChange = (reason: 'damage' | 'loss' | 'return' | 'correction') => {
        setData((prev) => {
            const next = { ...prev, reason };
            if (reason !== 'correction') {
                next.action_type = reason === 'return' ? 'add' : 'remove';
            }
            return next;
        });
    };

    const handleToggleVariant = (variantId: number, checked: boolean) => {
        const nextRows = data.rows.map((row) =>
            row.product_variant_id === variantId ? { ...row, selected: checked } : row
        );
        updateRowsAndSyncMode(nextRows);
        clearErrors();
    };

    const handleRowQuantityChange = (variantId: number, qtyValue: string) => {
        const nextRows = data.rows.map((row) =>
            row.product_variant_id === variantId
                ? {
                      ...row,
                      quantity: qtyValue,
                      selected: qtyValue !== '' && Number(qtyValue) > 0 ? true : row.selected,
                  }
                : row
        );
        updateRowsAndSyncMode(nextRows);
        clearErrors();
    };

    const handleSelectAllActive = () => {
        const activeIds = new Set((activeVariants.length > 0 ? activeVariants : allVariants).map((v) => v.id));
        const nextRows = data.rows.map((row) => ({
            ...row,
            selected: activeIds.has(row.product_variant_id),
        }));
        updateRowsAndSyncMode(nextRows);
        clearErrors();
    };

    const handleClearSelection = () => {
        const nextRows = data.rows.map((row) => ({
            ...row,
            selected: false,
        }));
        updateRowsAndSyncMode(nextRows);
        clearErrors();
    };

    const handleApplyBulkQuantity = () => {
        const parsed = parseInt(bulkQuantity, 10);
        if (!parsed || parsed < 1) return;
        const nextRows = data.rows.map((row) =>
            row.selected ? { ...row, quantity: String(parsed) } : row
        );
        setData('rows', nextRows);
        clearErrors();
    };

    const handleModeChange = (mode: 'existing' | 'new') => {
        if (mode === 'existing' && !isSingleVariantSelected) return;
        setData((prev) => {
            const next = { ...prev, batch_pricing_mode: mode };
            if (mode === 'existing' && !prev.selected_batch_id && variantBatches.length > 0) {
                next.selected_batch_id = variantBatches[0].id.toString();
            }
            return next;
        });
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();

        transform((currentData) => ({
            reason: currentData.reason,
            action_type: currentData.action_type,
            note: currentData.note,
            batch_pricing_mode: currentData.batch_pricing_mode,
            selected_batch_id: currentData.selected_batch_id,
            unit_cost: currentData.unit_cost,
            retail_price: currentData.retail_price,
            update_variant_retail_price: currentData.update_variant_retail_price,
            items: currentData.rows
                .filter((r) => r.selected)
                .map((r) => ({
                    product_variant_id: r.product_variant_id,
                    quantity: r.quantity === '' ? '' : Number(r.quantity),
                })),
        }));

        post(`/inventory/${product.id}/adjust`, {
            replace: true,
            preserveScroll: (page) => Object.keys(page.props.errors || {}).length > 0,
        });
    };

    const handleCancel = () => {
        if (typeof window !== 'undefined' && window.history.length > 1 && document.referrer && document.referrer.includes(window.location.host)) {
            window.history.back();
        } else {
            router.visit(`/inventory/${product.id}`);
        }
    };

    const ReasonButton = ({ type, label }: { type: typeof data.reason; label: string }) => {
        const isSelected = data.reason === type;
        return (
            <button
                type="button"
                onClick={() => handleReasonChange(type)}
                className={twMerge(
                    'flex-1 py-4 px-2 rounded-xl border-2 transition-colors flex items-center justify-center',
                    isSelected
                        ? 'border-black bg-black text-white dark:border-white dark:bg-white dark:text-black'
                        : 'border-zinc-200 bg-transparent text-zinc-400 dark:border-zinc-800'
                )}
            >
                <span className="text-[10px] font-bold uppercase tracking-widest">{label}</span>
            </button>
        );
    };

    const ActionToggleButton = ({ type, label }: { type: 'add' | 'remove'; label: string }) => {
        const isSelected = data.action_type === type;
        const activeColor =
            type === 'add' ? 'border-green-600 bg-green-600 text-white' : 'border-red-600 bg-red-600 text-white';
        const inactiveColor = 'border-zinc-200 bg-transparent text-zinc-400 dark:border-zinc-800';
        const opacity = isActionLocked && !isSelected ? 'opacity-30 cursor-not-allowed' : 'opacity-100';

        return (
            <button
                type="button"
                onClick={() => !isActionLocked && setData('action_type', type)}
                disabled={isActionLocked}
                className={twMerge(
                    'flex-1 py-4 rounded-xl border-2 transition-all flex items-center justify-center',
                    opacity,
                    isSelected ? activeColor : inactiveColor
                )}
            >
                <span className="text-[10px] font-bold uppercase tracking-widest">{label}</span>
            </button>
        );
    };

    const ModeButton = ({
        mode,
        label,
        sublabel,
        disabled = false,
    }: {
        mode: 'existing' | 'new';
        label: string;
        sublabel?: string;
        disabled?: boolean;
    }) => {
        const isSelected = data.batch_pricing_mode === mode;
        return (
            <button
                type="button"
                disabled={disabled}
                onClick={() => handleModeChange(mode)}
                className={twMerge(
                    'flex-1 p-3 rounded-xl border-2 transition-all flex flex-col items-center justify-center text-center gap-0.5',
                    disabled && 'opacity-40 cursor-not-allowed',
                    isSelected
                        ? 'border-black bg-black text-white dark:border-white dark:bg-white dark:text-black shadow-sm'
                        : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-zinc-600 dark:text-zinc-400 hover:border-zinc-300 dark:hover:border-zinc-700'
                )}
            >
                <span className="text-xs font-bold uppercase tracking-wider">{label}</span>
                {sublabel && (
                    <span className={twMerge('text-[10px]', isSelected ? 'text-zinc-300 dark:text-zinc-600' : 'text-zinc-400')}>
                        {sublabel}
                    </span>
                )}
            </button>
        );
    };

    const singleAdjustmentQty = singleSelectedRow ? parseInt(singleSelectedRow.quantity || '0', 10) || 0 : 0;

    return (
        <AppLayout title={`Adjust Stock: ${product.name}`} backUrl={`/inventory/${product.id}`} hideBottomNav>
            <Head title="Adjust Stock" />

            <div className="flex flex-col max-w-xl mx-auto w-full pb-20">
                <div className="border-b border-zinc-100 dark:border-zinc-800 pb-4 mb-8 flex justify-between items-center">
                    <div className="flex items-center gap-4">
                        <button
                            onClick={handleCancel}
                            type="button"
                            className="hidden md:flex items-center justify-center w-9 h-9 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-black dark:hover:text-white transition-colors"
                            aria-label="Back to Product"
                        >
                            <ChevronLeft className="w-5 h-5" />
                        </button>
                        <div>
                            <h1 className="text-2xl font-black text-black dark:text-white tracking-tight">Adjust Stock</h1>
                        </div>
                    </div>
                </div>

                <form onSubmit={handleSubmit} className="flex flex-col gap-8">
                    <div className="flex flex-col gap-3">
                        <Label className="text-xs font-bold text-zinc-400 uppercase tracking-widest mb-1">Reason</Label>
                        <div className="flex flex-wrap gap-3">
                            <ReasonButton type="damage" label="Damage" />
                            <ReasonButton type="loss" label="Loss" />
                            <ReasonButton type="return" label="Return" />
                            <ReasonButton type="correction" label="Correction" />
                        </div>
                        {errors.reason && <span className="text-red-500 text-xs">{errors.reason}</span>}
                    </div>

                    <div className="flex flex-col gap-3">
                        <Label className="text-xs font-bold text-zinc-400 uppercase tracking-widest mb-1">Impact</Label>
                        <div className="flex gap-4">
                            <ActionToggleButton type="add" label="+ Add Stock" />
                            <ActionToggleButton type="remove" label="- Remove Stock" />
                        </div>
                    </div>

                    {/* Product & Multi-Variant Selection + Quantities */}
                    <div className="flex flex-col gap-4 p-4 sm:p-5 bg-zinc-50 dark:bg-zinc-900 rounded-2xl border border-zinc-100 dark:border-zinc-800">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div>
                                <h2 className="text-lg font-black text-black dark:text-white">{product.name}</h2>
                                <span className="text-xs text-zinc-500">
                                    Selected {selectedRows.length} of {allVariants.length} variant(s)
                                </span>
                            </div>

                            {allVariants.length > 1 && (
                                <div className="flex items-center gap-2">
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={handleSelectAllActive}
                                        className="h-8 text-[11px] font-bold"
                                    >
                                        Select All
                                    </Button>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={handleClearSelection}
                                        className="h-8 text-[11px] font-bold"
                                    >
                                        Clear
                                    </Button>
                                </div>
                            )}
                        </div>

                        {allVariants.length > 1 && selectedRows.length > 1 && (
                            <div className="flex items-center gap-2 p-2.5 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
                                <Input
                                    type="number"
                                    min="1"
                                    value={bulkQuantity}
                                    onChange={(e) => setBulkQuantity(e.target.value)}
                                    placeholder="Set qty for all selected..."
                                    className="h-9 text-sm flex-1"
                                />
                                <Button
                                    type="button"
                                    variant="secondary"
                                    size="sm"
                                    onClick={handleApplyBulkQuantity}
                                    disabled={!bulkQuantity || parseInt(bulkQuantity, 10) < 1}
                                    className="h-9 px-3 text-xs font-bold shrink-0"
                                >
                                    Apply ({selectedRows.length})
                                </Button>
                            </div>
                        )}

                        <div className="flex flex-col gap-2">
                            {allVariants.map((v) => {
                                const row = data.rows.find((r) => r.product_variant_id === v.id)!;
                                const selectedIndex = selectedRows.findIndex((r) => r.product_variant_id === v.id);
                                const rowQty = parseInt(row.quantity || '0', 10) || 0;
                                const nextStock =
                                    data.action_type === 'add' ? v.stock_quantity + rowQty : v.stock_quantity - rowQty;
                                const label = Object.values(v.attributes || {}).join(' / ') || 'Default';
                                const qtyError = selectedIndex >= 0 ? errorBag[`items.${selectedIndex}.quantity`] : undefined;
                                const variantError =
                                    selectedIndex >= 0 ? errorBag[`items.${selectedIndex}.product_variant_id`] : undefined;

                                return (
                                    <div
                                        key={v.id}
                                        className={twMerge(
                                            'flex flex-col gap-1.5 p-3 rounded-xl border transition-colors bg-white dark:bg-zinc-950',
                                            row.selected
                                                ? 'border-black dark:border-white'
                                                : 'border-zinc-200 dark:border-zinc-800 opacity-75'
                                        )}
                                    >
                                        <div className="flex items-center justify-between gap-3">
                                            <label className="flex items-center gap-3 flex-1 min-w-0 cursor-pointer select-none">
                                                <Checkbox
                                                    checked={row.selected}
                                                    onCheckedChange={(checked) => handleToggleVariant(v.id, !!checked)}
                                                />
                                                <div className="flex flex-col min-w-0">
                                                    <div className="flex items-center gap-1.5 flex-wrap">
                                                        <span className="font-bold text-sm text-black dark:text-white truncate">
                                                            {label}
                                                        </span>
                                                        {v.deleted_at && (
                                                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-zinc-200 dark:bg-zinc-800 text-zinc-500">
                                                                Archived
                                                            </span>
                                                        )}
                                                    </div>
                                                    <span className="text-[11px] text-zinc-500 truncate">
                                                        {v.sku || 'No SKU'} • Stock:{' '}
                                                        <strong className="text-zinc-800 dark:text-zinc-200">{v.stock_quantity}</strong>
                                                        {row.selected && rowQty > 0 && (
                                                            <span
                                                                className={twMerge(
                                                                    'ml-1 font-bold',
                                                                    data.action_type === 'add'
                                                                        ? 'text-green-600'
                                                                        : nextStock < 0
                                                                          ? 'text-red-600'
                                                                          : 'text-orange-500'
                                                                )}
                                                            >
                                                                → {nextStock}
                                                            </span>
                                                        )}
                                                    </span>
                                                </div>
                                            </label>

                                            <div className="w-24 shrink-0">
                                                <Input
                                                    type="number"
                                                    min="1"
                                                    placeholder="Qty"
                                                    value={row.quantity}
                                                    onChange={(e) => handleRowQuantityChange(v.id, e.target.value)}
                                                    className="h-9 text-center font-bold"
                                                    aria-label={`Quantity for ${label}`}
                                                />
                                            </div>
                                        </div>

                                        {(qtyError || variantError) && (
                                            <span className="text-red-500 text-xs pl-7">{qtyError || variantError}</span>
                                        )}
                                    </div>
                                );
                            })}
                        </div>

                        {errorBag.items && <span className="text-red-500 text-xs font-semibold">{errorBag.items}</span>}

                        <span className="text-xs text-zinc-500">
                            This will {data.action_type === 'add' ? 'ADD' : 'REMOVE'} <strong>{totalSelectedQty}</strong> item(s) across{' '}
                            <strong>{selectedRows.length}</strong> variant(s).
                        </span>
                    </div>

                    {/* Batch Pricing & Allocation (Only for Adding Stock) */}
                    {data.action_type === 'add' && (
                        <div className="flex flex-col gap-5 p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50">
                            <div className="flex flex-col gap-1">
                                <div className="flex items-center justify-between gap-2">
                                    <h3 className="text-xs font-bold text-zinc-900 dark:text-zinc-100 uppercase tracking-wider">
                                        Batch Allocation &amp; Pricing
                                    </h3>
                                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                                        No Cashflow Impact
                                    </span>
                                </div>
                                <p className="text-[11px] text-zinc-500">
                                    Create a new batch or top up an existing batch. Zero cash is deducted from finance.
                                </p>
                            </div>

                            {/* Mode Selector: New Batch & Existing Batch */}
                            <div className="flex flex-col sm:flex-row gap-2">
                                <ModeButton
                                    mode="new"
                                    label="New Batch"
                                    sublabel="Create new batch"
                                />
                                <ModeButton
                                    mode="existing"
                                    label="Existing Batch"
                                    sublabel={
                                        !isSingleVariantSelected
                                            ? 'Single variant only'
                                            : variantBatches.length > 0
                                              ? 'Top up chosen'
                                              : 'None'
                                    }
                                    disabled={!isSingleVariantSelected}
                                />
                            </div>
                            {errorBag.batch_pricing_mode && (
                                <span className="text-red-500 text-xs">{errorBag.batch_pricing_mode}</span>
                            )}

                            {/* Mode 1: New Batch Creation */}
                            {data.batch_pricing_mode === 'new' && (
                                <div className="flex flex-col gap-4">
                                    <div className="p-3 rounded-lg bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/60 dark:border-blue-900/40 text-[11px] text-blue-800 dark:text-blue-300">
                                        {isSingleVariantSelected
                                            ? 'Creates a new batch record. Leave cost or retail price blank to use the latest batch/catalog pricing.'
                                            : 'Creates a new batch for each selected variant. Leave fields blank to use each variant’s latest cost & catalog retail price automatically.'}
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div className="flex flex-col gap-2">
                                            <div className="flex justify-between items-center">
                                                <Label htmlFor="unit_cost" className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                                                    Base Cost / Unit (MMK)
                                                </Label>
                                                {isSingleVariantSelected && defaultUnitCost > 0 && (
                                                    <span className="text-[10px] text-zinc-400">
                                                        Ref: {Math.round(defaultUnitCost).toLocaleString()}
                                                    </span>
                                                )}
                                            </div>
                                            <FormattedNumberInput
                                                id="unit_cost"
                                                value={data.unit_cost}
                                                onChange={(val) => {
                                                    setData('unit_cost', val);
                                                    clearErrors('unit_cost');
                                                }}
                                                placeholder={
                                                    isSingleVariantSelected && defaultUnitCost > 0
                                                        ? `Default: ${Math.round(defaultUnitCost).toLocaleString()}`
                                                        : 'Auto / 0'
                                                }
                                                className="bg-white dark:bg-zinc-950 h-12"
                                            />
                                            {errors.unit_cost && <span className="text-red-500 text-xs">{errors.unit_cost}</span>}
                                        </div>

                                        <div className="flex flex-col gap-2">
                                            <div className="flex justify-between items-center">
                                                <Label htmlFor="retail_price" className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                                                    Retail Price / Unit (MMK)
                                                </Label>
                                                {isSingleVariantSelected && defaultRetailPrice > 0 && (
                                                    <span className="text-[10px] text-zinc-400">
                                                        Ref: {Math.round(defaultRetailPrice).toLocaleString()}
                                                    </span>
                                                )}
                                            </div>
                                            <FormattedNumberInput
                                                id="retail_price"
                                                value={data.retail_price}
                                                onChange={(val) => {
                                                    setData('retail_price', val);
                                                    clearErrors('retail_price');
                                                }}
                                                placeholder={
                                                    isSingleVariantSelected && defaultRetailPrice > 0
                                                        ? `Default: ${Math.round(defaultRetailPrice).toLocaleString()}`
                                                        : 'Auto / Catalog'
                                                }
                                                className="bg-white dark:bg-zinc-950 h-12"
                                            />
                                            {errors.retail_price && <span className="text-red-500 text-xs">{errors.retail_price}</span>}
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* Mode 2: Existing Batch Selection (Single Variant Only) */}
                            {data.batch_pricing_mode === 'existing' && isSingleVariantSelected && (
                                <div className="flex flex-col gap-3">
                                    {variantBatches.length > 0 ? (
                                        <>
                                            <div className="flex flex-col gap-1.5">
                                                <Label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                                                    Select Batch to Top Up
                                                </Label>
                                                <Select
                                                    value={data.selected_batch_id}
                                                    onValueChange={(val) => {
                                                        setData('selected_batch_id', val ?? '');
                                                        clearErrors('selected_batch_id');
                                                    }}
                                                >
                                                    <SelectTrigger className="w-full bg-white dark:bg-zinc-950 h-12">
                                                        <SelectValue placeholder="Choose a batch...">
                                                            {selectedExistingBatch
                                                                ? `Batch #${selectedExistingBatch.id} • ${Math.round(selectedExistingBatch.unit_cost).toLocaleString()} MMK cost • ${new Date(selectedExistingBatch.created_at).toLocaleDateString()}`
                                                                : 'Choose a batch...'}
                                                        </SelectValue>
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        {variantBatches.map((b) => {
                                                            const sourceLabel = b.reference?.batch_name
                                                                ? `PO: ${b.reference.batch_name}`
                                                                : b.reference_type?.includes('StockAdjustment')
                                                                  ? 'Adjustment'
                                                                  : b.reference_type === 'legacy'
                                                                    ? 'Legacy Stock'
                                                                    : `Batch #${b.id}`;
                                                            return (
                                                                <SelectItem key={b.id} value={b.id.toString()}>
                                                                    Batch #{b.id} ({sourceLabel}) • {Math.round(b.unit_cost).toLocaleString()} MMK cost • {b.remaining_quantity}/{b.initial_quantity} left
                                                                </SelectItem>
                                                            );
                                                        })}
                                                    </SelectContent>
                                                </Select>
                                                {errors.selected_batch_id && (
                                                    <span className="text-red-500 text-xs">{errors.selected_batch_id}</span>
                                                )}
                                            </div>

                                            {selectedExistingBatch && (
                                                <div className="p-4 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 flex flex-col gap-2.5 text-xs">
                                                    <div className="flex items-center justify-between bg-zinc-100/60 dark:bg-zinc-900 p-2.5 rounded-lg border border-zinc-200/60 dark:border-zinc-800">
                                                        <span className="text-zinc-600 dark:text-zinc-400">Target Batch:</span>
                                                        <span className="font-bold text-zinc-900 dark:text-zinc-100">
                                                            Batch #{selectedExistingBatch.id} ({new Date(selectedExistingBatch.created_at).toLocaleDateString()})
                                                        </span>
                                                    </div>
                                                    <div className="flex justify-between items-center py-1 border-b border-zinc-100 dark:border-zinc-900">
                                                        <span className="text-zinc-500">Batch Stock Level</span>
                                                        <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                                                            {selectedExistingBatch.remaining_quantity} left →{' '}
                                                            <strong className="text-green-600 font-bold">
                                                                {selectedExistingBatch.remaining_quantity + singleAdjustmentQty} left
                                                            </strong>
                                                        </span>
                                                    </div>
                                                    <div className="flex justify-between items-center py-1 border-b border-zinc-100 dark:border-zinc-900">
                                                        <span className="text-zinc-500">Unit Base Cost</span>
                                                        <span className="font-bold text-zinc-900 dark:text-zinc-100">
                                                            {Math.round(selectedExistingBatch.unit_cost).toLocaleString()} MMK
                                                        </span>
                                                    </div>
                                                    <div className="flex justify-between items-center py-1">
                                                        <span className="text-zinc-500">Retail Price</span>
                                                        <span className="font-bold text-zinc-900 dark:text-zinc-100">
                                                            {selectedExistingBatch.retail_price
                                                                ? `${Math.round(selectedExistingBatch.retail_price).toLocaleString()} MMK`
                                                                : `${Math.round(defaultRetailPrice).toLocaleString()} MMK (Default)`}
                                                        </span>
                                                    </div>
                                                    <span className="text-[11px] text-zinc-400 mt-1">
                                                        Directly increments the remaining quantity of Batch #{selectedExistingBatch.id}.
                                                    </span>
                                                </div>
                                            )}
                                        </>
                                    ) : (
                                        <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-300 text-xs">
                                            No past batches exist for this variant. Please use <strong>New Batch</strong> mode.
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Option to also update variant catalog retail price */}
                            <label className="flex items-center gap-3 pt-2 cursor-pointer select-none">
                                <Checkbox
                                    checked={data.update_variant_retail_price}
                                    onCheckedChange={(checked) => setData('update_variant_retail_price', !!checked)}
                                />
                                <span className="text-xs text-zinc-600 dark:text-zinc-400">
                                    Also update variant&apos;s default selling price
                                </span>
                            </label>
                        </div>
                    )}

                    <div className="flex flex-col gap-2">
                        <Label>Note (Optional)</Label>
                        <Input
                            value={data.note}
                            onChange={(e) => {
                                setData('note', e.target.value);
                                clearErrors('note');
                            }}
                            placeholder="e.g. Initial stock count, delayed batch arrival"
                        />
                        {errors.note && <span className="text-red-500 text-xs">{errors.note}</span>}
                    </div>

                    <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800 mt-4">
                        <Button
                            type="submit"
                            disabled={processing || !hasAllValidQuantities}
                            variant={data.action_type === 'add' ? 'default' : 'destructive'}
                            className="w-full h-14 tracking-widest uppercase font-bold text-sm"
                        >
                            {processing ? 'PROCESSING...' : 'CONFIRM ADJUSTMENT'}
                        </Button>
                    </div>
                </form>
            </div>
        </AppLayout>
    );
}
