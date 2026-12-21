import React, { useMemo, useRef, useState } from 'react';
import axios from 'axios';
import { SelectedCodOrder, StatementMatchedOrder, StatementMatchResponse, StatementMatchRow } from '@/types/sales';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { AlertCircle, CheckCircle2, FileUp, Loader2, Trash2, Upload } from 'lucide-react';

interface StatementMatchDialogProps {
    isOpen: boolean;
    onClose: () => void;
    onSelectOrders: (orders: SelectedCodOrder[]) => void;
}

export default function StatementMatchDialog({
    isOpen,
    onClose,
    onSelectOrders,
}: StatementMatchDialogProps) {
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const [files, setFiles] = useState<File[]>([]);
    const [isUploading, setIsUploading] = useState(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [result, setResult] = useState<StatementMatchResponse | null>(null);
    const [chosenOrderByRow, setChosenOrderByRow] = useState<Record<string, StatementMatchedOrder | null>>({});
    const [checkedRows, setCheckedRows] = useState<Record<string, boolean>>({});
    const [expandedRows, setExpandedRows] = useState<Record<string, boolean>>({});

    const resetState = () => {
        setFiles([]);
        setIsUploading(false);
        setErrorMessage(null);
        setResult(null);
        setChosenOrderByRow({});
        setCheckedRows({});
        setExpandedRows({});
        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
    };

    const handleClose = () => {
        if (isUploading) return;
        resetState();
        onClose();
    };

    const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
        const picked = Array.from(e.target.files ?? []);
        if (picked.length === 0) return;

        setErrorMessage(null);
        setFiles((prev) => {
            const seen = new Set(prev.map((f) => `${f.name}-${f.size}`));
            const merged = [...prev];
            picked.forEach((file) => {
                const key = `${file.name}-${file.size}`;
                if (!seen.has(key)) {
                    seen.add(key);
                    merged.push(file);
                }
            });
            return merged.slice(0, 10);
        });

        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
    };

    const removeFile = (index: number) => {
        setFiles((prev) => prev.filter((_, i) => i !== index));
    };

    const handleMatch = async () => {
        if (files.length === 0 || isUploading) return;

        setIsUploading(true);
        setErrorMessage(null);

        try {
            const formData = new FormData();
            files.forEach((file) => formData.append('files[]', file));

            const response = await axios.post<StatementMatchResponse>('/sales/match-statement', formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });

            const data = response.data;
            if (!data.success) {
                setErrorMessage(data.message || 'Failed to parse statement PDF.');
                setIsUploading(false);
                return;
            }

            const initialChosen: Record<string, StatementMatchedOrder | null> = {};
            const initialChecked: Record<string, boolean> = {};

            data.rows.forEach((row) => {
                initialChosen[row.row_key] = row.matched_order;
                initialChecked[row.row_key] = row.match_status === 'matched' && row.matched_order !== null;
            });

            setResult(data);
            setChosenOrderByRow(initialChosen);
            setCheckedRows(initialChecked);
        } catch (err: unknown) {
            if (axios.isAxiosError(err)) {
                const respData = err.response?.data as {
                    message?: string;
                    file_errors?: string[];
                    errors?: Record<string, string[]> | string[];
                } | undefined;
                const firstValidationError = Array.isArray(respData?.errors)
                    ? respData.errors[0]
                    : respData?.errors
                        ? Object.values(respData.errors)[0]?.[0]
                        : undefined;
                const firstFileError = respData?.file_errors?.[0];
                setErrorMessage(
                    firstValidationError || firstFileError || respData?.message || 'Failed to match statement PDFs.'
                );
            } else {
                setErrorMessage('Failed to match statement PDFs.');
            }
        } finally {
            setIsUploading(false);
        }
    };

    const handleCandidateSelect = (row: StatementMatchRow, candidate: StatementMatchedOrder) => {
        setChosenOrderByRow((prev) => ({ ...prev, [row.row_key]: candidate }));
        setCheckedRows((prev) => ({ ...prev, [row.row_key]: true }));
        setExpandedRows((prev) => ({ ...prev, [row.row_key]: false }));
    };

    const selectedOrdersFromModal = useMemo((): SelectedCodOrder[] => {
        if (!result) return [];
        const byId = new Map<number, SelectedCodOrder>();

        result.rows.forEach((row) => {
            if (!checkedRows[row.row_key]) return;
            const order = chosenOrderByRow[row.row_key];
            if (!order) return;

            byId.set(order.id, {
                id: order.id,
                order_number: order.order_number,
                customer_name: order.customer_name,
                status: order.status,
                subtotal: order.subtotal,
                grand_total: order.grand_total,
            });
        });

        return Array.from(byId.values());
    }, [result, checkedRows, chosenOrderByRow]);

    const matchedSubtotalTotal = selectedOrdersFromModal.reduce((sum, o) => sum + Number(o.subtotal ?? 0), 0);
    const allSelectedAmountsExpected = useMemo(() => {
        if (!result || selectedOrdersFromModal.length === 0) return false;

        return result.rows.every((row) => {
            if (!checkedRows[row.row_key]) return false;
            const order = chosenOrderByRow[row.row_key];
            if (!order) return false;
            const diff = row.collection_amount - order.subtotal;

            return Math.abs(diff) < 1 || Math.abs(diff - 500) < 1;
        });
    }, [result, checkedRows, chosenOrderByRow, selectedOrdersFromModal.length]);

    const handleConfirmSelect = () => {
        if (selectedOrdersFromModal.length === 0) return;
        onSelectOrders(selectedOrdersFromModal);
        handleClose();
    };

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && handleClose()}>
            <DialogContent className="sm:max-w-[600px] w-full max-h-[88vh] flex flex-col p-4 sm:p-6">
                <DialogHeader className="space-y-1">
                    <DialogTitle className="text-base sm:text-lg font-black tracking-tight flex items-center gap-2">
                        <FileUp className="w-5 h-5" />
                        <span>Match from Statement PDFs</span>
                    </DialogTitle>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        Upload 1 or more courier statement PDFs. Orders are matched by customer name first, then subtotal.
                    </p>
                </DialogHeader>

                <div className="flex-1 overflow-y-auto -mx-1 px-1 py-2 space-y-3 min-h-[140px]">
                    {!result ? (
                        <div className="space-y-3">
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept="application/pdf,.pdf"
                                multiple
                                onChange={handleFilePick}
                                className="hidden"
                            />
                            <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                disabled={isUploading}
                                className="w-full border-2 border-dashed border-zinc-300 dark:border-zinc-700 rounded-xl p-6 flex flex-col items-center justify-center gap-2 hover:border-black dark:hover:border-white transition-colors bg-zinc-50/70 dark:bg-zinc-900/40"
                            >
                                <Upload className="w-6 h-6 text-zinc-500" />
                                <span className="text-xs font-bold text-black dark:text-white uppercase tracking-wider">
                                    Tap to choose PDF file(s)
                                </span>
                                <span className="text-[11px] text-zinc-500">
                                    Up to 10 PDFs (max 10 MB each)
                                </span>
                            </button>

                            {files.length > 0 && (
                                <div className="space-y-1.5">
                                    {files.map((file, idx) => (
                                        <div
                                            key={`${file.name}-${idx}`}
                                            className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs"
                                        >
                                            <span className="font-semibold truncate text-black dark:text-white">
                                                {file.name}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => removeFile(idx)}
                                                disabled={isUploading}
                                                className="text-zinc-400 hover:text-red-600 p-1 shrink-0"
                                                aria-label={`Remove ${file.name}`}
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="space-y-3">
                            <div className="grid grid-cols-2 gap-2 p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs">
                                <div>
                                    <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                                        Statement Total
                                    </div>
                                    <div className="text-sm sm:text-base font-black text-black dark:text-white">
                                        {Number(result.summary.statement_total).toLocaleString()} MMK
                                    </div>
                                </div>
                                <div className="text-right">
                                    <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                                        Selected Total ({selectedOrdersFromModal.length})
                                    </div>
                                    <div className={`text-sm sm:text-base font-black ${
                                        allSelectedAmountsExpected
                                            ? 'text-emerald-600 dark:text-emerald-400'
                                            : 'text-amber-600 dark:text-amber-400'
                                    }`}>
                                        {matchedSubtotalTotal.toLocaleString()} MMK
                                    </div>
                                </div>
                            </div>

                            {result.file_errors && result.file_errors.length > 0 && (
                                <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-[11px] text-amber-700 dark:text-amber-300 space-y-1">
                                    {result.file_errors.map((err, i) => (
                                        <div key={i}>{err}</div>
                                    ))}
                                </div>
                            )}

                            <div className="space-y-1.5 max-h-[48vh] overflow-y-auto pr-0.5">
                                {result.rows.map((row) => {
                                    const chosen = chosenOrderByRow[row.row_key] ?? null;
                                    const isChecked = Boolean(checkedRows[row.row_key] && chosen);
                                    const diffAmount = chosen !== null ? row.collection_amount - chosen.subtotal : 0;
                                    const isHandlingFee = chosen !== null && Math.abs(diffAmount - 500) < 1;
                                    const hasUnexpectedDiff = chosen !== null && Math.abs(diffAmount) >= 1 && !isHandlingFee;
                                    const showPicker =
                                        row.candidates.length > 0 &&
                                        ((!chosen && row.candidates.length >= 1) || Boolean(expandedRows[row.row_key]));

                                    return (
                                        <div
                                            key={row.row_key}
                                            className={`p-2.5 rounded-xl border text-xs space-y-2 ${
                                                chosen && !hasUnexpectedDiff
                                                    ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/40 dark:bg-emerald-950/20'
                                                    : chosen && hasUnexpectedDiff
                                                        ? 'border-amber-200 dark:border-amber-900 bg-amber-50/40 dark:bg-amber-950/20'
                                                        : row.candidates.length > 0
                                                            ? 'border-amber-200 dark:border-amber-900 bg-amber-50/40 dark:bg-amber-950/20'
                                                            : 'border-red-200 dark:border-red-900 bg-red-50/40 dark:bg-red-950/20'
                                            }`}
                                        >
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="flex items-start gap-2 min-w-0 flex-1">
                                                    <Checkbox
                                                        checked={isChecked}
                                                        disabled={!chosen}
                                                        onCheckedChange={(checked) => {
                                                            setCheckedRows((prev) => ({
                                                                ...prev,
                                                                [row.row_key]: Boolean(checked),
                                                            }));
                                                        }}
                                                        className="mt-0.5"
                                                    />
                                                    <div className="min-w-0 flex-1">
                                                        <div className="font-bold text-black dark:text-white truncate">
                                                            {row.receiver_name || '(No Name)'}
                                                        </div>
                                                        <div className="text-[11px] text-zinc-600 dark:text-zinc-400 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                                                            <span>{Number(row.collection_amount).toLocaleString()} MMK</span>
                                                            {chosen && isHandlingFee && (
                                                                <span className="font-medium text-emerald-700 dark:text-emerald-400">
                                                                    ({Number(chosen.subtotal).toLocaleString()} + 500 fee)
                                                                </span>
                                                            )}
                                                            {chosen && hasUnexpectedDiff && (
                                                                <span className="font-bold text-amber-700 dark:text-amber-300">
                                                                    (Order: {Number(chosen.subtotal).toLocaleString()} • {diffAmount > 0 ? '+' : ''}{diffAmount.toLocaleString()})
                                                                </span>
                                                            )}
                                                            {row.candidates.length > 1 && chosen && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setExpandedRows((prev) => ({
                                                                        ...prev,
                                                                        [row.row_key]: !prev[row.row_key],
                                                                    }))}
                                                                    className="font-bold text-blue-600 dark:text-blue-400 underline underline-offset-2"
                                                                >
                                                                    {expandedRows[row.row_key] ? 'Hide' : 'Change'}
                                                                </button>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>

                                                {chosen ? (
                                                    <span className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                                        hasUnexpectedDiff
                                                            ? 'bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300'
                                                            : 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300'
                                                    }`}>
                                                        <CheckCircle2 className="w-3 h-3" />
                                                        #{chosen.order_number}
                                                    </span>
                                                ) : (
                                                    <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300">
                                                        <AlertCircle className="w-3 h-3" />
                                                        {row.candidates.length > 0 ? 'Pick 1' : 'No match'}
                                                    </span>
                                                )}
                                            </div>

                                            {showPicker && (
                                                <div className="pl-6 space-y-1">
                                                    {row.candidates.map((cand) => {
                                                        const isSelectedCand = chosen?.id === cand.id;
                                                        return (
                                                            <button
                                                                key={cand.id}
                                                                type="button"
                                                                onClick={() => handleCandidateSelect(row, cand)}
                                                                className={`w-full text-left px-2.5 py-2 rounded-lg border text-[11px] transition-colors flex items-center justify-between gap-2 ${
                                                                    isSelectedCand
                                                                        ? 'border-black dark:border-white bg-black text-white dark:bg-white dark:text-black font-bold'
                                                                        : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 hover:border-zinc-400'
                                                                }`}
                                                            >
                                                                <span className="truncate">
                                                                    <span className="font-black">#{cand.order_number}</span> • {cand.customer_name} • {Number(cand.subtotal).toLocaleString()} MMK
                                                                </span>
                                                                <span className="text-[9px] uppercase font-bold opacity-75 shrink-0">
                                                                    {cand.status.replace(/_/g, ' ')}
                                                                </span>
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {errorMessage && (
                        <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs font-semibold text-red-600 dark:text-red-400">
                            {errorMessage}
                        </div>
                    )}
                </div>

                <DialogFooter className="flex flex-col-reverse sm:flex-row sm:justify-between gap-2 pt-3 border-t border-zinc-100 dark:border-zinc-800">
                    {result ? (
                        <>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={resetState}
                                className="w-full sm:w-auto h-9 text-[11px] font-bold uppercase tracking-wider"
                            >
                                Upload Again
                            </Button>
                            <Button
                                type="button"
                                onClick={handleConfirmSelect}
                                disabled={selectedOrdersFromModal.length === 0}
                                className="w-full sm:w-auto h-9 text-[11px] font-bold uppercase tracking-wider bg-black text-white dark:bg-white dark:text-black"
                            >
                                Select Orders ({selectedOrdersFromModal.length})
                            </Button>
                        </>
                    ) : (
                        <>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={handleClose}
                                disabled={isUploading}
                                className="w-full sm:w-auto h-9 text-[11px] font-bold uppercase tracking-wider"
                            >
                                Cancel
                            </Button>
                            <Button
                                type="button"
                                onClick={handleMatch}
                                disabled={files.length === 0 || isUploading}
                                className="w-full sm:w-auto h-9 text-[11px] font-bold uppercase tracking-wider bg-black text-white dark:bg-white dark:text-black"
                            >
                                {isUploading ? (
                                    <>
                                        <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />
                                        Matching...
                                    </>
                                ) : (
                                    `Match PDF${files.length === 1 ? '' : 's'} (${files.length})`
                                )}
                            </Button>
                        </>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

