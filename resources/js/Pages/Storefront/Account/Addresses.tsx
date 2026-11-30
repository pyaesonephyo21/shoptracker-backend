import React from 'react';
import { usePage } from '@inertiajs/react';
import { StorefrontShop } from '@/Layouts/StorefrontLayout';
import StorefrontAccountLayout from '@/components/storefront/StorefrontAccountLayout';
import CustomerAddressSection from '@/components/storefront/CustomerAddressSection';
import { CustomerAddress, MyanmarStateOption, StorefrontSharedProps } from '@/types/storefront';

interface AccountAddressesProps {
    shop: StorefrontShop;
    addresses: CustomerAddress[];
    myanmarStates: MyanmarStateOption[];
}

export default function Addresses({ shop, addresses, myanmarStates }: AccountAddressesProps) {
    const { props } = usePage<StorefrontSharedProps>();
    const customer = props.customer ?? null;

    if (!customer) {
        return null;
    }

    return (
        <StorefrontAccountLayout shop={shop} title="Saved Addresses">
            <CustomerAddressSection
                shopSlug={shop.slug}
                addresses={addresses}
                myanmarStates={myanmarStates}
                defaultRecipientName={customer.name}
                defaultPhone={customer.phone || ''}
            />
        </StorefrontAccountLayout>
    );
}
