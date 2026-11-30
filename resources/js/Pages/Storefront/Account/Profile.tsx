import React from 'react';
import { router, useForm, usePage } from '@inertiajs/react';
import { StorefrontShop } from '@/Layouts/StorefrontLayout';
import CustomerAvatar from '@/components/storefront/CustomerAvatar';
import StorefrontAccountLayout from '@/components/storefront/StorefrontAccountLayout';
import { StorefrontSharedProps } from '@/types/storefront';
import { Lock, LogOut, Mail, Phone, User } from 'lucide-react';

interface AccountProfileProps {
    shop: StorefrontShop;
}

export default function Profile({ shop }: AccountProfileProps) {
    const { props } = usePage<StorefrontSharedProps>();
    const customer = props.customer ?? null;

    const { data, setData, put, processing, errors, reset } = useForm({
        name: customer?.name || '',
        phone: customer?.phone || '',
        email: customer?.email || '',
        current_password: '',
        password: '',
        password_confirmation: '',
    });

    const handleProfileSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        put(`/${shop.slug}/account/profile`, {
            preserveScroll: true,
            onSuccess: () => reset('current_password', 'password', 'password_confirmation'),
        });
    };

    if (!customer) {
        return null;
    }

    return (
        <StorefrontAccountLayout shop={shop} title="Profile & Security">
            <div className="space-y-4">
                <form
                    onSubmit={handleProfileSubmit}
                    style={{ backgroundColor: 'var(--store-card)' }}
                    className="rounded-2xl border border-white/10 p-4 sm:p-6 space-y-5"
                >
                    <div className="flex items-center gap-3.5 pb-4 border-b border-white/10">
                        <CustomerAvatar
                            name={customer.name}
                            avatarUrl={customer.avatar_url}
                            size="lg"
                        />
                        <div className="min-w-0">
                            <h2 className="text-base sm:text-lg font-black tracking-tight truncate">
                                {customer.name}
                            </h2>
                            <p className="text-xs opacity-65 truncate">
                                {[customer.phone, customer.email].filter(Boolean).join(' · ') || 'Signed in with Google'}
                            </p>
                        </div>
                    </div>

                <div className="space-y-4">
                    <div className="space-y-1.5">
                        <label htmlFor="profile_name" className="block text-xs font-bold uppercase tracking-wider opacity-75">
                            Full Name
                        </label>
                        <div className="relative">
                            <User className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-45" />
                            <input
                                id="profile_name"
                                type="text"
                                value={data.name}
                                onChange={(e) => setData('name', e.target.value)}
                                className="w-full min-h-11 pl-9 pr-3 py-2 rounded-xl bg-black/30 border border-white/15 text-sm focus:outline-none focus:border-white/50"
                                required
                            />
                        </div>
                        {errors.name && <p className="text-xs text-red-400">{errors.name}</p>}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                            <label htmlFor="profile_phone" className="block text-xs font-bold uppercase tracking-wider opacity-75">
                                Phone Number
                            </label>
                            <div className="relative">
                                <Phone className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-45" />
                                <input
                                    id="profile_phone"
                                    type="tel"
                                    inputMode="tel"
                                    value={data.phone}
                                    onChange={(e) => setData('phone', e.target.value)}
                                    placeholder="09xxxxxxxxx"
                                    className="w-full min-h-11 pl-9 pr-3 py-2 rounded-xl bg-black/30 border border-white/15 text-sm focus:outline-none focus:border-white/50"
                                />
                            </div>
                            {errors.phone && <p className="text-xs text-red-400">{errors.phone}</p>}
                        </div>

                        <div className="space-y-1.5">
                            <label htmlFor="profile_email" className="block text-xs font-bold uppercase tracking-wider opacity-75">
                                Email Address
                            </label>
                            <div className="relative">
                                <Mail className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-45" />
                                <input
                                    id="profile_email"
                                    type="email"
                                    value={data.email}
                                    onChange={(e) => setData('email', e.target.value)}
                                    placeholder="you@example.com"
                                    className="w-full min-h-11 pl-9 pr-3 py-2 rounded-xl bg-black/30 border border-white/15 text-sm focus:outline-none focus:border-white/50"
                                />
                            </div>
                            {errors.email && <p className="text-xs text-red-400">{errors.email}</p>}
                        </div>
                    </div>
                </div>

                <div className="pt-4 border-t border-white/10 space-y-4">
                    <div>
                        <h3 className="text-sm font-bold">
                            {customer.has_password ? 'Change Password' : 'Set a Password (Optional)'}
                        </h3>
                        <p className="text-xs opacity-60">
                            {customer.has_password
                                ? 'Leave password fields blank if you only want to update your contact details.'
                                : 'Set a password so you can also sign in directly with your phone or email.'}
                        </p>
                    </div>

                    {customer.has_password && (
                        <div className="space-y-1.5">
                            <label htmlFor="current_password" className="block text-xs font-bold uppercase tracking-wider opacity-75">
                                Current Password
                            </label>
                            <div className="relative">
                                <Lock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-45" />
                                <input
                                    id="current_password"
                                    type="password"
                                    autoComplete="current-password"
                                    value={data.current_password}
                                    onChange={(e) => setData('current_password', e.target.value)}
                                    className="w-full min-h-11 pl-9 pr-3 py-2 rounded-xl bg-black/30 border border-white/15 text-sm focus:outline-none focus:border-white/50"
                                />
                            </div>
                            {errors.current_password && <p className="text-xs text-red-400">{errors.current_password}</p>}
                        </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                            <label htmlFor="new_password" className="block text-xs font-bold uppercase tracking-wider opacity-75">
                                New Password
                            </label>
                            <input
                                id="new_password"
                                type="password"
                                autoComplete="new-password"
                                value={data.password}
                                onChange={(e) => setData('password', e.target.value)}
                                placeholder="At least 6 characters"
                                className="w-full min-h-11 px-3 py-2 rounded-xl bg-black/30 border border-white/15 text-sm focus:outline-none focus:border-white/50"
                            />
                            {errors.password && <p className="text-xs text-red-400">{errors.password}</p>}
                        </div>

                        <div className="space-y-1.5">
                            <label htmlFor="new_password_confirmation" className="block text-xs font-bold uppercase tracking-wider opacity-75">
                                Confirm New Password
                            </label>
                            <input
                                id="new_password_confirmation"
                                type="password"
                                autoComplete="new-password"
                                value={data.password_confirmation}
                                onChange={(e) => setData('password_confirmation', e.target.value)}
                                className="w-full min-h-11 px-3 py-2 rounded-xl bg-black/30 border border-white/15 text-sm focus:outline-none focus:border-white/50"
                            />
                        </div>
                    </div>
                </div>

                <div className="flex justify-end pt-2">
                    <button
                        type="submit"
                        disabled={processing}
                        style={{ backgroundColor: 'var(--store-accent)', color: 'var(--store-bg)' }}
                        className="min-h-11 px-6 py-2.5 rounded-xl font-bold text-sm hover:opacity-90 disabled:opacity-50"
                    >
                        {processing ? 'Saving...' : 'Save Profile'}
                    </button>
                </div>
            </form>

            <div
                style={{ backgroundColor: 'var(--store-card)' }}
                className="rounded-2xl border border-white/10 p-4 sm:p-5 flex items-center justify-between gap-3"
            >
                <div className="min-w-0">
                    <p className="text-sm font-bold">Session</p>
                    <p className="text-xs opacity-60">Sign out of your {shop.name} customer account on this device.</p>
                </div>
                <button
                    type="button"
                    onClick={() => router.post(`/${shop.slug}/logout`)}
                    className="min-h-10 px-4 py-2 rounded-xl border border-red-500/30 bg-red-500/10 text-red-300 hover:bg-red-500/20 transition-colors text-xs font-bold inline-flex items-center gap-2 shrink-0"
                >
                    <LogOut className="w-4 h-4" />
                    <span>Sign Out</span>
                </button>
            </div>
        </div>
        </StorefrontAccountLayout>
    );
}
