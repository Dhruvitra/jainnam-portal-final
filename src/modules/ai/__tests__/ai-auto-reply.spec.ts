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
import type { IncomingMessage } from '../../../engine/interfaces/whatsapp-engine.interface';

describe('AiAutoReplyService - End-to-End Scenarios', () => {
  let service: AiAutoReplyService;
  let settingsService: Partial<AiSettingsService>;
  let geminiService: Partial<GeminiService>;
  let conversationService: Partial<AiConversationService>;
  let knowledgeBaseService: Partial<KnowledgeBaseService>;
  let replyLogRepo: any;
  let usageLogRepo: any;
  let mockMessagePort: Partial<PluginMessagePort>;
  let eventsGateway: Partial<EventsGateway>;

  const defaultSettings = {
    id: 'default-settings',
    sessionId: null,
    enabled: true,
    geminiApiKey: 'AIzaSyFakeTestKey12345',
    model: 'gemini-1.5-flash',
    botName: 'OpenWA Assistant',
    personality: 'friendly',
    systemInstructions: null,
    defaultLanguage: 'auto',
    temperature: 0.7,
    maxTokens: 500,
    contextLength: 10,
    replyDelaySeconds: 0,
    rateLimitPerMinute: 10,
    dailyLimit: 500,
    ignoreGroups: true,
    allowlistOnly: false,
    fallbackMessage: 'I am currently unable to process your request. Please try again later.',
    unsupportedTypeMessage: 'Currently I can understand and reply to text messages best.',
  };

  beforeEach(async () => {
    mockMessagePort = {
      sendText: jest.fn().mockResolvedValue({ id: 'sent-msg-id', status: 'sent' }),
    };

    settingsService = {
      getEffectiveSettings: jest.fn().mockResolvedValue({ ...defaultSettings }),
      buildSystemPrompt: jest.fn().mockResolvedValue('You are OpenWA AI Assistant. Always be polite and helpful.'),
    };

    geminiService = {
      generateResponse: jest.fn().mockImplementation(async (opts: GeminiGenerateOptions) => {
        if (opts.message.includes('તમે શું કરી શકો છો?') || opts.message.toLowerCase().includes('gujarati')) {
          return {
            text: 'હા, ચોક્કસ! હું એક AI આસિસ્ટન્ટ છું અને તમારા પ્રશ્નોના ઉત્તર આપી શકું છું.',
            tokensUsed: 42,
            model: 'gemini-1.5-flash',
            latencyMs: 120,
          };
        }
        return {
          text: 'Hello! How can I assist you today?',
          tokensUsed: 25,
          model: 'gemini-1.5-flash',
          latencyMs: 95,
        };
      }),
    };

    conversationService = {
      getOrCreateConversation: jest.fn().mockImplementation(async (sessionId: string, chatId: string) => ({
        id: `conv-${chatId}`,
        sessionId,
        chatId,
        contactName: 'Test Contact',
        status: 'active',
        totalMessages: 0,
        totalTokensUsed: 0,
      })),
      getOrCreateContactSettings: jest.fn().mockImplementation(async (sessionId: string, chatId: string) => ({
        id: `contact-setting-${chatId}`,
        sessionId,
        chatId,
        contactName: 'Test User',
        enabled: true,
        aiPaused: false,
        pausedReason: null,
        isAllowlisted: false,
        isBlocklisted: false,
        customPrompt: null,
      })),
      getGeminiHistory: jest.fn().mockResolvedValue([]),
      getMessages: jest.fn().mockResolvedValue({ messages: [], total: 0 }),
      recordMessage: jest.fn().mockResolvedValue({ id: 'recorded-msg-id' }),
      updateContactSettings: jest.fn().mockResolvedValue({}),
      pauseAiForContact: jest.fn().mockImplementation(async (sessionId: string, chatId: string, reason: string) => ({
        sessionId,
        chatId,
        aiPaused: true,
        pausedReason: reason,
      })),
      resumeAiForContact: jest.fn().mockImplementation(async (sessionId: string, chatId: string) => ({
        sessionId,
        chatId,
        aiPaused: false,
        pausedReason: null,
      })),
    };

    knowledgeBaseService = {
      getActiveKnowledgeContext: jest.fn().mockResolvedValue(''),
    };

    replyLogRepo = {
      create: jest.fn().mockImplementation((val) => val),
      save: jest.fn().mockImplementation(async (val) => val),
      count: jest.fn().mockResolvedValue(0),
    };

    const qbMock = {
      update: jest.fn().mockReturnThis(),
      set: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      execute: jest.fn().mockResolvedValue({}),
    };

    usageLogRepo = {
      findOne: jest.fn().mockResolvedValue({
        id: 'usage-1',
        sessionId: 'session-main',
        date: new Date().toISOString().slice(0, 10),
        requestCount: 0,
        tokenCount: 0,
        errorCount: 0,
      }),
      create: jest.fn().mockImplementation((val) => val),
      save: jest.fn().mockImplementation(async (val) => val),
      createQueryBuilder: jest.fn().mockReturnValue(qbMock),
    };

    eventsGateway = {
      server: { emit: jest.fn() } as any,
    };

    const moduleRefMock = {
      get: jest.fn().mockImplementation((token) => {
        if (token === PLUGIN_MESSAGE_PORT) return mockMessagePort;
        return null;
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AiAutoReplyService,
        { provide: ModuleRef, useValue: moduleRefMock },
        { provide: AiSettingsService, useValue: settingsService },
        { provide: GeminiService, useValue: geminiService },
        { provide: AiConversationService, useValue: conversationService },
        { provide: KnowledgeBaseService, useValue: knowledgeBaseService },
        { provide: getRepositoryToken(AiReplyLog, 'data'), useValue: replyLogRepo },
        { provide: getRepositoryToken(AiUsageLog, 'data'), useValue: usageLogRepo },
        { provide: EventsGateway, useValue: eventsGateway },
      ],
    }).compile();

    service = module.get<AiAutoReplyService>(AiAutoReplyService);
  });

  // TEST 1: A contact sends "Hi". Expected: Gemini generates a greeting and OpenWA sends it.
  it('TEST 1: Inbound "Hi" generates Gemini greeting and sends via WhatsApp', async () => {
    const inbound: IncomingMessage = {
      id: 'msg-test-1',
      chatId: '919876543210@s.whatsapp.net',
      body: 'Hi',
      fromMe: false,
      isGroup: false,
      type: 'text',
      timestamp: Math.floor(Date.now() / 1000),
    };

    await service.evaluateInbound('session-main', inbound);

    expect(geminiService.generateResponse).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'Hi',
      }),
    );
    expect(mockMessagePort.sendText).toHaveBeenCalledWith(
      'session-main',
      expect.objectContaining({
        chatId: '919876543210@s.whatsapp.net',
        text: 'Hello! How can I assist you today?',
      }),
    );
    expect(conversationService.recordMessage).toHaveBeenCalled();
    expect(replyLogRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'success',
      }),
    );
  });

  // TEST 2: A contact sends a Gujarati message. Expected: AI replies in Gujarati.
  it('TEST 2: Inbound Gujarati message receives fluent Gujarati response', async () => {
    const inbound: IncomingMessage = {
      id: 'msg-test-2',
      chatId: '919876543210@s.whatsapp.net',
      body: 'તમે શું કરી શકો છો?',
      fromMe: false,
      isGroup: false,
      type: 'text',
      timestamp: Math.floor(Date.now() / 1000),
    };

    await service.evaluateInbound('session-main', inbound);

    expect(mockMessagePort.sendText).toHaveBeenCalledWith(
      'session-main',
      expect.objectContaining({
        chatId: '919876543210@s.whatsapp.net',
        text: expect.stringContaining('હા, ચોક્કસ!'),
      }),
    );
  });

  // TEST 3: A different contact sends a message. Expected: Separate conversation context.
  it('TEST 3: Multi-conversation isolation between distinct contacts', async () => {
    const contactA: IncomingMessage = {
      id: 'msg-contact-a',
      chatId: '911111111111@s.whatsapp.net',
      body: 'Hello from User A',
      fromMe: false,
      isGroup: false,
      type: 'text',
      timestamp: Math.floor(Date.now() / 1000),
    };

    const contactB: IncomingMessage = {
      id: 'msg-contact-b',
      chatId: '912222222222@s.whatsapp.net',
      body: 'Hello from User B',
      fromMe: false,
      isGroup: false,
      type: 'text',
      timestamp: Math.floor(Date.now() / 1000),
    };

    await service.evaluateInbound('session-main', contactA);
    await service.evaluateInbound('session-main', contactB);

    expect(conversationService.getOrCreateConversation).toHaveBeenCalledWith(
      'session-main',
      '911111111111@s.whatsapp.net',
      undefined,
    );
    expect(conversationService.getOrCreateConversation).toHaveBeenCalledWith(
      'session-main',
      '912222222222@s.whatsapp.net',
      undefined,
    );
    expect(mockMessagePort.sendText).toHaveBeenCalledTimes(2);
  });

  // TEST 4: Context-aware multi-turn replies and message history
  it('TEST 4: Multi-turn context is provided to Gemini across successive messages', async () => {
    (conversationService.getGeminiHistory as jest.Mock).mockResolvedValue([
      { role: 'user', text: 'My name is Raj' },
      { role: 'model', text: 'Nice to meet you, Raj!' },
      { role: 'user', text: 'What is my name?' },
    ]);

    const inbound: IncomingMessage = {
      id: 'msg-turn-2',
      chatId: '919876543210@s.whatsapp.net',
      body: 'What is my name?',
      fromMe: false,
      isGroup: false,
      type: 'text',
      timestamp: Math.floor(Date.now() / 1000),
    };

    await service.evaluateInbound('session-main', inbound);

    expect(geminiService.generateResponse).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'What is my name?',
        history: expect.arrayContaining([
          { role: 'user', text: 'My name is Raj' },
          { role: 'model', text: 'Nice to meet you, Raj!' },
        ]),
      }),
    );
  });

  // TEST 5: Administrator disables AI for one contact. Expected: No automatic AI reply.
  it('TEST 5: Disabled contact receives no automatic AI reply', async () => {
    (conversationService.getOrCreateContactSettings as jest.Mock).mockResolvedValue({
      id: 'contact-setting-disabled',
      chatId: '919999999999@s.whatsapp.net',
      sessionId: 'session-main',
      enabled: false,
      aiPaused: false,
    });

    const inbound: IncomingMessage = {
      id: 'msg-disabled-contact',
      chatId: '919999999999@s.whatsapp.net',
      body: 'Are you there?',
      fromMe: false,
      isGroup: false,
      type: 'text',
      timestamp: Math.floor(Date.now() / 1000),
    };

    await service.evaluateInbound('session-main', inbound);

    expect(geminiService.generateResponse).not.toHaveBeenCalled();
    expect(mockMessagePort.sendText).not.toHaveBeenCalled();
  });

  // TEST 6: Human Takeover: Administrator manual reply pauses AI for the contact
  it('TEST 6: Human operator manual reply pauses AI auto-replies for the conversation', async () => {
    const humanOutgoing: IncomingMessage = {
      id: 'msg-human-out',
      chatId: '919876543210@s.whatsapp.net',
      body: 'Hello, this is human support. I am taking over.',
      fromMe: true, // Outgoing message from operator
      isGroup: false,
      type: 'text',
      timestamp: Math.floor(Date.now() / 1000),
    };

    // Human sends message
    await service.evaluateInbound('session-main', humanOutgoing);

    expect(conversationService.pauseAiForContact).toHaveBeenCalledWith(
      'session-main',
      '919876543210@s.whatsapp.net',
      'human_takeover',
    );

    // Subsequent incoming message from contact arrives while paused
    (conversationService.getOrCreateContactSettings as jest.Mock).mockResolvedValue({
      id: 'contact-setting-paused',
      chatId: '919876543210@s.whatsapp.net',
      sessionId: 'session-main',
      enabled: true,
      aiPaused: true,
      pausedReason: 'human_takeover',
    });

    const followUpInbound: IncomingMessage = {
      id: 'msg-after-takeover',
      chatId: '919876543210@s.whatsapp.net',
      body: 'Can you hear me?',
      fromMe: false,
      isGroup: false,
      type: 'text',
      timestamp: Math.floor(Date.now() / 1000),
    };

    await service.evaluateInbound('session-main', followUpInbound);

    // AI must NOT reply while human takeover is active
    expect(geminiService.generateResponse).not.toHaveBeenCalled();
    expect(mockMessagePort.sendText).not.toHaveBeenCalled();
  });

  // TEST 7: Gemini API unavailable or rate limited. Expected: Graceful fallback message.
  it('TEST 7: Gemini API error triggers safe fallback message without server crash', async () => {
    (geminiService.generateResponse as jest.Mock).mockRejectedValue(
      new Error('429 Resource has been exhausted (e.g. check quota)'),
    );

    const inbound: IncomingMessage = {
      id: 'msg-gemini-fail',
      chatId: '919876543210@s.whatsapp.net',
      body: 'Please calculate this complex math problem',
      fromMe: false,
      isGroup: false,
      type: 'text',
      timestamp: Math.floor(Date.now() / 1000),
    };

    await service.evaluateInbound('session-main', inbound);

    expect(mockMessagePort.sendText).toHaveBeenCalledWith(
      'session-main',
      expect.objectContaining({
        chatId: '919876543210@s.whatsapp.net',
        text: defaultSettings.fallbackMessage,
      }),
    );
    expect(replyLogRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'failed',
        errorMessage: expect.stringContaining('429 Resource has been exhausted'),
      }),
    );
  });

  // TEST 8: WhatsApp delivery failure handled gracefully
  it('TEST 8: WhatsApp delivery failure logs error without unhandled exception', async () => {
    (mockMessagePort.sendText as jest.Mock).mockRejectedValue(
      new Error('WhatsApp session disconnected / socket closed'),
    );

    const inbound: IncomingMessage = {
      id: 'msg-wa-disconnected',
      chatId: '919876543210@s.whatsapp.net',
      body: 'Hello',
      fromMe: false,
      isGroup: false,
      type: 'text',
      timestamp: Math.floor(Date.now() / 1000),
    };

    await expect(service.evaluateInbound('session-main', inbound)).resolves.not.toThrow();
    expect(replyLogRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'failed',
      }),
    );
  });

  // TEST 9: Duplicate webhook/event arrives. Expected: Idempotency deduplication skips second reply.
  it('TEST 9: Duplicate message ID is skipped by deduplication engine', async () => {
    const inbound: IncomingMessage = {
      id: 'msg-duplicate-unique-id-999',
      chatId: '919876543210@s.whatsapp.net',
      body: 'Hello first time',
      fromMe: false,
      isGroup: false,
      type: 'text',
      timestamp: Math.floor(Date.now() / 1000),
    };

    // First arrival
    await service.evaluateInbound('session-main', inbound);
    expect(mockMessagePort.sendText).toHaveBeenCalledTimes(1);

    // Duplicate arrival (same WhatsApp message ID)
    await service.evaluateInbound('session-main', inbound);

    // Message port should NOT be called a second time
    expect(mockMessagePort.sendText).toHaveBeenCalledTimes(1);
    expect(geminiService.generateResponse).toHaveBeenCalledTimes(1);
  });

  // TEST 10: Inbound voice/audio message is sent to Gemini multimodal audioData and replied
  it('TEST 10: Inbound voice/audio message passes normalized audioData to Gemini and replies', async () => {
    const inboundAudio: IncomingMessage = {
      id: 'msg-voice-001',
      from: '919876543210@c.us',
      to: '919000000000@c.us',
      chatId: '919876543210@c.us',
      body: '',
      fromMe: false,
      isGroup: false,
      type: 'voice',
      timestamp: Math.floor(Date.now() / 1000),
      media: {
        mimetype: 'audio/ogg; codecs=opus',
        data: 'T2dnUwACAAAAAAAAAABtestBase64Audio==',
      },
    };

    await service.evaluateInbound('session-main', inboundAudio);

    expect(geminiService.generateResponse).toHaveBeenCalledWith(
      expect.objectContaining({
        audioData: {
          mimeType: 'audio/ogg',
          base64: 'T2dnUwACAAAAAAAAAABtestBase64Audio==',
        },
      }),
    );
    expect(mockMessagePort.sendText).toHaveBeenCalledTimes(1);
  });
});
