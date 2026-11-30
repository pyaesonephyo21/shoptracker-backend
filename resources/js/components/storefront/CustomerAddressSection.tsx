import React, { useState } from 'react';
import { router, useForm } from '@inertiajs/react';
import { CustomerAddress, MyanmarStateOption } from '@/types/storefront';
import MyanmarGeoSelect, { resolveGeoIdsFromAddress } from '@/components/storefront/MyanmarGeoSelect';
import {
    Briefcase,
    Home,
    MapPin,
    Pencil,
    Phone,
    Plus,
    Star,
    Trash2,
    User,
    X,
} from 'lucide-react';

interface CustomerAddressSectionProps {
    shopSlug: string;
    addresses: CustomerAddress[];
    myanmarStates: MyanmarStateOption[];
    defaultRecipientName: string;
    defaultPhone: string;
}

const PRESET_LABELS = ['Home', 'Work', 'Other'] as const;

export default function CustomerAddressSection({
    shopSlug,
    addresses,
    myanmarStates,
    defaultRecipientName,
    defaultPhone,
}: CustomerAddressSectionProps) {
    const [showForm, setShowForm] = useState(addresses.length === 0);
    const [editingId, setEditingId] = useState<number | null>(null);
    const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

    const { data, setData, post, put, processing, errors, clearErrors } = useForm({
        label: 'Home',
        recipient_name: defaultRecipientName,
        phone: defaultPhone,
        myanmar_state_id: null as number | null,
        myanmar_township_id: null as number | null,
        address_line: '',
        delivery_notes: '',
        is_default: addresses.length === 0,
    });

    const resetFormForCreate = () => {
        clearErrors();
        setEditingId(null);
        setData({
            label: 'Home',
            recipient_name: defaultRecipientName,
            phone: defaultPhone,
            myanmar_state_id: null,
            myanmar_township_id: null,
            address_line: '',
            delivery_notes: '',
            is_default: addresses.length === 0,
        });
        setShowForm(true);
    };

    const startEditing = (address: CustomerAddress) => {
        clearErrors();
        setEditingId(address.id);
        const geoIds = resolveGeoIdsFromAddress(address, myanmarStates);
        setData({
            label: address.label || 'Home',
            recipient_name: address.recipient_name,
            phone: address.phone,
            myanmar_state_id: geoIds.stateId,
            myanmar_township_id: geoIds.townshipId,
            address_line: address.address_line,
            delivery_notes: address.delivery_notes || '',
            is_default: address.is_default,
        });
        setShowForm(true);
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();

        const options = {
            preserveScroll: true,
            onSuccess: () => {
                setShowForm(false);
                setEditingId(null);
            },
        };

        if (editingId !== null) {
            put(`/${shopSlug}/account/addresses/${editingId}`, options);
        } else {
            post(`/${shopSlug}/account/addresses`, options);
        }
    };

    const handleSetDefault = (addressId: number) => {
        router.post(`/${shopSlug}/account/addresses/${addressId}/default`, {}, { preserveScroll: true });
    };

    const handleDelete = (addressId: number) => {
        router.delete(`/${shopSlug}/account/addresses/${addressId}`, {
            preserveScroll: true,
            onFinish: () => setConfirmDeleteId(null),
        });
    };

    return (
        <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h2 className="text-lg font-black tracking-tight">Saved Delivery Addresses</h2>
                    <p className="text-xs opacity-65">
                        Manage your saved delivery addresses for faster checkout.
                    </p>
                </div>

                {!showForm && (
                    <button
                        type="button"
                        onClick={resetFormForCreate}
                        style={{ backgroundColor: 'var(--store-accent)', color: 'var(--store-bg)' }}
                        className="min-h-10 px-4 py-2 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 hover:opacity-90 transition-opacity shrink-0"
                    >
                        <Plus className="w-4 h-4" />
                        <span>Add New Address</span>
                    </button>
                )}
            </div>

            {showForm && (
                <form
                    onSubmit={handleSubmit}
                    style={{ backgroundColor: 'var(--store-card)' }}
                    className="rounded-2xl border border-white/15 p-4 sm:p-6 space-y-4 shadow-xl"
                >
                    <div className="flex items-center justify-between border-b border-white/10 pb-3">
                        <h3 className="font-bold text-sm sm:text-base">
                            {editingId !== null ? 'Edit Delivery Address' : 'New Delivery Address'}
                        </h3>
                        <button
                            type="button"
                            onClick={() => {
                                setShowForm(false);
                                setEditingId(null);
                            }}
                            className="p-1.5 rounded-lg hover:bg-white/10 opacity-70 hover:opacity-100"
                            aria-label="Close address form"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>

                    <div className="space-y-1.5">
                        <span className="block text-xs font-bold uppercase tracking-wider opacity-75">
                            Address Label
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                            {PRESET_LABELS.map((preset) => {
                                const active = data.label === preset;
                                return (
                                    <button
                                        key={preset}
                                        type="button"
                                        onClick={() => setData('label', preset)}
                                        className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition-colors ${
                                            active
                                                ? 'bg-white text-zinc-950 border-white'
                                                : 'bg-black/25 border-white/15 opacity-75 hover:opacity-100'
                                        }`}
                                    >
                                        {preset}
                                    </button>
                                );
                            })}
                        </div>
                        {errors.label && <p className="text-xs text-red-400">{errors.label}</p>}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                            <label htmlFor="recipient_name" className="block text-xs font-bold uppercase tracking-wider opacity-75">
                                Recipient Name
                            </label>
                            <div className="relative">
                                <User className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-45" />
                                <input
                                    id="recipient_name"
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
                            <label htmlFor="addr_phone" className="block text-xs font-bold uppercase tracking-wider opacity-75">
                                Delivery Phone
                            </label>
                            <div className="relative">
                                <Phone className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-45" />
                                <input
                                    id="addr_phone"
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
                        idPrefix="addr_geo"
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
                        <label htmlFor="address_line" className="block text-xs font-bold uppercase tracking-wider opacity-75">
                            Full Street / Ward Address
                        </label>
                        <textarea
                            id="address_line"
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
                        <label htmlFor="delivery_notes" className="block text-xs font-bold uppercase tracking-wider opacity-75">
                            Rider Notes <span className="opacity-55 font-normal">(optional)</span>
                        </label>
                        <input
                            id="delivery_notes"
                            type="text"
                            value={data.delivery_notes}
                            onChange={(e) => setData('delivery_notes', e.target.value)}
                            placeholder="Call before arriving, leave at lobby..."
                            className="w-full min-h-11 px-3 py-2 rounded-xl bg-black/30 border border-white/15 text-sm focus:outline-none focus:border-white/50"
                        />
                        {errors.delivery_notes && <p className="text-xs text-red-400">{errors.delivery_notes}</p>}
                    </div>

                    <label className="flex items-center gap-2.5 cursor-pointer select-none">
                        <input
                            type="checkbox"
                            checked={data.is_default}
                            onChange={(e) => setData('is_default', e.target.checked)}
                            className="w-4 h-4 rounded border-white/25 bg-black/30"
                        />
                        <span className="text-xs font-medium opacity-85">Set as my default delivery address</span>
                    </label>

                    <div className="flex items-center justify-end gap-2.5 pt-2">
                        <button
                            type="button"
                            onClick={() => {
                                setShowForm(false);
                                setEditingId(null);
                            }}
                            className="min-h-10 px-4 py-2 rounded-xl border border-white/15 text-xs font-semibold hover:bg-white/10"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={processing}
                            style={{ backgroundColor: 'var(--store-accent)', color: 'var(--store-bg)' }}
                            className="min-h-10 px-5 py-2 rounded-xl text-xs font-bold hover:opacity-90 disabled:opacity-50"
                        >
                            {processing ? 'Saving...' : editingId !== null ? 'Update Address' : 'Save Address'}
                        </button>
                    </div>
                </form>
            )}

            {addresses.length === 0 && !showForm ? (
                <div
                    style={{ backgroundColor: 'var(--store-card)' }}
                    className="rounded-2xl border border-white/10 p-8 text-center space-y-3"
                >
                    <MapPin className="w-8 h-8 mx-auto opacity-45" />
                    <p className="text-sm font-semibold">No saved addresses yet</p>
                    <p className="text-xs opacity-60">Add your delivery address for 1-tap checkout.</p>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {addresses.map((addr) => {
                        const LabelIcon = addr.label === 'Work' ? Briefcase : addr.label === 'Home' ? Home : MapPin;

                        return (
                            <div
                                key={addr.id}
                                style={{ backgroundColor: 'var(--store-card)' }}
                                className={`rounded-2xl border p-4 sm:p-5 flex flex-col justify-between gap-4 transition-colors ${
                                    addr.is_default ? 'border-white/40 ring-1 ring-white/15' : 'border-white/10'
                                }`}
                            >
                                <div className="space-y-2.5">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 text-xs font-bold">
                                            <LabelIcon className="w-3.5 h-3.5" />
                                            <span>{addr.label}</span>
                                        </span>

                                        {addr.is_default && (
                                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[11px] font-bold">
                                                <Star className="w-3 h-3 fill-current" />
                                                <span>Default</span>
                                            </span>
                                        )}
                                    </div>

                                    <div>
                                        <p className="font-bold text-sm">
                                            {addr.recipient_name} <span className="opacity-65 font-normal">· {addr.phone}</span>
                                        </p>
                                        {(addr.township || addr.state_region) && (
                                            <p className="text-xs opacity-75 mt-0.5">
                                                {[addr.township, addr.state_region].filter(Boolean).join(', ')}
                                            </p>
                                        )}
                                        <p className="text-xs sm:text-sm opacity-90 mt-1.5 leading-relaxed">
                                            {addr.address_line}
                                        </p>
                                        {addr.delivery_notes && (
                                            <p className="text-xs text-amber-300/90 mt-1.5">
                                                Note: {addr.delivery_notes}
                                            </p>
                                        )}
                                    </div>
                                </div>

                                <div className="flex items-center justify-between gap-2 pt-3 border-t border-white/10">
                                    <div>
                                        {!addr.is_default && (
                                            <button
                                                type="button"
                                                onClick={() => handleSetDefault(addr.id)}
                                                className="text-xs font-semibold opacity-80 hover:opacity-100 underline underline-offset-4"
                                            >
                                                Set as Default
                                            </button>
                                        )}
                                    </div>

                                    <div className="flex items-center gap-2">
                                        <button
                                            type="button"
                                            onClick={() => startEditing(addr)}
                                            className="p-2 rounded-lg border border-white/10 hover:bg-white/10 text-xs font-semibold flex items-center gap-1"
                                            aria-label={`Edit ${addr.label} address`}
                                        >
                                            <Pencil className="w-3.5 h-3.5" />
                                            <span>Edit</span>
                                        </button>

                                        {confirmDeleteId === addr.id ? (
                                            <button
                                                type="button"
                                                onClick={() => handleDelete(addr.id)}
                                                className="px-2.5 py-2 rounded-lg bg-red-600 text-white text-xs font-bold"
                                            >
                                                Confirm
                                            </button>
                                        ) : (
                                            <button
                                                type="button"
                                                onClick={() => setConfirmDeleteId(addr.id)}
                                                className="p-2 rounded-lg border border-white/10 hover:bg-red-500/20 hover:border-red-500/40 hover:text-red-300 transition-colors"
                                                aria-label={`Delete ${addr.label} address`}
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

