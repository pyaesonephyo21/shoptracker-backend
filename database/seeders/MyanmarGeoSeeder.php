<?php

declare(strict_types=1);

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class MyanmarGeoSeeder extends Seeder
{
    public function run(): void
    {
        $path = database_path('data/myanmar_geo.json');
        if (! file_exists($path)) {
            throw new RuntimeException("Myanmar geo dataset missing at {$path}");
        }

        $decoded = json_decode((string) file_get_contents($path), true);
        if (! is_array($decoded) || empty($decoded['states']) || empty($decoded['townships'])) {
            throw new RuntimeException('Invalid Myanmar geo dataset structure.');
        }

        $now = now();

        $stateRows = array_map(static fn (array $state): array => [
            'pcode' => $state['pcode'],
            'name_en' => $state['name_en'],
            'name_mm' => $state['name_mm'],
            'type' => $state['type'],
            'sort_order' => (int) $state['sort_order'],
            'created_at' => $now,
            'updated_at' => $now,
        ], $decoded['states']);

        DB::table('myanmar_states')->upsert(
            $stateRows,
            ['pcode'],
            ['name_en', 'name_mm', 'type', 'sort_order', 'updated_at']
        );

        $stateIdByPcode = DB::table('myanmar_states')->pluck('id', 'pcode');

        $townshipRows = [];
        foreach ($decoded['townships'] as $township) {
            $stateId = $stateIdByPcode[$township['state_pcode']] ?? null;
            if (! $stateId) {
                continue;
            }

            $townshipRows[] = [
                'myanmar_state_id' => $stateId,
                'pcode' => $township['pcode'],
                'name_en' => $township['name_en'],
                'name_mm' => $township['name_mm'],
                'is_subtown' => (bool) ($township['is_subtown'] ?? false),
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }

        foreach (array_chunk($townshipRows, 100) as $chunk) {
            DB::table('myanmar_townships')->upsert(
                $chunk,
                ['pcode'],
                ['myanmar_state_id', 'name_en', 'name_mm', 'is_subtown', 'updated_at']
            );
        }
    }
}

