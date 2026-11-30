import React, { useMemo } from 'react';
import { CustomerAddress, MyanmarStateOption } from '@/types/storefront';
import StorefrontSearchSelect, { StorefrontSearchOption } from '@/components/storefront/StorefrontSearchSelect';

interface MyanmarGeoSelectProps {
    states: MyanmarStateOption[];
    stateId: number | null;
    townshipId: number | null;
    onChange: (nextStateId: number | null, nextTownshipId: number | null) => void;
    stateError?: string;
    townshipError?: string;
    idPrefix?: string;
}

export function resolveGeoIdsFromAddress(
    address: Pick<CustomerAddress, 'myanmar_state_id' | 'myanmar_township_id' | 'state_region' | 'township'>,
    states: MyanmarStateOption[]
): { stateId: number | null; townshipId: number | null } {
    if (address.myanmar_state_id) {
        return {
            stateId: address.myanmar_state_id,
            townshipId: address.myanmar_township_id ?? null,
        };
    }

    const legacyState = (address.state_region || '').trim().toLowerCase();
    const legacyTownship = (address.township || '').trim().toLowerCase();

    const matchedState = legacyState
        ? states.find(
              (s) =>
                  s.name_en.toLowerCase() === legacyState ||
                  s.name_mm.toLowerCase() === legacyState ||
                  legacyState.includes(s.name_en.toLowerCase()) ||
                  legacyState.includes(s.name_mm.toLowerCase())
          ) || null
        : null;

    if (!matchedState) {
        return { stateId: null, townshipId: null };
    }

    const matchedTownship = legacyTownship
        ? matchedState.townships.find(
              (t) =>
                  t.name_en.toLowerCase() === legacyTownship ||
                  t.name_mm.toLowerCase() === legacyTownship ||
                  legacyTownship.includes(t.name_en.toLowerCase()) ||
                  legacyTownship.includes(t.name_mm.toLowerCase())
          ) || null
        : null;

    return {
        stateId: matchedState.id,
        townshipId: matchedTownship?.id ?? null,
    };
}

export default function MyanmarGeoSelect({
    states,
    stateId,
    townshipId,
    onChange,
    stateError,
    townshipError,
    idPrefix = 'geo',
}: MyanmarGeoSelectProps) {
    const selectedState = useMemo(
        () => states.find((s) => s.id === stateId) ?? null,
        [states, stateId]
    );

    const stateOptions = useMemo<StorefrontSearchOption[]>(
        () =>
            states.map((s) => ({
                value: s.id,
                label: s.name_en,
                secondaryLabel: s.name_mm,
                searchText: `${s.name_en} ${s.name_mm}`,
            })),
        [states]
    );

    const townshipOptions = useMemo<StorefrontSearchOption[]>(
        () =>
            (selectedState?.townships ?? []).map((t) => ({
                value: t.id,
                label: t.name_en,
                secondaryLabel: t.name_mm,
                searchText: `${t.name_en} ${t.name_mm}`,
            })),
        [selectedState]
    );

    return (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
                <label
                    htmlFor={`${idPrefix}_state`}
                    className="block text-xs font-bold uppercase tracking-wider opacity-75"
                >
                    State / Region
                </label>
                <StorefrontSearchSelect
                    id={`${idPrefix}_state`}
                    value={stateId}
                    onChange={(nextStateId) => onChange(nextStateId, null)}
                    options={stateOptions}
                    placeholder="Select State / Region..."
                    searchPlaceholder="Search state / မြန်မာ..."
                    emptyText="No states match your search."
                    hasError={Boolean(stateError)}
                />
                {stateError && <p className="text-xs text-red-400">{stateError}</p>}
            </div>

            <div className="space-y-1.5">
                <label
                    htmlFor={`${idPrefix}_township`}
                    className="block text-xs font-bold uppercase tracking-wider opacity-75"
                >
                    Township / Town
                </label>
                <StorefrontSearchSelect
                    id={`${idPrefix}_township`}
                    value={townshipId}
                    onChange={(nextTownshipId) => onChange(stateId, nextTownshipId)}
                    options={townshipOptions}
                    disabled={!selectedState}
                    placeholder="Select Township..."
                    disabledPlaceholder="Select State / Region first"
                    searchPlaceholder="Search township (English / မြန်မာ)..."
                    emptyText="No townships match your search."
                    hasError={Boolean(townshipError)}
                />
                {townshipError && <p className="text-xs text-red-400">{townshipError}</p>}
            </div>
        </div>
    );
}
