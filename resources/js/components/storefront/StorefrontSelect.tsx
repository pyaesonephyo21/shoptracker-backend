import React from 'react';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';

export interface StorefrontSelectOption {
    value: string;
    label: string;
}

interface StorefrontSelectProps {
    id?: string;
    value: string;
    onValueChange: (value: string) => void;
    options: StorefrontSelectOption[];
    placeholder?: string;
    triggerClassName?: string;
    contentClassName?: string;
    ariaLabel?: string;
}

export default function StorefrontSelect({
    id,
    value,
    onValueChange,
    options,
    placeholder = 'Select...',
    triggerClassName,
    contentClassName,
    ariaLabel,
}: StorefrontSelectProps) {
    const selectedOption = options.find((opt) => opt.value === value) ?? null;

    return (
        <Select
            value={value}
            onValueChange={(nextValue) => {
                if (typeof nextValue === 'string') {
                    onValueChange(nextValue);
                }
            }}
        >
            <SelectTrigger
                id={id}
                aria-label={ariaLabel}
                style={{
                    backgroundColor: 'var(--store-card)',
                    color: 'var(--store-text)',
                    borderColor: 'color-mix(in srgb, var(--store-text) 16%, transparent)',
                }}
                className={cn(
                    'min-h-10 h-auto px-4 py-2.5 rounded-full border text-xs sm:text-sm font-semibold shadow-xs transition-all hover:opacity-95 focus-visible:ring-2 focus-visible:ring-white/30',
                    triggerClassName
                )}
            >
                <SelectValue>
                    {selectedOption ? selectedOption.label : placeholder}
                </SelectValue>
            </SelectTrigger>

            <SelectContent
                sideOffset={6}
                align="end"
                alignItemWithTrigger={false}
                style={{
                    backgroundColor: 'var(--store-card)',
                    color: 'var(--store-text)',
                    borderColor: 'color-mix(in srgb, var(--store-text) 16%, transparent)',
                }}
                className={cn(
                    'rounded-2xl border p-1.5 shadow-2xl ring-0 min-w-48',
                    contentClassName
                )}
            >
                {options.map((opt) => (
                    <SelectItem
                        key={opt.value}
                        value={opt.value}
                        className="rounded-xl px-3 py-2.5 text-xs sm:text-sm font-semibold cursor-pointer transition-colors focus:bg-[var(--store-text)]/10 focus:text-[var(--store-text)] data-selected:bg-[var(--store-text)]/12"
                    >
                        {opt.label}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
}
