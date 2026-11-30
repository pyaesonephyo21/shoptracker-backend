import React from 'react';
import AppLayout from '../../Layouts/AppLayout';
import { Head, router, useForm } from '@inertiajs/react';
import { Input } from '@/components/ui/input';
import { FormattedNumberInput } from '@/components/ui/formatted-number-input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Category, Product } from '@/types/inventory';
import { useState } from 'react';
import VariantBuilder, { VariantOption, Variant } from '@/components/VariantBuilder';
import ProductPromoFields, { BundleTierFormItem } from '@/components/ProductPromoFields';

export default function EditProduct({ product, categories = [] }: { product: Product, categories: Category[] }) {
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
        remove_image: boolean;
        _method: string;
    }>({
        name: product.name || '',
        description: product.description || '',
        category_id: product.category_id ? String(product.category_id) : '',
        type: product.type || 'local',
        is_published: product.is_published ?? true,
        base_cost: product.base_cost || '',
        retail_price: product.retail_price || '',
        promo_price: product.promo_price || '',
        bundle_tiers: (product.bundle_tiers || []).map((t) => ({
            quantity: t.quantity,
            price: t.price,
        })),
        variant_options: product.variant_options || [],
        variants: (product.variants || []).map(v => ({
            id: v.id,
            sku: v.sku,
            attributes: v.attributes || {},
            retail_price: v.retail_price,
            image_url: v.image_url,
            image: null,
            image_preview: null,
            remove_image: false,
        })),
        image: null,
        remove_image: false,
        _method: 'put',
    });

    const [showDeleteModal, setShowDeleteModal] = useState(false);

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

        post(`/inventory/${product.id}`, {
            replace: true,
            preserveScroll: (page) => Object.keys(page.props.errors || {}).length > 0,
            forceFormData: true,
            onError: (err) => {
                if (Object.keys(err).length === 0) {
                    alert('Failed to update product');
                }
            }
        });
    };

    const handleCancel = () => {
        if (typeof window !== 'undefined' && window.history.length > 1 && document.referrer && document.referrer.includes(window.location.host)) {
            window.history.back();
        } else {
            router.visit(`/inventory/${product.id}`);
        }
    };

    const handleDelete = () => {
        router.delete(`/inventory/${product.id}`, {
            replace: true,
            onSuccess: () => setShowDeleteModal(false)
        });
    };

    return (
        <AppLayout title={`Edit ${product.name}`} backUrl={`/inventory/${product.id}`} hideBottomNav>
            <Head title={`Edit ${product.name}`} />

            <div className="flex flex-col max-w-2xl mx-auto w-full">
                <div className="border-b border-zinc-100 dark:border-zinc-800 pb-4 mb-8 flex justify-between items-center">
                    <h1 className="text-3xl font-black text-black dark:text-white tracking-tight">
                        Edit Product.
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
                                {data.image ? (
                                    <div className="relative inline-block w-24 h-24 mb-2">
                                        <img 
                                            src={URL.createObjectURL(data.image)} 
                                            alt="New preview" 
                                            className="w-24 h-24 object-cover rounded-lg border border-zinc-200 dark:border-zinc-800" 
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setData('image', null)}
                                            className="absolute -top-1.5 -right-1.5 bg-red-600 text-white rounded-full p-1 shadow-sm hover:bg-red-700 transition-colors"
                                            title="Clear selected image"
                                        >
                                            <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                                        </button>
                                    </div>
                                ) : product.image_url && !data.remove_image ? (
                                    <div className="relative inline-block w-24 h-24 mb-2">
                                        <img 
                                            src={product.image_url} 
                                            alt={product.name} 
                                            className="w-24 h-24 object-cover rounded-lg border border-zinc-200 dark:border-zinc-800" 
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setData('remove_image', true)}
                                            className="absolute -top-1.5 -right-1.5 bg-red-600 text-white rounded-full p-1 shadow-sm hover:bg-red-700 transition-colors"
                                            title="Delete product image"
                                        >
                                            <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                                        </button>
                                    </div>
                                ) : null}
                                <Input 
                                    id="image" 
                                    type="file" 
                                    accept="image/*"
                                    onChange={(e) => {
                                        if (e.target.files && e.target.files[0]) {
                                            setData((prev) => ({
                                                ...prev,
                                                image: e.target.files![0],
                                                remove_image: false,
                                            }));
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
                            isEditing={true}
                        />
                        {errors.variants && <span className="text-red-500 text-xs">{errors.variants}</span>}
                    </section>

                    <div className="mt-4 pt-6 border-t border-zinc-100 dark:border-zinc-800 flex flex-col sm:flex-row gap-4">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setShowDeleteModal(true)}
                            className="w-full sm:w-1/3 h-12 text-sm font-bold tracking-wide border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700 dark:border-red-900/50 dark:hover:bg-red-900/20"
                        >
                            DELETE PRODUCT
                        </Button>
                        <Button
                            type="submit"
                            disabled={processing}
                            className="w-full sm:w-2/3 h-12 text-sm font-bold tracking-wide"
                        >
                            {processing ? "SAVING..." : "SAVE CHANGES"}
                        </Button>
                    </div>
                </form>
            </div>

            <Dialog open={showDeleteModal} onOpenChange={setShowDeleteModal}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Delete Product?</DialogTitle>
                        <DialogDescription>
                            Are you sure you want to delete <strong>{product.name}</strong>? This action cannot be undone. You can only delete products that have no associated orders or history.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="flex flex-col gap-2 mt-4">
                        <Button onClick={handleDelete} className="bg-red-600 hover:bg-red-700 text-white font-bold h-12">
                            YES, DELETE
                        </Button>
                        <Button variant="outline" onClick={() => setShowDeleteModal(false)} className="h-12 font-bold">
                            CANCEL
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
        </AppLayout>
    );
}
