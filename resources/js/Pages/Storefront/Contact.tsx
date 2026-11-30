import React, { useState } from 'react';
import { Head, Link } from '@inertiajs/react';
import StorefrontLayout, { StorefrontShop } from '@/Layouts/StorefrontLayout';
import {
    buildContactChannels,
    ChannelGlyph,
    ContactChannelItem,
} from '@/components/storefront/StorefrontSocialLinks';
import {
    ArrowLeft,
    Check,
    Clock,
    Copy,
    ExternalLink,
    MapPin,
    MessageCircle,
    PhoneCall,
    ShoppingBag,
} from 'lucide-react';

interface ContactPageProps {
    shop: StorefrontShop;
}

function channelSubtitle(key: ContactChannelItem['key']): string {
    switch (key) {
        case 'phone':
            return 'Tap to call us directly';
        case 'telegram':
            return 'Chat with us on Telegram';
        case 'facebook':
            return 'Message or follow our page';
        case 'tiktok':
            return 'Watch our latest updates';
    }
}

export default function Contact({ shop }: ContactPageProps) {
    const [copiedPhone, setCopiedPhone] = useState(false);
    const contact = shop.settings?.contact ?? null;
    const channels = buildContactChannels(contact);
    const hasLocationOrHours = Boolean(contact?.address || contact?.hours);

    const handleCopyPhone = (phone: string) => {
        navigator.clipboard?.writeText(phone);
        setCopiedPhone(true);
        window.setTimeout(() => setCopiedPhone(false), 2000);
    };

    return (
        <StorefrontLayout shop={shop}>
            <Head title={`Contact Us - ${shop.name}`} />

            <div className="max-w-3xl mx-auto w-full px-4 sm:px-6 pt-20 sm:pt-28 pb-16 space-y-5">
                <div className="flex items-center justify-between gap-2">
                    <Link
                        href={`/${shop.slug}`}
                        className="inline-flex items-center gap-1.5 min-h-9 px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 text-xs font-bold transition-colors"
                    >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Back to Home</span>
                    </Link>

                    <Link
                        href={`/${shop.slug}/products`}
                        className="inline-flex items-center gap-1.5 min-h-9 px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 text-xs font-bold transition-colors"
                    >
                        <ShoppingBag className="w-3.5 h-3.5" />
                        <span>Shop All</span>
                    </Link>
                </div>

                <div
                    style={{ backgroundColor: 'var(--store-card)' }}
                    className="rounded-3xl border border-white/10 p-5 sm:p-7 space-y-2"
                >
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-[11px] font-bold uppercase tracking-wider">
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Customer Support</span>
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
                        Contact {shop.name}
                    </h1>
                    <p className="text-xs sm:text-sm opacity-70 leading-relaxed">
                        Need help with an order, delivery status, or product questions? Reach us directly on any active channel below.
                    </p>
                </div>

                {channels.length === 0 && !hasLocationOrHours ? (
                    <div
                        style={{ backgroundColor: 'var(--store-card)' }}
                        className="rounded-2xl border border-white/10 p-8 text-center space-y-4"
                    >
                        <MessageCircle className="w-9 h-9 mx-auto opacity-45" />
                        <div className="space-y-1">
                            <p className="font-bold text-base">Contact details coming soon</p>
                            <p className="text-xs opacity-65 max-w-sm mx-auto">
                                {shop.name} has not published contact links yet. You can still browse items or track your orders online.
                            </p>
                        </div>
                        <div className="flex flex-wrap items-center justify-center gap-2.5">
                            <Link
                                href={`/${shop.slug}/products`}
                                style={{ backgroundColor: 'var(--store-accent)', color: 'var(--store-bg)' }}
                                className="px-5 py-2.5 rounded-xl text-xs font-bold hover:opacity-90"
                            >
                                Browse Products
                            </Link>
                            <Link
                                href={`/${shop.slug}/account/orders`}
                                className="px-5 py-2.5 rounded-xl border border-white/15 hover:bg-white/10 text-xs font-bold"
                            >
                                My Orders
                            </Link>
                        </div>
                    </div>
                ) : (
                    <div className="space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {channels.map((channel) => {
                                if (channel.key === 'phone') {
                                    return (
                                        <div
                                            key={channel.key}
                                            style={{ backgroundColor: 'var(--store-card)' }}
                                            className="rounded-2xl border border-white/10 p-4 flex flex-col justify-between gap-3.5"
                                        >
                                            <div className="flex items-start gap-3">
                                                <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${channel.accentClass}`}>
                                                    <ChannelGlyph channelKey={channel.key} className="w-5 h-5" />
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="text-xs font-bold uppercase tracking-wider opacity-60">
                                                        {channel.label}
                                                    </p>
                                                    <p className="text-base font-black tracking-tight break-all">
                                                        {channel.value}
                                                    </p>
                                                    <p className="text-xs opacity-60">
                                                        {channelSubtitle(channel.key)}
                                                    </p>
                                                </div>
                                            </div>

                                            <div className="flex items-center gap-2">
                                                <a
                                                    href={channel.href}
                                                    style={{ backgroundColor: 'var(--store-accent)', color: 'var(--store-bg)' }}
                                                    className="flex-1 min-h-10 px-3 py-2 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 hover:opacity-90"
                                                >
                                                    <PhoneCall className="w-3.5 h-3.5" />
                                                    <span>Call Now</span>
                                                </a>
                                                <button
                                                    type="button"
                                                    onClick={() => handleCopyPhone(channel.value)}
                                                    className="min-h-10 px-3 py-2 rounded-xl border border-white/15 hover:bg-white/10 text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
                                                >
                                                    {copiedPhone ? (
                                                        <>
                                                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                                                            <span>Copied</span>
                                                        </>
                                                    ) : (
                                                        <>
                                                            <Copy className="w-3.5 h-3.5" />
                                                            <span>Copy</span>
                                                        </>
                                                    )}
                                                </button>
                                            </div>
                                        </div>
                                    );
                                }

                                return (
                                    <a
                                        key={channel.key}
                                        href={channel.href}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        style={{ backgroundColor: 'var(--store-card)' }}
                                        className="rounded-2xl border border-white/10 hover:border-white/25 transition-colors p-4 flex items-center justify-between gap-3 group"
                                    >
                                        <div className="flex items-center gap-3 min-w-0">
                                            <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${channel.accentClass}`}>
                                                <ChannelGlyph channelKey={channel.key} className="w-5 h-5" />
                                            </div>
                                            <div className="min-w-0">
                                                <p className="text-xs font-bold uppercase tracking-wider opacity-60">
                                                    {channel.label}
                                                </p>
                                                <p className="text-sm sm:text-base font-black truncate">
                                                    {channel.value}
                                                </p>
                                                <p className="text-xs opacity-60 truncate">
                                                    {channelSubtitle(channel.key)}
                                                </p>
                                            </div>
                                        </div>

                                        <ExternalLink className="w-4 h-4 opacity-50 group-hover:opacity-100 shrink-0" />
                                    </a>
                                );
                            })}
                        </div>

                        {hasLocationOrHours && (
                            <div
                                style={{ backgroundColor: 'var(--store-card)' }}
                                className="rounded-2xl border border-white/10 p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs sm:text-sm"
                            >
                                {contact?.address && (
                                    <div className="flex items-start gap-2.5">
                                        <MapPin className="w-4 h-4 opacity-60 shrink-0 mt-0.5" />
                                        <div>
                                            <p className="text-xs font-bold uppercase tracking-wider opacity-55">
                                                Address
                                            </p>
                                            <p className="opacity-90 leading-relaxed mt-0.5">
                                                {contact.address}
                                            </p>
                                        </div>
                                    </div>
                                )}

                                {contact?.hours && (
                                    <div className="flex items-start gap-2.5">
                                        <Clock className="w-4 h-4 opacity-60 shrink-0 mt-0.5" />
                                        <div>
                                            <p className="text-xs font-bold uppercase tracking-wider opacity-55">
                                                Business Hours
                                            </p>
                                            <p className="opacity-90 mt-0.5">{contact.hours}</p>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                )}
            </div>
        </StorefrontLayout>
    );
}
