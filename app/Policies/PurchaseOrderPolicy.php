<?php

declare(strict_types=1);

namespace App\Policies;

use App\Models\PurchaseOrder;
use App\Models\User;

class PurchaseOrderPolicy
{
    public function resolveShortage(User $user, PurchaseOrder $order): bool
    {
        if ((int) $user->shop_id !== (int) $order->shop_id) {
            return false;
        }

        $allowedRoles = ['superadmin', 'owner', 'admin'];
        if (array_key_exists('role', $user->getAttributes())) {
            return in_array($user->role, $allowedRoles, true);
        }

        // The user-side migration replaces users.role with Spatie role assignments.
        $connection = $user->getConnection();
        $schema = $connection->getSchemaBuilder();
        if (! $schema->hasTable('roles') || ! $schema->hasTable('model_has_roles')) {
            return false;
        }

        return $connection->table('model_has_roles')
            ->join('roles', 'roles.id', '=', 'model_has_roles.role_id')
            ->where('model_has_roles.model_type', $user->getMorphClass())
            ->where('model_has_roles.model_id', $user->getKey())
            ->where('roles.guard_name', 'web')
            ->whereIn('roles.name', $allowedRoles)
            ->exists();
    }
}
