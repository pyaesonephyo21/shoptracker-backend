import React, { useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

export interface StorefrontSearchOption {
    value: number;
    label: string;
    secondaryLabel?: string;
    badge?: string;
    searchText?: string;
}

interface StorefrontSearchSelectProps {
    id?: string;
    value: number | null;
    onChange: (nextValue: number | null) => void;
    options: StorefrontSearchOption[];
    placeholder: string;
    disabledPlaceholder?: string;
    searchPlaceholder?: string;
    emptyText?: string;
    disabled?: boolean;
    searchable?: boolean;
    hasError?: boolean;
}

export default function StorefrontSearchSelect({
    id,
    value,
    onChange,
    options,
    placeholder,
    disabledPlaceholder,
    searchPlaceholder = 'Search...',
    emptyText = 'No matches found.',
    disabled = false,
    searchable = true,
    hasError = false,
}: StorefrontSearchSelectProps) {
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const searchInputRef = useRef<HTMLInputElement>(null);

    const selectedOption = useMemo(
        () => options.find((opt) => opt.value === value) ?? null,
        [options, value]
    );

    const filteredOptions = useMemo(() => {
        const needle = query.trim().toLowerCase();
        if (needle === '') {
            return options;
        }

        return options.filter((opt) => {
            const haystack = [opt.label, opt.secondaryLabel, opt.searchText]
                .filter(Boolean)
                .join(' ')
                .toLowerCase();
            return haystack.includes(needle);
        });
    }, [options, query]);

    const handleOpenChange = (nextOpen: boolean) => {
        if (disabled) {
            return;
        }
        setOpen(nextOpen);
        if (nextOpen) {
            setQuery('');
            if (typeof window !== 'undefined' && window.matchMedia('(pointer: fine)').matches) {
                window.requestAnimationFrame(() => searchInputRef.current?.focus());
            }
        }
    };

    const displayText = disabled
        ? disabledPlaceholder || placeholder
        : selectedOption
          ? selectedOption.secondaryLabel
              ? `${selectedOption.label} (${selectedOption.secondaryLabel})`
              : selectedOption.label
          : placeholder;

    return (
        <Popover open={open} onOpenChange={handleOpenChange}>
            <PopoverTrigger
                id={id}
                type="button"
                disabled={disabled}
                style={{
                    backgroundColor: 'color-mix(in srgb, var(--store-bg) 55%, var(--store-card))',
                    color: 'var(--store-text)',
                    borderColor: hasError
                        ? 'rgb(248 113 113 / 0.7)'
                        : open
                          ? 'var(--store-accent)'
                          : 'color-mix(in srgb, var(--store-text) 16%, transparent)',
                }}
                className={cn(
                    'w-full min-h-11 px-3.5 py-2.5 rounded-xl border text-sm text-left flex items-center justify-between gap-2 transition-colors outline-none',
                    'focus-visible:ring-2 focus-visible:ring-[var(--store-accent)]/35',
                    'disabled:opacity-45 disabled:cursor-not-allowed'
                )}
            >
                <span className={cn('truncate font-medium', !selectedOption && 'opacity-50 font-normal')}>
                    {displayText}
                </span>
                <ChevronDown
                    className={cn(
                        'w-4 h-4 opacity-55 shrink-0 transition-transform duration-150',
                        open && 'rotate-180 opacity-90'
                    )}
                />
            </PopoverTrigger>

            <PopoverContent
                align="start"
                side="bottom"
                sideOffset={6}
                style={{
                    width: 'var(--anchor-width)',
                    backgroundColor: 'var(--store-card)',
                    color: 'var(--store-text)',
                    borderColor: 'color-mix(in srgb, var(--store-text) 16%, transparent)',
                }}
                className="p-0 rounded-2xl border shadow-2xl ring-0 overflow-hidden"
            >
                {searchable && (
                    <div
                        style={{
                            borderColor: 'color-mix(in srgb, var(--store-text) 12%, transparent)',
                        }}
                        className="p-2 border-b"
                    >
                        <div className="relative">
                            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 opacity-50 pointer-events-none" />
                            <input
                                ref={searchInputRef}
                                type="text"
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                placeholder={searchPlaceholder}
                                style={{
                                    backgroundColor: 'color-mix(in srgb, var(--store-bg) 70%, var(--store-card))',
                                    color: 'var(--store-text)',
                                    borderColor: 'color-mix(in srgb, var(--store-text) 14%, transparent)',
                                }}
                                className="w-full min-h-9 pl-8.5 pr-7 py-1.5 rounded-xl border text-xs placeholder:opacity-45 focus:outline-none focus:border-white/40"
                            />
                            {query !== '' && (
                                <button
                                    type="button"
                                    onClick={() => setQuery('')}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 opacity-55 hover:opacity-100"
                                    aria-label="Clear search"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            )}
                        </div>
                    </div>
                )}

                <div className="max-h-64 overflow-y-auto p-1.5 space-y-0.5">
                    {filteredOptions.length === 0 ? (
                        <div className="px-3 py-6 text-center text-xs opacity-60">
                            {emptyText}
                        </div>
                    ) : (
                        filteredOptions.map((option) => {
                            const active = option.value === value;
                            return (
                                <button
                                    key={option.value}
                                    type="button"
                                    onClick={() => {
                                        onChange(option.value);
                                        setOpen(false);
                                    }}
                                    style={
                                        active
                                            ? {
                                                  backgroundColor: 'color-mix(in srgb, var(--store-accent) 16%, transparent)',
                                              }
                                            : undefined
                                    }
                                    className={cn(
                                        'w-full min-h-10 px-3 py-2 rounded-xl text-left flex items-center justify-between gap-2.5 transition-colors cursor-pointer',
                                        active
                                            ? 'font-bold'
                                            : 'hover:bg-[var(--store-text)]/10 active:bg-[var(--store-text)]/15'
                                    )}
                                >
                                    <div className="min-w-0">
                                        <p className="text-xs sm:text-sm truncate leading-snug">
                                            {option.label}
                                        </p>
                                        {option.secondaryLabel && (
                                            <p className="text-[11px] opacity-65 truncate leading-snug">
                                                {option.secondaryLabel}
                                            </p>
                                        )}
                                    </div>

                                    <div className="flex items-center gap-1.5 shrink-0">
                                        {option.badge && (
                                            <span
                                                style={{
                                                    borderColor: 'color-mix(in srgb, var(--store-text) 16%, transparent)',
                                                }}
                                                className="px-1.5 py-0.5 rounded-md border bg-white/5 text-[10px] font-semibold opacity-75"
                                            >
                                                {option.badge}
                                            </span>
                                        )}
                                        {active && (
                                            <span
                                                style={{
                                                    backgroundColor: 'var(--store-accent)',
                                                    color: 'var(--store-bg)',
                                                }}
                                                className="w-5 h-5 rounded-full flex items-center justify-center"
                                            >
                                                <Check className="w-3 h-3" />
                                            </span>
                                        )}
                                    </div>
                                </button>
                            );
                        })
                    )}
                </div>
            </PopoverContent>
        </Popover>
    );
}
