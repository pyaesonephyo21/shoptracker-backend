import React, { useState } from 'react';
import { Head, Link, useForm, usePage } from '@inertiajs/react';
import StorefrontLayout, { StorefrontShop } from '@/Layouts/StorefrontLayout';
import MyanmarGeoSelect, { resolveGeoIdsFromAddress } from '@/components/storefront/MyanmarGeoSelect';
import { useStorefrontCart } from '@/lib/storefrontCart';
import { CustomerAddress, MyanmarStateOption, StorefrontSharedProps } from '@/types/storefront';
import {
    ArrowLeft,
    Banknote,
    Check,
    MapPin,
    Phone,
    Plus,
    ShieldCheck,
    ShoppingBag,
    Sparkles,
    Star,
    Truck,
    User,
} from 'lucide-react';

interface CheckoutProps {
    shop: StorefrontShop;
    addresses: CustomerAddress[];
    myanmarStates: MyanmarStateOption[];
}

interface CheckoutFormData {
    address_id: number | null;
    save_address: boolean;
    address_label: string;
    recipient_name: string;
    phone: string;
    myanmar_state_id: number | null;
    myanmar_township_id: number | null;
    address_line: string;
    delivery_notes: string;
    items: Array<{ product_variant_id: number; quantity: number }>;
}

const ADDRESS_LABELS = ['Home', 'Work', 'Other'] as const;

export default function Checkout({ shop, addresses, myanmarStates }: CheckoutProps) {
    const currency = shop.currency_code || 'MMK';
    const { props } = usePage<StorefrontSharedProps>();
    const customer = props.customer ?? null;
    const { pricedItems, regularSubtotal, finalSubtotal, totalSavings, openDrawer } = useStorefrontCart(shop.slug);

    const initialAddress = addresses.find((a) => a.is_default) || addresses[0] || null;
    const initialGeo = initialAddress
        ? resolveGeoIdsFromAddress(initialAddress, myanmarStates)
        : { stateId: null, townshipId: null };
    const [useNewAddress, setUseNewAddress] = useState(addresses.length === 0);

    const { data, setData, post, transform, processing, errors } = useForm<CheckoutFormData>({
        address_id: initialAddress?.id ?? null,
        save_address: addresses.length === 0,
        address_label: initialAddress?.label || 'Home',
        recipient_name: initialAddress?.recipient_name || customer?.name || '',
        phone: initialAddress?.phone || customer?.phone || '',
        myanmar_state_id: initialGeo.stateId,
        myanmar_township_id: initialGeo.townshipId,
        address_line: initialAddress?.address_line || '',
        delivery_notes: initialAddress?.delivery_notes || '',
        items: [],
    });

    const selectSavedAddress = (address: CustomerAddress) => {
        setUseNewAddress(false);
        const geoIds = resolveGeoIdsFromAddress(address, myanmarStates);
        setData((prev) => ({
            ...prev,
            address_id: address.id,
            save_address: false,
            address_label: address.label || 'Home',
            recipient_name: address.recipient_name,
            phone: address.phone,
            myanmar_state_id: geoIds.stateId,
            myanmar_township_id: geoIds.townshipId,
            address_line: address.address_line,
            delivery_notes: address.delivery_notes || '',
        }));
    };

    const switchToNewAddress = () => {
        setUseNewAddress(true);
        setData((prev) => ({
            ...prev,
            address_id: null,
            save_address: true,
            address_label: 'Home',
            recipient_name: customer?.name || '',
            phone: customer?.phone || '',
            myanmar_state_id: null,
            myanmar_township_id: null,
            address_line: '',
            delivery_notes: '',
        }));
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (pricedItems.length === 0) {
            return;
        }

        transform((currentData) => ({
            ...currentData,
            items: pricedItems.map((item) => ({
                product_variant_id: item.variantId,
                quantity: item.quantity,
            })),
        }));

        post(`/${shop.slug}/checkout`);
    };

    return (
        <StorefrontLayout shop={shop}>
            <Head title={`Checkout - ${shop.name}`} />

            <div className="max-w-6xl mx-auto w-full px-4 sm:px-6 md:px-10 pt-24 sm:pt-28 pb-16 space-y-6">
                <div className="flex items-center justify-between gap-3">
                    <Link
                        href={`/${shop.slug}/products`}
                        className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold opacity-75 hover:opacity-100"
                    >
                        <ArrowLeft className="w-4 h-4" />
                        <span>Continue Shopping</span>
                    </Link>

                    <button
                        type="button"
                        onClick={openDrawer}
                        className="text-xs font-bold underline underline-offset-4 opacity-75 hover:opacity-100"
                    >
                        Edit Bag
                    </button>
                </div>

                <div className="space-y-1">
                    <h1 className="text-2xl sm:text-3xl font-black tracking-tight">Checkout</h1>
                    <p className="text-xs sm:text-sm opacity-70">
                        Confirm your delivery address and review your order from {shop.name}.
                    </p>
                </div>

                {pricedItems.length === 0 ? (
                    <div
                        style={{ backgroundColor: 'var(--store-card)' }}
                        className="rounded-3xl border border-white/10 p-10 text-center space-y-4"
                    >
                        <ShoppingBag className="w-12 h-12 mx-auto opacity-40" />
                        <div className="space-y-1">
                            <h2 className="text-lg font-black">Your bag is empty</h2>
                            <p className="text-xs sm:text-sm opacity-65 max-w-md mx-auto">
                                Add products to your shopping bag before proceeding to checkout.
                            </p>
                        </div>
                        <Link
                            href={`/${shop.slug}/products`}
                            style={{ backgroundColor: 'var(--store-accent)', color: 'var(--store-bg)' }}
                            className="inline-flex items-center gap-2 px-6 py-3 rounded-full font-bold text-sm hover:opacity-90"
                        >
                            <span>Browse {shop.name}</span>
                        </Link>
                    </div>
                ) : (
                    <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
                        {/* Left Column: Delivery Details & Payment Method */}
                        <div className="lg:col-span-7 space-y-6">
                            {addresses.length > 0 && (
                                <div
                                    style={{ backgroundColor: 'var(--store-card)' }}
                                    className="rounded-2xl border border-white/10 p-4 sm:p-6 space-y-4"
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <div className="flex items-center gap-2">
                                            <MapPin className="w-4 h-4 opacity-75" />
                                            <h2 className="font-black text-base">Select Delivery Address</h2>
                                        </div>
                                        <Link
                                            href={`/${shop.slug}/account/addresses`}
                                            className="text-xs font-semibold opacity-70 hover:opacity-100 underline underline-offset-4"
                                        >
                                            Manage
                                        </Link>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        {addresses.map((addr) => {
                                            const selected = !useNewAddress && data.address_id === addr.id;
                                            return (
                                                <button
                                                    key={addr.id}
                                                    type="button"
                                                    onClick={() => selectSavedAddress(addr)}
                                                    className={`text-left p-3.5 rounded-2xl border transition-all space-y-1.5 ${
                                                        selected
                                                            ? 'border-white bg-white/10 ring-1 ring-white/25'
                                                            : 'border-white/10 bg-black/20 hover:border-white/25'
                                                    }`}
                                                >
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span className="text-xs font-black uppercase tracking-wider">
                                                            {addr.label}
                                                        </span>
                                                        {selected ? (
                                                            <span className="w-5 h-5 rounded-full bg-white text-zinc-950 flex items-center justify-center">
                                                                <Check className="w-3 h-3" />
                                                            </span>
                                                        ) : addr.is_default ? (
                                                            <Star className="w-3.5 h-3.5 text-emerald-400 fill-current" />
                                                        ) : null}
                                                    </div>
                                                    <p className="text-xs font-bold truncate">
                                                        {addr.recipient_name} · {addr.phone}
                                                    </p>
                                                    <p className="text-xs opacity-70 line-clamp-2">
                                                        {[addr.address_line, addr.township, addr.state_region]
                                                            .filter(Boolean)
                                                            .join(', ')}
                                                    </p>
                                                </button>
                                            );
                                        })}

                                        <button
                                            type="button"
                                            onClick={switchToNewAddress}
                                            className={`p-3.5 rounded-2xl border border-dashed transition-all flex items-center justify-center gap-2 text-xs font-bold min-h-24 ${
                                                useNewAddress
                                                    ? 'border-white bg-white/10'
                                                    : 'border-white/20 opacity-75 hover:opacity-100 hover:border-white/40'
                                            }`}
                                        >
                                            <Plus className="w-4 h-4" />
                                            <span>Use a New Address</span>
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* Editable Address Form */}
                            <div
                                style={{ backgroundColor: 'var(--store-card)' }}
                                className="rounded-2xl border border-white/10 p-4 sm:p-6 space-y-4"
                            >
                                <div className="flex items-center justify-between gap-2">
                                    <h2 className="font-black text-base">
                                        {useNewAddress ? 'New Delivery Address' : 'Confirm Recipient Details'}
                                    </h2>
                                    <span className="text-[11px] opacity-60">Required for courier waybill</span>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div className="space-y-1.5">
                                        <label htmlFor="checkout_recipient_name" className="block text-xs font-bold uppercase tracking-wider opacity-75">
                                            Recipient Name
                                        </label>
                                        <div className="relative">
                                            <User className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-45" />
                                            <input
                                                id="checkout_recipient_name"
                                                type="text"
                                                value={data.recipient_name}
                                                onChange={(e) => setData('recipient_name', e.target.value)}
                                                className="w-full min-h-11 pl-9 pr-3 py-2 rounded-xl bg-black/30 border border-white/15 text-sm focus:outline-none focus:border-white/50"
                                                required
                                            />
                                        </div>
                                        {errors.recipient_name && <p className="text-xs text-red-400">{errors.recipient_name}</p>}
                                    </div>

                                    <div className="space-y-1.5">
                                        <label htmlFor="checkout_phone" className="block text-xs font-bold uppercase tracking-wider opacity-75">
                                            Delivery Phone
                                        </label>
                                        <div className="relative">
                                            <Phone className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-45" />
                                            <input
                                                id="checkout_phone"
                                                type="tel"
                                                inputMode="tel"
                                                value={data.phone}
                                                onChange={(e) => setData('phone', e.target.value)}
                                                placeholder="09xxxxxxxxx"
                                                className="w-full min-h-11 pl-9 pr-3 py-2 rounded-xl bg-black/30 border border-white/15 text-sm focus:outline-none focus:border-white/50"
                                                required
                                            />
                                        </div>
                                        {errors.phone && <p className="text-xs text-red-400">{errors.phone}</p>}
                                    </div>

                                </div>

                                <MyanmarGeoSelect
                                    idPrefix="checkout_geo"
                                    states={myanmarStates}
                                    stateId={data.myanmar_state_id}
                                    townshipId={data.myanmar_township_id}
                                    onChange={(nextStateId, nextTownshipId) =>
                                        setData((prev) => ({
                                            ...prev,
                                            myanmar_state_id: nextStateId,
                                            myanmar_township_id: nextTownshipId,
                                        }))
                                    }
                                    stateError={errors.myanmar_state_id}
                                    townshipError={errors.myanmar_township_id}
                                />

                                <div className="space-y-1.5">
                                    <label htmlFor="checkout_address_line" className="block text-xs font-bold uppercase tracking-wider opacity-75">
                                        Full Street / Ward Address
                                    </label>
                                    <textarea
                                        id="checkout_address_line"
                                        rows={2}
                                        value={data.address_line}
                                        onChange={(e) => setData('address_line', e.target.value)}
                                        placeholder="House No., Floor, Street, Ward..."
                                        className="w-full px-3 py-2.5 rounded-xl bg-black/30 border border-white/15 text-sm focus:outline-none focus:border-white/50"
                                        required
                                    />
                                    {errors.address_line && <p className="text-xs text-red-400">{errors.address_line}</p>}
                                </div>

                                <div className="space-y-1.5">
                                    <label htmlFor="checkout_notes" className="block text-xs font-bold uppercase tracking-wider opacity-75">
                                        Rider Instructions <span className="opacity-55 font-normal">(optional)</span>
                                    </label>
                                    <input
                                        id="checkout_notes"
                                        type="text"
                                        value={data.delivery_notes}
                                        onChange={(e) => setData('delivery_notes', e.target.value)}
                                        placeholder="Call before arriving, gate code..."
                                        className="w-full min-h-11 px-3 py-2 rounded-xl bg-black/30 border border-white/15 text-sm focus:outline-none focus:border-white/50"
                                    />
                                </div>

                                {useNewAddress && (
                                    <div className="pt-2 space-y-3 border-t border-white/10">
                                        <label className="flex items-center gap-2.5 cursor-pointer select-none">
                                            <input
                                                type="checkbox"
                                                checked={data.save_address}
                                                onChange={(e) => setData('save_address', e.target.checked)}
                                                className="w-4 h-4 rounded border-white/25 bg-black/30"
                                            />
                                            <span className="text-xs font-medium opacity-85">
                                                Save this address to my address book for future orders
                                            </span>
                                        </label>

                                        {data.save_address && (
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="text-xs opacity-65 mr-1">Save as:</span>
                                                {ADDRESS_LABELS.map((label) => (
                                                    <button
                                                        key={label}
                                                        type="button"
                                                        onClick={() => setData('address_label', label)}
                                                        className={`px-3 py-1 rounded-full text-xs font-bold border transition-colors ${
                                                            data.address_label === label
                                                                ? 'bg-white text-zinc-950 border-white'
                                                                : 'bg-black/20 border-white/15 opacity-75'
                                                        }`}
                                                    >
                                                        {label}
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>

                            {/* Payment Method Card */}
                            <div
                                style={{ backgroundColor: 'var(--store-card)' }}
                                className="rounded-2xl border border-white/10 p-4 sm:p-6 space-y-3"
                            >
                                <h2 className="font-black text-base">Payment Method</h2>
                                <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-4 flex items-start gap-3">
                                    <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
                                        <Banknote className="w-5 h-5" />
                                    </div>
                                    <div className="space-y-1">
                                        <div className="flex items-center gap-2">
                                            <span className="font-bold text-sm">Cash on Delivery (COD)</span>
                                            <span className="px-2 py-0.5 rounded-full bg-emerald-500/25 text-emerald-200 text-[10px] font-black uppercase">
                                                Active
                                            </span>
                                        </div>
                                        <p className="text-xs opacity-75 leading-relaxed">
                                            Pay the courier directly when your parcel arrives. No advance payment upload needed.
                                        </p>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Right Column: Order Summary */}
                        <div className="lg:col-span-5 lg:sticky lg:top-24">
                            <div
                                style={{ backgroundColor: 'var(--store-card)' }}
                                className="rounded-2xl border border-white/10 p-5 sm:p-6 space-y-5 shadow-xl"
                            >
                                <h2 className="font-black text-lg tracking-tight">Order Summary</h2>

                                {errors.items && (
                                    <div className="p-3 rounded-xl border border-red-500/40 bg-red-500/15 text-xs text-red-200 font-medium">
                                        {errors.items}
                                    </div>
                                )}

                                <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                                    {pricedItems.map((item) => (
                                        <div key={item.variantId} className="flex items-start justify-between gap-3 text-xs sm:text-sm">
                                            <div className="flex items-start gap-3 min-w-0">
                                                <div className="w-12 h-14 rounded-xl overflow-hidden bg-black/30 border border-white/10 shrink-0 flex items-center justify-center">
                                                    {item.imageUrl ? (
                                                        <img
                                                            src={item.imageUrl}
                                                            alt={item.productName}
                                                            className="w-full h-full object-cover"
                                                        />
                                                    ) : (
                                                        <ShoppingBag className="w-4 h-4 opacity-40" />
                                                    )}
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="font-bold truncate">{item.productName}</p>
                                                    <p className="text-xs opacity-65">
                                                        {item.variantLabel ? `${item.variantLabel} · ` : ''}
                                                        Qty {item.quantity}
                                                    </p>
                                                    {item.discountReason && (
                                                        <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                                                            <Sparkles className="w-2.5 h-2.5" />
                                                            {item.discountReason}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                            <div className="text-right shrink-0">
                                                <p className="font-bold">
                                                    {Math.round(item.lineTotal).toLocaleString()} {currency}
                                                </p>
                                                {item.savings > 0 && (
                                                    <p className="text-[11px] line-through opacity-50">
                                                        {Math.round(item.regularTotal).toLocaleString()} {currency}
                                                    </p>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>

                                <div className="pt-4 border-t border-white/10 space-y-2 text-sm">
                                    <div className="flex justify-between text-xs opacity-70">
                                        <span>Regular Subtotal</span>
                                        <span>{Math.round(regularSubtotal).toLocaleString()} {currency}</span>
                                    </div>
                                    {totalSavings > 0 && (
                                        <div className="flex justify-between text-xs font-bold text-emerald-400">
                                            <span>Bundle & Promo Discounts</span>
                                            <span>-{Math.round(totalSavings).toLocaleString()} {currency}</span>
                                        </div>
                                    )}
                                    <div className="flex justify-between text-xs opacity-70">
                                        <span>Delivery Fee</span>
                                        <span className="inline-flex items-center gap-1">
                                            <Truck className="w-3.5 h-3.5" />
                                            <span>Arranged by {shop.name}</span>
                                        </span>
                                    </div>
                                    <div className="flex justify-between items-baseline pt-2 border-t border-white/10">
                                        <span className="font-black text-base">Items Total</span>
                                        <span className="text-2xl font-black">
                                            {Math.round(finalSubtotal).toLocaleString()} {currency}
                                        </span>
                                    </div>
                                </div>

                                <button
                                    type="submit"
                                    disabled={processing}
                                    style={{ backgroundColor: 'var(--store-accent)', color: 'var(--store-bg)' }}
                                    className="w-full min-h-12 py-3.5 rounded-full font-black text-sm tracking-wide hover:opacity-90 active:scale-[0.99] transition-all disabled:opacity-50 flex items-center justify-center gap-2 shadow-xl"
                                >
                                    <ShieldCheck className="w-4 h-4" />
                                    <span>{processing ? 'Placing Order...' : 'Place COD Order'}</span>
                                </button>
                            </div>
                        </div>
                    </form>
                )}
            </div>
        </StorefrontLayout>
    );
}

