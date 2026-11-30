<?php

namespace App\Http\Controllers\Management;

use App\Http\Controllers\Controller;
use App\Models\Shop;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class StorefrontSettingsController extends Controller
{
    public function index(Request $request)
    {
        $user = $request->user();
        $shop = Shop::findOrFail($user->shop_id);

        $products = $shop->products()
            ->with(['media', 'variants.media', 'category:id,name'])
            ->where('is_active', true)
            ->latest()
            ->get(['id', 'name', 'retail_price', 'category_id']);

        return Inertia::render('Management/StorefrontSettings', [
            'shop' => $shop,
            'products' => $products,
        ]);
    }

    public function update(Request $request)
    {
        $user = $request->user();
        $shop = Shop::findOrFail($user->shop_id);

        if ($request->filled('slug')) {
            $request->merge(['slug' => Str::slug($request->slug)]);
        }

        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'slug' => 'required|string|max:255|alpha_dash|unique:shops,slug,' . $shop->id,
            'currency_code' => 'nullable|string|max:10',
            'settings' => 'nullable|array',
            'settings.announcement' => 'nullable|string|max:255',
            'settings.hero_subtitle' => 'nullable|string|max:255',
            'settings.hero_title' => 'nullable|string|max:255',
            'settings.hero_cta_text' => 'nullable|string|max:100',
            'settings.featured_product_id' => 'nullable|integer',
            'settings.theme' => 'nullable|array',
            'settings.theme.preset' => 'nullable|string',
            'settings.theme.background_color' => 'nullable|string|max:50',
            'settings.theme.text_color' => 'nullable|string|max:50',
            'settings.theme.accent_color' => 'nullable|string|max:50',
            'settings.theme.card_bg' => 'nullable|string|max:50',
            'settings.contact' => 'nullable|array',
            'settings.contact.phone' => ['nullable', 'string', 'max:30', 'regex:/^[0-9+\-\s()]{6,30}$/'],
            'settings.contact.telegram' => 'nullable|string|max:255',
            'settings.contact.facebook' => 'nullable|string|max:255',
            'settings.contact.tiktok' => 'nullable|string|max:255',
            'settings.contact.address' => 'nullable|string|max:255',
            'settings.contact.hours' => 'nullable|string|max:120',
        ]);

        $incomingSettings = $validated['settings'] ?? [];
        if (array_key_exists('contact', $incomingSettings)) {
            $incomingSettings['contact'] = $this->normalizeContactSettings($incomingSettings['contact'] ?? []);
        }

        $shop->update([
            'name' => $validated['name'],
            'slug' => $validated['slug'],
            'currency_code' => $validated['currency_code'] ?? $shop->currency_code ?? 'MMK',
            'settings' => array_merge($shop->settings ?? [], $incomingSettings),
        ]);

        return back()->with('success', 'Storefront settings updated successfully.');
    }

    /**
     * @param  array<string, mixed>  $contact
     * @return array<string, ?string>
     */
    private function normalizeContactSettings(array $contact): array
    {
        $trimOrNull = static function (mixed $val): ?string {
            $trimmed = trim((string) ($val ?? ''));

            return $trimmed !== '' ? $trimmed : null;
        };

        return [
            'phone' => $trimOrNull($contact['phone'] ?? null),
            'telegram' => $this->normalizeSocialUrl(
                $contact['telegram'] ?? null,
                'settings.contact.telegram',
                'https://t.me/',
                ['t.me/', 'telegram.me/']
            ),
            'facebook' => $this->normalizeSocialUrl(
                $contact['facebook'] ?? null,
                'settings.contact.facebook',
                'https://www.facebook.com/',
                ['facebook.com/', 'www.facebook.com/', 'fb.com/', 'm.me/']
            ),
            'tiktok' => $this->normalizeSocialUrl(
                $contact['tiktok'] ?? null,
                'settings.contact.tiktok',
                'https://www.tiktok.com/@',
                ['tiktok.com/', 'www.tiktok.com/', 'vt.tiktok.com/']
            ),
            'address' => $trimOrNull($contact['address'] ?? null),
            'hours' => $trimOrNull($contact['hours'] ?? null),
        ];
    }

    /**
     * Normalize social handles or bare domain links to safe https URLs while rejecting unsafe schemes.
     *
     * @param  array<int, string>  $bareDomains
     */
    private function normalizeSocialUrl(mixed $raw, string $field, string $handlePrefix, array $bareDomains): ?string
    {
        $value = trim((string) ($raw ?? ''));
        if ($value === '') {
            return null;
        }

        if (str_contains($value, ':') && ! preg_match('/^https?:\/\//i', $value)) {
            throw ValidationException::withMessages([
                $field => 'Please enter a valid http(s) URL or @username.',
            ]);
        }

        if (preg_match('/^https?:\/\//i', $value)) {
            $host = parse_url($value, PHP_URL_HOST);
            if (! filter_var($value, FILTER_VALIDATE_URL) || ! is_string($host) || $host === '') {
                throw ValidationException::withMessages([
                    $field => 'Please enter a valid URL.',
                ]);
            }

            return $value;
        }

        $lower = strtolower($value);
        foreach ($bareDomains as $domainPrefix) {
            if (str_starts_with($lower, $domainPrefix)) {
                $candidate = 'https://'.$value;
                if (filter_var($candidate, FILTER_VALIDATE_URL)) {
                    return $candidate;
                }
            }
        }

        $handle = ltrim($value, '@/');
        if ($handle === '' || ! preg_match('/^[a-zA-Z0-9._-]+$/', $handle)) {
            throw ValidationException::withMessages([
                $field => 'Please enter a valid http(s) URL or @username.',
            ]);
        }

        return $handlePrefix.$handle;
    }
}
