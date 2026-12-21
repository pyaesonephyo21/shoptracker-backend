<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\SalesOrder;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Collection;

class CourierStatementMatcherService
{
    private const HANDLING_FEE_MMK = 500.0;

    public function __construct(
        private readonly AiAddressParserService $aiParser
    ) {}

    /**
     * Extract statement rows from one or more courier PDF files and match them against active COD orders.
     *
     * @param  array<int, UploadedFile>  $files
     * @return array<string, mixed>
     */
    public function matchFiles(array $files, int $shopId): array
    {
        $extractedRows = [];
        $fileErrors = [];

        foreach ($files as $file) {
            $fileName = $file->getClientOriginalName();
            $bytes = file_get_contents($file->getRealPath());
            if ($bytes === false || $bytes === '') {
                $fileErrors[] = "Could not read file: {$fileName}";

                continue;
            }

            $result = $this->aiParser->extractJsonFromMedia(
                $this->buildStatementSystemPrompt(),
                'Extract all parcel rows from this courier statement PDF into the JSON schema.',
                base64_encode($bytes),
                'application/pdf'
            );

            if (! ($result['success'] ?? false)) {
                $fileErrors[] = "{$fileName}: " . ($result['message'] ?? 'Failed to parse PDF.');

                continue;
            }

            $rawRows = $result['data']['rows'] ?? [];
            if (! is_array($rawRows)) {
                $fileErrors[] = "{$fileName}: No parcel rows found.";

                continue;
            }

            foreach ($rawRows as $rawRow) {
                if (! is_array($rawRow)) {
                    continue;
                }

                $receiverName = trim((string) ($rawRow['receiver_name'] ?? ''));
                $amount = $this->parseAmount($rawRow['collection_amount'] ?? 0);
                if ($receiverName === '' && $amount <= 0.0) {
                    continue;
                }

                $extractedRows[] = [
                    'source_file' => $fileName,
                    'tracking_number' => trim((string) ($rawRow['tracking_number'] ?? '')),
                    'receiver_name' => $receiverName,
                    'receiver_city' => trim((string) ($rawRow['receiver_city'] ?? '')),
                    'collection_amount' => $amount,
                    'picked_up_date' => trim((string) ($rawRow['picked_up_date'] ?? '')),
                ];
            }
        }

        if (empty($extractedRows) && ! empty($fileErrors)) {
            return [
                'success' => false,
                'reason' => 'parse_failed',
                'message' => implode(' ', $fileErrors),
                'file_errors' => $fileErrors,
            ];
        }

        $candidateOrders = SalesOrder::query()
            ->where('shop_id', $shopId)
            ->codEligible()
            ->whereIn('status', ['pending', 'delivery_added', 'delivered'])
            ->orderByDesc('id')
            ->get([
                'id',
                'order_number',
                'customer_name',
                'status',
                'subtotal',
                'customer_grand_total',
                'delivery_address',
                'created_at',
            ]);

        $matchedPayload = $this->matchRows($extractedRows, $candidateOrders);

        return [
            'success' => true,
            'file_errors' => $fileErrors,
            'summary' => $matchedPayload['summary'],
            'rows' => $matchedPayload['rows'],
        ];
    }

    /**
     * Match extracted statement rows against active COD orders (name first, then subtotal).
     *
     * @param  array<int, array<string, mixed>>  $statementRows
     * @param  Collection<int, SalesOrder>  $candidateOrders
     * @return array{summary: array<string, mixed>, rows: array<int, array<string, mixed>>}
     */
    public function matchRows(array $statementRows, Collection $candidateOrders): array
    {
        $dedupedRows = $this->deduplicateRows($statementRows);
        $preparedOrders = $candidateOrders->map(function (SalesOrder $order): array {
            $rawName = (string) ($order->customer_name ?? '');

            return [
                'order' => $order,
                'id' => (int) $order->id,
                'order_number' => (int) ($order->order_number ?? $order->id),
                'customer_name' => $rawName,
                'status' => (string) $order->status,
                'subtotal' => (float) $order->subtotal,
                'grand_total' => (float) $order->customer_grand_total,
                'date' => $order->created_at?->format('Y-m-d') ?? '',
                'normalized_name' => $this->normalizeName($rawName),
                'stripped_name' => $this->stripHonorifics($this->normalizeName($rawName)),
            ];
        })->values()->all();

        $assignedOrderIds = [];
        $matchedRows = [];

        // Score every row against candidate orders first so exact matches claim their orders cleanly
        $rowEvaluations = [];
        foreach ($dedupedRows as $index => $row) {
            $rowNormName = $this->normalizeName((string) ($row['receiver_name'] ?? ''));
            $rowStrippedName = $this->stripHonorifics($rowNormName);
            $rowAmount = (float) ($row['collection_amount'] ?? 0);

            $candidates = [];
            foreach ($preparedOrders as $candidate) {
                $score = $this->scoreCandidate($rowNormName, $rowStrippedName, $rowAmount, $candidate);
                if ($score > 0) {
                    $candidates[] = [
                        'score' => $score,
                        'exact_name' => $rowNormName !== '' && (
                            $candidate['normalized_name'] === $rowNormName
                            || ($rowStrippedName !== '' && $candidate['stripped_name'] === $rowStrippedName)
                        ),
                        'exact_subtotal' => $this->isExpectedSubtotal($rowAmount, $candidate['subtotal']),
                        'handling_fee_applied' => $this->isHandlingFeeSubtotal($rowAmount, $candidate['subtotal']),
                        'order' => $candidate,
                    ];
                }
            }

            usort($candidates, static fn(array $a, array $b): int => $b['score'] <=> $a['score']);
            $rowEvaluations[$index] = [
                'row' => $row,
                'candidates' => $candidates,
            ];
        }

        // Pass 1: Claim unique exact-name + exact-subtotal matches first
        $resolved = [];
        foreach ($rowEvaluations as $index => $eval) {
            $strongAvailable = array_values(array_filter(
                $eval['candidates'],
                static fn(array $c): bool => $c['exact_name'] && $c['exact_subtotal'] && ! isset($assignedOrderIds[$c['order']['id']])
            ));

            if (count($strongAvailable) === 1) {
                $picked = $strongAvailable[0];
                $assignedOrderIds[$picked['order']['id']] = true;
                $resolved[$index] = [
                    'match_status' => 'matched',
                    'amount_matches' => true,
                    'handling_fee_applied' => (bool) $picked['handling_fee_applied'],
                    'matched_order' => $this->formatOrderPayload($picked['order']),
                    'candidates' => $this->formatCandidateList($eval['candidates']),
                ];
            }
        }

        // Pass 2: Claim unique exact-name matches even if subtotal differs (e.g. packaging/fee delta), then handle ties/unmatched
        foreach ($rowEvaluations as $index => $eval) {
            if (isset($resolved[$index])) {
                continue;
            }

            $available = array_values(array_filter(
                $eval['candidates'],
                static fn(array $c): bool => ! isset($assignedOrderIds[$c['order']['id']])
            ));

            if (empty($available)) {
                $resolved[$index] = [
                    'match_status' => 'unmatched',
                    'amount_matches' => false,
                    'matched_order' => null,
                    'candidates' => $this->formatCandidateList($eval['candidates']),
                ];

                continue;
            }

            $exactNameAvailable = array_values(array_filter(
                $available,
                static fn(array $c): bool => $c['exact_name']
            ));

            $top = $available[0];
            $topTies = array_values(array_filter(
                $available,
                static fn(array $c): bool => $c['score'] === $top['score']
            ));

            if ($top['exact_name'] && $top['exact_subtotal'] && count($topTies) > 1) {
                $resolved[$index] = [
                    'match_status' => 'ambiguous',
                    'amount_matches' => false,
                    'handling_fee_applied' => false,
                    'matched_order' => null,
                    'candidates' => $this->formatCandidateList($available),
                ];
            } elseif (count($exactNameAvailable) === 1) {
                $picked = $exactNameAvailable[0];
                $assignedOrderIds[$picked['order']['id']] = true;
                $resolved[$index] = [
                    'match_status' => 'matched',
                    'amount_matches' => (bool) $picked['exact_subtotal'],
                    'handling_fee_applied' => (bool) $picked['handling_fee_applied'],
                    'matched_order' => $this->formatOrderPayload($picked['order']),
                    'candidates' => $this->formatCandidateList($available),
                ];
            } elseif ($top['score'] >= 75 && count($topTies) === 1) {
                $assignedOrderIds[$top['order']['id']] = true;
                $resolved[$index] = [
                    'match_status' => 'matched',
                    'amount_matches' => (bool) $top['exact_subtotal'],
                    'handling_fee_applied' => (bool) $top['handling_fee_applied'],
                    'matched_order' => $this->formatOrderPayload($top['order']),
                    'candidates' => $this->formatCandidateList($available),
                ];
            } else {
                $resolved[$index] = [
                    'match_status' => 'ambiguous',
                    'amount_matches' => false,
                    'handling_fee_applied' => false,
                    'matched_order' => null,
                    'candidates' => $this->formatCandidateList($available),
                ];
            }
        }

        $statementTotal = 0.0;
        $matchedTotal = 0.0;
        $matchedCount = 0;
        $ambiguousCount = 0;
        $unmatchedCount = 0;

        foreach ($dedupedRows as $index => $row) {
            $res = $resolved[$index];
            $statementTotal += (float) $row['collection_amount'];

            if ($res['match_status'] === 'matched' && $res['matched_order'] !== null) {
                $matchedCount++;
                $matchedTotal += (float) $res['matched_order']['subtotal'];
            } elseif ($res['match_status'] === 'ambiguous') {
                $ambiguousCount++;
            } else {
                $unmatchedCount++;
            }

            $matchedRows[] = [
                'row_key' => 'row-' . $index,
                'source_file' => (string) ($row['source_file'] ?? ''),
                'tracking_number' => (string) ($row['tracking_number'] ?? ''),
                'receiver_name' => (string) ($row['receiver_name'] ?? ''),
                'receiver_city' => (string) ($row['receiver_city'] ?? ''),
                'collection_amount' => (float) ($row['collection_amount'] ?? 0),
                'picked_up_date' => (string) ($row['picked_up_date'] ?? ''),
                'match_status' => $res['match_status'],
                'amount_matches' => (bool) ($res['amount_matches'] ?? false),
                'handling_fee_applied' => (bool) ($res['handling_fee_applied'] ?? false),
                'matched_order' => $res['matched_order'],
                'candidates' => $res['candidates'],
            ];
        }

        return [
            'summary' => [
                'total_rows' => count($matchedRows),
                'matched_count' => $matchedCount,
                'ambiguous_count' => $ambiguousCount,
                'unmatched_count' => $unmatchedCount,
                'statement_total' => $statementTotal,
                'matched_total' => $matchedTotal,
            ],
            'rows' => $matchedRows,
        ];
    }

    /**
     * @param  array<string, mixed>  $candidate
     */
    private function scoreCandidate(string $rowNormName, string $rowStrippedName, float $rowAmount, array $candidate): int
    {
        $candNorm = $candidate['normalized_name'];
        $candStripped = $candidate['stripped_name'];

        $nameScore = 0;
        if ($rowNormName !== '' && $candNorm !== '') {
            if ($rowNormName === $candNorm) {
                $nameScore = 60;
            } elseif ($rowStrippedName !== '' && $candStripped !== '' && $rowStrippedName === $candStripped) {
                $nameScore = 55;
            } elseif (
                mb_strlen($rowStrippedName) >= 3
                && mb_strlen($candStripped) >= 3
                && (str_contains($candStripped, $rowStrippedName) || str_contains($rowStrippedName, $candStripped))
            ) {
                $nameScore = 40;
            }
        }

        if ($nameScore === 0) {
            return 0;
        }

        $exactSubtotal = $rowAmount > 0 && abs($candidate['subtotal'] - $rowAmount) < 0.01;
        $handlingFeeSubtotal = $this->isHandlingFeeSubtotal($rowAmount, $candidate['subtotal']);
        $exactGrandTotal = $rowAmount > 0 && abs($candidate['grand_total'] - $rowAmount) < 0.01;

        if ($exactSubtotal) {
            return $nameScore + 40;
        }

        if ($handlingFeeSubtotal) {
            return $nameScore + 35;
        }

        if ($exactGrandTotal) {
            return $nameScore + 20;
        }

        return $nameScore;
    }

    private function isExpectedSubtotal(float $statementAmount, float $orderSubtotal): bool
    {
        if ($statementAmount <= 0) {
            return false;
        }

        return abs($statementAmount - $orderSubtotal) < 0.01
            || $this->isHandlingFeeSubtotal($statementAmount, $orderSubtotal);
    }

    private function isHandlingFeeSubtotal(float $statementAmount, float $orderSubtotal): bool
    {
        if ($statementAmount <= 0) {
            return false;
        }

        return abs($statementAmount - ($orderSubtotal + self::HANDLING_FEE_MMK)) < 0.01;
    }

    /**
     * Deduplicate rows that share the same non-empty tracking number across uploaded PDFs.
     *
     * @param  array<int, array<string, mixed>>  $rows
     * @return array<int, array<string, mixed>>
     */
    private function deduplicateRows(array $rows): array
    {
        $seen = [];
        $unique = [];

        foreach ($rows as $row) {
            $tracking = strtoupper(trim((string) ($row['tracking_number'] ?? '')));
            if ($tracking !== '') {
                if (isset($seen[$tracking])) {
                    continue;
                }
                $seen[$tracking] = true;
            }

            $unique[] = $row;
        }

        return $unique;
    }

    /**
     * @param  array<string, mixed>  $candidate
     * @return array<string, mixed>
     */
    private function formatOrderPayload(array $candidate): array
    {
        return [
            'id' => $candidate['id'],
            'order_number' => $candidate['order_number'],
            'customer_name' => $candidate['customer_name'],
            'status' => $candidate['status'],
            'subtotal' => $candidate['subtotal'],
            'grand_total' => $candidate['grand_total'],
            'date' => $candidate['date'],
        ];
    }

    /**
     * @param  array<int, array<string, mixed>>  $scoredCandidates
     * @return array<int, array<string, mixed>>
     */
    private function formatCandidateList(array $scoredCandidates): array
    {
        return array_map(
            fn(array $entry): array => $this->formatOrderPayload($entry['order']),
            array_slice($scoredCandidates, 0, 8)
        );
    }

    private function normalizeName(string $name): string
    {
        $name = trim(mb_strtolower($name));

        return (string) preg_replace('/\s+/u', ' ', $name);
    }

    private function stripHonorifics(string $name): string
    {
        $stripped = (string) preg_replace('/^(?:(?:မောင်|ကို|ဒေါ်|ဦး|မ)\s*|(?:ko|ma|mg|daw|u)\s+)/iu', '', $name);
        $stripped = (string) preg_replace('/\s+/u', '', $stripped);

        return trim($stripped);
    }

    private function parseAmount(mixed $raw): float
    {
        if (is_numeric($raw)) {
            return max(0.0, (float) $raw);
        }

        if (! is_string($raw)) {
            return 0.0;
        }

        $normalized = $this->aiParser->normalizeDigits(trim($raw));
        $cleaned = preg_replace('/[^\d.]/', '', $normalized);

        return is_numeric($cleaned) ? max(0.0, (float) $cleaned) : 0.0;
    }

    private function buildStatementSystemPrompt(): string
    {
        return <<<'PROMPT'
You are an expert OCR assistant reading Myanmar courier COD transfer statement PDFs (such as Wepozt Express, Royal Express, Ninja Van, BeeXprss).

Extract EVERY individual parcel/order row from the table.
CRITICAL RULES:
- Ignore table headers, summary/total rows (e.g. "Total", "Total Collect Amount", "Total Amount"), bank account info, and sender headers.
- Preserve receiver names EXACTLY as shown (both English and Burmese Unicode script faithfully, e.g. "Wai Yan Ko Ko", "မသဇင်ဖူးလှိုင်").
- Extract "collection_amount" as a plain number with no commas (e.g. 25500, 22500). If "-" or empty, use 0.
- Extract "tracking_number" exactly as printed (e.g. "WE796822076914").
- Extract "picked_up_date" and "receiver_city" if present (empty string if missing).

Return ONLY a valid JSON object without markdown code fences:
{
  "rows": [
    {
      "tracking_number": "WE796822076914",
      "receiver_name": "Wai Yan Ko Ko",
      "receiver_city": "Mandalay",
      "collection_amount": 25500,
      "picked_up_date": "10-12-26"
    }
  ]
}
PROMPT;
    }
}
