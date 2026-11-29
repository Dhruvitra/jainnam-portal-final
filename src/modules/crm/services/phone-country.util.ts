export interface CountryDialInfo {
  dialCode: string; // e.g. "+91"
  digitsPrefix: string; // e.g. "91"
  country: string; // e.g. "India"
  isoCode: string; // e.g. "IN"
  suggestedCurrency: string; // e.g. "INR"
}

export const COUNTRY_DIAL_TABLE: CountryDialInfo[] = [
  { dialCode: '+971', digitsPrefix: '971', country: 'UAE', isoCode: 'AE', suggestedCurrency: 'AED' },
  { dialCode: '+966', digitsPrefix: '966', country: 'Saudi Arabia', isoCode: 'SA', suggestedCurrency: 'SAR' },
  { dialCode: '+974', digitsPrefix: '974', country: 'Qatar', isoCode: 'QA', suggestedCurrency: 'QAR' },
  { dialCode: '+968', digitsPrefix: '968', country: 'Oman', isoCode: 'OM', suggestedCurrency: 'OMR' },
  { dialCode: '+965', digitsPrefix: '965', country: 'Kuwait', isoCode: 'KW', suggestedCurrency: 'KWD' },
  { dialCode: '+880', digitsPrefix: '880', country: 'Bangladesh', isoCode: 'BD', suggestedCurrency: 'BDT' },
  { dialCode: '+977', digitsPrefix: '977', country: 'Nepal', isoCode: 'NP', suggestedCurrency: 'NPR' },
  { dialCode: '+91', digitsPrefix: '91', country: 'India', isoCode: 'IN', suggestedCurrency: 'INR' },
  { dialCode: '+94', digitsPrefix: '94', country: 'Sri Lanka', isoCode: 'LK', suggestedCurrency: 'LKR' },
  { dialCode: '+65', digitsPrefix: '65', country: 'Singapore', isoCode: 'SG', suggestedCurrency: 'SGD' },
  { dialCode: '+66', digitsPrefix: '66', country: 'Thailand', isoCode: 'TH', suggestedCurrency: 'THB' },
  { dialCode: '+61', digitsPrefix: '61', country: 'Australia', isoCode: 'AU', suggestedCurrency: 'AUD' },
  { dialCode: '+60', digitsPrefix: '60', country: 'Malaysia', isoCode: 'MY', suggestedCurrency: 'MYR' },
  { dialCode: '+62', digitsPrefix: '62', country: 'Indonesia', isoCode: 'ID', suggestedCurrency: 'IDR' },
  { dialCode: '+49', digitsPrefix: '49', country: 'Germany', isoCode: 'DE', suggestedCurrency: 'EUR' },
  { dialCode: '+44', digitsPrefix: '44', country: 'UK', isoCode: 'GB', suggestedCurrency: 'GBP' },
  { dialCode: '+33', digitsPrefix: '33', country: 'France', isoCode: 'FR', suggestedCurrency: 'EUR' },
  { dialCode: '+39', digitsPrefix: '39', country: 'Italy', isoCode: 'IT', suggestedCurrency: 'EUR' },
  { dialCode: '+34', digitsPrefix: '34', country: 'Spain', isoCode: 'ES', suggestedCurrency: 'EUR' },
  { dialCode: '+31', digitsPrefix: '31', country: 'Netherlands', isoCode: 'NL', suggestedCurrency: 'EUR' },
  { dialCode: '+41', digitsPrefix: '41', country: 'Switzerland', isoCode: 'CH', suggestedCurrency: 'CHF' },
  { dialCode: '+81', digitsPrefix: '81', country: 'Japan', isoCode: 'JP', suggestedCurrency: 'JPY' },
  { dialCode: '+82', digitsPrefix: '82', country: 'South Korea', isoCode: 'KR', suggestedCurrency: 'KRW' },
  { dialCode: '+86', digitsPrefix: '86', country: 'China', isoCode: 'CN', suggestedCurrency: 'CNY' },
  { dialCode: '+1', digitsPrefix: '1', country: 'USA / Canada', isoCode: 'US', suggestedCurrency: 'USD' },
];

// Longest prefix match first
const SORTED_DIAL_TABLE = [...COUNTRY_DIAL_TABLE].sort((a, b) => b.digitsPrefix.length - a.digitsPrefix.length);

export interface NormalizedPhoneInfo {
  cleanDigits: string;
  phoneE164: string | null;
  phoneCountryCode: string | null;
  country: string | null;
  suggestedCurrency: string | null;
  isLid: boolean;
}

/**
 * Normalizes a WhatsApp JID or phone number into E.164 format and detects
 * the dialing country code and initial suggested currency.
 * Never treats @lid privacy IDs as a country code.
 */
export function normalizePhoneAndDetectCountry(rawInput: string, chatId?: string | null): NormalizedPhoneInfo {
  const isLid = Boolean(chatId && /@lid$/i.test(chatId)) || /@lid$/i.test(rawInput || '');
  const stripped = (rawInput || '').replace(/@.*$/, '').trim();
  let digits = stripped.replace(/[^\d]/g, '');

  if (isLid) {
    return {
      cleanDigits: digits || stripped,
      phoneE164: null,
      phoneCountryCode: null,
      country: null,
      suggestedCurrency: null,
      isLid: true,
    };
  }

  const hasExplicitCountryPrefix =
    (rawInput || '').trim().startsWith('+') ||
    /@(s\.whatsapp\.net|c\.us)$/i.test(rawInput || '') ||
    /@(s\.whatsapp\.net|c\.us)$/i.test(chatId || '');

  // Handle leading 00 international prefix (e.g. 00971...)
  if (digits.startsWith('00') && digits.length > 10) {
    digits = digits.slice(2);
  }

  // Backward-compatible 10-digit Indian mobile number (6-9xxxxxxxxx) when no explicit + or JID prefix
  if (!hasExplicitCountryPrefix && digits.length === 10 && /^[6-9]/.test(digits)) {
    digits = `91${digits}`;
  } else if (!hasExplicitCountryPrefix && digits.length === 11 && digits.startsWith('0') && /^0[6-9]/.test(digits)) {
    digits = `91${digits.slice(1)}`;
  }

  if (!digits) {
    return {
      cleanDigits: stripped,
      phoneE164: null,
      phoneCountryCode: null,
      country: null,
      suggestedCurrency: null,
      isLid: false,
    };
  }

  for (const entry of SORTED_DIAL_TABLE) {
    if (digits.startsWith(entry.digitsPrefix) && digits.length >= entry.digitsPrefix.length + 6) {
      return {
        cleanDigits: digits,
        phoneE164: `+${digits}`,
        phoneCountryCode: entry.dialCode,
        country: entry.country,
        suggestedCurrency: entry.suggestedCurrency,
        isLid: false,
      };
    }
  }

  return {
    cleanDigits: digits,
    phoneE164: `+${digits}`,
    phoneCountryCode: null,
    country: null,
    suggestedCurrency: null,
    isLid: false,
  };
}
