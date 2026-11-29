import {
  Controller,
  Get,
  Put,
  Post,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  BadRequestException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { RequireRole } from '../auth/decorators/auth.decorators';
import { ApiKeyRole } from '../auth/entities/api-key.entity';
import { AiSettingsService, MaskedAiSettings } from './services/ai-settings.service';
import { AiPersonalityService } from './services/ai-personality.service';
import { AiConversationService } from './services/ai-conversation.service';
import { KnowledgeBaseService } from './services/knowledge-base.service';
import { GeminiService } from './services/gemini.service';
import { AiAutoReplyService } from './services/ai-auto-reply.service';
import {
  UpdateAiSettingsDto,
  UpdatePersonalityDto,
  UpdateContactAiDto,
  CreateKnowledgeBaseDto,
  UpdateKnowledgeBaseDto,
  ManualReplyDto,
  TestGeminiDto,
} from './dto/ai.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AiReplyLog } from './entities/ai-reply-log.entity';
import { AiUsageLog } from './entities/ai-usage-log.entity';
import { AiConversation } from './entities/ai-conversation.entity';
import { ContactAiSettings } from './entities/contact-ai-settings.entity';
import { Session } from '../session/entities/session.entity';
import { Message, MessageDirection, MessageStatus } from '../message/entities/message.entity';
import { LidMapping } from '../../engine/identity/lid-mapping.entity';
import { PLUGIN_MESSAGE_PORT, type PluginMessagePort } from '../../core/plugins/plugin-host-ports';
import { ModuleRef } from '@nestjs/core';

@ApiTags('ai')
@Controller('ai')
export class AiController {
  private messagePort?: PluginMessagePort;

  constructor(
    private readonly moduleRef: ModuleRef,
    private readonly settingsService: AiSettingsService,
    private readonly personalityService: AiPersonalityService,
    private readonly conversationService: AiConversationService,
    private readonly knowledgeBaseService: KnowledgeBaseService,
    private readonly geminiService: GeminiService,
    private readonly autoReplyService: AiAutoReplyService,
    @InjectRepository(AiReplyLog, 'data')
    private readonly replyLogRepo: Repository<AiReplyLog>,
    @InjectRepository(AiUsageLog, 'data')
    private readonly usageLogRepo: Repository<AiUsageLog>,
    @InjectRepository(AiConversation, 'data')
    private readonly convRepo: Repository<AiConversation>,
    @InjectRepository(ContactAiSettings, 'data')
    private readonly contactRepo: Repository<ContactAiSettings>,
    @InjectRepository(Session, 'data')
    private readonly sessionRepo: Repository<Session>,
    @InjectRepository(Message, 'data')
    private readonly messageRepo: Repository<Message>,
    @InjectRepository(LidMapping, 'data')
    private readonly lidRepo: Repository<LidMapping>,
  ) {}

  // ==================== STATS & OVERVIEW ====================

  @Get('stats')
  @RequireRole(ApiKeyRole.VIEWER)
  @ApiOperation({ summary: 'Get real-time AI and WhatsApp statistics' })
  async getStats(@Query('sessionId') sessionId?: string) {
    const today = new Date().toISOString().slice(0, 10);

    // 1. Sessions count
    const totalSessions = await this.sessionRepo.count();
    const connectedSessions = await this.sessionRepo.count({
      where: { status: 'ready' as any },
    });

    // 2. Contacts count
    const totalContacts = await this.contactRepo.count();

    // 3. Incoming & pending messages
    const totalIncoming = await this.messageRepo.count({
      where: { direction: MessageDirection.INCOMING },
    });
    const pendingMessages = await this.messageRepo.count({
      where: { status: MessageStatus.PENDING },
    });

    // 4. AI Replies count
    const totalAiReplies = await this.replyLogRepo.count({
      where: { status: 'success' },
    });
    const failedReplies = await this.replyLogRepo.count({
      where: { status: 'failed' },
    });

    // 5. Active conversations
    const activeConversations = await this.convRepo.count({
      where: { status: 'active' },
    });

    // 6. Today's usage
    const usageQb = this.usageLogRepo.createQueryBuilder('u').where('u.date = :today', { today });
    if (sessionId) {
      usageQb.andWhere('u.sessionId = :sessionId', { sessionId });
    }
    const todayUsages = await usageQb.getMany();
    const requestsToday = todayUsages.reduce((acc, u) => acc + (u.requestCount || 0), 0);
    const tokensToday = todayUsages.reduce((acc, u) => acc + (u.tokenCount || 0), 0);
    const errorsToday = todayUsages.reduce((acc, u) => acc + (u.errorCount || 0), 0);

    // 7. Settings check
    const settings = await this.settingsService.getEffectiveSettings(sessionId);
    const apiKeyConfigured = Boolean(
      (settings.geminiApiKey && settings.geminiApiKey.trim()) || process.env.GEMINI_API_KEY,
    );

    return {
      connectedSessions,
      totalSessions,
      totalContacts,
      totalIncoming,
      totalAiReplies,
      failedReplies,
      activeConversations,
      pendingMessages,
      requestsToday,
      tokensToday,
      errorsToday,
      aiEnabled: settings.enabled,
      apiKeyConfigured,
      currentModel: settings.model,
      currentPersonality: settings.personality,
      defaultLanguage: settings.defaultLanguage,
    };
  }

  // ==================== SETTINGS ====================

  @Get('settings')
  @RequireRole(ApiKeyRole.VIEWER)
  @ApiOperation({ summary: 'Get masked AI settings' })
  async getSettings(@Query('sessionId') sessionId?: string): Promise<MaskedAiSettings> {
    return this.settingsService.getMaskedSettings(sessionId);
  }

  @Put('settings')
  @RequireRole(ApiKeyRole.OPERATOR)
  @ApiOperation({ summary: 'Update AI settings' })
  async updateSettings(
    @Body() dto: UpdateAiSettingsDto,
    @Query('sessionId') sessionId?: string,
  ): Promise<MaskedAiSettings> {
    return this.settingsService.updateSettings(dto, sessionId);
  }

  // ==================== PERSONALITIES ====================

  @Get('personalities')
  @RequireRole(ApiKeyRole.VIEWER)
  @ApiOperation({ summary: 'List all AI personalities' })
  async getPersonalities() {
    return this.personalityService.getAll();
  }

  @Put('personalities/:key')
  @RequireRole(ApiKeyRole.OPERATOR)
  @ApiOperation({ summary: 'Update an AI personality preset' })
  async updatePersonality(@Param('key') key: string, @Body() dto: UpdatePersonalityDto) {
    return this.personalityService.updatePersonality(key, dto);
  }

  // ==================== CONVERSATIONS ====================

  @Get('conversations')
  @RequireRole(ApiKeyRole.VIEWER)
  @ApiOperation({ summary: 'List AI conversations' })
  async listConversations(
    @Query('sessionId') sessionId?: string,
    @Query('whatsappAccountId') whatsappAccountId?: string,
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('take') take?: string,
    @Query('skip') skip?: string,
  ) {
    return this.conversationService.listConversations({
      sessionId,
      whatsappAccountId,
      search,
      status,
      take: take ? parseInt(take, 10) : 20,
      skip: skip ? parseInt(skip, 10) : 0,
    });
  }

  @Get('conversations/:chatId/messages')
  @RequireRole(ApiKeyRole.VIEWER)
  @ApiOperation({ summary: 'Get messages for a conversation' })
  async getConversationMessages(
    @Param('chatId') chatId: string,
    @Query('sessionId') sessionId: string,
    @Query('take') take?: string,
    @Query('skip') skip?: string,
  ) {
    if (!sessionId) {
      throw new BadRequestException('sessionId is required');
    }
    const contact = await this.conversationService.getOrCreateContactSettings(sessionId, chatId);
    const messagesData = await this.conversationService.getMessages(
      sessionId,
      chatId,
      take ? parseInt(take, 10) : 50,
      skip ? parseInt(skip, 10) : 0,
    );
    return {
      contact,
      ...messagesData,
    };
  }

  @Post('conversations/:chatId/messages')
  @RequireRole(ApiKeyRole.OPERATOR)
  @ApiOperation({ summary: 'Manually send a message to contact from admin dashboard' })
  async manualReply(@Param('chatId') chatId: string, @Body() dto: ManualReplyDto) {
    const { sessionId, text } = dto;
    if (!sessionId || !text?.trim()) {
      throw new BadRequestException('sessionId and text are required');
    }

    const port = this.resolveMessagePort();
    if (!port) {
      throw new BadRequestException('WhatsApp message port is not available');
    }

    // Send via WhatsApp
    const result = await port.sendText(sessionId, { chatId, text: text.trim() });

    // Handle human takeover (pauses AI and saves message)
    await this.autoReplyService.handleOutgoingMessage(sessionId, chatId, text.trim());

    return result;
  }

  @Put('conversations/:chatId/pause')
  @RequireRole(ApiKeyRole.OPERATOR)
  @ApiOperation({ summary: 'Pause AI replies for a contact' })
  async pauseContact(
    @Param('chatId') chatId: string,
    @Query('sessionId') sessionId: string,
    @Body('reason') reason?: string,
  ) {
    if (!sessionId) {
      throw new BadRequestException('sessionId query parameter is required');
    }
    return this.conversationService.pauseAiForContact(sessionId, chatId, reason || 'manual_pause');
  }

  @Put('conversations/:chatId/resume')
  @RequireRole(ApiKeyRole.OPERATOR)
  @ApiOperation({ summary: 'Resume AI replies for a contact' })
  async resumeContact(@Param('chatId') chatId: string, @Query('sessionId') sessionId: string) {
    if (!sessionId) {
      throw new BadRequestException('sessionId query parameter is required');
    }
    return this.conversationService.resumeAiForContact(sessionId, chatId);
  }

  @Delete('conversations/:chatId')
  @RequireRole(ApiKeyRole.OPERATOR)
  @ApiOperation({ summary: 'Clear or delete conversation history' })
  async clearConversation(@Param('chatId') chatId: string, @Query('sessionId') sessionId: string) {
    if (!sessionId) {
      throw new BadRequestException('sessionId query parameter is required');
    }
    await this.conversationService.clearConversation(sessionId, chatId);
    return { success: true };
  }

  // ==================== CONTACTS ====================

  @Get('contacts')
  @RequireRole(ApiKeyRole.VIEWER)
  @ApiOperation({ summary: 'List contacts with AI settings' })
  async listContacts(
    @Query('sessionId') sessionId?: string,
    @Query('search') search?: string,
    @Query('take') take?: string,
    @Query('skip') skip?: string,
  ) {
    const qb = this.contactRepo.createQueryBuilder('c');
    qb.where("c.chatId NOT LIKE '%@newsletter' AND c.chatId NOT LIKE '%@broadcast'");
    if (sessionId) {
      qb.andWhere('c.sessionId = :sessionId', { sessionId });
    }
    if (search) {
      qb.andWhere('(c.chatId LIKE :s OR c.contactName LIKE :s)', { s: `%${search}%` });
    }
    qb.orderBy('c.lastRepliedAt', 'DESC', 'NULLS LAST')
      .addOrderBy('c.createdAt', 'DESC')
      .take(take ? parseInt(take, 10) : 50)
      .skip(skip ? parseInt(skip, 10) : 0);

    const [items, total] = await qb.getManyAndCount();

    const enriched = await Promise.all(
      items.map(async c => {
        let contactName = c.contactName;
        let resolvedPhone: string | null = null;

        if (c.chatId.endsWith('@lid')) {
          const lid = c.chatId.replace(/@.*$/, '');
          const mapping = await this.lidRepo.findOne({ where: { lid } });
          if (mapping?.phone) {
            resolvedPhone = mapping.phone;
          }
        }

        if (!contactName) {
          const latestMsg = await this.messageRepo
            .createQueryBuilder('m')
            .select(['m.chatName'])
            .where('m.sessionId = :sessionId AND m.chatId = :chatId AND m.chatName IS NOT NULL', {
              sessionId: c.sessionId,
              chatId: c.chatId,
            })
            .orderBy('m.createdAt', 'DESC')
            .limit(1)
            .getOne();
          if (latestMsg?.chatName) {
            contactName = latestMsg.chatName;
          }
        }

        const conv = await this.convRepo.findOne({
          where: { sessionId: c.sessionId, chatId: c.chatId },
        });
        const lastInteractionAt = c.lastRepliedAt || conv?.lastMessageAt || null;

        return {
          ...c,
          contactName: contactName || null,
          resolvedPhone,
          lastInteractionAt,
        };
      }),
    );

    return { items: enriched, total };
  }

  @Put('contacts/:chatId')
  @RequireRole(ApiKeyRole.OPERATOR)
  @ApiOperation({ summary: 'Update contact AI settings' })
  async updateContact(
    @Param('chatId') chatId: string,
    @Query('sessionId') sessionId: string,
    @Body() dto: UpdateContactAiDto,
  ) {
    if (!sessionId) {
      throw new BadRequestException('sessionId query parameter is required');
    }
    return this.conversationService.updateContactSettings(sessionId, chatId, dto);
  }

  // ==================== KNOWLEDGE BASE ====================

  @Get('knowledge-base')
  @RequireRole(ApiKeyRole.VIEWER)
  @ApiOperation({ summary: 'List knowledge base articles' })
  async listKnowledgeBase(@Query('sessionId') sessionId?: string) {
    return this.knowledgeBaseService.list(sessionId);
  }

  @Post('knowledge-base')
  @RequireRole(ApiKeyRole.OPERATOR)
  @ApiOperation({ summary: 'Create knowledge base article' })
  async createKnowledgeBase(@Body() dto: CreateKnowledgeBaseDto) {
    return this.knowledgeBaseService.create(dto);
  }

  @Put('knowledge-base/:id')
  @RequireRole(ApiKeyRole.OPERATOR)
  @ApiOperation({ summary: 'Update knowledge base article' })
  async updateKnowledgeBase(@Param('id') id: string, @Body() dto: UpdateKnowledgeBaseDto) {
    return this.knowledgeBaseService.update(id, dto);
  }

  @Delete('knowledge-base/:id')
  @RequireRole(ApiKeyRole.OPERATOR)
  @ApiOperation({ summary: 'Delete knowledge base article' })
  async deleteKnowledgeBase(@Param('id') id: string) {
    await this.knowledgeBaseService.delete(id);
    return { success: true };
  }

  // ==================== LOGS ====================

  @Get('logs')
  @RequireRole(ApiKeyRole.VIEWER)
  @ApiOperation({ summary: 'List AI reply logs' })
  async listLogs(
    @Query('sessionId') sessionId?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('take') take?: string,
    @Query('skip') skip?: string,
  ) {
    const qb = this.replyLogRepo.createQueryBuilder('l');
    if (sessionId) {
      qb.andWhere('l.sessionId = :sessionId', { sessionId });
    }
    if (status) {
      qb.andWhere('l.status = :status', { status });
    }
    if (search) {
      qb.andWhere(
        '(l.chatId LIKE :s OR l.incomingText LIKE :s OR l.replyText LIKE :s OR l.contactName LIKE :s)',
        { s: `%${search}%` },
      );
    }
    qb.orderBy('l.createdAt', 'DESC')
      .take(take ? parseInt(take, 10) : 50)
      .skip(skip ? parseInt(skip, 10) : 0);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  // ==================== TEST GEMINI API ====================

  @Post('test')
  @RequireRole(ApiKeyRole.OPERATOR)
  @ApiOperation({ summary: 'Test Gemini AI connection with a prompt' })
  async testGemini(@Body() dto: TestGeminiDto) {
    const settings = await this.settingsService.getEffectiveSettings();
    const apiKey = dto.apiKey?.trim() || settings.geminiApiKey || process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new BadRequestException('Gemini API key is not configured');
    }

    const model = dto.model || settings.model || 'gemini-1.5-flash';
    return this.geminiService.generateResponse({
      apiKey,
      model,
      message: dto.prompt || 'Hello! Test response from Gemini AI.',
      temperature: 0.7,
      maxTokens: 300,
    });
  }

  private resolveMessagePort(): PluginMessagePort | undefined {
    if (!this.messagePort) {
      try {
        this.messagePort = this.moduleRef.get<typeof PLUGIN_MESSAGE_PORT, PluginMessagePort>(
          PLUGIN_MESSAGE_PORT,
          { strict: false },
        );
      } catch {
        return undefined;
      }
    }
    return this.messagePort;
  }
}
