import React, { useState } from 'react';
import { Head, Link, useForm } from '@inertiajs/react';
import StorefrontLayout, { StorefrontShop } from '@/Layouts/StorefrontLayout';
import GoogleSignInButton from '@/components/storefront/GoogleSignInButton';
import { Eye, EyeOff, Lock, ShoppingBag, Smartphone } from 'lucide-react';

interface CustomerLoginProps {
    shop: StorefrontShop;
    googleEnabled: boolean;
}

export default function Login({ shop, googleEnabled }: CustomerLoginProps) {
    const [showPassword, setShowPassword] = useState(false);

    const { data, setData, post, processing, errors } = useForm({
        identifier: '',
        password: '',
        remember: true,
    });

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        post(`/${shop.slug}/login`);
    };

    return (
        <StorefrontLayout shop={shop}>
            <Head title={`Sign In - ${shop.name}`} />

            <div className="flex-1 flex items-center justify-center px-4 sm:px-6 pt-28 pb-16">
                <div className="w-full max-w-md space-y-6">
                    <div
                        style={{ backgroundColor: 'var(--store-card)' }}
                        className="rounded-3xl border border-white/10 p-6 sm:p-8 shadow-2xl space-y-6"
                    >
                        <div className="space-y-2 text-center">
                            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-xs font-semibold text-white/80">
                                <ShoppingBag className="w-3.5 h-3.5" />
                                <span>{shop.name} Account</span>
                            </div>
                            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
                                Welcome back
                            </h1>
                            <p className="text-sm opacity-70">
                                Sign in to access your saved addresses and track orders at {shop.name}.
                            </p>
                        </div>

                        <GoogleSignInButton shopSlug={shop.slug} enabled={googleEnabled} />

                        <div className="relative flex items-center py-1">
                            <div className="flex-grow border-t border-white/10" />
                            <span className="shrink mx-3 text-xs uppercase tracking-widest opacity-50 font-semibold">
                                or sign in with phone / email
                            </span>
                            <div className="flex-grow border-t border-white/10" />
                        </div>

                        <form onSubmit={handleSubmit} className="space-y-4">
                            <div className="space-y-1.5">
                                <label htmlFor="identifier" className="block text-xs font-bold uppercase tracking-wider opacity-80">
                                    Phone Number or Email
                                </label>
                                <div className="relative">
                                    <Smartphone className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 opacity-50" />
                                    <input
                                        id="identifier"
                                        type="text"
                                        autoComplete="username"
                                        value={data.identifier}
                                        onChange={(e) => setData('identifier', e.target.value)}
                                        placeholder="09xxxxxxxxx or you@example.com"
                                        className="w-full min-h-11 pl-10 pr-4 py-2.5 rounded-xl bg-black/30 border border-white/15 text-sm placeholder:text-white/35 focus:outline-none focus:border-white/50 focus:ring-1 focus:ring-white/30"
                                        required
                                    />
                                </div>
                                {errors.identifier && (
                                    <p className="text-xs text-red-400 font-medium">{errors.identifier}</p>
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
                                        autoComplete="current-password"
                                        value={data.password}
                                        onChange={(e) => setData('password', e.target.value)}
                                        placeholder="Enter your password"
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

                            <label className="flex items-center gap-2.5 cursor-pointer select-none pt-1">
                                <input
                                    type="checkbox"
                                    checked={data.remember}
                                    onChange={(e) => setData('remember', e.target.checked)}
                                    className="w-4 h-4 rounded border-white/25 bg-black/30"
                                />
                                <span className="text-xs opacity-80">Keep me signed in on this device</span>
                            </label>

                            <button
                                type="submit"
                                disabled={processing}
                                style={{ backgroundColor: 'var(--store-accent)', color: 'var(--store-bg)' }}
                                className="w-full min-h-11 py-3 rounded-xl font-bold text-sm tracking-wide hover:opacity-90 active:scale-[0.99] transition-all disabled:opacity-50"
                            >
                                {processing ? 'Signing in...' : 'Sign In'}
                            </button>
                        </form>

                        <p className="text-center text-sm opacity-75">
                            New here?{' '}
                            <Link
                                href={`/${shop.slug}/register`}
                                className="font-bold underline underline-offset-4 hover:opacity-100"
                            >
                                Create an account
                            </Link>
                        </p>
                    </div>
                </div>
            </div>
        </StorefrontLayout>
    );
}

