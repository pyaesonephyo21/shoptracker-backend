<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('customers', function (Blueprint $table) {
            $table->unsignedBigInteger('shop_id')->nullable()->after('id');
        });

        $fallbackShopId = DB::table('shops')->orderBy('id')->value('id');
        $existingCustomers = DB::table('customers')->select('id')->get();

        foreach ($existingCustomers as $customer) {
            $orderShopId = DB::table('sales_orders')
                ->where('customer_id', $customer->id)
                ->value('shop_id');
            $targetShopId = $orderShopId ?: $fallbackShopId;

            if ($targetShopId) {
                DB::table('customers')
                    ->where('id', $customer->id)
                    ->update(['shop_id' => $targetShopId]);
            } else {
                DB::table('customers')
                    ->where('id', $customer->id)
                    ->delete();
            }
        }

        Schema::table('customers', function (Blueprint $table) {
            $table->dropUnique('customers_email_unique');
            $table->dropUnique('customers_phone_unique');
            $table->dropUnique('customers_google_id_unique');

            $table->unsignedBigInteger('shop_id')->nullable(false)->change();
            $table->foreign('shop_id', 'customers_shop_id_fk')
                ->references('id')
                ->on('shops')
                ->cascadeOnDelete();

            $table->unique(['shop_id', 'email'], 'customers_shop_email_unique');
            $table->unique(['shop_id', 'phone'], 'customers_shop_phone_unique');
            $table->unique(['shop_id', 'google_id'], 'customers_shop_google_unique');
        });
    }

    public function down(): void
    {
        Schema::table('customers', function (Blueprint $table) {
            $table->dropUnique('customers_shop_email_unique');
            $table->dropUnique('customers_shop_phone_unique');
            $table->dropUnique('customers_shop_google_unique');
            $table->dropForeign('customers_shop_id_fk');
            $table->dropColumn('shop_id');

            $table->unique('email', 'customers_email_unique');
            $table->unique('phone', 'customers_phone_unique');
            $table->unique('google_id', 'customers_google_id_unique');
        });
    }
};

