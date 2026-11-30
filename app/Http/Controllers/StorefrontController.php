<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Models\Shop;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class StorefrontController extends BaseStorefrontController
{
    public function index(Shop $shop): Response
    {
        $categories = $shop->categories()
            ->withoutGlobalScope('shop')
            ->select('id', 'name')
            ->get();

        $heroProductId = $shop->settings['featured_product_id'] ?? null;
        $heroProduct = $heroProductId
            ? $this->publishedProductsQuery($shop)->find($heroProductId)
            : null;

        $featuredProducts = $this->publishedProductsQuery($shop)
            ->latest()
            ->take(8)
            ->get();

        return Inertia::render('Storefront/Home', [
            'shop' => $this->serializeShop($shop),
            'categories' => $categories,
            'featuredProducts' => $featuredProducts,
            'heroProduct' => $heroProduct ?: ($featuredProducts->first() ?? null),
        ]);
    }

    public function products(Shop $shop, Request $request): Response
    {
        $categories = $shop->categories()
            ->withoutGlobalScope('shop')
            ->select('id', 'name')
            ->get();

        $query = $this->publishedProductsQuery($shop);

        if ($request->filled('category')) {
            $query->where('category_id', $request->category);
        }

        if ($request->filled('search')) {
            $query->where('name', 'like', '%'.$request->search.'%');
        }

        if ($request->get('sort') === 'price_asc') {
            $query->orderByRaw('COALESCE(NULLIF(promo_price, 0), retail_price) ASC');
        } elseif ($request->get('sort') === 'price_desc') {
            $query->orderByRaw('COALESCE(NULLIF(promo_price, 0), retail_price) DESC');
        } else {
            $query->latest();
        }

        $products = $query->paginate(12)->withQueryString();

        return Inertia::render('Storefront/Products', [
            'shop' => $this->serializeShop($shop),
            'categories' => $categories,
            'products' => $products,
            'filters' => $request->only(['category', 'search', 'sort']),
        ]);
    }

    public function show(Shop $shop, int $productId): Response
    {
        $product = $this->publishedProductsQuery($shop)->findOrFail($productId);

        $relatedProducts = $this->publishedProductsQuery($shop)
            ->where('id', '!=', $product->id)
            ->when($product->category_id, function ($query, $categoryId): void {
                $query->orderByRaw('CASE WHEN category_id = ? THEN 0 ELSE 1 END', [$categoryId]);
            })
            ->latest()
            ->take(4)
            ->get();

        return Inertia::render('Storefront/ProductDetail', [
            'shop' => $this->serializeShop($shop),
            'product' => $product,
            'relatedProducts' => $relatedProducts,
        ]);
    }

    public function contact(Shop $shop): Response
    {
        return Inertia::render('Storefront/Contact', [
            'shop' => $this->serializeShop($shop),
        ]);
    }

    private function publishedProductsQuery(Shop $shop): HasMany
    {
        return $shop->products()
            ->withoutGlobalScope('shop')
            ->with(['media', 'variants.media', 'category:id,name'])
            ->withSum('variants', 'stock_quantity')
            ->withSum('variants', 'pending_stock')
            ->where('is_active', true)
            ->where('is_published', true);
    }
}
