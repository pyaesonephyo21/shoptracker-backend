import React, { useState } from 'react';
import { Head, Link, useForm } from '@inertiajs/react';
import StorefrontLayout, { StorefrontShop } from '@/Layouts/StorefrontLayout';
import GoogleSignInButton from '@/components/storefront/GoogleSignInButton';
import { Eye, EyeOff, Lock, Mail, Phone, ShoppingBag, User } from 'lucide-react';

interface CustomerRegisterProps {
    shop: StorefrontShop;
    googleEnabled: boolean;
}

export default function Register({ shop, googleEnabled }: CustomerRegisterProps) {
    const [showPassword, setShowPassword] = useState(false);

    const { data, setData, post, processing, errors } = useForm({
        name: '',
        phone: '',
        email: '',
        password: '',
        password_confirmation: '',
    });

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        post(`/${shop.slug}/register`);
    };

    return (
        <StorefrontLayout shop={shop}>
            <Head title={`Create Account - ${shop.name}`} />

            <div className="flex-1 flex items-center justify-center px-4 sm:px-6 pt-28 pb-16">
                <div className="w-full max-w-md">
                    <div
                        style={{ backgroundColor: 'var(--store-card)' }}
                        className="rounded-3xl border border-white/10 p-6 sm:p-8 shadow-2xl space-y-6"
                    >
                        <div className="space-y-2 text-center">
                            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-xs font-semibold text-white/80">
                                <ShoppingBag className="w-3.5 h-3.5" />
                                <span>{shop.name} Member</span>
                            </div>
                            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
                                Create your account
                            </h1>
                            <p className="text-sm opacity-70">
                                Save your delivery addresses with {shop.name} for faster checkout.
                            </p>
                        </div>

                        <GoogleSignInButton
                            shopSlug={shop.slug}
                            enabled={googleEnabled}
                            label="Sign up with Google"
                        />

                        <div className="relative flex items-center py-1">
                            <div className="flex-grow border-t border-white/10" />
                            <span className="shrink mx-3 text-xs uppercase tracking-widest opacity-50 font-semibold">
                                or register manually
                            </span>
                            <div className="flex-grow border-t border-white/10" />
                        </div>

                        <form onSubmit={handleSubmit} className="space-y-4">
                            <div className="space-y-1.5">
                                <label htmlFor="name" className="block text-xs font-bold uppercase tracking-wider opacity-80">
                                    Full Name
                                </label>
                                <div className="relative">
                                    <User className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 opacity-50" />
                                    <input
                                        id="name"
                                        type="text"
                                        autoComplete="name"
                                        value={data.name}
                                        onChange={(e) => setData('name', e.target.value)}
                                        placeholder="Su Su Aung"
                                        className="w-full min-h-11 pl-10 pr-4 py-2.5 rounded-xl bg-black/30 border border-white/15 text-sm placeholder:text-white/35 focus:outline-none focus:border-white/50 focus:ring-1 focus:ring-white/30"
                                        required
                                    />
                                </div>
                                {errors.name && (
                                    <p className="text-xs text-red-400 font-medium">{errors.name}</p>
                                )}
                            </div>

                            <div className="space-y-1.5">
                                <label htmlFor="phone" className="block text-xs font-bold uppercase tracking-wider opacity-80">
                                    Phone Number <span className="opacity-55 font-normal">(or fill Email below)</span>
                                </label>
                                <div className="relative">
                                    <Phone className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 opacity-50" />
                                    <input
                                        id="phone"
                                        type="tel"
                                        inputMode="tel"
                                        autoComplete="tel"
                                        value={data.phone}
                                        onChange={(e) => setData('phone', e.target.value)}
                                        placeholder="09xxxxxxxxx"
                                        className="w-full min-h-11 pl-10 pr-4 py-2.5 rounded-xl bg-black/30 border border-white/15 text-sm placeholder:text-white/35 focus:outline-none focus:border-white/50 focus:ring-1 focus:ring-white/30"
                                    />
                                </div>
                                {errors.phone && (
                                    <p className="text-xs text-red-400 font-medium">{errors.phone}</p>
                                )}
                            </div>

                            <div className="space-y-1.5">
                                <label htmlFor="email" className="block text-xs font-bold uppercase tracking-wider opacity-80">
                                    Email Address <span className="opacity-55 font-normal">(optional if phone provided)</span>
                                </label>
                                <div className="relative">
                                    <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 opacity-50" />
                                    <input
                                        id="email"
                                        type="email"
                                        autoComplete="email"
                                        value={data.email}
                                        onChange={(e) => setData('email', e.target.value)}
                                        placeholder="you@example.com"
                                        className="w-full min-h-11 pl-10 pr-4 py-2.5 rounded-xl bg-black/30 border border-white/15 text-sm placeholder:text-white/35 focus:outline-none focus:border-white/50 focus:ring-1 focus:ring-white/30"
                                    />
                                </div>
                                {errors.email && (
                                    <p className="text-xs text-red-400 font-medium">{errors.email}</p>
                                )}
                            </div>

                            <div className="space-y-1.5">
                                <label htmlFor="password" className="block text-xs font-bold uppercase tracking-wider opacity-80">
                                    Password
                                </label>
                                <div className="relative">
                                    <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 opacity-50" />
                                    <input
                                        id="password"
                                        type={showPassword ? 'text' : 'password'}
                                        autoComplete="new-password"
                                        value={data.password}
                                        onChange={(e) => setData('password', e.target.value)}
                                        placeholder="At least 6 characters"
                                        className="w-full min-h-11 pl-10 pr-11 py-2.5 rounded-xl bg-black/30 border border-white/15 text-sm placeholder:text-white/35 focus:outline-none focus:border-white/50 focus:ring-1 focus:ring-white/30"
                                        required
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowPassword(!showPassword)}
                                        className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-white/50 hover:text-white"
                                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                                    >
                                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                    </button>
                                </div>
                                {errors.password && (
                                    <p className="text-xs text-red-400 font-medium">{errors.password}</p>
                                )}
                            </div>

                            <div className="space-y-1.5">
                                <label htmlFor="password_confirmation" className="block text-xs font-bold uppercase tracking-wider opacity-80">
                                    Confirm Password
                                </label>
                                <div className="relative">
                                    <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 opacity-50" />
                                    <input
                                        id="password_confirmation"
                                        type={showPassword ? 'text' : 'password'}
                                        autoComplete="new-password"
                                        value={data.password_confirmation}
                                        onChange={(e) => setData('password_confirmation', e.target.value)}
                                        placeholder="Re-enter password"
                                        className="w-full min-h-11 pl-10 pr-4 py-2.5 rounded-xl bg-black/30 border border-white/15 text-sm placeholder:text-white/35 focus:outline-none focus:border-white/50 focus:ring-1 focus:ring-white/30"
                                        required
                                    />
                                </div>
                            </div>

                            <button
                                type="submit"
                                disabled={processing}
                                style={{ backgroundColor: 'var(--store-accent)', color: 'var(--store-bg)' }}
                                className="w-full min-h-11 py-3 rounded-xl font-bold text-sm tracking-wide hover:opacity-90 active:scale-[0.99] transition-all disabled:opacity-50"
                            >
                                {processing ? 'Creating account...' : 'Create Account'}
                            </button>
                        </form>

                        <p className="text-center text-sm opacity-75">
                            Already have an account?{' '}
                            <Link
                                href={`/${shop.slug}/login`}
                                className="font-bold underline underline-offset-4 hover:opacity-100"
                            >
                                Sign in
                            </Link>
                        </p>
                    </div>
                </div>
            </div>
        </StorefrontLayout>
    );
}

