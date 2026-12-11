import type { PurchaseOrderItem } from '@/types/inventory';

export function outstandingPurchaseQuantity(item: PurchaseOrderItem): number {
    return Math.max(0, item.quantity - (item.received_quantity ?? 0) - item.cancelled_quantity);
}
