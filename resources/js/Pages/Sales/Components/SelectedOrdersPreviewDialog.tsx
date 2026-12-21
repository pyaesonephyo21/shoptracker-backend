import React from 'react';
import { SelectedCodOrder } from '@/types/sales';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { FileUp, X } from 'lucide-react';

interface SelectedOrdersPreviewDialogProps {
    isOpen: boolean;
    onClose: () => void;
    selectedOrders: SelectedCodOrder[];
    onRemoveOrder: (orderId: number) => void;
    onOpenStatementMatch: () => void;
}

const getStatusBadgeClass = (status: string): string => {
    const upper = status.toUpperCase();
    if (upper === 'PENDING') {
        return 'border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300';
    }
    if (upper === 'DELIVERY_ADDED') {
        return 'border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300';
    }
    if (upper === 'DELIVERED') {
        return 'border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300';
    }

    return 'border border-zinc-200 dark:border-zinc-700 text-zinc-500';
};

export default function SelectedOrdersPreviewDialog({
    isOpen,
    onClose,
    selectedOrders,
    onRemoveOrder,
    onOpenStatementMatch,
}: SelectedOrdersPreviewDialogProps) {
    const totalSubtotal = selectedOrders.reduce((sum, order) => sum + Number(order.subtotal ?? 0), 0);

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="sm:max-w-[520px] w-full max-h-[85vh] flex flex-col p-4 sm:p-6">
                <DialogHeader className="space-y-1">
                    <DialogTitle className="text-base sm:text-lg font-black tracking-tight flex items-center justify-between gap-2 pr-6">
                        <span>Selected Orders ({selectedOrders.length})</span>
                    </DialogTitle>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        Subtotal total:{' '}
                        <span className="font-bold text-black dark:text-white">
                            {totalSubtotal.toLocaleString()} MMK
                        </span>
                    </p>
                </DialogHeader>

                <div className="flex-1 overflow-y-auto -mx-1 px-1 py-2 space-y-1.5 min-h-[120px] max-h-[50vh]">
                    {selectedOrders.length === 0 ? (
                        <div className="text-center py-8 text-xs text-zinc-500">
                            No orders selected.
                        </div>
                    ) : (
                        selectedOrders.map((order) => (
                            <div
                                key={order.id}
                                className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50"
                            >
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-1.5">
                                        <span className="text-[11px] font-black text-zinc-500 dark:text-zinc-400 shrink-0">
                                            #{order.order_number ?? order.id}
                                        </span>
                                        <span className="text-xs sm:text-sm font-bold text-black dark:text-white truncate">
                                            {order.customer_name || 'Walk-in Customer'}
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-1.5 mt-1">
                                        <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider ${getStatusBadgeClass(order.status)}`}>
                                            {order.status.replace(/_/g, ' ')}
                                        </span>
                                        {order.subtotal !== undefined && (
                                            <span className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">
                                                {Number(order.subtotal).toLocaleString()} MMK
                                            </span>
                                        )}
                                    </div>
                                </div>

                                <button
                                    type="button"
                                    onClick={() => onRemoveOrder(order.id)}
                                    className="h-8 w-8 rounded-lg flex items-center justify-center text-zinc-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors shrink-0"
                                    title="Remove from selection"
                                    aria-label={`Remove order #${order.order_number ?? order.id}`}
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>
                        ))
                    )}
                </div>

                <DialogFooter className="flex flex-col-reverse sm:flex-row sm:justify-between gap-2 pt-3 border-t border-zinc-100 dark:border-zinc-800">
                    <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                            onClose();
                            onOpenStatementMatch();
                        }}
                        className="w-full sm:w-auto h-9 text-[11px] font-bold uppercase tracking-wider"
                    >
                        <FileUp className="w-3.5 h-3.5 mr-1.5" />
                        Add from PDF
                    </Button>
                    <Button
                        type="button"
                        onClick={onClose}
                        className="w-full sm:w-auto h-9 text-[11px] font-bold uppercase tracking-wider"
                    >
                        Done
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

