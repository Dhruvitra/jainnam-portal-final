/**
 * Extracts structured travel requirements, priority-based message intent,
 * language preferences, and date-duration validation from WhatsApp messages
 * (supports English, Gujarati, Gujlish, Hindi, Hinglish, and Arabic).
 */
export type MessageIntent =
  | 'HUMAN_REQUEST'
  | 'COMPLAINT'
  | 'LANGUAGE_PREFERENCE'
  | 'TOTAL_PACKAGE_COUNT'
  | 'ALL_PACKAGES_LIST'
  | 'DESTINATION_PACKAGE_SEARCH'
  | 'SPECIFIC_PACKAGE_DETAILS'
  | 'PACKAGE_PRICE'
  | 'CUSTOM_PACKAGE_REQUEST'
  | 'ITINERARY_REQUEST'
  | 'GREETING'
  | 'GENERAL_TRAVEL_QUERY';

export type PreferredLanguageCode = 'gu' | 'gu_roman' | 'hi' | 'hi_roman' | 'en' | 'ar';

export interface DateDurationConflict {
  startDate: string;
  endDate: string;
  rangeNights: number;
  declaredNights?: number;
  declaredDays?: number;
  message: string;
}

export interface ExtractedTravelRequirements {
  intent?: MessageIntent;
  isAmbiguousTotalPackage?: boolean;
  preferredLanguage?: PreferredLanguageCode;
  destination?: string;
  travelStartDate?: string;
  returnDate?: string;
  dateDurationConflict?: DateDurationConflict;
  adults?: number;
  children?: number;
  childrenAges?: string;
  rooms?: number;
  budget?: number;
  tripDuration?: string;
  hotelPreference?: string;
  transportPreference?: string;
  preferredCurrency?: string;
  isHotIntent?: boolean;
  travelType?: string;
  departureCity?: string;
  dateFlexibility?: 'fixed' | 'flexible';
  asksItinerary?: boolean;
  objectionType?: 'discount' | 'custom_itinerary' | 'flight_included' | 'hotel_details' | 'child_suitability' | 'pay_later';
  handoverReason?: 'human_requested' | 'complaint' | 'payment_ready' | 'special_discount' | 'custom_package';
  packageQueryType?:
    | 'count'
    | 'catalogue'
    | 'category_split'
    | 'destination_all'
    | 'package_detail'
    | 'budget_below'
    | 'top_n'
    | 'next_page';
  requestedLimit?: number;
  maxBudgetInr?: number;
  packageNameQuery?: string;
}

const KNOWN_DESTINATIONS = [
  'kashmir',
  'dubai',
  'bali',
  'maldives',
  'thailand',
  'singapore',
  'malaysia',
  'europe',
  'switzerland',
  'paris',
  'france',
  'italy',
  'uk',
  'usa',
  'gujarat',
  'himachal',
  'uttarakhand',
  'goa',
  'kerala',
  'manali',
  'shimla',
  'ladakh',
  'rajasthan',
  'udaipur',
  'jaipur',
  'vietnam',
  'sri lanka',
  'nepal',
  'bhutan',
  'mauritius',
  'turkey',
  'abu dhabi',
  'andaman',
  'ooty',
  'coorg',
  'darjeeling',
  'gangtok',
  'sikkim',
  'rishikesh',
  'chardham',
  'kedarnath',
  'badrinath',
  'ayodhya',
  'varanasi',
  'london',
  'japan',
  'australia',
  'new zealand',
  'kazakhstan',
  'uzbekistan',
  'south india',
];

const MONTHS =
  'january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec';

const MONTH_INDEX: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

function parseFlexibleDate(raw: string, fallbackYear?: number): Date | null {
  const s = raw.trim();
  // YYYY-MM-DD
  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (iso) {
    const dt = new Date(Date.UTC(parseInt(iso[1], 10), parseInt(iso[2], 10) - 1, parseInt(iso[3], 10)));
    return Number.isNaN(dt.getTime()) ? null : dt;
  }
  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (dmy) {
    let yr = parseInt(dmy[3], 10);
    if (yr < 100) yr += 2000;
    const dt = new Date(Date.UTC(yr, parseInt(dmy[2], 10) - 1, parseInt(dmy[1], 10)));
    return Number.isNaN(dt.getTime()) ? null : dt;
  }
  // "11 November 2026" or "November 11 2026" or "11 November"
  const dayFirst = s.match(new RegExp(`^(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTHS})(?:\\s*,?\\s*(20\\d{2}))?$`, 'i'));
  if (dayFirst) {
    const day = parseInt(dayFirst[1], 10);
    const month = MONTH_INDEX[dayFirst[2].toLowerCase()];
    const year = dayFirst[3] ? parseInt(dayFirst[3], 10) : fallbackYear || new Date().getUTCFullYear();
    if (month !== undefined) {
      return new Date(Date.UTC(year, month, day));
    }
  }
  const monthFirst = s.match(new RegExp(`^(${MONTHS})\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:\\s*,?\\s*(20\\d{2}))?$`, 'i'));
  if (monthFirst) {
    const month = MONTH_INDEX[monthFirst[1].toLowerCase()];
    const day = parseInt(monthFirst[2], 10);
    const year = monthFirst[3] ? parseInt(monthFirst[3], 10) : fallbackYear || new Date().getUTCFullYear();
    if (month !== undefined) {
      return new Date(Date.UTC(year, month, day));
    }
  }
  return null;
}

export function detectLanguagePreference(text: string): PreferredLanguageCode | undefined {
  const lower = text.toLowerCase();
  const explicitRequest =
    /\b(?:gujarati|hindi|english|arabic|gujlish|hinglish)\b|ગુજરાતી|हिन्दी|हिंदी|العربية/.test(lower) &&
    /\b(?:text|script|ma|me|mein|in|vat|vaat|baat|reply|speak|talk|chat|write|lakho|bol|bolo|kare|karo|preferred|language|bhasha|bhasa)\b|ગુજરાતીમાં|हिंदी में|हिन्दी में|મારી\s+સાથે|sathe/.test(
      lower,
    );

  if (explicitRequest) {
    if (/gujarati|ગુજરાતી/.test(lower)) {
      return /\bgujlish\b|roman/i.test(lower) ? 'gu_roman' : 'gu';
    }
    if (/hindi|हिन्दी|हिंदी/.test(lower)) {
      return /\bhinglish\b|roman/i.test(lower) ? 'hi_roman' : 'hi';
    }
    if (/arabic|العربية/.test(lower)) return 'ar';
    if (/english/.test(lower)) return 'en';
  }
  return undefined;
}

export function isPureGreeting(text: string): boolean {
  const cleaned = text
    .trim()
    .toLowerCase()
    .replace(/[!.,?😊🙏👋✨]+/g, '')
    .trim();
  return /^(?:hi+|hey+|hello+|helo+|hlo+|namaste|namaskar|kem\s*cho|kemcho|good\s*(?:morning|afternoon|evening)|salam|assalam\s*alaikum|નમસ્તે|કેમ\s*છો|હાય|હેલો)$/.test(
    cleaned,
  );
}

export function classifyMessageIntent(
  text: string,
  extracted: ExtractedTravelRequirements,
): MessageIntent {
  const lower = text.toLowerCase().trim();

  // 1. Explicit human support request
  if (extracted.handoverReason === 'human_requested') return 'HUMAN_REQUEST';

  // 2. Complaint detection
  if (extracted.handoverReason === 'complaint') return 'COMPLAINT';

  // 3. Explicit language preference
  if (extracted.preferredLanguage) return 'LANGUAGE_PREFERENCE';

  // 4. Package count query (higher priority than destination/custom package!)
  if (extracted.packageQueryType === 'count' || extracted.packageQueryType === 'category_split') {
    return 'TOTAL_PACKAGE_COUNT';
  }

  // 5. Complete package catalogue / pagination request
  if (extracted.packageQueryType === 'catalogue' || extracted.packageQueryType === 'next_page') {
    return 'ALL_PACKAGES_LIST';
  }

  // 6. Specific destination / budget / top-N package search
  if (
    extracted.packageQueryType === 'destination_all' ||
    extracted.packageQueryType === 'budget_below' ||
    extracted.packageQueryType === 'top_n' ||
    Boolean(extracted.destination && /\b(packages?|tours?|trips?|details?|batavo|batao|dikhao|show|options?)\b|પેકેજ/i.test(lower))
  ) {
    return 'DESTINATION_PACKAGE_SEARCH';
  }

  // 7. Specific package details
  if (extracted.packageQueryType === 'package_detail') {
    return 'SPECIFIC_PACKAGE_DETAILS';
  }

  // 8. Package price inquiry
  if (/\b(price|cost|rate|charges?|budget|ketla\s*nu|kitne\s*ka|how\s+much)\b|ભાવ|કિંમત/i.test(lower)) {
    return 'PACKAGE_PRICE';
  }

  // 9. Custom package request
  if (extracted.handoverReason === 'custom_package' || extracted.objectionType === 'custom_itinerary') {
    return 'CUSTOM_PACKAGE_REQUEST';
  }

  // 10. Itinerary & travel questions
  if (extracted.asksItinerary) {
    return 'ITINERARY_REQUEST';
  }

  // 11. Normal greeting
  if (isPureGreeting(text)) {
    return 'GREETING';
  }

  // 12. General travel query / conversation
  return 'GENERAL_TRAVEL_QUERY';
}

export function extractTravelRequirements(text: string): ExtractedTravelRequirements {
  const out: ExtractedTravelRequirements = {};
  const lower = text.toLowerCase();

  // Explicit language preference
  const langPref = detectLanguagePreference(text);
  if (langPref) {
    out.preferredLanguage = langPref;
  }

  // Destination
  for (const dest of KNOWN_DESTINATIONS) {
    const regex = new RegExp(`\\b${dest.replace(/\s+/g, '\\s+')}\\b`, 'i');
    if (regex.test(lower)) {
      out.destination = dest
        .split(' ')
        .map(w => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ');
      break;
    }
  }

  // Adults & Children
  const adultsMatch = lower.match(/\b(\d{1,2})\s*(?:adult|adults|pax|people|persons|log|members?)\b/);
  if (adultsMatch) {
    out.adults = parseInt(adultsMatch[1], 10);
  }
  const childMatch = lower.match(/\b(\d{1,2})\s*(?:child|children|kid|kids|bacche)\b/);
  if (childMatch) {
    out.children = parseInt(childMatch[1], 10);
  }

  // Rooms
  const roomMatch = lower.match(/\b(\d{1,2})\s*(?:room|rooms)\b/);
  if (roomMatch) {
    out.rooms = parseInt(roomMatch[1], 10);
  }

  // Duration (supports "4N/5D", "4 Nights / 5 Days", "4 nights", "5 days")
  let declaredNights: number | undefined;
  let declaredDays: number | undefined;
  const ndSlashMatch = lower.match(/\b(\d{1,2})\s*n\s*\/\s*(\d{1,2})\s*d\b/i);
  const nightsAndDaysMatch = lower.match(/\b(\d{1,2})\s*nights?\s*(?:\/|and|&|,)?\s*(\d{1,2})\s*days?\b/i);
  const durMatch = lower.match(/\b(\d{1,2})\s*(days?|nights?)\b/i);
  if (ndSlashMatch) {
    declaredNights = parseInt(ndSlashMatch[1], 10);
    declaredDays = parseInt(ndSlashMatch[2], 10);
    out.tripDuration = `${declaredNights} Nights / ${declaredDays} Days`;
  } else if (nightsAndDaysMatch) {
    declaredNights = parseInt(nightsAndDaysMatch[1], 10);
    declaredDays = parseInt(nightsAndDaysMatch[2], 10);
    out.tripDuration = `${declaredNights} Nights / ${declaredDays} Days`;
  } else if (durMatch) {
    const n = parseInt(durMatch[1], 10);
    if (durMatch[2].toLowerCase().startsWith('night')) {
      declaredNights = n;
      declaredDays = n + 1;
      out.tripDuration = `${n} Nights / ${n + 1} Days`;
    } else {
      declaredDays = n;
      declaredNights = Math.max(0, n - 1);
      out.tripDuration = `${n} Days`;
    }
  }

  // Explicit currency preference detection
  const currencyChecks: Array<{ code: string; pattern: RegExp }> = [
    { code: 'USD', pattern: /(?:\bin\s+usd\b|\busd\b|\bus\s*dollars?\b|\bdollars?\b|\$\s*\d)/i },
    { code: 'AED', pattern: /(?:\bin\s+aed\b|\baed\b|\bdirhams?\b|\bdhs\b)/i },
    { code: 'GBP', pattern: /(?:\bin\s+gbp\b|\bgbp\b|\bpounds?\b|\bsterling\b|£)/i },
    { code: 'EUR', pattern: /(?:\bin\s+eur\b|\beur\b|\beuros?\b|€)/i },
    { code: 'SGD', pattern: /(?:\bin\s+sgd\b|\bsgd\b|\bsingapore\s*dollars?\b)/i },
    { code: 'CAD', pattern: /(?:\bin\s+cad\b|\bcad\b|\bcanadian\s*dollars?\b)/i },
    { code: 'AUD', pattern: /(?:\bin\s+aud\b|\baud\b|\baustralian\s*dollars?\b)/i },
    { code: 'THB', pattern: /(?:\bin\s+thb\b|\bthb\b|\bbaht\b)/i },
    { code: 'INR', pattern: /(?:\bin\s+inr\b|\binr\b|\brupees?\b|\brs\.?\b|₹)/i },
  ];
  for (const chk of currencyChecks) {
    if (chk.pattern.test(text)) {
      out.preferredCurrency = chk.code;
      break;
    }
  }

  // Budget (e.g. 50000, 50k, 1.5 lakh, Rs 40,000, $1500, 2000 USD)
  const lakhMatch = lower.match(/(\d+(?:\.\d+)?)\s*(?:lakh|lac|lacs)\b/);
  const kMatch = lower.match(/(?:budget|rs\.?|inr|usd|aed|gbp|eur|sgd|₹|\$|£|€)?\s*(\d+(?:\.\d+)?)\s*k\b/);
  const foreignBudgetMatch = text.match(/(?:[$£€]\s*(\d{2,7}(?:,\d{3})*))|(?:(\d{2,7}(?:,\d{3})*)\s*(?:USD|AED|GBP|EUR|SGD|CAD|AUD|THB)\b)/i);
  const numBudgetMatch = lower.match(/(?:budget|around|approx|rs\.?|inr|₹)\s*(\d{4,7}(?:,\d{3})*)/);
  const standaloneBudgetMatch = lower.match(/^\s*(\d{4,7})\s*$/);
  if (lakhMatch) {
    out.budget = Math.round(parseFloat(lakhMatch[1]) * 100000);
  } else if (kMatch) {
    out.budget = Math.round(parseFloat(kMatch[1]) * 1000);
  } else if (foreignBudgetMatch) {
    const rawNum = foreignBudgetMatch[1] || foreignBudgetMatch[2];
    if (rawNum) out.budget = parseInt(rawNum.replace(/,/g, ''), 10);
  } else if (numBudgetMatch) {
    out.budget = parseInt(numBudgetMatch[1].replace(/,/g, ''), 10);
  } else if (standaloneBudgetMatch) {
    const val = parseInt(standaloneBudgetMatch[1], 10);
    if (val >= 3000) out.budget = val;
  }

  // Travel dates (single date or date range: "11 November to 15 December 2026", "2026-11-11 to 2026-12-15", "11/11/2026 - 15/12/2026")
  const dateTokenPattern = `(?:\\d{4}-\\d{2}-\\d{2}|\\d{1,2}[/-]\\d{1,2}[/-]\\d{2,4}|\\d{1,2}(?:st|nd|rd|th)?\\s+(?:${MONTHS})(?:\\s*,?\\s*20\\d{2})?|(?:${MONTHS})\\s+\\d{1,2}(?:st|nd|rd|th)?(?:\\s*,?\\s*20\\d{2})?)`;
  const rangeRegex = new RegExp(`(${dateTokenPattern})\\s*(?:to|till|until|-)\\s*(${dateTokenPattern})`, 'i');
  const rangeMatch = text.match(rangeRegex);

  if (rangeMatch) {
    const rawStart = rangeMatch[1].trim();
    const rawEnd = rangeMatch[2].trim();
    const endYearMatch = rawEnd.match(/\b(20\d{2})\b/);
    const startYearMatch = rawStart.match(/\b(20\d{2})\b/);
    const fallbackYear = endYearMatch ? parseInt(endYearMatch[1], 10) : startYearMatch ? parseInt(startYearMatch[1], 10) : undefined;
    const startDt = parseFlexibleDate(rawStart, fallbackYear);
    const endDt = parseFlexibleDate(rawEnd, fallbackYear);

    out.travelStartDate = rawStart;
    out.returnDate = rawEnd;

    if (startDt && endDt) {
      const rangeNights = Math.round((endDt.getTime() - startDt.getTime()) / 86_400_000);
      if (rangeNights < 0) {
        out.dateDurationConflict = {
          startDate: rawStart,
          endDate: rawEnd,
          rangeNights,
          declaredNights,
          declaredDays,
          message: `Return date (${rawEnd}) is earlier than departure date (${rawStart}).`,
        };
      } else if (declaredNights !== undefined && Math.abs(rangeNights - declaredNights) > 1) {
        out.dateDurationConflict = {
          startDate: rawStart,
          endDate: rawEnd,
          rangeNights,
          declaredNights,
          declaredDays,
          message: `Date range ${rawStart} to ${rawEnd} is ${rangeNights} nights (${rangeNights + 1} days), which conflicts with ${out.tripDuration}.`,
        };
      }
    }
  } else {
    const isoDate = text.match(/\b(\d{4}-\d{2}-\d{2})\b/);
    const dmyDate = text.match(/\b(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})\b/);
    const monthDate = lower.match(new RegExp(`\\b(?:\\d{1,2}(?:st|nd|rd|th)?\\s+)?(${MONTHS})(?:\\s+\\d{1,2}(?:st|nd|rd|th)?)?(?:\\s*,?\\s*20\\d{2})?\\b`, 'i'));
    if (isoDate) {
      out.travelStartDate = isoDate[1];
    } else if (dmyDate) {
      out.travelStartDate = dmyDate[1];
    } else if (monthDate) {
      out.travelStartDate = monthDate[0].trim();
    }
  }

  // High-intent / urgent buying behavior ("Hot" lead signal)
  if (
    /\b(book\s*(?:it|now|kar|karo|this)?|want\s+to\s+book|ready\s+to\s+book|confirm\s*(?:it|booking|karo)?|finalize|finalise|payment|pay\s*now|upi|bank\s+details|account\s+details|send\s+(?:quote|quotation)|share\s+(?:quote|quotation)|best\s+price|final\s+price|discount|urgent|asap|immediately|this\s+week|next\s+week|tomorrow|jaldi)\b/i.test(
      lower,
    )
  ) {
    out.isHotIntent = true;
  }

  // Children ages (e.g. "child age 6", "kids aged 4 and 8", "5 yrs")
  const agesMatch = lower.match(/(?:child(?:ren)?|kid(?:s)?)\s*(?:age|aged|ages)?\s*[:=-]?\s*(\d{1,2}(?:\s*(?:,|and|&)\s*\d{1,2})*)/i);
  if (agesMatch) {
    out.childrenAges = agesMatch[1].replace(/\s+/g, ' ').trim();
  }

  // Travel Type
  if (/\bhoneymoon|couple\b/i.test(lower)) out.travelType = 'Honeymoon';
  else if (/\bfamily|parents|kids\b/i.test(lower)) out.travelType = 'Family';
  else if (/\bfriends|bachelor|boys|girls\b/i.test(lower)) out.travelType = 'Friends';
  else if (/\bcorporate|mice|office|team\b/i.test(lower)) out.travelType = 'Corporate';
  else if (/\bgroup\b/i.test(lower)) out.travelType = 'Group';
  else if (/\bsolo|alone\b/i.test(lower)) out.travelType = 'Solo';

  // Departure City
  const depMatch = text.match(/(?:\bfrom|\bex[-\s]+|\bdeparting\s+from)\s+([A-Za-z][A-Za-z\s]{2,22}?)(?=[,.\n]|$|\s+(?:to|for|in|on|with|looking|planning|travelling|traveling|going|want|need)\b)/i);
  if (depMatch) {
    const city = depMatch[1].trim();
    if (!/^(?:india|home|here)$/i.test(city)) {
      out.departureCity = city.replace(/\b\w/g, c => c.toUpperCase());
    }
  }

  // Date flexibility
  if (/\bflexible|anytime|any\s+date|tentative\b/i.test(lower)) out.dateFlexibility = 'flexible';
  else if (out.travelStartDate || /\bfixed\b/i.test(lower)) out.dateFlexibility = 'fixed';

  // Itinerary inquiry
  if (/\b(itinerary|day\s*wise|day\s*by\s*day|schedule|full\s+plan|detailed\s+plan|day\s*1)\b/i.test(lower)) {
    out.asksItinerary = true;
  }

  // Objection detection
  if (/\b(discount|reduce|cheaper|kam\s+karo|less\s+price|offer|negotiate)\b/i.test(lower)) {
    out.objectionType = 'discount';
  } else if (/\b(custom|customize|customise|modify|change\s+itinerary|own\s+plan|tailor)\b/i.test(lower)) {
    out.objectionType = 'custom_itinerary';
  } else if (/\b(flight|airfare|ticket)\s*(?:included|include|extra)?\b/i.test(lower)) {
    out.objectionType = 'flight_included';
  } else if (/\b(hotel|resort|stay|room|accommodation)\b/i.test(lower)) {
    out.objectionType = 'hotel_details';
  } else if (/\b(child|children|kid|kids|baby|infant)\b/i.test(lower) && /\b(suitable|safe|friendly|free|charge)\b/i.test(lower)) {
    out.objectionType = 'child_suitability';
  } else if (/\b(pay\s+later|installment|emi|advance|partial\s+pay)\b/i.test(lower)) {
    out.objectionType = 'pay_later';
  }

  // Human handover reason (strictly explicit requests — never trigger on greetings or package count queries)
  if (
    /\b(human|agent|representative|manager|real\s+person|talk\s+to\s+someone|call\s+me)\b/i.test(lower) ||
    /\b(?:manas|vyakti|specialist|team|sir)\s+(?:sathe|sath|se)\s+(?:vaat|vat|baat)\b/i.test(lower) ||
    /(?:માણસ|એજન્ટ|સ્પેશિયાલિસ્ટ)\s*સાથે\s*(?:વાત|કોલ)/.test(text)
  ) {
    out.handoverReason = 'human_requested';
  } else if (/\b(complaint|worst|bad\s+service|angry|refund\s+issue|fraud|cheated|scam)\b/i.test(lower)) {
    out.handoverReason = 'complaint';
  } else if (/\b(ready\s+to\s+pay|send\s+payment\s+link|upi\s+id|bank\s+account\s+for\s+pay|pay\s+now)\b/i.test(lower)) {
    out.handoverReason = 'payment_ready';
  } else if (/\b(special\s+discount|extra\s+discount|corporate\s+discount|group\s+discount)\b/i.test(lower)) {
    out.handoverReason = 'special_discount';
  } else if (/\b(customize|customise|custom\s+package|custom\s+itinerary|tailor\s*made)\b/i.test(lower)) {
    out.handoverReason = 'custom_package';
  }

  // Hotel preference
  const hotelMatch = lower.match(/\b([345]\s*star|luxury|deluxe|resort|villa|budget\s+(?:hotel|stay|room))\b/);
  if (hotelMatch) {
    out.hotelPreference = hotelMatch[1];
  }

  // Package catalogue, count, pagination, price-cap, and specific-package queries
  const topNMatch = lower.match(/\b(?:best|top|show(?:\s+me)?)\s+(\d{1,2})\s+packages?\b/i);
  const belowBudgetMatch = lower.match(/\b(?:below|under|less\s+than|within|upto|up\s+to)\s*(?:rs\.?|inr|₹)?\s*(\d[\d,]*)\s*(k|lakh|lac)?\b/i);
  const detailMatch = text.match(/(?:about|details?\s+(?:of|for)|everything\s+about)\s+(?:package\s+)?["']?([A-Za-z0-9\s\-/]{3,60})["']?/i);

  const isExplicitCountQuery =
    /\bhow\s+many\s+(?:travel\s+)?packages?\b|\btotal\s+(?:active\s+)?packages?\b|\bkitne\s+packages?\b|\bket[ao]?la\s+(?:travel\s+)?packages?\b/i.test(lower) ||
    /કેટલા\s*પેકેજ|કુલ\s*(?:કેટલા\s*)?પેકેજ/.test(text);
  const isAmbiguousTotalPkg = /^\s*total\s+packages?\s*[.!?]*\s*$/i.test(lower);

  if (/^\s*(?:show\s+next|next|next\s+page|show\s+more|more|continue|aage|next\s+packages?)\s*[.!?]*\s*$/i.test(lower)) {
    out.packageQueryType = 'next_page';
  } else if (isExplicitCountQuery) {
    out.packageQueryType = 'count';
    if (isAmbiguousTotalPkg) {
      out.isAmbiguousTotalPackage = true;
    }
  } else if (/\bdomestic\b.*\binternational\b|\binternational\b.*\bdomestic\b/i.test(lower)) {
    out.packageQueryType = 'category_split';
  } else if (belowBudgetMatch && /packages?|tours?|trips?/i.test(lower)) {
    let val = parseFloat(belowBudgetMatch[1].replace(/,/g, ''));
    if (belowBudgetMatch[2]?.toLowerCase() === 'k') val *= 1000;
    else if (belowBudgetMatch[2]?.toLowerCase().startsWith('lac') || belowBudgetMatch[2]?.toLowerCase() === 'lakh') val *= 100000;
    out.packageQueryType = 'budget_below';
    out.maxBudgetInr = Math.round(val);
    if (!out.budget) out.budget = Math.round(val);
  } else if (topNMatch) {
    out.packageQueryType = 'top_n';
    out.requestedLimit = Math.min(20, Math.max(1, parseInt(topNMatch[1], 10)));
  } else if (
    /\b(?:all|every|complete|full|badha|badhaa|tamaam|sabhi|sara)\s+(?:travel\s+)?packages?\b|\bpackage\s+(?:catalogue|catalog|list)\b/i.test(lower) ||
    /બધા\s*પેકેજ|બધાં\s*પેકેજ/.test(text)
  ) {
    out.packageQueryType = out.destination ? 'destination_all' : 'catalogue';
  } else if (out.destination && /\b(?:all|show|list|batavo|batao|dikhao|details?|aapo)\b.*\bpackages?\b|\bpackages?\b.*\b(?:batavo|batao|dikhao|details?|aapo)\b/i.test(lower)) {
    out.packageQueryType = 'destination_all';
  } else if (detailMatch && !out.destination) {
    out.packageQueryType = 'package_detail';
    out.packageNameQuery = detailMatch[1].trim();
  }

  // Transport preference
  const transMatch = lower.match(/\b(flight|flights|train|bus|cab|car|innova|tempo traveller|private car)\b/);
  if (transMatch) {
    out.transportPreference = transMatch[1];
  }

  out.intent = classifyMessageIntent(text, out);

  return out;
}
