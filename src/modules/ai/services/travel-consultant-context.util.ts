import type {
  ExtractedTravelRequirements,
  MessageIntent,
  PreferredLanguageCode,
} from '../../crm/services/travel-requirement-extractor';

export type ConsultantStage =
  | 'initial_inquiry'
  | 'requirement_discovery'
  | 'package_recommendation'
  | 'price_explanation'
  | 'objection_handling'
  | 'booking_interest'
  | 'human_handover';

export interface ConsultantStageState {
  stage: ConsultantStage;
  nextSuggestedQuestion: string | null;
  needsCurrencyConfirmation: boolean;
  includeFullItinerary: boolean;
}

export function parseDaysFromDuration(tripDuration?: string | null): number | undefined {
  if (!tripDuration) return undefined;
  const dayMatch = tripDuration.match(/(\d{1,2})\s*Days?/i);
  if (dayMatch) return parseInt(dayMatch[1], 10);
  const nightMatch = tripDuration.match(/(\d{1,2})\s*Nights?/i);
  if (nightMatch) return parseInt(nightMatch[1], 10) + 1;
  return undefined;
}

export function detectConsultantStage(params: {
  contact: {
    destination?: string | null;
    travelStartDate?: string | null;
    tripDuration?: string | null;
    adults?: number | null;
    children?: number | null;
    childrenAges?: string | null;
    budget?: number | null;
    hotelPreference?: string | null;
    specialRequirements?: string | null;
    preferredCurrency?: string | null;
    currencyConfirmedByCustomer?: boolean;
    leadStatus?: string;
  };
  extracted: ExtractedTravelRequirements;
  historyCount: number;
  hasMatchedPackages: boolean;
}): ConsultantStageState {
  const { contact, extracted, historyCount, hasMatchedPackages } = params;

  const needsCurrencyConfirmation =
    Boolean(contact.preferredCurrency && contact.preferredCurrency !== 'INR' && !contact.currencyConfirmedByCustomer);

  const missing: string[] = [];
  if (!contact.destination) missing.push('which destination they have in mind');
  if (!contact.specialRequirements?.includes('Trip Type:')) missing.push('whether it is a family, honeymoon, friends, or group trip');
  if (!contact.adults) missing.push('how many adults and children will be travelling');
  if (contact.children && contact.children > 0 && !contact.childrenAges) missing.push('the ages of the children (for accurate pricing)');
  if (!contact.travelStartDate && !contact.tripDuration) missing.push('preferred travel dates or whether dates are flexible');
  if (!contact.budget) missing.push('their approximate budget');
  if (!contact.hotelPreference) missing.push('preferred hotel category (e.g. 3 Star, 4 Star, 5 Star)');

  const intent = extracted.intent;
  const isContextIndependent =
    intent === 'GREETING' ||
    intent === 'LANGUAGE_PREFERENCE' ||
    intent === 'TOTAL_PACKAGE_COUNT' ||
    intent === 'ALL_PACKAGES_LIST' ||
    (intent === 'GENERAL_TRAVEL_QUERY' && !extracted.destination);

  let stage: ConsultantStage = 'requirement_discovery';
  if (extracted.handoverReason === 'human_requested' || extracted.handoverReason === 'complaint' || extracted.handoverReason === 'payment_ready') {
    stage = 'human_handover';
  } else if (intent === 'GREETING' || intent === 'LANGUAGE_PREFERENCE') {
    stage = 'initial_inquiry';
  } else if (isContextIndependent) {
    stage = 'package_recommendation';
  } else if (extracted.objectionType) {
    stage = 'objection_handling';
  } else if (extracted.isHotIntent || (contact.leadStatus === 'hot' && Boolean(extracted.destination))) {
    stage = 'booking_interest';
  } else if (historyCount <= 1 && !contact.destination) {
    stage = 'initial_inquiry';
  } else if (hasMatchedPackages && (extracted.destination || contact.destination)) {
    stage = extracted.asksItinerary ? 'price_explanation' : 'package_recommendation';
  }

  return {
    stage,
    nextSuggestedQuestion: isContextIndependent ? null : missing[0] || null,
    needsCurrencyConfirmation: isContextIndependent ? false : needsCurrencyConfirmation,
    includeFullItinerary: Boolean(extracted.asksItinerary),
  };
}

export function getLocalizedGreeting(preferredLanguage?: PreferredLanguageCode | string | null): string {
  switch (preferredLanguage) {
    case 'gu':
      return 'નમસ્તે! 😊 હું One Travela & True Mate (Jainam Tours) માંથી બોલું છું. જણાવો, હું તમારી મુસાફરીના પ્લાનિંગમાં કેવી રીતે મદદ કરી શકું?';
    case 'gu_roman':
      return 'Namaste! 😊 One Travela & True Mate (Jainam Tours) ma tamaru swagat che. Janavo, hu tamari trip planning ma kevi rite madad kari shaku?';
    case 'hi':
      return 'नमस्ते! 😊 One Travela & True Mate (Jainam Tours) में आपका स्वागत है। बताइए, मैं आपकी यात्रा की प्लानिंग में कैसे मदद कर सकता हूँ?';
    case 'hi_roman':
      return 'Namaste! 😊 One Travela & True Mate (Jainam Tours) mein aapka swagat hai. Bataiye, main aapki trip planning mein kaise madad kar sakta hoon?';
    case 'ar':
      return 'مرحباً! 😊 أهلاً بك في One Travela & True Mate. كيف يمكنني مساعدتك في التخطيط لرحلتك اليوم؟';
    default:
      return 'Hello! 😊 Welcome to One Travela & True Mate (Jainam Tours). How can I help you plan your trip today?';
  }
}

export function getLocalizedFallback(preferredLanguage?: PreferredLanguageCode | string | null): string {
  switch (preferredLanguage) {
    case 'gu':
      return 'માફ કરશો, હાલમાં ટેકનિકલ કારણોસર જવાબ આપવામાં થોડી મુશ્કેલી આવી રહી છે. કૃપા કરીને થોડીવાર પછી ફરી પ્રયાસ કરો અથવા અમારી ટીમ ટૂંક સમયમાં તમારો સંપર્ક કરશે.';
    case 'hi':
      return 'माफ़ कीजिए, अभी तकनीकी कारण से जवाब देने में थोड़ी दिक्कत आ रही है। कृपया थोड़ी देर बाद फिर प्रयास करें।';
    case 'ar':
      return 'عذراً، نواجه مشكلة تقنية مؤقتة حالياً. يرجى المحاولة مرة أخرى بعد قليل.';
    default:
      return "I'm currently unable to process your request. Please try again in a moment, or our travel team will assist you shortly.";
  }
}

/**
 * Post-processes Gemini's reply before sending on WhatsApp:
 * - Strips accidental internal markers
 * - Removes repetitive self-introductions on ongoing conversations
 * - Prevents meaningless echo replies (e.g. replying just "hi")
 * - Strips hallucinated human-handover claims when no handover was requested
 */
export function validateConsultantReply(
  rawText: string,
  isOngoingConversation: boolean,
  options?: {
    incomingText?: string;
    intent?: MessageIntent;
    preferredLanguage?: PreferredLanguageCode | string | null;
  },
): string {
  let text = (rawText || '')
    .replace(/\[\[CREATE_DIRECT_BOOKING:\{[\s\S]*?\}\]\]/gi, '')
    .replace(/\[\[CONFIRM_BOOKING_PACKAGE:[^\]]+\]\]/gi, '')
    .trim();

  if (isOngoingConversation) {
    // 1. Remove company self-introduction
    text = text.replace(
      /^(?:(?:hello|hi|hey|namaste|नमस्ते|નમસ્તે)[!,.]?\s+)?(?:welcome\s+to\s+(?:one travela|jainam tours)[^.!?\n]*|i\s+am\s+[^.!?\n]*(?:one travela|jainam tours|ai assistant)[^.!?\n]*)[.!?\n]+\s*/i,
      '',
    );

    // 2. Remove repetitive conversational salutations like "Namaste Dhruvik bhai! 🙏", "Namaste Dhruvik bhai! 😊", "Hello John!", "Namaste!"
    const strippedGreeting = text
      .replace(
        /^(?:(?:namaste|hello|hi|hey|pranam|kem cho|khemcho|नमस्ते|નમસ્તે)[^\n.!?]*(?:bhai|ben|ji|sir|madam|भाई|બેન|[!?,.\s\u{1F300}-\u{1F9FF}])*)[\n\s]+/iu,
        '',
      )
      .trim();

    if (strippedGreeting.length > 5) {
      text = strippedGreeting;
    }
  }

  // Prevent hallucinated human handover claims on non-handover intents
  if (options?.intent && options.intent !== 'HUMAN_REQUEST' && options.intent !== 'COMPLAINT') {
    const hallucinatedHandover =
      /(?:human\s+travel\s+specialist|direct\s+human|specialist\s+sathe\s+vate|request\s+malele\s+j\s+che|tamaro\s+contact\s+karse|specialist\s+will\s+contact)/i.test(
        text,
      );
    if (hallucinatedHandover) {
      if (options.intent === 'GREETING') {
        return getLocalizedGreeting(options.preferredLanguage);
      }
      text = text
        .replace(/[^.!?\n]*(?:human\s+travel\s+specialist|direct\s+human|specialist\s+sathe\s+vate|request\s+malele\s+j\s+che|tamaro\s+contact\s+karse)[^.!?\n]*[.!?\n]*/gi, '')
        .trim();
    }
  }

  // Prevent meaningless or echo-only replies (e.g., AI replying only "hi")
  const normalizedOut = text.toLowerCase().replace(/[!.,?\s]+/g, ' ').trim();
  const normalizedIn = (options?.incomingText || '').toLowerCase().replace(/[!.,?\s]+/g, ' ').trim();
  const isEchoOrMeaningless =
    text.length < 3 ||
    /^(?:hi+|hey+|hello+|helo+|hlo+|ok+|okay+|yes|no|ha+)$/i.test(normalizedOut) ||
    (normalizedIn.length > 0 && normalizedIn.length <= 20 && normalizedOut === normalizedIn);

  if (isEchoOrMeaningless) {
    return getLocalizedGreeting(options?.preferredLanguage);
  }

  return text.replace(/\n{3,}/g, '\n\n').trim();
}
