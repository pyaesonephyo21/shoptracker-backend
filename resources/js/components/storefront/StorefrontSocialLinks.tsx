import React from 'react';
import { StorefrontContactSettings } from '@/types/storefront';
import { Phone } from 'lucide-react';

export function isSafeHttpUrl(raw?: string | null): raw is string {
    if (!raw) {
        return false;
    }

    try {
        const parsed = new URL(raw);
        return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
        return false;
    }
}

export function sanitizeTelHref(phone?: string | null): string | null {
    if (!phone) {
        return null;
    }

    const stripped = phone.replace(/[^0-9+]/g, '');
    return stripped.length >= 6 ? `tel:${stripped}` : null;
}

export function TelegramIcon({ className = 'w-4 h-4' }: { className?: string }) {
    return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
            <path d="M9.78 18.65l.28-4.23 7.68-6.92c.34-.31-.07-.46-.52-.19L7.74 13.3 3.64 12c-.88-.25-.89-.86.2-1.3l15.97-6.16c.73-.33 1.43.18 1.15 1.3l-2.72 12.81c-.19.91-.74 1.13-1.5.71L12.6 16.3l-1.99 1.93c-.23.23-.42.42-.83.42z" />
        </svg>
    );
}

export function FacebookIcon({ className = 'w-4 h-4' }: { className?: string }) {
    return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
            <path d="M13.5 21v-8.2h2.75l.41-3.2H13.5V7.55c0-.93.26-1.56 1.59-1.56h1.7V3.13c-.3-.04-1.31-.13-2.49-.13-2.46 0-4.15 1.5-4.15 4.27V9.6H7.4v3.2h2.75V21h3.35z" />
        </svg>
    );
}

export function TikTokIcon({ className = 'w-4 h-4' }: { className?: string }) {
    return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
            <path d="M19.59 6.69a4.83 4.83 0 01-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 01-5.2 1.74 2.89 2.89 0 012.31-4.64c.298 0 .593.057.87.16V9.4a6.33 6.33 0 00-1-.08A6.34 6.34 0 005 20.1a6.34 6.34 0 0010.86-4.43v-7a8.16 8.16 0 004.77 1.52v-3.4a4.85 4.85 0 01-1.04-.1z" />
        </svg>
    );
}

export interface ContactChannelItem {
    key: 'phone' | 'telegram' | 'facebook' | 'tiktok';
    label: string;
    value: string;
    href: string;
    external: boolean;
    accentClass: string;
}

export function buildContactChannels(contact?: StorefrontContactSettings | null): ContactChannelItem[] {
    if (!contact) {
        return [];
    }

    const channels: ContactChannelItem[] = [];

    const telHref = sanitizeTelHref(contact.phone);
    if (contact.phone && telHref) {
        channels.push({
            key: 'phone',
            label: 'Phone',
            value: contact.phone,
            href: telHref,
            external: false,
            accentClass: 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300',
        });
    }

    if (isSafeHttpUrl(contact.telegram)) {
        channels.push({
            key: 'telegram',
            label: 'Telegram',
            value: contact.telegram.replace(/^https?:\/\/(t\.me|telegram\.me)\//i, '@'),
            href: contact.telegram,
            external: true,
            accentClass: 'bg-sky-500/15 border-sky-500/30 text-sky-300',
        });
    }

    if (isSafeHttpUrl(contact.facebook)) {
        channels.push({
            key: 'facebook',
            label: 'Facebook',
            value: contact.facebook.replace(/^https?:\/\/(www\.)?(facebook\.com|fb\.com)\//i, ''),
            href: contact.facebook,
            external: true,
            accentClass: 'bg-blue-500/15 border-blue-500/30 text-blue-300',
        });
    }

    if (isSafeHttpUrl(contact.tiktok)) {
        channels.push({
            key: 'tiktok',
            label: 'TikTok',
            value: contact.tiktok.replace(/^https?:\/\/(www\.)?tiktok\.com\//i, ''),
            href: contact.tiktok,
            external: true,
            accentClass: 'bg-pink-500/15 border-pink-500/30 text-pink-300',
        });
    }

    return channels;
}

export function ChannelGlyph({ channelKey, className = 'w-4 h-4' }: { channelKey: ContactChannelItem['key']; className?: string }) {
    switch (channelKey) {
        case 'phone':
            return <Phone className={className} />;
        case 'telegram':
            return <TelegramIcon className={className} />;
        case 'facebook':
            return <FacebookIcon className={className} />;
        case 'tiktok':
            return <TikTokIcon className={className} />;
    }
}

