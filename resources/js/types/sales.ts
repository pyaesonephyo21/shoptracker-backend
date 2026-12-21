export interface SalesOrder {
    paid_amount: number;
    payments: any;
    cancel_reason: boolean;
    id: number;
    order_number?: number;
    date: string;
    customer: {
        name: string | null;
        phone: string | null;
        delivery_address: string | null;
    };
    status: string;
    is_preorder?: boolean;
    is_cod?: boolean;
    courier_id?: number | null;
    settlement_status?: string;

    financials: {
        payment_method: string;
        subtotal: number;
        discount: number;
        discount_type: "fixed" | "percent" | "none";
        discount_value: number;
        discount_reason: string | null;
        paid_amount: number;
        target_collection?: number;
        balance: number;
        payment_status: "paid" | "partial" | "unpaid" | "overpaid";
        grand_total: number;
        net_revenue: number;
        total_cost: number;
        return_cost: number;
        profit: number;
        overcharge: number;
        extra_fee: number;
        retained_revenue: number;
    };

    delivery: {
        courier_name: string;
        tracking: string | null;
        fee: number;
        courier_service_fee: number;
        is_prepaid: boolean;
        collected_by: string;
        settlement_status: string;
        note?: string | null;
    };

    items: {
        id: number;
        product_name: string;
        quantity: number;
        price: number;
        total: number;
        discount_value: number;
        discount_type: "fixed" | "percent" | "none";
        discount_reason: string | null;
    }[];

    note: string | null;

    activities?: {
        description: string;
        created_at: string;
        properties: {
            by?: string;
            details?: Record<string, unknown>;
        };
        causer?: { name: string };
    }[];
}

export interface SaleItemInput {
    product_variant_id: number;
    quantity: number | '';
    discount_type: "none" | "fixed" | "percent";
    discount_value: number | '';
    discount_reason?: string;
    unit_price_snapshot: number;
}

export interface CreateSaleRequest {
    customer_name?: string;
    customer_phone?: string;
    delivery_address?: string;

    courier_id?: number | null;
    tracking_number?: string;
    delivery_fee: number;
    courier_service_fee: number;
    is_deli_prepaid: boolean;
    money_collected_by: "seller" | "courier";

    payment_method: "kpay" | "cash" | "cod";
    paid_amount: number;

    discount_type: "none" | "fixed" | "percent";
    discount_value: number;
    discount_reason?: string;
    overcharge?: number | '';
    extra_fee?: number | '';

    note?: string;
    items: SaleItemInput[];
}

export interface CourierOption {
    id: number;
    name: string;
    default_service_fee: number;
    default_overcharge: number;
}

export interface PaymentMethodOption {
    id: number;
    name: string;
    code: string;
}

export type CodActionableStatus = 'pending' | 'delivery_added' | 'delivered';

export interface SelectedCodOrder {
    id: number;
    status: string;
    order_number?: number;
    customer_name?: string | null;
    subtotal?: number;
    grand_total?: number;
}

export interface SelectableCodCounts {
    pending: number;
    delivery_added: number;
    delivered: number;
}

export interface StatementMatchedOrder {
    id: number;
    order_number: number;
    customer_name: string;
    status: string;
    subtotal: number;
    grand_total: number;
    date: string;
}

export interface StatementMatchRow {
    row_key: string;
    source_file: string;
    tracking_number: string;
    receiver_name: string;
    receiver_city: string;
    collection_amount: number;
    picked_up_date: string;
    match_status: 'matched' | 'ambiguous' | 'unmatched';
    amount_matches?: boolean;
    handling_fee_applied?: boolean;
    matched_order: StatementMatchedOrder | null;
    candidates: StatementMatchedOrder[];
}

export interface StatementMatchSummary {
    total_rows: number;
    matched_count: number;
    ambiguous_count: number;
    unmatched_count: number;
    statement_total: number;
    matched_total: number;
}

export interface StatementMatchResponse {
    success: boolean;
    message?: string;
    file_errors?: string[];
    summary: StatementMatchSummary;
    rows: StatementMatchRow[];
}
