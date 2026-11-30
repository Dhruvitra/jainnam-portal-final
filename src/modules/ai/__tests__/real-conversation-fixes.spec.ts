import { Test, TestingModule } from '@nestjs/testing';
import { ModuleRef } from '@nestjs/core';
import { getRepositoryToken } from '@nestjs/typeorm';
import { AiAutoReplyService } from '../services/ai-auto-reply.service';
import { AiSettingsService } from '../services/ai-settings.service';
import { GeminiService, type GeminiGenerateOptions } from '../services/gemini.service';
import { AiConversationService } from '../services/ai-conversation.service';
import { KnowledgeBaseService } from '../services/knowledge-base.service';
import { AiReplyLog } from '../entities/ai-reply-log.entity';
import { AiUsageLog } from '../entities/ai-usage-log.entity';
import { PLUGIN_MESSAGE_PORT, type PluginMessagePort } from '../../../core/plugins/plugin-host-ports';
import { EventsGateway } from '../../events/events.gateway';
import { CrmContactsService } from '../../crm/services/crm-contacts.service';
import { TravelPackagesService } from '../../crm/services/travel-packages.service';
import { extractTravelRequirements } from '../../crm/services/travel-requirement-extractor';
import { detectConsultantStage, validateConsultantReply } from '../services/travel-consultant-context.util';
import type { IncomingMessage } from '../../../engine/interfaces/whatsapp-engine.interface';

describe('Real WhatsApp Conversation Bug Fixes (Issues A–E & Scenarios 1–10)', () => {
  let service: AiAutoReplyService;
  let geminiService: { generateResponse: jest.Mock };
  let conversationService: any;
  let mockMessagePort: Partial<PluginMessagePort>;
  let crmContactsService: any;
  let travelPackagesService: any;
  let contactSettingsState: Record<string, any>;
  let crmContactState: Record<string, any>;

  const makeInbound = (id: string, body: string): IncomingMessage => ({
    id,
    chatId: '216745759494255@lid',
    body,
    fromMe: false,
    isGroup: false,
    type: 'text',
    timestamp: Math.floor(Date.now() / 1000),
  });

  beforeEach(async () => {
    contactSettingsState = {
      id: 'cs-1',
      sessionId: 'sess-1',
      chatId: '216745759494255@lid',
      contactName: 'Dev',
      enabled: true,
      aiPaused: false,
      pausedReason: 'human_requested', // Stale pausedReason from previous cycle!
      pausedAt: new Date(Date.now() - 86_400_000),
      isAllowlisted: false,
      isBlocklisted: false,
      customPrompt: null,
      preferredLanguage: null,
    };

    crmContactState = {
      id: 'crm-1',
      name: 'Dhruvik',
      whatsappNumber: '919660212939',
      preferredCurrency: 'INR',
      currency: 'INR',
      destination: 'Udaipur',
      travelStartDate: '2026-11-11',
      tripDuration: '4 Nights / 5 Days',
      budget: 11111,
      adults: 1,
      children: 0,
      hotelPreference: '4 Star',
      leadStatus: 'hot',
      aiEnabled: true,
      optOut: false,
    };

    mockMessagePort = {
      sendText: jest.fn().mockResolvedValue({ id: 'out-1', status: 'sent' }),
    };

    geminiService = {
      generateResponse: jest.fn().mockImplementation(async (opts: GeminiGenerateOptions) => {
        const sys = opts.systemPrompt || '';
        const msg = opts.message.trim().toLowerCase();
        // Simulate Gemini echoing "hi" if not guarded, or returning Gujarati when instructed
        if (msg === 'hi' && sys.includes('GUJARATI SCRIPT')) {
          return { text: 'નમસ્તે! 😊 જણાવો, હું તમારી કેવી રીતે મદદ કરી શકું?', tokensUsed: 20, model: 'gemini', latencyMs: 50 };
        }
        if (sys.includes('Total Active=14')) {
          return {
            text: 'અમારી પાસે હાલમાં કુલ 14 Active Travel Packages ઉપલબ્ધ છે. 😊',
            tokensUsed: 30,
            model: 'gemini',
            latencyMs: 60,
          };
        }
        return { text: 'Hello! How can I assist you with your travel plans today?', tokensUsed: 20, model: 'gemini', latencyMs: 50 };
      }),
    };

    conversationService = {
      getOrCreateConversation: jest.fn().mockResolvedValue({ id: 'conv-1', sessionId: 'sess-1', chatId: '216745759494255@lid' }),
      getOrCreateContactSettings: jest.fn().mockImplementation(async () => ({ ...contactSettingsState })),
      updateContactSettings: jest.fn().mockImplementation(async (_s: string, _c: string, patch: Record<string, any>) => {
        Object.assign(contactSettingsState, patch);
        return { ...contactSettingsState };
      }),
      pauseAiForContact: jest.fn().mockImplementation(async (_s: string, _c: string, reason: string) => {
        contactSettingsState.aiPaused = true;
        contactSettingsState.pausedReason = reason;
        return { ...contactSettingsState };
      }),
      recordMessage: jest.fn().mockResolvedValue({ id: 'm-1' }),
      getGeminiHistory: jest.fn().mockResolvedValue([
        { role: 'user', text: 'I want Udaipur 4N/5D' },
        { role: 'model', text: 'Here is Udaipur info' },
      ]),
    };

    crmContactsService = {
      findOrCreateFromWhatsApp: jest.fn().mockImplementation(async () => ({ contact: { ...crmContactState }, created: false })),
      applyAiExtractedRequirements: jest.fn().mockImplementation(async () => ({ ...crmContactState })),
      createNotification: jest.fn().mockResolvedValue({}),
      update: jest.fn().mockResolvedValue({}),
    };

    travelPackagesService = {
      getTotalPackageCount: jest.fn().mockResolvedValue({ total: 14, domestic: 9, international: 5, corporate: 0 }),
      getAllActivePackages: jest.fn().mockResolvedValue({
        items: [{ id: 'p-1', packageCode: 'JT-1', name: 'Kashmir Delight', destination: 'Kashmir', duration: '5N/6D', startingPrice: 25000, pricePerPerson: 25000 }],
        total: 14,
        page: 1,
        pageSize: 8,
        totalPages: 2,
      }),
      getPackagesByDestination: jest.fn().mockResolvedValue({
        items: [{ id: 'p-ud', packageCode: 'JT-UD', name: 'Udaipur Royal', destination: 'Udaipur', duration: '3N/4D', startingPrice: 12000, pricePerPerson: 12000 }],
        total: 1,
        page: 1,
        pageSize: 8,
        totalPages: 1,
      }),
      searchPackagesForAi: jest.fn().mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 8, totalPages: 1 }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AiAutoReplyService,
        { provide: ModuleRef, useValue: { get: (token: unknown) => (token === PLUGIN_MESSAGE_PORT ? mockMessagePort : null) } },
        {
          provide: AiSettingsService,
          useValue: {
            getEffectiveSettings: jest.fn().mockResolvedValue({
              enabled: true,
              geminiApiKey: 'test-key',
              model: 'gemini-flash-lite-latest',
              personality: 'travel_consultant',
              contextLength: 10,
              replyDelaySeconds: 0,
              rateLimitPerMinute: 20,
              dailyLimit: 500,
              ignoreGroups: true,
              allowlistOnly: false,
              fallbackMessage: 'Fallback',
            }),
            buildSystemPrompt: jest.fn().mockResolvedValue('You are One Travela Travel Consultant.'),
          },
        },
        { provide: GeminiService, useValue: geminiService },
        { provide: AiConversationService, useValue: conversationService },
        { provide: KnowledgeBaseService, useValue: { getActiveKnowledgeContext: jest.fn().mockResolvedValue('') } },
        { provide: getRepositoryToken(AiReplyLog, 'data'), useValue: { create: (v: any) => v, save: jest.fn() } },
        {
          provide: getRepositoryToken(AiUsageLog, 'data'),
          useValue: {
            findOne: jest.fn().mockResolvedValue({ requestCount: 0 }),
            create: (v: any) => v,
            save: jest.fn(),
            createQueryBuilder: () => ({ update: () => ({ set: () => ({ where: () => ({ execute: jest.fn() }) }) }) }),
          },
        },
        { provide: EventsGateway, useValue: { server: { emit: jest.fn() } } },
        { provide: CrmContactsService, useValue: crmContactsService },
        { provide: TravelPackagesService, useValue: travelPackagesService },
      ],
    }).compile();

    service = module.get(AiAutoReplyService);
  });

  it('Test 1 & Issue A: "Hi" resets stale pausedReason, never triggers handover, and strips hallucinated handover text', async () => {
    geminiService.generateResponse.mockResolvedValueOnce({
      text: 'Tamari direct human travel specialist sathe vate karva ni request malele j che.',
      tokensUsed: 15,
      model: 'gemini',
      latencyMs: 30,
    });

    await service.evaluateInbound('sess-1', makeInbound('m-1', 'Hi'));

    expect(contactSettingsState.pausedReason).toBeNull();
    expect(conversationService.pauseAiForContact).not.toHaveBeenCalled();
    expect(travelPackagesService.searchPackagesForAi).not.toHaveBeenCalled();
    expect(mockMessagePort.sendText).toHaveBeenCalledWith(
      'sess-1',
      expect.objectContaining({
        text: expect.stringContaining('Welcome to One Travela & True Mate'),
      }),
    );
  });

  it('Test 2 & Test 3 (Issue B): "Total package" and "Tamari pase total ketala package che?" classify as TOTAL_PACKAGE_COUNT and query DB count without Udaipur hijack', async () => {
    const extAmbiguous = extractTravelRequirements('Total package');
    expect(extAmbiguous.intent).toBe('TOTAL_PACKAGE_COUNT');
    expect(extAmbiguous.isAmbiguousTotalPackage).toBe(true);

    const extExact = extractTravelRequirements('Tamari pase total ketala package che?');
    expect(extExact.intent).toBe('TOTAL_PACKAGE_COUNT');
    expect(extExact.packageQueryType).toBe('count');
    expect(extExact.handoverReason).toBeUndefined();

    await service.evaluateInbound('sess-1', makeInbound('m-2', 'Tamari pase total ketala package che?'));

    expect(travelPackagesService.getTotalPackageCount).toHaveBeenCalled();
    expect(travelPackagesService.getAllActivePackages).toHaveBeenCalledWith(1, 8);
    expect(geminiService.generateResponse).toHaveBeenCalledWith(
      expect.objectContaining({
        systemPrompt: expect.stringContaining('Total Active=14'),
      }),
    );
    expect(mockMessagePort.sendText).toHaveBeenCalledWith(
      'sess-1',
      expect.objectContaining({
        text: expect.stringContaining('14'),
      }),
    );
  });

  it('Test 4: "Badha package batavo." classifies as ALL_PACKAGES_LIST and retrieves paginated catalogue', async () => {
    const ext = extractTravelRequirements('Badha package batavo.');
    expect(ext.intent).toBe('ALL_PACKAGES_LIST');
    expect(ext.packageQueryType).toBe('catalogue');

    await service.evaluateInbound('sess-1', makeInbound('m-3', 'Badha package batavo.'));
    expect(travelPackagesService.getAllActivePackages).toHaveBeenCalledWith(1, 8);
  });

  it('Test 5 & Test 6 (Issue C & D): "Tu mari sathe gujarati text vat kare" persists gujarati script, and "Hi" never echoes "hi"', async () => {
    await service.evaluateInbound('sess-1', makeInbound('m-4', 'Tu mari sathe gujarati text vat kare'));
    expect(contactSettingsState.preferredLanguage).toBe('gu');

    // Simulate Gemini echoing just "hi" on the next greeting
    geminiService.generateResponse.mockResolvedValueOnce({ text: 'hi', tokensUsed: 2, model: 'gemini', latencyMs: 10 });
    await service.evaluateInbound('sess-1', makeInbound('m-5', 'Hi'));

    expect(mockMessagePort.sendText).toHaveBeenLastCalledWith(
      'sess-1',
      expect.objectContaining({
        text: expect.stringContaining('નમસ્તે'),
      }),
    );
  });

  it('Test 7: "Mane human sathe vaat karvi che." triggers actual human handover and pauses AI', async () => {
    const ext = extractTravelRequirements('Mane human sathe vaat karvi che.');
    expect(ext.intent).toBe('HUMAN_REQUEST');
    expect(ext.handoverReason).toBe('human_requested');

    await service.evaluateInbound('sess-1', makeInbound('m-6', 'Mane human sathe vaat karvi che.'));
    expect(conversationService.pauseAiForContact).toHaveBeenCalledWith('sess-1', '216745759494255@lid', 'human_requested');
  });

  it('Test 8: "Udaipur package details aapo." routes to DESTINATION_PACKAGE_SEARCH for Udaipur', async () => {
    const ext = extractTravelRequirements('Udaipur package details aapo.');
    expect(ext.intent).toBe('DESTINATION_PACKAGE_SEARCH');
    expect(ext.destination).toBe('Udaipur');
    expect(ext.packageQueryType).toBe('destination_all');

    await service.evaluateInbound('sess-1', makeInbound('m-7', 'Udaipur package details aapo.'));
    expect(travelPackagesService.getPackagesByDestination).toHaveBeenCalledWith('Udaipur', 1, 8);
  });

  it('Test 9: Unrelated general question after Udaipur enquiry does not search Udaipur or force Udaipur stage', async () => {
    const ext = extractTravelRequirements('Do you provide visa assistance?');
    expect(ext.intent).toBe('GENERAL_TRAVEL_QUERY');

    const stageState = detectConsultantStage({
      contact: crmContactState,
      extracted: ext,
      historyCount: 6,
      hasMatchedPackages: false,
    });
    expect(stageState.nextSuggestedQuestion).toBeNull();

    await service.evaluateInbound('sess-1', makeInbound('m-8', 'Do you provide visa assistance?'));
    expect(travelPackagesService.searchPackagesForAi).toHaveBeenCalledWith(
      expect.objectContaining({
        destination: undefined,
      }),
    );
  });

  it('Test 10 (Issue E): Conflicting trip dates and duration (4N/5D vs 11 Nov to 15 Dec 2026) flags dateDurationConflict and prompts clarification', async () => {
    const ext = extractTravelRequirements('4 Nights 5 Days from 11 November to 15 December 2026');
    expect(ext.travelStartDate).toBe('11 November');
    expect(ext.returnDate).toBe('15 December 2026');
    expect(ext.tripDuration).toBe('4 Nights / 5 Days');
    expect(ext.dateDurationConflict).toBeDefined();
    expect(ext.dateDurationConflict?.rangeNights).toBe(34);

    await service.evaluateInbound('sess-1', makeInbound('m-9', '4 Nights 5 Days from 11 November to 15 December 2026'));
    expect(geminiService.generateResponse).toHaveBeenCalledWith(
      expect.objectContaining({
        systemPrompt: expect.stringContaining('DATE/DURATION CONFLICT DETECTED'),
      }),
    );
  });

  it('validateConsultantReply rejects echo "hi" and empty strings cleanly', () => {
    expect(validateConsultantReply('hi', true, { incomingText: 'Hi', intent: 'GREETING', preferredLanguage: 'gu' })).toContain('નમસ્તે');
    expect(validateConsultantReply('', false, { incomingText: 'Hi', intent: 'GREETING', preferredLanguage: 'en' })).toContain('Welcome to One Travela');
  });
});

