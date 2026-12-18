<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Services\AiAddressParserService;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class AiAddressParserServiceTest extends TestCase
{
    public function test_service_returns_no_api_key_when_unconfigured(): void
    {
        Config::set('services.gemini.api_key', null);
        Config::set('services.gemini.fallback_api_key', null);
        Config::set('services.groq.api_key', null);

        $service = new AiAddressParserService;
        $result = $service->parse('မအိမ့်မှူးခင် 09772775937 ရန်ကုန်');

        $this->assertFalse($result['success']);
        $this->assertSame('no_api_key', $result['reason']);
    }

    public function test_service_returns_empty_input_when_both_text_and_image_are_empty(): void
    {
        Config::set('services.gemini.api_key', 'test-key');

        $service = new AiAddressParserService;
        $result = $service->parse('   ', null);

        $this->assertFalse($result['success']);
        $this->assertSame('empty_input', $result['reason']);
    }

    public function test_service_parses_multimodal_image_with_gemini(): void
    {
        Config::set('services.gemini.api_key', 'test-key');

        Http::fake([
            'https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent*' => Http::response([
                'candidates' => [
                    [
                        'content' => [
                            'parts' => [
                                ['text' => json_encode([
                                    'customer_name' => 'မအိမ့်မှူးခင်',
                                    'customer_phone' => '09772775937',
                                    'address' => 'ရန်ကုန်၊ သာကေတ',
                                    'delivery_notes' => "ရုံးချိန်အတွင်းပို့ပါ\n4000 remains",
                                ])],
                            ],
                        ],
                    ],
                ],
            ], 200),
        ]);

        $service = new AiAddressParserService;
        $fakeBase64 = base64_encode('fake-image-bytes');
        $result = $service->parse('', $fakeBase64, 'image/png');

        $this->assertTrue($result['success']);
        $this->assertSame('မအိမ့်မှူးခင်', $result['data']['customer_name']);
        $this->assertSame('09772775937', $result['data']['customer_phone']);
        $this->assertSame('ရန်ကုန်၊ သာကေတ (ရုံးချိန်အတွင်းပို့ပါ)', $result['data']['delivery_address']);
        $this->assertSame('4000 remains', $result['data']['delivery_notes']);

        Http::assertSent(function ($request) {
            $parts = $request->data()['contents'][0]['parts'];

            return isset($parts[0]['inlineData'])
                && $parts[0]['inlineData']['mimeType'] === 'image/png';
        });
    }

    public function test_service_falls_back_to_gemini_35_flash_lite_on_primary_timeout(): void
    {
        Config::set('services.gemini.api_key', 'test-key');

        Http::fake([
            'https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent*' => function () {
                throw new ConnectionException('cURL error 28: Operation timed out after 12000 milliseconds');
            },
            'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent*' => Http::response([
                'candidates' => [
                    [
                        'content' => [
                            'parts' => [
                                ['text' => json_encode([
                                    'customer_name' => 'ကိုမောင်မောင်',
                                    'customer_phone' => '09123456789',
                                    'address' => 'မန္တလေး',
                                    'delivery_notes' => '',
                                ])],
                            ],
                        ],
                    ],
                ],
            ], 200),
        ]);

        $service = new AiAddressParserService;
        $result = $service->parse('ကိုမောင်မောင် 09123456789 မန္တလေး');

        $this->assertTrue($result['success']);
        $this->assertSame('ကိုမောင်မောင်', $result['data']['customer_name']);
        $this->assertSame('09123456789', $result['data']['customer_phone']);
        $this->assertSame('မန္တလေး', $result['data']['delivery_address']);
    }

    public function test_service_falls_back_to_groq_when_all_gemini_fail_on_text_input(): void
    {
        Config::set('services.gemini.api_key', 'test-gemini-key');
        Config::set('services.groq.api_key', 'test-groq-key');
        Config::set('services.groq.model', 'qwen/qwen3.8-27b');

        Http::fake([
            'https://generativelanguage.googleapis.com/*' => function () {
                throw new ConnectionException('cURL error 28: Operation timed out');
            },
            'https://api.groq.com/*' => Http::response([
                'choices' => [
                    [
                        'message' => [
                            'content' => json_encode([
                                'customer_name' => 'ဒေါ်အေးအေး',
                                'customer_phone' => '09987654321',
                                'address' => 'နေပြည်တော်',
                                'delivery_notes' => 'ဂိတ်ချိန်းပါ',
                            ]),
                        ],
                    ],
                ],
            ], 200),
        ]);

        $service = new AiAddressParserService;
        $result = $service->parse('ဒေါ်အေးအေး 09987654321 နေပြည်တော်');

        $this->assertTrue($result['success']);
        $this->assertSame('groq:qwen/qwen3.8-27b', $result['source']);
        $this->assertSame('ဒေါ်အေးအေး', $result['data']['customer_name']);
        $this->assertSame('09987654321', $result['data']['customer_phone']);
        $this->assertSame('နေပြည်တော် (ဂိတ်ချိန်းပါ)', $result['data']['delivery_address']);
        $this->assertSame('', $result['data']['delivery_notes']);

        Http::assertSent(function ($request) {
            if (! str_contains($request->url(), 'api.groq.com')) {
                return false;
            }
            $sysPrompt = (string) ($request->data()['messages'][0]['content'] ?? '');

            return strlen($sysPrompt) < 3000;
        });
    }

    public function test_service_does_not_call_groq_for_images_when_gemini_fails(): void
    {
        Config::set('services.gemini.api_key', 'test-gemini-key');
        Config::set('services.groq.api_key', 'test-groq-key');

        Http::fake([
            'https://generativelanguage.googleapis.com/*' => Http::response(['error' => 'overloaded'], 503),
            'https://api.groq.com/*' => Http::response(['should' => 'not be called'], 200),
        ]);

        $service = new AiAddressParserService;
        $result = $service->parse('', base64_encode('img-bytes'), 'image/jpeg');

        $this->assertFalse($result['success']);
        $this->assertSame('ai_service_unavailable', $result['reason']);
        Http::assertNotSent(fn ($request) => str_contains($request->url(), 'api.groq.com'));
    }

    public function test_uses_gemini_fallback_api_key_for_images_when_primary_key_fails(): void
    {
        Config::set('services.gemini.api_key', 'primary-key');
        Config::set('services.gemini.fallback_api_key', 'backup-key');
        Config::set('services.gemini.models', ['gemini-3-flash-preview']);

        Http::fake([
            'https://generativelanguage.googleapis.com/*key=primary-key' => Http::response(['error' => 'quota'], 429),
            'https://generativelanguage.googleapis.com/*key=backup-key' => Http::response([
                'candidates' => [['content' => ['parts' => [['text' => json_encode([
                    'customer_name' => 'ကြယ်စင်မိုးဦး',
                    'customer_phone' => '09266712266',
                    'address' => 'တာမွေ',
                    'delivery_notes' => '',
                ])]]]]],
            ], 200),
        ]);

        $result = (new AiAddressParserService)->parse('', base64_encode('img-bytes'), 'image/jpeg');

        $this->assertTrue($result['success']);
        $this->assertSame('ကြယ်စင်မိုးဦး', $result['data']['customer_name']);
    }

    public function test_service_appends_secondary_phones_and_rider_instructions_to_address_in_parentheses(): void
    {
        Config::set('services.gemini.api_key', 'test-gemini-key');

        Http::fake([
            'https://generativelanguage.googleapis.com/*' => Http::response([
                'candidates' => [
                    [
                        'content' => [
                            'parts' => [
                                ['text' => json_encode([
                                    'customer_name' => 'ကြယ်စင်မိုးဦး',
                                    'customer_phone' => '09266712266, 09776573573',
                                    'address' => 'အမှတ် ၈၊ ဦးလွန်းလမ်း၊ အရိုးကုန်း ရပ်ကွက်၊ တာမွေ',
                                    'delivery_notes' => "မပို့ခင်ဖုန်းဆက်ပါ\nadd after 2 weeks\n4000 remains\nမင်မင် deli လေးအပ်ပေးလိုက်ပါမယ်နော်",
                                    'paid_amount' => 12000,
                                ])],
                            ],
                        ],
                    ],
                ],
            ], 200),
        ]);

        $service = new AiAddressParserService;
        $result = $service->parse('ကြယ်စင်မိုးဦး 09266712266');

        $this->assertTrue($result['success']);
        $this->assertSame('ကြယ်စင်မိုးဦး', $result['data']['customer_name']);
        $this->assertSame('09266712266', $result['data']['customer_phone']);
        $this->assertSame('အမှတ် ၈၊ ဦးလွန်းလမ်း၊ အရိုးကုန်း ရပ်ကွက်၊ တာမွေ (09776573573) (မပို့ခင်ဖုန်းဆက်ပါ)', $result['data']['delivery_address']);
        $this->assertSame('add after 2 weeks, 4000 remains', $result['data']['delivery_notes']);
        $this->assertSame(12000.0, $result['data']['paid_amount']);
    }

    public function test_format_address_and_notes_normalizes_delimiters_and_spacing(): void
    {
        $service = new AiAddressParserService;

        // Burmese address uses Myanmar comma (၊ )
        $formattedBurmese = $service->formatAddressAndNotes(
            '09402419805, 09776573573',
            'ရန်ကုန်, မြောက်ဥက္ကလာပ, ဘုမ္မာ ၁၃ လမ်း,',
            "မပို့ခင်ဖုန်းဆက်ပါ\nကျန်ငွေ ၄၀၀၀"
        );

        $this->assertSame('09402419805', $formattedBurmese['customer_phone']);
        $this->assertSame('ရန်ကုန်၊ မြောက်ဥက္ကလာပ၊ ဘုမ္မာ ၁၃ လမ်း (09776573573) (မပို့ခင်ဖုန်းဆက်ပါ)', $formattedBurmese['address']);
        $this->assertSame('ကျန်ငွေ ၄၀၀၀', $formattedBurmese['delivery_notes']);

        // Fixes OCR typo (ခညလမ်း -> ခ ၃ လမ်း) and enforces Myanmar comma (၊ )
        $formattedTypo = $service->formatAddressAndNotes(
            '09123456789',
            'ရန်ကုန်, အင်းစိန်, ခညလမ်း, အမှတ် ၄၆',
            ''
        );
        $this->assertSame('ရန်ကုန်၊ အင်းစိန်၊ ခ ၃ လမ်း၊ အမှတ် ၄၆', $formattedTypo['address']);

        // English address uses English comma (, )
        $formattedEnglish = $service->formatAddressAndNotes(
            '09123456789',
            'No. 46, Kha 3rd Street, Insein, Yangon',
            'call before deliver'
        );
        $this->assertSame('No. 46, Kha 3rd Street, Insein, Yangon (call before deliver)', $formattedEnglish['address']);
    }

    public function test_resolve_mandalay_township_for_grid_addresses(): void
    {
        $service = new AiAddressParserService;

        // User examples: 55x24 and 42x25 -> Aungmyethazan
        $this->assertSame('မန္တလေး၊ အောင်မြေသာစံ၊ 55x24', $service->resolveMandalayTownship('မန္တလေး 55x24'));
        $this->assertSame('မန္တလေး၊ အောင်မြေသာစံ၊ 42x25 လမ်း', $service->resolveMandalayTownship('မန္တလေး၊ 42x25 လမ်း'));
        $this->assertSame('မန္တလေး၊ အောင်မြေသာစံ၊ ၅၅ x ၂၄ လမ်း', $service->resolveMandalayTownship('မန္တလေး ၅၅ x ၂၄ လမ်း'));

        // Chanayethazan (27..35)
        $this->assertSame('မန္တလေး၊ ချမ်းအေးသာစံ၊ 78 x 30 လမ်း', $service->resolveMandalayTownship('78 x 30 လမ်း၊ မန္တလေး'));
        $this->assertSame('မန္တလေး၊ ချမ်းအေးသာစံ၊ ၃၀ x ၇၃ လမ်း', $service->resolveMandalayTownship('မန္တလေး ၃၀ x ၇၃ လမ်း'));

        // Mahaaungmye (36..42)
        $this->assertSame('မန္တလေး၊ မဟာအောင်မြေ၊ 84 x 38 ကြား', $service->resolveMandalayTownship('မန္တလေး 84 x 38 ကြား'));

        // Chanmyathazi (43..73)
        $this->assertSame('မန္တလေး၊ ချမ်းမြသာစည်၊ 58 x 73 လမ်း', $service->resolveMandalayTownship('မန္တလေး 58 x 73 လမ်း'));

        // Pyigyidagun (74+)
        $this->assertSame('မန္တလေး၊ ပြည်ကြီးတံခွန်၊ 110 x 62 လမ်း', $service->resolveMandalayTownship('မန္တလေး 110 x 62 လမ်း'));

        // Already has township -> left unchanged
        $this->assertSame('မန္တလေး၊ အောင်မြေသာစံ၊ ၅၅ x ၂၄ လမ်း', $service->resolveMandalayTownship('မန္တလေး၊ အောင်မြေသာစံ၊ ၅၅ x ၂၄ လမ်း'));

        // Non-Mandalay address -> left unchanged
        $this->assertSame('ရန်ကုန်၊ မြောက်ဥက္ကလာပ၊ ဘုမ္မာ ၁၃ လမ်း', $service->resolveMandalayTownship('ရန်ကုန်၊ မြောက်ဥက္ကလာပ၊ ဘုမ္မာ ၁၃ လမ်း'));
    }

    public function test_normalizes_misplaced_kinzi_bago_hinthar_kone_and_split_kwar_nyo_street(): void
    {
        $service = new AiAddressParserService;

        // 1. Misplaced kinzi & Bago Hinthar Kone canonicalization
        $this->assertSame(
            'ပဲခူးမြို့၊ ဟင်္သာကုန်း၊ ၁၉ ရပ်ကွက်၊ မွန်စံပြ ၁၀ လမ်း',
            $service->formatAddressAndNotes('09123456789', 'ပဲခူးမြို့၊ င်္ဟသာကုန်း၊ ၁၉ ရပ်ကွက်၊ မွန်စံပြ ၁၀ လမ်း', '')['address']
        );
        $this->assertSame(
            'ပဲခူးမြို့၊ ဟင်္သာကုန်း၊ ၁၉ ရပ်ကွက်၊ မွန်စံပြ ၁၀ လမ်း',
            $service->formatAddressAndNotes('09123456789', 'ပဲခူးမြို့၊ ဟံသာကုန်း၊ ၁၉ ရပ်ကွက်၊ မွန်စံပြ ၁၀ လမ်း', '')['address']
        );

        // Preserve valid kinzi words (including vowel-preceded kinzi) untouched
        $this->assertSame('သိင်္ဃသူ', $service->normalizeBurmeseOrthography('သိင်္ဃသူ'));
        $this->assertSame('သိင်္ဂီ', $service->normalizeBurmeseOrthography('သိင်္ဂီ'));
        $this->assertSame('ဟင်္သာကုန်း', $service->normalizeBurmeseOrthography('ဟင်္သာကုန်း'));

        // 2. North Okkalapa Kwar Nyo street healing & protection
        $this->assertSame(
            'ရန်ကုန်၊ မြောက်ဥက္ကလာပ၊ ခွါညို (၁) လမ်း (စနေ တနင်္ဂနွေမှပို့ပါ)',
            $service->formatAddressAndNotes(
                '09123456789',
                'ရန်ကုန်၊ မြောက်ဥက္ကလာပ၊ ခ ရပ်ကွက်၊ ညို (၁) လမ်း (စနေ တနင်္ဂနွေမှပို့ပါ)',
                ''
            )['address']
        );
        $this->assertSame(
            'ရန်ကုန်၊ မြောက်ဥက္ကလာပ၊ ခွါညို (၁) လမ်း (စနေ တနင်္ဂနွေမှပို့ပါ)',
            $service->formatAddressAndNotes(
                '09123456789',
                'ရန်ကုန်၊ မြောက်ဥက္ကလာပ၊ ခွါညို(၁)လမ်း (စနေ တနင်္ဂနွေမှပို့ပါ)',
                ''
            )['address']
        );
        $this->assertSame(
            'ရန်ကုန်၊ မြောက်ဥက္ကလာပ၊ ခွါညို (၁) လမ်း (စနေ တနင်္ဂနွေမှပို့ပါ)',
            $service->formatAddressAndNotes(
                '09123456789',
                'ရန်ကုန်၊ မြောက်ဥက္ကလာပ၊ ခွါညို(၁)လမ်း',
                'စနေ တနင်္ဂနွေမှပို့ပါ'
            )['address']
        );
    }

    public function test_parse_normalizes_input_orthography_before_sending_to_ai(): void
    {
        Config::set('services.gemini.api_key', 'test-gemini-key');

        Http::fake([
            'https://generativelanguage.googleapis.com/*' => Http::response([
                'candidates' => [
                    [
                        'content' => [
                            'parts' => [
                                ['text' => json_encode([
                                    'customer_name' => 'မသူ',
                                    'customer_phone' => '09123456789',
                                    'address' => 'ပဲခူးမြို့၊ ဟင်္သာကုန်း၊ ၁၉ ရပ်ကွက်၊ မွန်စံပြ ၁၀ လမ်း',
                                    'delivery_notes' => '',
                                ])],
                            ],
                        ],
                    ],
                ],
            ], 200),
        ]);

        $service = new AiAddressParserService;
        $result = $service->parse('မသူ 09123456789 ပဲခူးမြို့ င်္ဟသာကုန်း ၁၉ ရပ်ကွက် မွန်စံပြ ၁၀ လမ်း');

        $this->assertTrue($result['success']);
        $this->assertSame('ပဲခူးမြို့၊ ဟင်္သာကုန်း၊ ၁၉ ရပ်ကွက်၊ မွန်စံပြ ၁၀ လမ်း', $result['data']['delivery_address']);

        Http::assertSent(function ($request) {
            $data = $request->data();
            $promptText = $data['contents'][0]['parts'][0]['text'] ?? '';
            $systemText = $data['systemInstruction']['parts'][0]['text'] ?? '';

            return str_contains($promptText, 'ဟင်္သာကုန်း')
                && ! str_contains($promptText, 'င်္ဟသာကုန်း')
                && str_contains($systemText, 'ခွါညို');
        });
    }

    public function test_try_decode_json_strips_thinking_blocks_fences_and_unwraps_single_item_lists(): void
    {
        $service = new AiAddressParserService;

        $nemotronOutput = "<think>Thinking with {braces} inside reasoning</think>\n```json\n{\"customer_name\":\"မသီတာ\",\"customer_phone\":\"09111222333\",\"address\":\"55x24\"}\n```";
        $decoded = $service->tryDecodeJsonResponse($nemotronOutput);

        $this->assertIsArray($decoded);
        $this->assertSame('မသီတာ', $decoded['customer_name']);
        $this->assertSame('55x24', $decoded['address']);

        $arrayWrapped = json_encode([[
            'customer_name' => 'ကိုဖြိုး',
            'customer_phone' => '09444555666',
            'address' => 'ရန်ကုန်',
        ]]);
        $unwrapped = $service->tryDecodeJsonResponse((string) $arrayWrapped);

        $this->assertIsArray($unwrapped);
        $this->assertSame('ကိုဖြိုး', $unwrapped['customer_name']);
    }

    public function test_retries_next_model_when_earlier_model_returns_invalid_json_or_groq_400(): void
    {
        Config::set('services.gemini.api_key', 'test-gemini-key');
        Config::set('services.gemini.models', ['gemini-3-flash-preview', 'gemini-3.5-flash-lite']);
        Config::set('services.groq.api_key', 'test-groq-key');
        Config::set('services.groq.model', 'qwen/qwen3.8-27b');

        $groqAttempts = 0;

        Http::fake([
            'https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent*' => Http::response([
                'candidates' => [['content' => ['parts' => [['text' => 'Sorry, invalid non-json text']]]]],
            ], 200),
            'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent*' => Http::response([
                'error' => ['message' => 'Overloaded'],
            ], 503),
            'https://api.groq.com/openai/v1/chat/completions' => function ($request) use (&$groqAttempts) {
                $groqAttempts++;
                $payload = $request->data();

                if ($groqAttempts === 1 && isset($payload['response_format'])) {
                    return Http::response(['error' => ['message' => 'response_format unsupported']], 400);
                }

                return Http::response([
                    'choices' => [[
                        'message' => [
                            'content' => '<think>Parsing {ignored}</think>{"customer_name":"မမေ","customer_phone":"09777888999","address":"No. 4, 55x24","delivery_notes":""}',
                        ],
                    ]],
                ], 200);
            },
        ]);

        $service = new AiAddressParserService;
        $result = $service->parse('မမေ 09777888999 No. 4, 55x24');

        $this->assertTrue($result['success']);
        $this->assertSame('groq:qwen/qwen3.8-27b', $result['source']);
        $this->assertSame('မမေ', $result['data']['customer_name']);
        $this->assertSame('မန္တလေး၊ အောင်မြေသာစံ၊ No. 4, 55x24', $result['data']['delivery_address']);
        $this->assertSame(2, $groqAttempts);
    }

    public function test_resolve_mandalay_township_ignores_slash_house_numbers_and_non_mandalay_townships(): void
    {
        $service = new AiAddressParserService;

        $this->assertSame('အမှတ် ၁၂/၂၄', $service->resolveMandalayTownship('အမှတ် ၁၂/၂၄'));
        $this->assertSame('No. 12/35 လှိုင်သာယာ', $service->resolveMandalayTownship('No. 12/35 လှိုင်သာယာ'));
        $this->assertSame('မန္တလေး၊ အောင်မြေသာစံ၊ 55x24', $service->resolveMandalayTownship('55x24'));
    }

    public function test_gemini_requests_include_thinking_level_config(): void
    {
        Config::set('services.gemini.api_key', 'test-gemini-key');
        Config::set('services.gemini.models', ['gemini-3-flash-preview']);

        Http::fake([
            'https://generativelanguage.googleapis.com/*' => Http::response([
                'candidates' => [['content' => ['parts' => [['text' => json_encode([
                    'customer_name' => 'Test',
                    'customer_phone' => '09123456789',
                    'address' => 'ရန်ကုန်',
                    'delivery_notes' => '',
                ])]]]]],
            ], 200),
        ]);

        (new AiAddressParserService)->parse('Test 09123456789 ရန်ကုန်');

        Http::assertSent(function ($request) {
            return ($request->data()['generationConfig']['thinkingConfig']['thinkingLevel'] ?? null) === 'minimal';
        });
    }
}
