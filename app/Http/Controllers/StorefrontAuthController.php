<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Http\Requests\Storefront\CustomerLoginRequest;
use App\Http\Requests\Storefront\CustomerRegisterRequest;
use App\Models\Customer;
use App\Models\Shop;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class StorefrontAuthController extends BaseStorefrontController
{
    public function showLogin(Shop $shop): Response|RedirectResponse
    {
        if ($this->currentCustomerForShop($shop)) {
            return redirect()->route('storefront.account.orders', ['shop' => $shop->slug]);
        }

        return Inertia::render('Storefront/Auth/Login', [
            'shop' => $this->serializeShop($shop),
            'googleEnabled' => ! empty(config('services.google.client_id')),
        ]);
    }

    public function login(CustomerLoginRequest $request, Shop $shop): RedirectResponse
    {
        $validated = $request->validated();
        $identifier = (string) $validated['identifier'];
        $password = (string) $validated['password'];

        if (Customer::isEmailIdentifier($identifier)) {
            $customer = Customer::where('shop_id', $shop->id)
                ->where('email', strtolower($identifier))
                ->first();
        } else {
            $normalizedPhone = Customer::normalizePhone($identifier);
            $customer = $normalizedPhone
                ? Customer::where('shop_id', $shop->id)->where('phone', $normalizedPhone)->first()
                : null;
        }

        if (! $customer || ! $customer->password || ! Hash::check($password, $customer->password)) {
            return back()
                ->withErrors(['identifier' => 'Invalid phone/email or password.'])
                ->onlyInput('identifier');
        }

        Auth::guard('customer')->login($customer, (bool) ($validated['remember'] ?? false));
        $request->session()->regenerate();

        return $this->redirectToIntendedForShop($shop, route('storefront.account.orders', ['shop' => $shop->slug]));
    }

    public function showRegister(Shop $shop): Response|RedirectResponse
    {
        if ($this->currentCustomerForShop($shop)) {
            return redirect()->route('storefront.account.orders', ['shop' => $shop->slug]);
        }

        return Inertia::render('Storefront/Auth/Register', [
            'shop' => $this->serializeShop($shop),
            'googleEnabled' => ! empty(config('services.google.client_id')),
        ]);
    }

    public function register(CustomerRegisterRequest $request, Shop $shop): RedirectResponse
    {
        $validated = $request->validated();

        $customer = Customer::create([
            'shop_id' => $shop->id,
            'name' => $validated['name'],
            'phone' => $validated['phone'] ?? null,
            'email' => $validated['email'] ?? null,
            'password' => $validated['password'],
        ]);

        Auth::guard('customer')->login($customer, true);
        $request->session()->regenerate();

        return $this->redirectToIntendedForShop($shop, route('storefront.account.orders', ['shop' => $shop->slug]))
            ->with('success', 'Welcome to '.$shop->name.'! Your account is ready.');
    }

    public function logout(Request $request, Shop $shop): RedirectResponse
    {
        if ($this->currentCustomerForShop($shop)) {
            Auth::guard('customer')->logout();
            $request->session()->regenerateToken();
        }

        return redirect()
            ->route('storefront.home', ['shop' => $shop->slug])
            ->with('success', 'You have been signed out.');
    }

    public function redirectToGoogle(Request $request, Shop $shop): RedirectResponse
    {
        $clientId = (string) config('services.google.client_id', '');
        $clientSecret = (string) config('services.google.client_secret', '');

        if ($clientId === '' || $clientSecret === '') {
            return back()->with('error', 'Google sign-in is not configured yet.');
        }

        $state = Str::random(40);
        $request->session()->put('storefront_oauth_state', $state);
        $request->session()->put('storefront_oauth_shop_slug', $shop->slug);

        $query = http_build_query([
            'client_id' => $clientId,
            'redirect_uri' => $this->resolveGoogleRedirectUri(),
            'response_type' => 'code',
            'scope' => 'openid email profile',
            'state' => $state,
            'access_type' => 'online',
            'prompt' => 'select_account',
        ]);

        return redirect()->away('https://accounts.google.com/o/oauth2/v2/auth?'.$query);
    }

    public function handleGoogleCallback(Request $request): RedirectResponse
    {
        $expectedState = (string) $request->session()->pull('storefront_oauth_state', '');
        $shopSlug = (string) $request->session()->pull('storefront_oauth_shop_slug', '');

        if ($shopSlug === '') {
            return redirect('/')->with('error', 'Google sign-in session expired. Please try again.');
        }

        $receivedState = (string) $request->query('state', '');
        $code = (string) $request->query('code', '');

        if ($code === '' || $expectedState === '' || ! hash_equals($expectedState, $receivedState)) {
            return redirect()
                ->route('storefront.login', ['shop' => $shopSlug])
                ->with('error', 'Google sign-in could not be verified. Please try again.');
        }

        $tokenResponse = Http::asForm()->post('https://oauth2.googleapis.com/token', [
            'client_id' => config('services.google.client_id'),
            'client_secret' => config('services.google.client_secret'),
            'redirect_uri' => $this->resolveGoogleRedirectUri(),
            'grant_type' => 'authorization_code',
            'code' => $code,
        ]);

        $accessToken = (string) ($tokenResponse->json('access_token') ?? '');
        if ($tokenResponse->failed() || $accessToken === '') {
            return redirect()
                ->route('storefront.login', ['shop' => $shopSlug])
                ->with('error', 'Unable to complete Google sign-in. Please try again.');
        }

        $userInfoResponse = Http::withToken($accessToken)
            ->get('https://www.googleapis.com/oauth2/v3/userinfo');

        $googleUser = $userInfoResponse->json();
        $googleId = (string) ($googleUser['sub'] ?? '');
        $email = isset($googleUser['email']) ? strtolower(trim((string) $googleUser['email'])) : null;

        if ($userInfoResponse->failed() || $googleId === '') {
            return redirect()
                ->route('storefront.login', ['shop' => $shopSlug])
                ->with('error', 'Unable to read your Google profile. Please try again.');
        }

        $shop = Shop::where('slug', $shopSlug)->first();
        if (! $shop) {
            return redirect('/')->with('error', 'No active storefront was found.');
        }

        $customer = Customer::where('shop_id', $shop->id)->where('google_id', $googleId)->first();

        if (! $customer && $email) {
            $customer = Customer::where('shop_id', $shop->id)->where('email', $email)->first();
        }

        $avatarUrl = trim((string) ($googleUser['picture'] ?? '')) ?: null;
        $displayName = trim((string) ($googleUser['name'] ?? ($email ? explode('@', $email)[0] : 'Customer')));

        if ($customer) {
            $customer->forceFill([
                'google_id' => $customer->google_id ?: $googleId,
                'avatar_url' => $avatarUrl ?: $customer->avatar_url,
                'email' => $customer->email ?: $email,
                'email_verified_at' => $customer->email_verified_at ?: now(),
            ])->save();
        } else {
            $customer = Customer::create([
                'shop_id' => $shop->id,
                'name' => $displayName,
                'email' => $email,
                'google_id' => $googleId,
                'avatar_url' => $avatarUrl,
                'email_verified_at' => $email ? now() : null,
            ]);
        }

        Auth::guard('customer')->login($customer, true);
        $request->session()->regenerate();

        return $this->redirectToIntendedForShop($shop, route('storefront.account.orders', ['shop' => $shop->slug]))
            ->with('success', 'Signed in with Google.');
    }

    private function redirectToIntendedForShop(Shop $shop, string $fallbackUrl): RedirectResponse
    {
        $intended = session()->pull('url.intended');
        $path = is_string($intended) ? (string) (parse_url($intended, PHP_URL_PATH) ?? '') : '';

        if ($path === "/{$shop->slug}" || str_starts_with($path, "/{$shop->slug}/")) {
            return redirect()->to($intended);
        }

        return redirect()->to($fallbackUrl);
    }

    private function resolveGoogleRedirectUri(): string
    {
        $configured = (string) config('services.google.redirect', '/auth/google/callback');

        if (str_starts_with($configured, 'http://') || str_starts_with($configured, 'https://')) {
            return $configured;
        }

        return url($configured);
    }
}

