import React, { useState } from 'react';
import { Link, router } from '@inertiajs/react';
import { StorefrontShop } from '@/Layouts/StorefrontLayout';
import StorefrontAccountLayout from '@/components/storefront/StorefrontAccountLayout';
import CustomerOrdersSection from '@/components/storefront/CustomerOrdersSection';
import { PaginatedData } from '@/types/pagination';
import { CustomerOrderSummary } from '@/types/storefront';
import { ArrowRight, Search, X } from 'lucide-react';

interface AccountOrdersProps {
    shop: StorefrontShop;
    orders: PaginatedData<CustomerOrderSummary>;
    filters: {
        status?: string;
        search?: string;
    };
}

const ORDER_STATUS_FILTERS = [
    { value: '', label: 'All' },
    { value: 'pending', label: 'Pending' },
    { value: 'delivery_added', label: 'Courier Assigned' },
    { value: 'delivered', label: 'Delivered' },
    { value: 'completed', label: 'Completed' },
    { value: 'cancelled', label: 'Cancelled' },
] as const;

function cleanPaginationLabel(raw: string): string {
    if (raw.includes('Previous') || raw.includes('&laquo;')) {
        return 'Prev';
    }
    if (raw.includes('Next') || raw.includes('&raquo;')) {
        return 'Next';
    }
    return raw;
}

export default function Orders({ shop, orders, filters }: AccountOrdersProps) {
    const [searchText, setSearchText] = useState(filters.search || '');
    const activeStatus = filters.status || '';

    const applyFilters = (nextStatus: string, nextSearch: string) => {
        const query: Record<string, string> = {};
        if (nextStatus !== '') {
            query.status = nextStatus;
        }
        if (nextSearch.trim() !== '') {
            query.search = nextSearch.trim();
        }

        router.get(`/${shop.slug}/account/orders`, query, {
            preserveState: true,
            preserveScroll: true,
        });
    };

    const handleSearchSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        applyFilters(activeStatus, searchText);
    };

    return (
        <StorefrontAccountLayout shop={shop} title="My Orders">
            <div className="space-y-3">
                {/* Compact Inline Search & Status Chips */}
                <div className="space-y-2">
                    <form onSubmit={handleSearchSubmit} className="relative flex items-center">
                        <Search className="w-4 h-4 absolute left-3 opacity-45 pointer-events-none" />
                        <input
                            type="text"
                            value={searchText}
                            onChange={(e) => setSearchText(e.target.value)}
                            placeholder="Search #, product, or address..."
                            className="w-full min-h-10 pl-9 pr-16 py-2 rounded-xl bg-black/35 border border-white/15 text-xs sm:text-sm placeholder:text-white/40 focus:outline-none focus:border-white/50"
                        />
                        {searchText !== '' && (
                            <button
                                type="button"
                                onClick={() => {
                                    setSearchText('');
                                    applyFilters(activeStatus, '');
                                }}
                                className="absolute right-10 p-1.5 text-white/50 hover:text-white"
                                aria-label="Clear search"
                            >
                                <X className="w-3.5 h-3.5" />
                            </button>
                        )}
                        <button
                            type="submit"
                            style={{ backgroundColor: 'var(--store-accent)', color: 'var(--store-bg)' }}
                            className="absolute right-1.5 w-7 h-7 rounded-lg flex items-center justify-center hover:opacity-90"
                            aria-label="Search orders"
                        >
                            <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                    </form>

                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                        {ORDER_STATUS_FILTERS.map((opt) => {
                            const active = activeStatus === opt.value;
                            return (
                                <button
                                    key={opt.value || 'all'}
                                    type="button"
                                    onClick={() => applyFilters(opt.value, searchText)}
                                    className={`px-2.5 py-1 rounded-full text-[11px] sm:text-xs font-bold border whitespace-nowrap transition-colors shrink-0 ${
                                        active
                                            ? 'bg-white text-zinc-950 border-white'
                                            : 'bg-black/30 border-white/15 opacity-70 hover:opacity-100'
                                    }`}
                                >
                                    {opt.label}
                                </button>
                            );
                        })}
                    </div>
                </div>

                <CustomerOrdersSection
                    currentShopName={shop.name}
                    currentShopSlug={shop.slug}
                    orders={orders.data}
                />

                {orders.last_page > 1 && (
                    <div className="flex flex-col sm:flex-row items-center justify-between gap-2.5 pt-1">
                        <p className="text-[11px] opacity-60">
                            Showing {orders.from} to {orders.to} of {orders.total} orders
                        </p>
                        <div className="flex flex-wrap items-center justify-center gap-1.5">
                            {orders.links.map((link, idx) => {
                                const label = cleanPaginationLabel(link.label);
                                if (!link.url) {
                                    return (
                                        <span
                                            key={idx}
                                            className="px-2.5 py-1.5 rounded-xl border border-white/10 text-xs opacity-40 select-none"
                                        >
                                            {label}
                                        </span>
                                    );
                                }

                                return (
                                    <Link
                                        key={idx}
                                        href={link.url}
                                        preserveScroll
                                        className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold transition-colors ${
                                            link.active
                                                ? 'bg-white text-zinc-950 border-white'
                                                : 'border-white/15 hover:bg-white/10 opacity-85'
                                        }`}
                                    >
                                        {label}
                                    </Link>
                                );
                            })}
                        </div>
                    </div>
                )}
            </div>
        </StorefrontAccountLayout>
    );
}
