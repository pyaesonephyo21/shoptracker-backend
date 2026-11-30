import { BundleTier } from '@/types/inventory';

export interface StorefrontContactSettings {
    phone?: string | null;
    telegram?: string | null;
    facebook?: string | null;
    tiktok?: string | null;
    address?: string | null;
    hours?: string | null;
}

export interface StorefrontShopSettings {
    announcement?: string | null;
    hero_subtitle?: string | null;
    hero_title?: string | null;
    hero_cta_text?: string | null;
    featured_product_id?: number | null;
    theme?: {
        preset?: string;
        background_color?: string;
        text_color?: string;
        accent_color?: string;
        card_bg?: string;
    };
    contact?: StorefrontContactSettings;
}

export interface StorefrontCustomer {
    id: number;
    shop_id?: number;
    name: string;
    email: string | null;
    phone: string | null;
    avatar_url: string | null;
    has_password: boolean;
}

export interface MyanmarTownshipOption {
    id: number;
    myanmar_state_id: number;
    pcode: string;
    name_en: string;
    name_mm: string;
    is_subtown: boolean;
}

export interface MyanmarStateOption {
    id: number;
    pcode: string;
    name_en: string;
    name_mm: string;
    type: string;
    sort_order: number;
    townships: MyanmarTownshipOption[];
}

export interface CustomerAddress {
    id: number;
    customer_id: number;
    label: string;
    recipient_name: string;
    phone: string;
    myanmar_state_id?: number | null;
    myanmar_township_id?: number | null;
    state_region: string | null;
    township: string | null;
    address_line: string;
    delivery_notes: string | null;
    is_default: boolean;
    created_at?: string;
    updated_at?: string;
}

export interface CustomerOrderItem {
    id: number;
    product_id: number | null;
    product_name: string;
    variant_label: string;
    quantity: number;
    unit_price: number;
    regular_line_total: number;
    discount_type: string;
    discount_value: number;
    discount_amount: number;
    discount_reason: string | null;
    line_total: number;
    image_url: string | null;
}

export interface CustomerOrderShop {
    id: number;
    name: string;
    slug: string;
    currency_code: string | null;
}

export interface CustomerOrderSummary {
    id: number;
    order_number: number | null;
    status: string;
    payment_status: string;
    is_preorder: boolean;
    money_collected_by: string | null;
    courier_name: string | null;
    tracking_number: string | null;
    cancel_reason: string | null;
    customer_name: string | null;
    customer_phone: string | null;
    delivery_address: string | null;
    delivery_note: string | null;
    note: string | null;
    regular_subtotal: number;
    items_discount_total: number;
    subtotal: number;
    discount_type: string;
    discount_value: number;
    discount_reason: string | null;
    discount_total: number;
    total_savings: number;
    delivery_fee: number;
    extra_fee: number;
    overcharge: number;
    customer_grand_total: number;
    items_count: number;
    created_at: string | null;
    shop: CustomerOrderShop | null;
    items: CustomerOrderItem[];
}

export interface StorefrontCartItem {
    productId: number;
    productName: string;
    variantId: number;
    variantLabel: string;
    sku: string;
    imageUrl: string | null;
    unitPrice: number;
    productRetailPrice: number;
    promoPrice: number | null;
    bundleTiers: BundleTier[];
    inStock: number;
    maxAvailable: number;
    quantity: number;
}

export interface StorefrontPricedCartItem extends StorefrontCartItem {
    regularTotal: number;
    lineTotal: number;
    savings: number;
    discountReason: string;
    isPreorder: boolean;
}

export interface StorefrontSharedProps {
    [key: string]: unknown;
    customer?: StorefrontCustomer | null;
    flash?: {
        success?: string | null;
        error?: string | null;
    };
}
