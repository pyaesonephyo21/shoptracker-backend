import React, { useState } from 'react';
import { User } from 'lucide-react';

interface CustomerAvatarProps {
    name: string;
    avatarUrl?: string | null;
    size?: 'sm' | 'md' | 'lg';
    className?: string;
}

function extractInitials(name: string, singleLetter: boolean): string {
    const parts = name
        .trim()
        .split(/\s+/)
        .filter((part) => part.length > 0);

    if (parts.length === 0) {
        return '';
    }

    if (singleLetter || parts.length === 1) {
        return Array.from(parts[0])[0]?.toUpperCase() || '';
    }

    const first = Array.from(parts[0])[0]?.toUpperCase() || '';
    const last = Array.from(parts[parts.length - 1])[0]?.toUpperCase() || '';

    return `${first}${last}`;
}

const SIZE_CLASSES: Record<NonNullable<CustomerAvatarProps['size']>, string> = {
    sm: 'w-6 h-6 rounded-full text-[11px] font-black',
    md: 'w-9 h-9 rounded-full text-xs font-black',
    lg: 'w-14 h-14 sm:w-16 sm:h-16 rounded-2xl text-xl sm:text-2xl font-black',
};

export default function CustomerAvatar({
    name,
    avatarUrl,
    size = 'md',
    className = '',
}: CustomerAvatarProps) {
    const [failedUrl, setFailedUrl] = useState<string | null>(null);
    const cleanUrl = avatarUrl?.trim() || '';
    const showImage = cleanUrl !== '' && failedUrl !== cleanUrl;
    const sizeClasses = SIZE_CLASSES[size];
    const initials = extractInitials(name, size === 'sm');

    if (showImage) {
        return (
            <img
                src={cleanUrl}
                alt={name}
                referrerPolicy="no-referrer"
                onError={() => setFailedUrl(cleanUrl)}
                className={`${sizeClasses} object-cover border border-white/15 shrink-0 ${className}`.trim()}
            />
        );
    }

    return (
        <span
            style={{ backgroundColor: 'var(--store-accent)', color: 'var(--store-bg)' }}
            className={`${sizeClasses} inline-flex items-center justify-center shrink-0 select-none ring-1 ring-white/20 shadow-inner ${className}`.trim()}
            aria-label={name ? `${name} avatar` : 'Customer avatar'}
        >
            {initials !== '' ? initials : <User className={size === 'lg' ? 'w-7 h-7' : 'w-3.5 h-3.5'} />}
        </span>
    );
}

