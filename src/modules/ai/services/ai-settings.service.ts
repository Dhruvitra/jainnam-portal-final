import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { AiSettings } from '../entities/ai-settings.entity';
import { AiPersonalityService } from './ai-personality.service';
import { createLogger } from '../../../common/services/logger.service';

export interface MaskedAiSettings extends Omit<AiSettings, 'geminiApiKey'> {
  geminiApiKeyConfigured: boolean;
  geminiApiKeyMasked: string;
}

function sanitizeApiKey(key?: string | null): string | null {
  if (!key) return null;
  const cleaned = key.trim().replace(/^["'`]|["'`]$/g, '').trim();
  return cleaned.length > 0 ? cleaned : null;
}

@Injectable()
export class AiSettingsService {
  private readonly logger = createLogger('AiSettingsService');
  private settingsCache = new Map<string, { settings: AiSettings; expiresAt: number }>();
  private readonly CACHE_TTL_MS = 5000;

  constructor(
    @InjectRepository(AiSettings, 'data')
    private readonly settingsRepo: Repository<AiSettings>,
    private readonly personalityService: AiPersonalityService,
  ) {}

  /**
   * Resolves effective AI settings for a session.
   * If session-specific settings exist, use them. Otherwise, use global settings.
   */
  async getEffectiveSettings(sessionId?: string): Promise<AiSettings> {
    const cacheKey = sessionId || '__global__';
    const now = Date.now();
    const cached = this.settingsCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      return cached.settings;
    }

    let settings: AiSettings | null = null;
    if (sessionId) {
      settings = await this.settingsRepo.findOne({ where: { sessionId } });
    }

    if (!settings) {
      settings = await this.settingsRepo.findOne({ where: { sessionId: IsNull() } });
    }

    if (!settings) {
      // First boot: create default global settings
      settings = await this.settingsRepo.save(
        this.settingsRepo.create({
          sessionId: null,
          enabled: true,
          geminiApiKey: sanitizeApiKey(process.env.GEMINI_API_KEY),
          model: 'gemini-2.0-flash',
          personality: 'friendly',
          botName: 'AI Assistant',
          systemInstructions: null,
          defaultLanguage: 'auto',
          temperature: 0.7,
          maxTokens: 500,
          contextLength: 10,
          replyDelaySeconds: 0,
          rateLimitPerMinute: 10,
          dailyLimit: 1000,
          ignoreGroups: true,
          allowlistOnly: false,
          fallbackMessage: "I'm currently unable to process your request. A team member will assist you shortly.",
          unsupportedTypeMessage:
            'Thank you for your message. Currently, I can understand and reply to text messages best.',
        }),
      );
    }

    // Fall back to global / any configured DB key or environment variable if this session's key is empty
    if (!settings.geminiApiKey) {
      const globalWithKey = await this.settingsRepo.findOne({ where: { sessionId: IsNull() } });
      if (globalWithKey?.geminiApiKey) {
        settings.geminiApiKey = sanitizeApiKey(globalWithKey.geminiApiKey);
      } else {
        const allRows = await this.settingsRepo.find();
        const anyWithKey = allRows.find(r => Boolean(r.geminiApiKey && r.geminiApiKey.trim()));
        if (anyWithKey?.geminiApiKey) {
          settings.geminiApiKey = sanitizeApiKey(anyWithKey.geminiApiKey);
        }
      }
    }
    if (!settings.geminiApiKey && process.env.GEMINI_API_KEY) {
      settings.geminiApiKey = sanitizeApiKey(process.env.GEMINI_API_KEY);
    } else if (settings.geminiApiKey) {
      settings.geminiApiKey = sanitizeApiKey(settings.geminiApiKey);
    }

    // Automatically normalize legacy or invalid models to high-speed gemini-2.0-flash / gemini-1.5-flash
    if (
      !settings.model ||
      settings.model === 'gemini-flash-lite-latest' ||
      settings.model === 'gemini-3.5-flash-lite' ||
      settings.model === 'gemini-1.5-flash-8b'
    ) {
      settings.model = 'gemini-2.0-flash';
    }

    this.settingsCache.set(cacheKey, { settings, expiresAt: now + this.CACHE_TTL_MS });
    return settings;
  }

  /**
   * Returns settings with masked API key for dashboard / client consumption.
   */
  async getMaskedSettings(sessionId?: string): Promise<MaskedAiSettings> {
    const raw = await this.getEffectiveSettings(sessionId);
    const key = raw.geminiApiKey || process.env.GEMINI_API_KEY || '';
    const configured = Boolean(key && key.trim().length > 0);
    const masked = configured
      ? key.length > 8
        ? `${key.slice(0, 4)}...${key.slice(-4)}`
        : '****'
      : '';

    const { geminiApiKey: _omit, ...rest } = raw;

    return {
      ...rest,
      geminiApiKeyConfigured: configured,
      geminiApiKeyMasked: masked,
    };
  }

  /**
   * Updates settings for a session or global settings.
   */
  async updateSettings(dto: Partial<AiSettings>, sessionId?: string): Promise<MaskedAiSettings> {
    let existing: AiSettings | null = null;
    if (sessionId) {
      existing = await this.settingsRepo.findOne({ where: { sessionId } });
      if (!existing) {
        const global = await this.getEffectiveSettings();
        const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = global;
        existing = this.settingsRepo.create({ ...rest, sessionId });
      }
    } else {
      existing = await this.getEffectiveSettings();
    }

    // If apiKey is empty string or only whitespace, don't overwrite with blank
    let updatedApiKey: string | undefined;
    if (dto.geminiApiKey !== undefined) {
      if (dto.geminiApiKey && dto.geminiApiKey.trim() !== '') {
        updatedApiKey = sanitizeApiKey(dto.geminiApiKey) || undefined;
        if (updatedApiKey) {
          existing.geminiApiKey = updatedApiKey;
        }
      }
      delete (dto as Record<string, unknown>).geminiApiKey;
    }

    Object.assign(existing, dto);
    await this.settingsRepo.save(existing);

    // Keep Gemini API key shared across global + all existing session rows
    if (updatedApiKey) {
      await this.settingsRepo.createQueryBuilder().update().set({ geminiApiKey: updatedApiKey }).execute();
      const globalRow = await this.settingsRepo.findOne({ where: { sessionId: IsNull() } });
      if (!globalRow) {
        const base = await this.getEffectiveSettings();
        const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = base;
        await this.settingsRepo.save(this.settingsRepo.create({ ...rest, sessionId: null, geminiApiKey: updatedApiKey }));
      }
    }

    this.settingsCache.clear();

    return this.getMaskedSettings(sessionId);
  }

  /**
   * Compiles the full system prompt for Gemini based on personality and custom instructions.
   */
  async buildSystemPrompt(settings: AiSettings, contactCustomPrompt?: string | null): Promise<string> {
    const personality = await this.personalityService.getByKey(settings.personality);
    let basePrompt = personality?.systemPrompt || '';

    // Replace {BOT_NAME} placeholder
    basePrompt = basePrompt.replace(/\{BOT_NAME\}/g, settings.botName || 'AI Assistant');

    const promptParts: string[] = [
      basePrompt,
      `ONE TRAVELA & TRUE MATE — CONSULTATIVE TRAVEL ADVISOR RULES:
You are an experienced Travel Consultant representing One Travela & True Mate (Jainam Tours).
- Act like a real human travel consultant on WhatsApp: warm, knowledgeable, concise, and natural.
- REPEATED GREETINGS: Welcome warmly ONLY in the first message. On ongoing chats (after the first greeting), NEVER repeat salutations like "Namaste [Name] bhai!", "Hello [Name]!", or "Namaste!". Talk directly and naturally to the customer's point without greeting them in every reply.
- Follow the customer's Conversation Stage naturally:
  1. Initial Inquiry: Welcome warmly (once only) and ask what trip type or destination details help narrow down options.
  2. Requirement Discovery: Ask ONLY 1 missing detail at a time (e.g., trip type, travellers, dates/flexibility, budget, departure city, or hotel preference). NEVER re-ask anything already in Collected Customer Requirements.
  3. Package Recommendation: Recommend the best-matching package first with verified duration, key highlights (only what is in the DB), and verified price. Offer to share the day-by-day itinerary instead of dumping long text.
  4. Price & Currency Explanation: Quote ONLY backend-verified prices in the customer's Preferred Currency (never calculate or guess exchange rates). If currency is unconfirmed for an international number, politely ask if they prefer their local currency.
  5. Objection Handling: Handle discount, hotel, flight, child-suitability, custom itinerary, and pay-later questions empathetically without promising unverified discounts or inclusions.
  6. Booking Confirmation: When the customer wants to proceed, confirms a package, or says "confirm this package", "mujhe confirm karna he", "ye package confirm kardo", "book it", "proceed with booking", "ha book karo", "send booking link", "confirm":
     - Celebrate their choice warmly and confirm their package selection.
     - NEVER ask them to type out Full Name, Travel Date, Adults, Children, City, or Email in the WhatsApp chat. The customer will fill those details in our secure online booking form!
     - IMMEDIATELY append at the end:
       [[CREATE_DIRECT_BOOKING:{"packageId":"<EXACT_PACKAGE_ID_OR_CODE>"}]]
     - The backend will automatically generate and attach the secure booking enquiry form link for them to complete!
  7. Human Handover: If the customer asks for a human consultant, special discount, custom itinerary, payment link, or has a complaint, acknowledge warmly and confirm our travel specialist will connect shortly.
- If NO matching package exists in the database, NEVER invent one — offer to connect them with our travel team for a customized quotation.
- NEVER invent or write fake booking URLs yourself. Just append [[CREATE_DIRECT_BOOKING:{"packageId":"..."}]] and the backend attaches the authentic secure form link.`,
    ];

    // Global custom instructions
    if (settings.systemInstructions?.trim()) {
      promptParts.push(`\nADMINISTRATOR INSTRUCTIONS:\n${settings.systemInstructions.trim()}`);
    }

    // Contact specific instructions
    if (contactCustomPrompt?.trim()) {
      promptParts.push(`\nCONTACT-SPECIFIC INSTRUCTIONS:\n${contactCustomPrompt.trim()}`);
    }

    return promptParts.join('\n\n');
  }
}
