/**
 * Myanmar Address & Customer Info Parser
 * Intelligent client-side rule-based extractor for Myanmar e-commerce chat text.
 */

export interface ParsedCustomerInfo {
    customer_name: string;
    customer_phone: string;
    address: string;
    delivery_notes?: string;
    paid_amount?: number;
    confidence: 'high' | 'medium' | 'low';
}

// Convert Burmese numbers to English numbers
export function normalizeMyanmarDigits(input: string): string {
    const burmeseDigits = ['၀', '၁', '၂', '၃', '၄', '၅', '၆', '၇', '၈', '၉'];
    let result = input;
    for (let i = 0; i < 10; i++) {
        result = result.replaceAll(burmeseDigits[i], i.toString());
    }
    return result;
}

// List of Myanmar Townships (Yangon, Mandalay, Naypyitaw, and Major Regional Cities)
const MYANMAR_TOWNSHIPS = [
    // Yangon
    'မင်္ဂလာတောင်ညွန့်', 'မင်္ဂလာတောင်ညွှန့်', 'သာကေတ', 'အရှေ့ဒဂုံ', 'တောင်ဒဂုံ', 'မြောက်ဒဂုံ', 'ဒဂုံဆိပ်ကမ်း',
    'လှိုင်သာယာ', 'ရွှေပြည်သာ', 'အင်းစိန်', 'မရမ်းကုန်း', 'လှိုင်', 'ကမာရွတ်', 'ဗဟန်း', 'စမ်းချောင်း',
    'ကျောက်တံတား', 'ပန်းဘဲတန်း', 'လသာ', 'လမ်းမတော်', 'ဒဂုံ', 'အလုံ', 'ကြည့်မြင်တိုင်', 'တာမွေ',
    'ဗိုလ်တထောင်', 'ပုဇွန်တောင်', 'ဒေါပုံ', 'သင်္ဃန်းကျွန်း', 'ရန်ကင်း', 'တောင်ဥက္ကလာပ', 'မြောက်ဥက္ကလာပ',
    'တောင်ဥက္ကလာ', 'မြောက်ဥက္ကလာ', 'သန်လျင်', 'ကျောက်တန်း', 'သုံးခွ', 'ခရမ်း', 'တွံတေး', 'ကော့မှူး',
    'ကွမ်းခြံကုန်း', 'ဆိပ်ကြီးခနောင်တို', 'ဒလ', 'ကန်တော်လေး',
    // Mandalay & Upper Myanmar
    'ချမ်းအေးသာစံ', 'ချမ်းမြသာစည်', 'မဟာအောင်မြေ', 'အောင်မြေသာစံ', 'ပြည်ကြီးတံခွန်', 'အမရပူရ',
    'ပုသိမ်ကြီး', 'ပြင်ဦးလွင်', 'ပြင်ဉီးလွင်', 'မတ္တရာ', 'စဉ့်ကူး', 'ကျောက်ဆည်', 'မြင်းခြံ', 'မိတ္ထီလာ',
    // Naypyitaw
    'နေပြည်တော်', 'ပုဗ္ဗသီရိ', 'ဥတ္တရသီရိ', 'ဇေယျာသီရိ', 'ဇမ္ဗူသီရိ', 'ဒက္ခိဏသီရိ', 'တပ်ကုန်း', 'ပျဉ်းမနား', 'လယ်ဝေး',
    // Major Regional Hubs
    'တောင်ကြီး', 'မော်လမြိုင်', 'ပဲခူး', 'ပုသိမ်', 'မုံရွာ', 'စစ်တွေ', 'မြစ်ကြီးနား', 'လားရှိုး',
    'တောင်ငူ', 'ပြည်', 'မကွေး', 'ဘားအံ', 'ကော့သောင်း', 'ထားဝယ်', 'မြိတ်', 'ရွှေဘို', 'ဗန်းမော်', 'ကျိုင်းတုံ', 'တာချီလိတ်',
    'အောင်ပန်း', 'ကလော', 'မူဆယ်', 'မုဒုံ', 'သထုံ', 'ကျိုက်ထို', 'မြဝတီ', 'ညောင်လေးပင်', 'ဖြူး', 'ရေတာရှည်',
    'ဟင်္သာတ', 'မြောင်းမြ', 'မအူပင်', 'ဖျာပုံ', 'ဓနုဖြူ', 'ပခုက္ကူ', 'ချောက်', 'ရေနံချောင်း', 'မင်းဘူး',
    'စစ်ကိုင်း', 'ကလေး', 'ကသာ', 'မိုးညှင်း', 'ကျောက်ဖြူ', 'သံတွဲ', 'ငပလီ'
];

// Address structural keywords and landmark indicators
const ADDRESS_KEYWORDS = [
    'လမ်း', 'လမ်းသွယ်', 'လမ်းမ', 'လမ်းမကြီး', 'ရပ်ကွက်', 'ကျေးရွာ', 'ရွာ', 'အမှတ်', 'အိမ်အမှတ်',
    'တိုက်', 'အခန်း', 'လွှာ', 'ထပ်', 'ကွန်ဒို', 'တိုက်ခန်း', 'ဆောင်', 'အဆောင်', 'စက်မှုဇုန်', 'ဇုန်', 'ဈေး', 'ဘုရား',
    'ဂိတ်', 'ကားဂိတ်', 'အဝေးပြေးဂိတ်', 'မှတ်တိုင်', 'အနီး', 'ဘေး', 'ရှေ့', 'မျက်နှာချင်းဆိုင်', 'ထောင့်', 'လမ်းဆုံ', 'မြို့နယ်', 'မြို့',
    'အထက', 'အလက', 'အမက', 'ကျောင်း', 'ဆေးရုံ', 'ရုံး',
    'ဘုမ္မာ', 'နန္ဒာ', 'သုဓမ္မာ', 'မေဓာဝီ', 'ခေမာသီ', 'ဝေဘာဂီ', 'သံသုမာ', 'ဗညားဒလ', 'ကျိုက္ကဆံ', 'ဦးလွန်း', 'အရိုးကုန်း',
    'ဟင်္သာကုန်း', 'မွန်စံပြ', 'ခွာညို', 'ခွါညို',
    'center', 'centre', 'school', 'language', 'hotel', 'plaza', 'tower', 'condo', 'mall', 'mart', 'hospital'
];

// Politeness and filler endings to strip
const POLITE_PARTICLES_REGEX = /(?:\s+)?(?:ပါရှင့်|ပါရှင်|ပါခင်ဗျာ|ပါခင်ဗျ|ပါဗျာ|ပါဗျ|ပါနော်|ပါ့မယ်|ပါ့ရှင့်|ပါ့ခင်ဗျာ|ပါ့|ပါ|ရှင့်|ရှင်|ခင်ဗျာ|ခင်ဗျ|ဗျာ|ဗျ|နော်|လေးပါ|လေးပါရှင့်|လေးပါခင်ဗျာ|မို့လို့ပါ|မို့လို့ပါရှင့်)$/u;

// Conversational sentence starters to strip
const GREETING_STARTER_REGEX = /^(?:ဟုတ်ကဲ့ပါရှင့်|ဟုတ်ကဲ့ပါခင်ဗျာ|ဟုတ်ကဲ့ပါ|ဟုတ်ကဲ့|ဟုတ်|မင်္ဂလာပါရှင့်|မင်္ဂလာပါခင်ဗျာ|မင်္ဂလာပါ|အော်|အမေ|အမရေ|အမ|အစ်မ|ညီမလေး|ညီမ|အကို|အစ်ကို)\s*[၊,\s]*/u;

// Name label prefixes
const NAME_LABEL_REGEX = /^(?:name|customer\s*name|cust\s*name|receiver\s*name|receiver|acc\s*name|account\s*name|နာမည်|အမည်|နာမည်ကတော့|နာမည်က|နာမည်လေးက)[\s\-\:\=]+/i;

// Phone label prefixes
const PHONE_LABEL_REGEX = /^(?:phone(?:\s*number)?|ph(?:\s*no)?|mobile|contact|ဖုန်း(?:\s*နံပါတ်)?|ဖုန်းက|ဖုန်းလေးက|ဆက်သွယ်ရန်ဖုန်း|ဆက်သွယ်ရန်)[\s\-\:\=]+/i;

// Address label prefixes
const ADDRESS_LABEL_REGEX = /^(?:address|addr|delivery\s*address|location|လိပ်စာ|လိပ်စာကတော့|လိပ်စာက|လိပ်စာလေးက|ပို့ပေးရမည့်လိပ်စာ|ပို့ရမည့်လိပ်စာ|ပို့ရန်လိပ်စာ|နေရာ)[\s\-\:\=]+/i;

// Courier delivery instructions that must be placed in address with parentheses for waybill printing
const RIDER_INDICATORS = [
    'မပို့ခင်ဖုန်းဆက်', 'မပို့မီဖုန်းဆက်', 'မရောက်ခင်ဖုန်းဆက်', 'ဖုန်းကြိုဆက်', 'ကြိုဆက်',
    'ရုံးချိန်', 'ကျောင်းချိန်', 'ရုံးဖွင့်ရက်', 'ကျောင်းဖွင့်ရက်',
    'စနေ', 'တနင်္ဂနွေ', 'တနင်္လာ', 'အင်္ဂါ', 'ဗုဒ္ဓဟူး', 'ကြာသပတေး', 'သောကြာ',
    'မနက်ပိုင်း', 'ညနေပိုင်း', 'အမြန်ပို့', 'ကားဂိတ်', 'အဝေးပြေးဂိတ်', 'ဂိတ်ချိန်း',
    'call before'
];

// Conversational seller messages or greetings to ignore
const CONVERSATIONAL_IGNORES = [
    'မင်မင်', 'admin', 'အပ်ပေးလိုက်ပါမယ်', 'အပ်ပေးပါမယ်', 'ပို့ပေးလိုက်ပါမယ်',
    'ဟုတ်ပါတယ်ဗျ', 'ဟုတ်ပါတယ်', 'ကျေးဇူးတင်ပါတယ်', 'ကျေးဇူးပါ', 'ဟုတ်ကဲ့'
];

// Delivery remarks indicators (internal shop notes or general remarks)
const REMARK_INDICATORS = [
    'ပို့ပေးပါ', 'ပို့ပါ', 'ဖွင့်ရက်', 'ပိတ်ရက်', 'ရုံးဖွင့်ရက်', 'ကျောင်းဖွင့်ရက်', 'ရုံးချိန်', 'ကျောင်းချိန်',
    'မနက်ပိုင်း', 'ညနေပိုင်း', 'ဖုန်းကြိုဆက်', 'ကြိုဆက်', 'အမြန်ပို့', 'အမြန်', 'မပို့ခင်ဖုန်းဆက်', 'မနက်ဖြန်ပို့',
    'ကားခ', 'တန်ဆာခ', 'ငွေရှင်းပြီး', 'ငွေလွှဲပြီး', 'kpay', 'cod', 'ရှင်းပြီး', 'remains', 'ကျန်ငွေ', 'add after'
];

/**
 * Clean a single text line by stripping greeting starters and polite particles.
 */
export function cleanTextValue(val: string): string {
    let clean = val.trim();
    clean = clean.replace(GREETING_STARTER_REGEX, '');
    clean = clean.replace(POLITE_PARTICLES_REGEX, '');
    return clean.trim();
}

/**
 * Normalize common Burmese orthographic errors (misplaced kinzi, Hinthar Kone confusion, split street names).
 */
export function normalizeBurmeseOrthography(input: string): string {
    if (!input) return '';

    const kinzi = '\u1004\u103A\u1039';
    let result = input.replace(
        /(^|[\s,၊။\.\-\(\)\/\d၀-၉\u1036\u1037\u1038\u103A])\u1004\u103A\u1039([က-အ][\u103B-\u103E]?(?:[\u102D-\u1032])?)(?=[က-အ])/gu,
        `$1$2${kinzi}`
    );

    result = result.replace(/ဟံသာကုန်း/gu, 'ဟင်္သာကုန်း');
    result = result.replace(/ခ\s*ရပ်ကွက်[၊,\s]*ညို\s*(?=(?:\([၀-၉\d]+\)|[၀-၉\d]+|\s)*လမ်း)/gu, 'ခွါညို ');
    result = result.replace(/([က-အ\u102B-\u103F])\s*(\([၀-၉\d]+\))\s*(လမ်း)/gu, '$1 $2 $3');

    return result;
}

/**
 * Main parser function to extract customer info from raw chat text.
 */
export function parseMyanmarAddress(rawInput: string): ParsedCustomerInfo {
    if (!rawInput || !rawInput.trim()) {
        return { customer_name: '', customer_phone: '', address: '', confidence: 'low' };
    }

    // 1. Normalize numbers & Burmese orthography
    const normalized = normalizeMyanmarDigits(normalizeBurmeseOrthography(rawInput));

    let extractedPhone = '';
    let extractedName = '';
    const addressLines: string[] = [];
    const internalRemarkLines: string[] = [];
    const riderLines: string[] = [];
    const secondaryPhones: string[] = [];

    // 2. Extract Phone Number(s)
    // Myanmar format: 09XXXXXXXXX, +959XXXXXXXXX, 09-XXXXXXXX, etc.
    const phoneRegex = /(?:\+?95\s*9|0\s*9)[\s\-\.]*(\d[\s\-\.]*){7,9}\b/g;
    const phoneMatches = [...normalized.matchAll(phoneRegex)];

    if (phoneMatches.length > 0) {
        const cleanedPhones: string[] = [];
        for (const match of phoneMatches) {
            const rawPhone = match[0];
            let cleanedPhone = rawPhone.replace(/[\s\-\.\+]/g, '');
            if (cleanedPhone.startsWith('959')) {
                cleanedPhone = '09' + cleanedPhone.slice(3);
            } else if (!cleanedPhone.startsWith('09') && cleanedPhone.startsWith('9')) {
                cleanedPhone = '0' + cleanedPhone;
            }
            if (!cleanedPhones.includes(cleanedPhone)) {
                cleanedPhones.push(cleanedPhone);
            }
        }
        extractedPhone = cleanedPhones[0] || '';
        if (cleanedPhones.length > 1) {
            secondaryPhones.push(...cleanedPhones.slice(1));
        }
    }

    // Extract prepaid amount if present
    let paidAmount: number | undefined = undefined;
    const prepaidKeywords = 'prepaid|paid|advance|deposit|စရန်ငွေ|စရန်|ငွေကြိုလွှဲ|ကြိုလွှဲ|ကြိုရှင်း|ရှင်းပြီး';
    const prepaidRegex1 = new RegExp(`(?:${prepaidKeywords})\\s*[-:=]?\\s*(\\d+(?:[,\\.]\\d+)*)\\s*(ks|kyats?|ကျပ်|k)?(?!\\d)`, 'i');
    const prepaidRegex2 = new RegExp(`(\\d+(?:[,\\.]\\d+)*)\\s*(ks|kyats?|ကျပ်|k)?\\s*[-:=]?\\s*(?:${prepaidKeywords})`, 'i');

    const m1 = normalized.match(prepaidRegex1);
    const m2 = normalized.match(prepaidRegex2);
    const targetMatch = m1 || m2;
    if (targetMatch) {
        let val = parseFloat(targetMatch[1].replace(/,/g, ''));
        const unit = targetMatch[2]?.toLowerCase();
        if (unit === 'k') {
            val *= 1000;
        }
        if (!isNaN(val) && val > 0) {
            paidAmount = val;
        }
    }

    // 3. Process line by line or slash-delimited segments
    const rawLines = normalized
        .split(/\r?\n/)
        .map(l => l.trim())
        .filter(l => l.length > 0);

    const lines: string[] = [];
    for (const l of rawLines) {
        if (l.includes('/')) {
            const parts = l.split('/').map(p => p.trim()).filter(p => p.length > 0);
            lines.push(...parts);
        } else {
            lines.push(l);
        }
    }

    const unassignedLines: string[] = [];

    for (let line of lines) {
        // Strip out phone number from line
        let lineWithoutPhone = line;
        if (phoneRegex.test(lineWithoutPhone)) {
            lineWithoutPhone = lineWithoutPhone.replace(phoneRegex, ' ').trim();
        }

        let cleanedLine = cleanTextValue(lineWithoutPhone);
        if (!cleanedLine) continue;

        // Skip conversational greetings or seller phrases
        if (CONVERSATIONAL_IGNORES.some(kw => cleanedLine.includes(kw))) {
            continue;
        }

        // Check for Explicit Name Label
        if (NAME_LABEL_REGEX.test(cleanedLine)) {
            const nameVal = cleanedLine.replace(NAME_LABEL_REGEX, '');
            extractedName = cleanTextValue(nameVal);
            continue;
        }

        // Check for Explicit Phone Label
        if (PHONE_LABEL_REGEX.test(line)) {
            if (!extractedPhone) {
                const phVal = line.replace(PHONE_LABEL_REGEX, '').replace(/[\s\-\.\+]/g, '');
                if (phVal) extractedPhone = phVal;
            }
            continue;
        }

        // Check for Explicit Address Label
        if (ADDRESS_LABEL_REGEX.test(cleanedLine)) {
            const addrVal = cleanedLine.replace(ADDRESS_LABEL_REGEX, '');
            const cleanedAddr = cleanTextValue(addrVal);
            if (cleanedAddr) addressLines.push(cleanedAddr);
            continue;
        }

        // Check for Rider Instructions (Call before deliver, deliver days) -> put in address
        const isRider = RIDER_INDICATORS.some(kw => cleanedLine.includes(kw));
        if (isRider && !cleanedLine.includes('လမ်း') && !cleanedLine.includes('ရပ်ကွက်')) {
            riderLines.push(cleanTextValue(cleanedLine));
            continue;
        }

        // Check for Internal Remarks (add after 2 weeks, 4000 remains, etc.)
        const isRemark = REMARK_INDICATORS.some(kw => cleanedLine.includes(kw));
        if (isRemark && !cleanedLine.includes('လမ်း') && !cleanedLine.includes('မြို့နယ်')) {
            internalRemarkLines.push(cleanTextValue(cleanedLine));
            continue;
        }

        const lowerCleaned = cleanedLine.toLowerCase();
        const containsTownship = MYANMAR_TOWNSHIPS.some(t => cleanedLine.includes(t));
        const containsAddressKw = ADDRESS_KEYWORDS.some(kw => lowerCleaned.includes(kw));

        if (containsTownship || containsAddressKw) {
            addressLines.push(cleanedLine);
        } else {
            unassignedLines.push(cleanedLine);
        }
    }

    // 4. Handle Unassigned Lines
    if (!extractedName && unassignedLines.length > 0) {
        // Find best candidate for Name:
        // Prefers lines that are short (<= 35 chars) and do not look like building/street landmarks
        const nameIdx = unassignedLines.findIndex(l => l.length <= 35 && !l.includes('လမ်း'));
        if (nameIdx !== -1) {
            extractedName = cleanTextValue(unassignedLines[nameIdx]);
            unassignedLines.splice(nameIdx, 1);
        } else {
            const possibleName = unassignedLines.shift();
            if (possibleName) extractedName = cleanTextValue(possibleName);
        }
    }

    // Any remaining unassigned lines are added to address
    for (const rem of unassignedLines) {
        if (rem.length > 0) {
            addressLines.push(rem);
        }
    }

    // 5. Build final address with secondary phones & rider instructions enclosed in ()
    let finalAddress = addressLines.join(' ').replace(/\s+/g, ' ').trim();
    finalAddress = cleanTextValue(finalAddress);

    for (const sp of secondaryPhones) {
        if (!finalAddress.includes(sp)) {
            finalAddress += ` (${sp})`;
        }
    }

    for (const rl of riderLines) {
        if (!finalAddress.includes(rl)) {
            finalAddress += ` (${rl})`;
        }
    }

    // Wrap unparenthesized rider indicators in address if present (skipping text already inside parentheses)
    for (const kw of RIDER_INDICATORS) {
        const regex = new RegExp(`\\([^\\)]*\\)|\\s*(${kw}[^၊,\\(\\)]*)`, 'gu');
        finalAddress = finalAddress.replace(regex, (match, captured?: string) => {
            return captured ? ` (${captured.trim()})` : match;
        });
    }

    // 6. Fix common OCR typo & Burmese orthography: [Letter]ညလမ်း -> [Letter] ၃ လမ်း
    finalAddress = normalizeBurmeseOrthography(finalAddress);
    finalAddress = finalAddress.replace(/([က-အ])\s*ည\s*လမ်း/gu, '$1 ၃ လမ်း');

    // 7. Auto-resolve Mandalay township for cross-street addresses
    finalAddress = resolveMandalayTownship(finalAddress);

    // 8. Language-based delimiter normalization:
    const isBurmese = /[\u1000-\u109F]/.test(finalAddress);
    if (isBurmese) {
        // For Burmese addresses, convert all delimiters to Myanmar comma (၊ )
        finalAddress = finalAddress.replace(/[,၊]+/gu, '၊');
        finalAddress = finalAddress.replace(/\s*၊\s*/gu, '၊ ');
        finalAddress = finalAddress.replace(/\s*၊\s*(\([^\)]+\))/gu, ' $1');
        finalAddress = finalAddress.replace(/[\s၊,]+$/gu, '');
    } else {
        // For English addresses, enforce English comma (, )
        finalAddress = finalAddress.replace(/[,၊]+/gu, ',');
        finalAddress = finalAddress.replace(/\s*,\s*/gu, ', ');
        finalAddress = finalAddress.replace(/\s*,\s*(\([^\)]+\))/gu, ' $1');
        finalAddress = finalAddress.replace(/[\s,]+$/gu, '');
    }

    finalAddress = finalAddress.replace(/\s+/g, ' ').trim();

    if (extractedName) {
        extractedName = cleanTextValue(extractedName);
    }

    let confidence: 'high' | 'medium' | 'low' = 'high';
    if (!extractedPhone || !extractedName || !finalAddress) {
        confidence = (!extractedPhone && !extractedName && !finalAddress) ? 'low' : 'medium';
    }

    return {
        customer_name: extractedName,
        customer_phone: extractedPhone,
        address: finalAddress,
        delivery_notes: internalRemarkLines.join(', '),
        paid_amount: paidAmount,
        confidence
    };
}

/**
 * Automatically infer and insert Mandalay township for grid-based cross-street addresses (e.g. 55x24, 42x25, 78x30).
 */
export function resolveMandalayTownship(address: string): string {
    const trimmed = address.trim();
    if (!trimmed) return '';

    const townships = ['အောင်မြေသာစံ', 'ချမ်းအေးသာစံ', 'မဟာအောင်မြေ', 'ချမ်းမြသာစည်', 'ပြည်ကြီးတံခွန်'];
    for (const t of townships) {
        if (trimmed.includes(t)) {
            return trimmed;
        }
    }

    const norm = normalizeMyanmarDigits(trimmed);
    const match = norm.match(/(\d{1,3})\s*(?:[xX*×\/]|လမ်း?\s*(?:x|နှင့်|နဲ့)\s*လမ်း?|\s+နှင့်\s+|\s+နဲ့\s+|\s*ကြား\s*|\s*ထောင့်\s*)\s*(\d{1,3})/u);
    if (!match) {
        return trimmed;
    }

    const n1 = parseInt(match[1], 10);
    const n2 = parseInt(match[2], 10);

    let township: string | null = null;
    if (n1 <= 26 || n2 <= 26) {
        township = 'အောင်မြေသာစံ';
    } else if ((n1 >= 27 && n1 <= 35) || (n2 >= 27 && n2 <= 35)) {
        township = 'ချမ်းအေးသာစံ';
    } else if ((n1 >= 36 && n1 <= 42) || (n2 >= 36 && n2 <= 42)) {
        township = 'မဟာအောင်မြေ';
    } else if (n1 >= 90 || n2 >= 90) {
        township = 'ပြည်ကြီးတံခွန်';
    } else if ((n1 >= 43 && n1 <= 73) || (n2 >= 43 && n2 <= 73)) {
        township = 'ချမ်းမြသာစည်';
    } else if (n1 >= 74 || n2 >= 74) {
        township = 'ပြည်ကြီးတံခွန်';
    }

    if (!township) {
        return trimmed;
    }

    const hasMandalay = /(?:မန္တလေး|Mandalay)/iu.test(trimmed);
    if (hasMandalay) {
        let clean = trimmed.replace(/^(?:မန္တလေး|Mandalay)[\s,၊]*/iu, '');
        clean = clean.replace(/[,၊\s]*(?:မန္တလေး|Mandalay)[\s,၊]*/iu, '');
        clean = clean.replace(/^[,၊\s]+/u, '');
        return `မန္တလေး၊ ${township}၊ ${clean}`;
    }

    if (/(?:ရန်ကုန်|Yangon|နေပြည်တော်|Naypyitaw|တောင်ကြီး|Taunggyi|ပဲခူး|Bago)/iu.test(trimmed)) {
        return trimmed;
    }

    return `မန္တလေး၊ ${township}၊ ${trimmed}`;
}
