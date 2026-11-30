import React from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import StorefrontLayout, { StorefrontShop } from '@/Layouts/StorefrontLayout';
import CustomerAvatar from '@/components/storefront/CustomerAvatar';
import { StorefrontSharedProps } from '@/types/storefront';
import { ArrowLeft, LogOut, MapPin, Package, ShieldCheck, ShoppingBag } from 'lucide-react';

interface StorefrontAccountLayoutProps {
    shop: StorefrontShop;
    title: string;
    children: React.ReactNode;
}

export default function StorefrontAccountLayout({
    shop,
    title,
    children,
}: StorefrontAccountLayoutProps) {
    const { url, props } = usePage<StorefrontSharedProps>();
    const customer = props.customer ?? null;

    if (!customer) {
        return null;
    }

    const navItems = [
        {
            key: 'orders',
            label: 'Orders',
            href: `/${shop.slug}/account/orders`,
            icon: Package,
        },
        {
            key: 'addresses',
            label: 'Addresses',
            href: `/${shop.slug}/account/addresses`,
            icon: MapPin,
        },
        {
            key: 'profile',
            label: 'Profile',
            href: `/${shop.slug}/account/profile`,
            icon: ShieldCheck,
        },
    ];

    const pathname = url.split('?')[0];

    const isItemActive = (item: (typeof navItems)[number]) =>
        pathname === item.href ||
        pathname.startsWith(`${item.href}/`) ||
        (item.key === 'orders' && pathname === `/${shop.slug}/account`);

    const handleLogout = () => {
        router.post(`/${shop.slug}/logout`);
    };

    return (
        <StorefrontLayout shop={shop}>
            <Head title={`${title} - ${shop.name}`} />

            <div className="max-w-6xl mx-auto w-full px-3.5 sm:px-6 md:px-10 pt-20 sm:pt-24 pb-12 space-y-3 sm:space-y-5">
                {/* Slim Mobile-First Store Back Bar + Account Navigation */}
                <div className="space-y-2.5 lg:hidden">
                    <div className="flex items-center justify-between gap-2">
                        <Link
                            href={`/${shop.slug}`}
                            className="inline-flex items-center gap-1.5 min-h-9 px-2.5 py-1.5 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 text-xs font-bold transition-colors"
                        >
                            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                            <span>Back to Home</span>
                        </Link>

                        <Link
                            href={`/${shop.slug}/products`}
                            className="inline-flex items-center gap-1.5 min-h-9 px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 text-xs font-bold transition-colors"
                        >
                            <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                            <span>Shop All</span>
                        </Link>
                    </div>

                    <nav aria-label="Account sections">
                        <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-black/35 border border-white/10">
                            {navItems.map((item) => {
                                const Icon = item.icon;
                                const active = isItemActive(item);

                                return (
                                    <Link
                                        key={item.key}
                                        href={item.href}
                                        className={`min-h-10 px-1.5 py-2 rounded-xl text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                                            active
                                                ? 'bg-white text-zinc-950 shadow-sm'
                                                : 'opacity-70 hover:opacity-100 hover:bg-white/5'
                                        }`}
                                    >
                                        <Icon className="w-3.5 h-3.5 shrink-0" />
                                        <span>{item.label}</span>
                                    </Link>
                                );
                            })}
                        </div>
                    </nav>
                </div>

                {/* Desktop Sidebar + Content Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                    <aside className="hidden lg:flex lg:col-span-3 flex-col gap-3">
                        <div
                            style={{ backgroundColor: 'var(--store-card)' }}
                            className="rounded-2xl border border-white/10 p-4 flex items-center gap-3"
                        >
                            <CustomerAvatar
                                name={customer.name}
                                avatarUrl={customer.avatar_url}
                                size="md"
                            />
                            <div className="min-w-0">
                                <p className="text-sm font-black truncate">{customer.name}</p>
                                <p className="text-xs opacity-65 truncate">
                                    {[customer.phone, customer.email].filter(Boolean).join(' · ') || 'Signed in with Google'}
                                </p>
                            </div>
                        </div>

                        <nav aria-label="Account sections" className="p-1.5 rounded-2xl bg-black/35 border border-white/10 space-y-1">
                            {navItems.map((item) => {
                                const Icon = item.icon;
                                const active = isItemActive(item);

                                return (
                                    <Link
                                        key={item.key}
                                        href={item.href}
                                        className={`min-h-11 px-3.5 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2.5 transition-colors ${
                                            active
                                                ? 'bg-white text-zinc-950 shadow-sm'
                                                : 'opacity-75 hover:opacity-100 hover:bg-white/5'
                                        }`}
                                    >
                                        <Icon className="w-4 h-4 shrink-0" />
                                        <span>{item.label}</span>
                                    </Link>
                                );
                            })}
                        </nav>

                        <div className="pt-1 flex flex-col gap-2">
                            <Link
                                href={`/${shop.slug}`}
                                className="min-h-10 px-3.5 py-2 rounded-xl border border-white/10 hover:bg-white/5 text-xs font-bold flex items-center gap-2 opacity-80 hover:opacity-100 transition-colors"
                            >
                                <ArrowLeft className="w-3.5 h-3.5" />
                                <span>Back to {shop.name}</span>
                            </Link>

                            <button
                                type="button"
                                onClick={handleLogout}
                                className="min-h-10 px-3.5 py-2 rounded-xl border border-white/10 hover:bg-red-500/15 hover:border-red-500/40 hover:text-red-300 transition-colors text-xs font-bold flex items-center gap-2"
                            >
                                <LogOut className="w-3.5 h-3.5" />
                                <span>Sign Out</span>
                            </button>
                        </div>
                    </aside>

                    <div className="lg:col-span-9 min-w-0">
                        {children}
                    </div>
                </div>
            </div>
        </StorefrontLayout>
    );
}
