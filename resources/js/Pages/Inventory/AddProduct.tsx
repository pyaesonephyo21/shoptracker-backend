import React from 'react';
import AppLayout from '../../Layouts/AppLayout';
import { Head, router, useForm } from '@inertiajs/react';
import { Input } from '@/components/ui/input';
import { FormattedNumberInput } from '@/components/ui/formatted-number-input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Category } from '@/types/inventory';
import VariantBuilder, { VariantOption, Variant } from '@/components/VariantBuilder';
import ProductPromoFields, { BundleTierFormItem } from '@/components/ProductPromoFields';

export default function AddProduct({ categories = [] }: { categories: Category[] }) {
    const { data, setData, post, transform, processing, errors, clearErrors } = useForm<{
        name: string;
        description: string;
        category_id: string;
        type: string;
        is_published: boolean;
        base_cost: number | string;
        retail_price: number | string;
        promo_price: number | string;
        bundle_tiers: BundleTierFormItem[];
        variant_options: VariantOption[];
        variants: Variant[];
        image: File | null;
    }>({
        name: '',
        description: '',
        category_id: '',
        type: 'local',
        is_published: true,
        base_cost: '',
        retail_price: '',
        promo_price: '',
        bundle_tiers: [],
        variant_options: [],
        variants: [],
        image: null,
    });

    const categoryOptions = categories.map((c) => ({
        label: c.name,
        value: String(c.id),
    }));

    const typeOptions = [
        { label: 'Local Stock', value: 'local' },
        { label: 'Global Stock', value: 'global' },
    ];

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();

        transform((currentData) => ({
            ...currentData,
            bundle_tiers: currentData.bundle_tiers.filter(
                (t) => String(t.quantity).trim() !== '' || String(t.price).trim() !== ''
            ),
        }));

        post('/inventory', {
            replace: true,
            preserveScroll: (page) => Object.keys(page.props.errors || {}).length > 0,
            onError: (err) => {
                if (Object.keys(err).length === 0) {
                    alert('Failed to create product');
                }
            }
        });
    };

    const handleCancel = () => {
        if (typeof window !== 'undefined' && window.history.length > 1 && document.referrer && document.referrer.includes(window.location.host)) {
            window.history.back();
        } else {
            router.visit('/inventory');
        }
    };

    return (
        <AppLayout title="New Product" backUrl="/inventory" hideBottomNav>
            <Head title="New Product" />

            <div className="flex flex-col max-w-2xl mx-auto w-full">
                <div className="border-b border-zinc-100 dark:border-zinc-800 pb-4 mb-8 flex justify-between items-center">
                    <h1 className="text-3xl font-black text-black dark:text-white tracking-tight">
                        New Product.
                    </h1>
                    <button
                        type="button"
                        onClick={handleCancel}
                        className="text-zinc-500 font-bold hover:text-black dark:hover:text-white transition-colors"
                    >
                        Cancel
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="flex flex-col gap-8 pb-20">
                    <section>
                        <h2 className="text-xs font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-6">
                            01. Basics
                        </h2>

                        <div className="flex flex-col gap-4">
                            <div className="flex flex-col gap-2">
                                <Label htmlFor="name">Product Name</Label>
                                <Input
                                    id="name"
                                    placeholder="e.g. Black Hoodie"
                                    value={data.name}
                                    onChange={(e) => { setData('name', e.target.value); clearErrors('name'); }}
                                />
                                {errors.name && <span className="text-red-500 text-xs">{errors.name}</span>}
                            </div>

                            <div className="flex flex-col gap-2">
                                <Label htmlFor="description">Description (Optional)</Label>
                                <textarea
                                    id="description"
                                    rows={3}
                                    placeholder="Product details, sizing, or material info for customers..."
                                    value={data.description}
                                    onChange={(e) => { setData('description', e.target.value); clearErrors('description'); }}
                                    className="flex min-h-[80px] w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm ring-offset-white placeholder:text-zinc-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-950 dark:ring-offset-zinc-950 dark:placeholder:text-zinc-400 dark:focus-visible:ring-zinc-300 resize-y"
                                />
                                {errors.description && <span className="text-red-500 text-xs">{errors.description}</span>}
                            </div>

                            <div className="flex flex-col gap-2">
                                <Label htmlFor="category">Category</Label>
                                <Select value={data.category_id} onValueChange={(val) => setData('category_id', val ?? '')}>
                                    <SelectTrigger id="category">
                                        <SelectValue placeholder="Select Category...">
                                            {data.category_id ? categoryOptions.find(o => o.value === data.category_id)?.label : null}
                                        </SelectValue>
                                    </SelectTrigger>
                                    <SelectContent>
                                        {categoryOptions.map(opt => (
                                            <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                {errors.category_id && <span className="text-red-500 text-xs">{errors.category_id}</span>}
                            </div>

                            <div className="flex flex-col gap-2">
                                <Label htmlFor="type">Product Type</Label>
                                <Select value={data.type} onValueChange={(val) => setData('type', val ?? '')}>
                                    <SelectTrigger id="type">
                                        <SelectValue placeholder="Select Type...">
                                            {data.type ? typeOptions.find(o => o.value === data.type)?.label : null}
                                        </SelectValue>
                                    </SelectTrigger>
                                    <SelectContent>
                                        {typeOptions.map(opt => (
                                            <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                {errors.type && <span className="text-red-500 text-xs">{errors.type}</span>}
                            </div>

                            <div className="flex flex-col gap-2">
                                <Label htmlFor="image">Product Image (Optional)</Label>
                                {data.image && (
                                    <div className="relative inline-block w-24 h-24 mb-2">
                                        <img 
                                            src={URL.createObjectURL(data.image)} 
                                            alt="Preview" 
                                            className="w-24 h-24 object-cover rounded-lg border border-zinc-200 dark:border-zinc-800" 
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setData('image', null)}
                                            className="absolute -top-1.5 -right-1.5 bg-red-600 text-white rounded-full p-1 shadow-sm hover:bg-red-700 transition-colors"
                                            title="Remove image"
                                        >
                                            <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                                        </button>
                                    </div>
                                )}
                                <Input 
                                    id="image" 
                                    type="file" 
                                    accept="image/*"
                                    onChange={(e) => {
                                        if (e.target.files && e.target.files[0]) {
                                            setData('image', e.target.files[0]);
                                            clearErrors('image');
                                        }
                                    }} 
                                />
                                {errors.image && <span className="text-red-500 text-xs">{errors.image}</span>}
                            </div>

                            <label className="flex items-start gap-3 p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/40 cursor-pointer select-none">
                                <Checkbox
                                    checked={data.is_published}
                                    onCheckedChange={(checked) => setData('is_published', !!checked)}
                                    className="mt-0.5"
                                />
                                <div className="flex flex-col">
                                    <span className="text-sm font-bold text-black dark:text-white">Show on Storefront</span>
                                    <span className="text-xs text-zinc-500">
                                        When enabled, customers can browse this product on your public storefront. Uncheck to keep it internal-only.
                                    </span>
                                </div>
                            </label>
                        </div>
                    </section>

                    <section>
                        <h2 className="text-xs font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-6">
                            02. Global Pricing
                        </h2>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="flex flex-col gap-2">
                                <Label htmlFor="base_cost">Base Cost (Optional)</Label>
                                <FormattedNumberInput
                                    id="base_cost"
                                    min="0"
                                    value={data.base_cost}
                                    onChange={(val) => { setData('base_cost', val); clearErrors('base_cost'); }}
                                />
                                {errors.base_cost && <span className="text-red-500 text-xs">{errors.base_cost}</span>}
                            </div>
                            <div className="flex flex-col gap-2">
                                <Label htmlFor="retail_price">Default Retail Price (Optional)</Label>
                                <FormattedNumberInput
                                    id="retail_price"
                                    min="0"
                                    value={data.retail_price}
                                    onChange={(val) => { setData('retail_price', val); clearErrors('retail_price'); }}
                                />
                                {errors.retail_price && <span className="text-red-500 text-xs">{errors.retail_price}</span>}
                            </div>
                        </div>

                        <ProductPromoFields
                            promoPrice={data.promo_price}
                            onPromoPriceChange={(val) => { setData('promo_price', val); clearErrors('promo_price'); }}
                            promoPriceError={errors.promo_price}
                            bundleTiers={data.bundle_tiers}
                            onBundleTiersChange={(tiers) => setData('bundle_tiers', tiers)}
                            errors={errors as Record<string, string>}
                        />
                    </section>

                    <section>
                        <h2 className="text-xs font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-widest mb-6">
                            03. Variants
                        </h2>
                        <VariantBuilder 
                            options={data.variant_options}
                            setOptions={opts => setData('variant_options', opts)}
                            variants={data.variants}
                            setVariants={vars => setData('variants', vars)}
                            productName={data.name}
                            categoryId={data.category_id}
                            categoryName={categoryOptions.find(o => o.value === data.category_id)?.label}
                            isEditing={false}
                        />
                        {errors.variants && <span className="text-red-500 text-xs">{errors.variants}</span>}
                    </section>



                    <div className="mt-4 pt-6 border-t border-zinc-100 dark:border-zinc-800">
                        <Button
                            type="submit"
                            disabled={processing}
                            className="w-full h-12 text-sm font-bold tracking-wide"
                        >
                            {processing ? "CREATING..." : "CREATE PRODUCT"}
                        </Button>
                    </div>
                </form>
            </div>
        </AppLayout>
    );
}
