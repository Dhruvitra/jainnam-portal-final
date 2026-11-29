import { normalizePhoneAndDetectCountry } from '../services/phone-country.util';
import { CurrencyExchangeService } from '../services/currency-exchange.service';
import { extractTravelRequirements } from '../services/travel-requirement-extractor';
import { LEAD_STATUSES } from '../dto/crm.dto';
import {
  detectConsultantStage,
  parseDaysFromDuration,
  validateConsultantReply,
} from '../../ai/services/travel-consultant-context.util';

describe('International WhatsApp Country Code & Multi-Currency Tests', () => {
  it('normalizes all required international dialing codes and detects country & suggested currency', () => {
    const cases = [
      { input: '919876543210@s.whatsapp.net', code: '+91', country: 'India', currency: 'INR', e164: '+919876543210' },
      { input: '14155552671@c.us', code: '+1', country: 'USA / Canada', currency: 'USD', e164: '+14155552671' },
      { input: '+971501234567', code: '+971', country: 'UAE', currency: 'AED', e164: '+971501234567' },
      { input: '447911123456', code: '+44', country: 'UK', currency: 'GBP', e164: '+447911123456' },
      { input: '6591234567@s.whatsapp.net', code: '+65', country: 'Singapore', currency: 'SGD', e164: '+6591234567' },
      { input: '66812345678', code: '+66', country: 'Thailand', currency: 'THB', e164: '+66812345678' },
      { input: '61412345678', code: '+61', country: 'Australia', currency: 'AUD', e164: '+61412345678' },
      { input: '4915123456789', code: '+49', country: 'Germany', currency: 'EUR', e164: '+4915123456789' },
      { input: '33612345678', code: '+33', country: 'France', currency: 'EUR', e164: '+33612345678' },
    ];

    for (const c of cases) {
      const res = normalizePhoneAndDetectCountry(c.input);
      expect(res.isLid).toBe(false);
      expect(res.phoneCountryCode).toBe(c.code);
      expect(res.country).toBe(c.country);
      expect(res.suggestedCurrency).toBe(c.currency);
      expect(res.phoneE164).toBe(c.e164);
    }
  });

  it('preserves 10-digit Indian local numbers and never parses @lid as a country code', () => {
    const indianLocal = normalizePhoneAndDetectCountry('9876543210');
    expect(indianLocal.phoneCountryCode).toBe('+91');
    expect(indianLocal.country).toBe('India');
    expect(indianLocal.suggestedCurrency).toBe('INR');
    expect(indianLocal.phoneE164).toBe('+919876543210');

    const lid = normalizePhoneAndDetectCountry('209111940663612@lid', '209111940663612@lid');
    expect(lid.isLid).toBe(true);
    expect(lid.phoneCountryCode).toBeNull();
    expect(lid.country).toBeNull();
    expect(lid.suggestedCurrency).toBeNull();
  });

  it('extracts explicit currency preferences from customer WhatsApp messages', () => {
    expect(extractTravelRequirements('Can you share Dubai package price in USD?').preferredCurrency).toBe('USD');
    expect(extractTravelRequirements('Please quote in AED dirhams').preferredCurrency).toBe('AED');
    expect(extractTravelRequirements('Show price in £ GBP').preferredCurrency).toBe('GBP');
    expect(extractTravelRequirements('Budget around $2000 for Bali').preferredCurrency).toBe('USD');
    expect(extractTravelRequirements('Budget around $2000 for Bali').budget).toBe(2000);
  });

  it('converts INR package prices accurately using cached rates and falls back safely', async () => {
    const now = new Date();
    const rateRepo = {
      findOne: jest.fn(async ({ where }: any) => {
        if (where.targetCurrency === 'AED') {
          return {
            baseCurrency: 'INR',
            targetCurrency: 'AED',
            rate: 0.044,
            provider: 'open_er_api',
            fetchedAt: now,
            expiresAt: new Date(now.getTime() + 60 * 60 * 1000),
          };
        }
        return null;
      }),
      find: jest.fn(async () => []),
      create: jest.fn((x: any) => x),
      save: jest.fn(async (x: any) => x),
    };
    const settingsRepo = {
      findOne: jest.fn(async () => ({
        key: 'default',
        enabled: true,
        baseCurrency: 'INR',
        supportedCurrencies: ['INR', 'USD', 'AED', 'GBP', 'EUR'],
        provider: 'open_er_api',
        cacheTtlMinutes: 360,
        fallbackToLastKnownRate: true,
      })),
      create: jest.fn((x: any) => x),
      save: jest.fn(async (x: any) => x),
    };
    const logRepo = {
      create: jest.fn((x: any) => x),
      save: jest.fn(async (x: any) => x),
      find: jest.fn(async () => []),
    };

    const svc = new CurrencyExchangeService(rateRepo as any, settingsRepo as any, logRepo as any);

    // Indian customer: INR stays exact base amount
    const inrRes = await svc.convertFromInr(85000, 'INR');
    expect(inrRes.convertedAmount).toBe(85000);
    expect(inrRes.targetCurrency).toBe('INR');
    expect(inrRes.exchangeRate).toBe(1);

    // UAE customer: converted to AED without mutating INR
    const aedRes = await svc.convertFromInr(85000, 'AED', { contactId: 'c1', source: 'ai_quote', log: true });
    expect(aedRes.baseCurrency).toBe('INR');
    expect(aedRes.baseAmount).toBe(85000);
    expect(aedRes.targetCurrency).toBe('AED');
    expect(aedRes.convertedAmount).toBe(3740);
    expect(aedRes.exchangeRate).toBe(0.044);
    expect(logRepo.save).toHaveBeenCalledTimes(1);
  });

  it('detects Hot lead intent from conversation behavior and supports all 10 CRM lead statuses', () => {
    expect(LEAD_STATUSES).toEqual([
      'new',
      'qualified',
      'engaged',
      'hot',
      'quote_sent',
      'call_scheduled',
      'booked',
      'past_customer',
      'cold',
      'lost',
    ]);

    expect(extractTravelRequirements('Send quotation and UPI payment details, we are ready to book for Dubai next week').isHotIntent).toBe(true);
    expect(extractTravelRequirements('Please share best price, urgent booking for 2 adults').isHotIntent).toBe(true);
    expect(extractTravelRequirements('Just checking Bali packages for next year').isHotIntent).toBeUndefined();
  });

  it('handles consultative travel scenarios: trip type, departure city, objections, handover, stage & reply validation', () => {
    // Test 1 & 5: Kashmir family trip + budget
    const kashmir = extractTravelRequirements('Hi, we are from Ahmedabad looking for Kashmir family trip for 2 adults 1 child age 6, budget 50k');
    expect(kashmir.destination).toBe('Kashmir');
    expect(kashmir.travelType).toBe('Family');
    expect(kashmir.departureCity).toBe('Ahmedabad');
    expect(kashmir.adults).toBe(2);
    expect(kashmir.children).toBe(1);
    expect(kashmir.childrenAges).toBe('6');
    expect(kashmir.budget).toBe(50000);

    // Test 4, 6, 7, 9, 10: Currency switch, discount objection, hotel details, custom itinerary, human agent
    expect(extractTravelRequirements('Switch currency to GBP please').preferredCurrency).toBe('GBP');
    expect(extractTravelRequirements('Can you give any discount on this price?').objectionType).toBe('discount');
    expect(extractTravelRequirements('What about the hotel category?').objectionType).toBe('hotel_details');
    expect(extractTravelRequirements('Can we customize the itinerary?').handoverReason).toBe('custom_package');
    expect(extractTravelRequirements('Please connect me to a human agent').handoverReason).toBe('human_requested');

    // Stage & currency confirmation cue for UAE customer
    const stageState = detectConsultantStage({
      contact: {
        destination: 'Dubai',
        preferredCurrency: 'AED',
        currencyConfirmedByCustomer: false,
      },
      extracted: { destination: 'Dubai' },
      historyCount: 2,
      hasMatchedPackages: true,
    });
    expect(stageState.stage).toBe('package_recommendation');
    expect(stageState.needsCurrencyConfirmation).toBe(true);
    expect(stageState.nextSuggestedQuestion).toContain('family, honeymoon');
    expect(parseDaysFromDuration('5 Nights / 6 Days')).toBe(6);

    // Reply validator strips repeated intro on ongoing chats & internal markers
    const cleaned = validateConsultantReply(
      'Hello! Welcome to One Travela. Here is your Dubai package.[[CREATE_DIRECT_BOOKING:{"packageId":"1"}]]',
      true,
    );
    expect(cleaned).toBe('Here is your Dubai package.');
  });
});
