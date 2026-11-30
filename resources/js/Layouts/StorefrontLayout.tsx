import React, { useEffect, useState } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import {
    AlertCircle,
    CheckCircle2,
    LogOut,
    MapPin,
    Menu,
    Package,
    ShieldCheck,
    ShoppingCart,
    User,
    X,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { StorefrontSharedProps, StorefrontShopSettings } from '@/types/storefront';
import { StorefrontCartProvider, useStorefrontCart } from '@/lib/storefrontCart';
import StorefrontCartDrawer from '@/components/storefront/StorefrontCartDrawer';
import CustomerAvatar from '@/components/storefront/CustomerAvatar';
import {
    buildContactChannels,
    ChannelGlyph,
} from '@/components/storefront/StorefrontSocialLinks';

export interface StorefrontShop {
    id?: number;
    name: string;
    slug: string;
    currency_code?: string;
    settings?: StorefrontShopSettings;
}

interface StorefrontLayoutProps {
    shop: StorefrontShop;
    children: React.ReactNode;
}

export default function StorefrontLayout({ shop, children }: StorefrontLayoutProps) {
    const [isScrolled, setIsScrolled] = useState(false);
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const { props } = usePage<StorefrontSharedProps>();
    const customer = props.customer ?? null;
    const { totalItemsCount, openDrawer } = useStorefrontCart(shop.slug);
    const [dismissedFlashKey, setDismissedFlashKey] = useState<string | null>(null);

    const flashType = props.flash?.success ? 'success' : (props.flash?.error ? 'error' : null);
    const flashMessage = props.flash?.success || props.flash?.error || null;
    const flashKey = flashMessage ? `${flashType}:${flashMessage}` : null;
    const showFlash = Boolean(flashKey && flashKey !== dismissedFlashKey);

    useEffect(() => {
        if (!flashKey) {
            return;
        }
        const timer = window.setTimeout(() => {
            setDismissedFlashKey(flashKey);
        }, 4500);

        return () => window.clearTimeout(timer);
    }, [flashKey]);

    const theme = shop.settings?.theme || {};
    const storeBg = theme.background_color || '#09090b';
    const storeText = theme.text_color || '#f4f4f5';
    const storeAccent = theme.accent_color || '#ffffff';
    const storeCard = theme.card_bg || '#18181b';

    const themeStyles = {
        '--store-bg': storeBg,
        '--store-text': storeText,
        '--store-accent': storeAccent,
        '--store-card': storeCard,
    } as React.CSSProperties;

    useEffect(() => {
        const root = document.documentElement;
        root.style.setProperty('--store-bg', storeBg);
        root.style.setProperty('--store-text', storeText);
        root.style.setProperty('--store-accent', storeAccent);
        root.style.setProperty('--store-card', storeCard);

        return () => {
            root.style.removeProperty('--store-bg');
            root.style.removeProperty('--store-text');
            root.style.removeProperty('--store-accent');
            root.style.removeProperty('--store-card');
        };
    }, [storeBg, storeText, storeAccent, storeCard]);

    useEffect(() => {
        const handleScroll = () => {
            setIsScrolled(window.scrollY > 20);
        };
        window.addEventListener('scroll', handleScroll);
        return () => window.removeEventListener('scroll', handleScroll);
    }, []);

    return (
        <StorefrontCartProvider shopSlug={shop.slug}>
        <div
            style={themeStyles} 
            className="min-h-screen bg-[var(--store-bg)] text-[var(--store-text)] font-sans flex flex-col transition-colors duration-300 selection:bg-[var(--store-accent)] selection:text-[var(--store-bg)]"
        >
            {/* Top Announcement Bar (Optional) */}
            {shop.settings?.announcement && (
                <div className="bg-[var(--store-card)] text-[var(--store-text)] text-center py-2 px-4 text-xs font-semibold tracking-wide border-b border-white/10 relative z-50">
                    {shop.settings.announcement}
                </div>
            )}

            {/* Header / Navbar */}
            <header 
                className={`fixed top-0 left-0 right-0 z-40 transition-all duration-300 ${
                    shop.settings?.announcement ? (isScrolled ? 'top-0' : 'top-8') : 'top-0'
                } ${
                    isScrolled 
                        ? 'bg-[var(--store-bg)]/90 backdrop-blur-xl border-b border-white/10 py-3.5 shadow-sm text-[var(--store-text)]' 
                        : 'bg-gradient-to-b from-black/80 via-black/30 to-transparent py-4 text-white'
                }`}
            >
                <div className="max-w-7xl mx-auto px-6 md:px-12 flex justify-between items-center">
                    
                    {/* Logo Area */}
                    <Link href={`/${shop.slug}`} className="flex items-center gap-2.5 group">
                        <motion.div 
                            whileHover={{ rotate: 180 }} 
                            transition={{ duration: 0.5, ease: 'easeInOut' }}
                            style={{ backgroundColor: 'var(--store-accent)', color: 'var(--store-bg)' }}
                            className="w-9 h-9 rounded-xl flex items-center justify-center shadow-sm font-black text-lg leading-none"
                        >
                            {shop.name.charAt(0).toUpperCase()}
                        </motion.div>
                        <span className="font-black text-xl tracking-tight group-hover:opacity-80 transition-opacity text-[var(--store-text)]">
                            {shop.name}
                        </span>
                    </Link>

                    {/* Desktop Navigation */}
                    <nav className="hidden md:flex items-center gap-8 text-sm font-semibold text-[var(--store-text)]">
                        <Link href={`/${shop.slug}`} className="hover:opacity-75 transition-opacity">Home</Link>
                        <Link href={`/${shop.slug}/products`} className="hover:opacity-75 transition-opacity">Shop All</Link>
                        <Link href={`/${shop.slug}/products?filter=categories`} className="hover:opacity-75 transition-opacity">Categories</Link>
                        <Link href={`/${shop.slug}/contact`} className="hover:opacity-75 transition-opacity">Contact</Link>
                    </nav>

                    {/* Actions Area */}
                    <div className="flex items-center gap-2 sm:gap-3">
                        {customer ? (
                            <Link
                                href={`/${shop.slug}/account/orders`}
                                className="flex items-center gap-2 px-2.5 py-1.5 rounded-full border border-white/15 bg-white/10 hover:bg-white/20 transition-colors text-[var(--store-text)]"
                                aria-label="Customer Account"
                            >
                                <CustomerAvatar
                                    name={customer.name}
                                    avatarUrl={customer.avatar_url}
                                    size="sm"
                                />
                                <span className="hidden sm:inline text-xs font-semibold max-w-24 truncate">
                                    {customer.name.split(' ')[0]}
                                </span>
                            </Link>
                        ) : (
                            <Link
                                href={`/${shop.slug}/login`}
                                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-white/15 bg-white/10 hover:bg-white/20 transition-colors text-xs font-semibold text-[var(--store-text)]"
                                aria-label="Sign In"
                            >
                                <User className="w-4 h-4" />
                                <span className="hidden sm:inline">Sign In</span>
                            </Link>
                        )}

                        <button
                            type="button"
                            onClick={openDrawer}
                            className="relative p-2.5 rounded-full hover:bg-white/10 transition-colors group text-[var(--store-text)]"
                            aria-label="Open shopping cart"
                        >
                            <ShoppingCart className="w-5 h-5 group-hover:scale-110 transition-transform" />
                            <span
                                style={{ backgroundColor: 'var(--store-accent)', color: 'var(--store-bg)' }}
                                className="absolute top-1 right-1 text-[10px] font-bold min-w-4 h-4 px-1 rounded-full flex items-center justify-center shadow-xs"
                            >
                                {totalItemsCount}
                            </span>
                        </button>
                        
                        <button 
                            className="md:hidden p-2.5 rounded-full hover:bg-white/10 transition-colors text-[var(--store-text)]"
                            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                            aria-label="Toggle Navigation Menu"
                        >
                            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
                        </button>
                    </div>
                </div>
            </header>

                    {/* Mobile Navigation Drawer */}
            <AnimatePresence>
                {mobileMenuOpen && (
                    <motion.div
                        initial={{ opacity: 0, y: -12 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -12 }}
                        className="fixed inset-0 z-50 bg-zinc-950/98 backdrop-blur-2xl pt-5 pb-8 px-6 md:hidden flex flex-col justify-between overflow-y-auto text-white"
                    >
                        <div>
                            <div className="flex justify-between items-center mb-6 pb-4 border-b border-zinc-800">
                                <span className="font-black text-xl tracking-tight">{shop.name}</span>
                                <button
                                    type="button"
                                    onClick={() => setMobileMenuOpen(false)}
                                    className="p-2 -mr-2 text-zinc-400 hover:text-white rounded-full"
                                    aria-label="Close Navigation Menu"
                                >
                                    <X className="w-6 h-6" />
                                </button>
                            </div>
                            <nav className="flex flex-col gap-5 text-xl font-bold tracking-tight">
                                <Link href={`/${shop.slug}`} onClick={() => setMobileMenuOpen(false)} className="hover:text-zinc-400 transition-colors">Home</Link>
                                <Link href={`/${shop.slug}/products`} onClick={() => setMobileMenuOpen(false)} className="hover:text-zinc-400 transition-colors">Shop All</Link>
                                <Link href={`/${shop.slug}/products?filter=categories`} onClick={() => setMobileMenuOpen(false)} className="hover:text-zinc-400 transition-colors">Categories</Link>
                                <Link href={`/${shop.slug}/contact`} onClick={() => setMobileMenuOpen(false)} className="hover:text-zinc-400 transition-colors">Contact Us</Link>
                            </nav>
                        </div>

                        <div className="mt-8 pt-6 border-t border-zinc-800 flex flex-col gap-3">
                            {customer ? (
                                <>
                                    <Link
                                        href={`/${shop.slug}/account/profile`}
                                        onClick={() => setMobileMenuOpen(false)}
                                        className="flex items-center gap-3 px-3.5 py-3 rounded-2xl bg-white/10 text-white"
                                    >
                                        <CustomerAvatar
                                            name={customer.name}
                                            avatarUrl={customer.avatar_url}
                                            size="md"
                                        />
                                        <div className="min-w-0">
                                            <div className="text-sm font-bold truncate">{customer.name}</div>
                                            <div className="text-xs text-zinc-400 truncate">
                                                {[customer.phone, customer.email].filter(Boolean).join(' · ') || 'Customer Account'}
                                            </div>
                                        </div>
                                    </Link>

                                    <div className="grid grid-cols-3 gap-2">
                                        <Link
                                            href={`/${shop.slug}/account/orders`}
                                            onClick={() => setMobileMenuOpen(false)}
                                            className="min-h-10 px-2 py-2 rounded-xl bg-white/5 border border-white/10 text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-white/10"
                                        >
                                            <Package className="w-3.5 h-3.5 shrink-0" />
                                            <span>Orders</span>
                                        </Link>
                                        <Link
                                            href={`/${shop.slug}/account/addresses`}
                                            onClick={() => setMobileMenuOpen(false)}
                                            className="min-h-10 px-2 py-2 rounded-xl bg-white/5 border border-white/10 text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-white/10"
                                        >
                                            <MapPin className="w-3.5 h-3.5 shrink-0" />
                                            <span>Addresses</span>
                                        </Link>
                                        <Link
                                            href={`/${shop.slug}/account/profile`}
                                            onClick={() => setMobileMenuOpen(false)}
                                            className="min-h-10 px-2 py-2 rounded-xl bg-white/5 border border-white/10 text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-white/10"
                                        >
                                            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                                            <span>Profile</span>
                                        </Link>
                                    </div>

                                    <button
                                        type="button"
                                        onClick={() => {
                                            setMobileMenuOpen(false);
                                            router.post(`/${shop.slug}/logout`);
                                        }}
                                        className="w-full min-h-11 px-4 py-2.5 rounded-2xl border border-red-500/30 bg-red-500/10 text-red-300 hover:bg-red-500/20 text-xs font-bold flex items-center justify-center gap-2"
                                    >
                                        <LogOut className="w-4 h-4" />
                                        <span>Sign Out</span>
                                    </button>
                                </>
                            ) : (
                                <>
                                    <Link
                                        href={`/${shop.slug}/login`}
                                        onClick={() => setMobileMenuOpen(false)}
                                        className="w-full py-3.5 rounded-2xl bg-white text-zinc-950 text-center text-sm font-bold"
                                    >
                                        Sign In
                                    </Link>
                                    <Link
                                        href={`/${shop.slug}/register`}
                                        onClick={() => setMobileMenuOpen(false)}
                                        className="w-full py-3.5 rounded-2xl border border-white/20 text-white text-center text-sm font-bold"
                                    >
                                        Create Account
                                    </Link>
                                </>
                            )}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            <AnimatePresence>
                {showFlash && flashMessage && (
                    <motion.div
                        initial={{ opacity: 0, y: -12 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -12 }}
                        className="fixed top-20 right-4 left-4 sm:left-auto sm:max-w-sm z-50"
                    >
                        <div
                            className={`flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border shadow-xl backdrop-blur-xl text-sm font-medium ${
                                flashType === 'error'
                                    ? 'bg-red-950/90 border-red-500/40 text-red-100'
                                    : 'bg-zinc-900/95 border-emerald-500/40 text-emerald-100'
                            }`}
                        >
                            <div className="flex items-center gap-2.5 min-w-0">
                                {flashType === 'error' ? (
                                    <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                                ) : (
                                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                                )}
                                <span className="truncate">{flashMessage}</span>
                            </div>
                            <button
                                type="button"
                                onClick={() => setDismissedFlashKey(flashKey)}
                                className="p-1 rounded-full hover:bg-white/10 text-white/70 shrink-0"
                                aria-label="Dismiss notification"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Main Content Area */}
            <main className="flex-1 flex flex-col w-full">
                <AnimatePresence mode="wait">
                    <motion.div
                        key={window.location.pathname}
                        initial={{ opacity: 0, y: 15 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -15 }}
                        transition={{ duration: 0.3, ease: 'easeOut' }}
                        className="flex-1 flex flex-col w-full"
                    >
                        {children}
                    </motion.div>
                </AnimatePresence>
            </main>

            {/* Footer */}
            <footer 
                style={{ backgroundColor: 'var(--store-card)', color: 'var(--store-text)' }}
                className="border-t border-white/10 py-12 mt-auto"
            >
                <div className="max-w-7xl mx-auto px-6 md:px-12 grid grid-cols-1 md:grid-cols-4 gap-8">
                    <div className="md:col-span-2 space-y-4">
                        <span className="font-bold text-2xl tracking-tight block">{shop.name}</span>
                        <p className="text-sm opacity-70 max-w-sm leading-relaxed">
                            Premium products curated for modern lifestyles. Quality, design, and innovation in every piece.
                        </p>
                        {buildContactChannels(shop.settings?.contact).length > 0 && (
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                                {buildContactChannels(shop.settings?.contact).map((channel) => (
                                    <a
                                        key={channel.key}
                                        href={channel.href}
                                        target={channel.external ? '_blank' : undefined}
                                        rel={channel.external ? 'noopener noreferrer' : undefined}
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-white/15 bg-white/5 hover:bg-white/15 text-xs font-semibold transition-colors"
                                        aria-label={channel.label}
                                    >
                                        <ChannelGlyph channelKey={channel.key} className="w-3.5 h-3.5" />
                                        <span>{channel.label}</span>
                                    </a>
                                ))}
                            </div>
                        )}
                    </div>
                    <div>
                        <h4 className="font-bold mb-4 uppercase text-xs tracking-widest opacity-60">Shop</h4>
                        <ul className="space-y-3 text-sm">
                            <li><Link href={`/${shop.slug}/products`} className="opacity-80 hover:opacity-100 hover:underline">All Products</Link></li>
                            <li><Link href={`/${shop.slug}/products?filter=categories`} className="opacity-80 hover:opacity-100 hover:underline">Categories</Link></li>
                            <li><Link href={`/${shop.slug}/products?sort=latest`} className="opacity-80 hover:opacity-100 hover:underline">New Arrivals</Link></li>
                        </ul>
                    </div>
                    <div>
                        <h4 className="font-bold mb-4 uppercase text-xs tracking-widest opacity-60">Support</h4>
                        <ul className="space-y-3 text-sm">
                            <li><Link href={`/${shop.slug}/contact`} className="opacity-80 hover:opacity-100 hover:underline">Contact Us</Link></li>
                            <li><Link href={`/${shop.slug}/account/orders`} className="opacity-80 hover:opacity-100 hover:underline">Track Orders</Link></li>
                        </ul>
                    </div>
                </div>
                <div className="max-w-7xl mx-auto px-6 md:px-12 mt-12 pt-8 border-t border-white/10 flex flex-col md:flex-row justify-between items-center gap-4 text-xs opacity-60">
                    <p>&copy; {new Date().getFullYear()} {shop.name}. All rights reserved.</p>
                    <div className="flex gap-4">
                        <a href="#" className="hover:opacity-100 transition-opacity">Privacy</a>
                        <a href="#" className="hover:opacity-100 transition-opacity">Terms</a>
                    </div>
                </div>
            </footer>

            <StorefrontCartDrawer
                shopSlug={shop.slug}
                shopName={shop.name}
                currency={shop.currency_code || 'MMK'}
                isAuthenticatedCustomer={Boolean(customer)}
            />
        </div>
        </StorefrontCartProvider>
    );
}
