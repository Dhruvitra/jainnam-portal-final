import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AiConversation } from '../entities/ai-conversation.entity';
import { AiConversationMessage } from '../entities/ai-conversation-message.entity';
import { ContactAiSettings } from '../entities/contact-ai-settings.entity';
import { GeminiMessage } from './gemini.service';
import { createLogger } from '../../../common/services/logger.service';

@Injectable()
export class AiConversationService {
  private readonly logger = createLogger('AiConversationService');

  constructor(
    @InjectRepository(AiConversation, 'data')
    private readonly convRepo: Repository<AiConversation>,
    @InjectRepository(AiConversationMessage, 'data')
    private readonly msgRepo: Repository<AiConversationMessage>,
    @InjectRepository(ContactAiSettings, 'data')
    private readonly contactRepo: Repository<ContactAiSettings>,
  ) {}

  /**
   * Gets or creates an isolated conversation entry for a contact and session.
   */
  async getOrCreateConversation(
    sessionId: string,
    chatId: string,
    contactName?: string,
    whatsappAccountId?: string,
    whatsappAccountName?: string,
  ): Promise<AiConversation> {
    let conv = await this.convRepo.findOne({
      where: { sessionId, chatId },
    });

    if (!conv) {
      conv = await this.convRepo.save(
        this.convRepo.create({
          sessionId,
          chatId,
          contactName: contactName || null,
          whatsappAccountId: whatsappAccountId || null,
          whatsappAccountName: whatsappAccountName || null,
          status: 'active',
          totalMessages: 0,
          totalTokensUsed: 0,
          lastMessageAt: new Date(),
        }),
      );
    } else {
      let dirty = false;
      if (contactName && conv.contactName !== contactName) {
        conv.contactName = contactName;
        dirty = true;
      }
      if (whatsappAccountId && !conv.whatsappAccountId) {
        conv.whatsappAccountId = whatsappAccountId;
        conv.whatsappAccountName = whatsappAccountName || conv.whatsappAccountName;
        dirty = true;
      }
      if (dirty) await this.convRepo.save(conv);
    }

    return conv;
  }

  /**
   * Retrieves or creates contact-specific AI settings (allowlist, blocklist, human takeover state).
   */
  async getOrCreateContactSettings(
    sessionId: string,
    chatId: string,
    contactName?: string,
  ): Promise<ContactAiSettings> {
    let contact = await this.contactRepo.findOne({
      where: { sessionId, chatId },
    });

    if (!contact) {
      contact = await this.contactRepo.save(
        this.contactRepo.create({
          sessionId,
          chatId,
          contactName: contactName || null,
          enabled: true,
          aiPaused: false,
          isAllowlisted: false,
          isBlocklisted: false,
        }),
      );
    } else if (contactName && contact.contactName !== contactName) {
      contact.contactName = contactName;
      await this.contactRepo.save(contact);
    }

    return contact;
  }

  /**
   * Appends a message to the conversation and updates conversation metadata.
   */
  async recordMessage(params: {
    conversationId: string;
    sessionId: string;
    chatId: string;
    role: 'user' | 'model' | 'system';
    sender: 'contact' | 'ai' | 'human_agent';
    text: string;
    waMessageId?: string;
    tokensUsed?: number;
    latencyMs?: number;
    language?: string;
    isAiGenerated?: boolean;
  }): Promise<AiConversationMessage> {
    const msg = await this.msgRepo.save(
      this.msgRepo.create({
        conversationId: params.conversationId,
        sessionId: params.sessionId,
        chatId: params.chatId,
        role: params.role,
        sender: params.sender,
        text: params.text,
        waMessageId: params.waMessageId || null,
        tokensUsed: params.tokensUsed || 0,
        latencyMs: params.latencyMs || 0,
        language: params.language || null,
        isAiGenerated: params.isAiGenerated ?? false,
      }),
    );

    await this.convRepo
      .createQueryBuilder()
      .update(AiConversation)
      .set({
        totalMessages: () => '"totalMessages" + 1',
        totalTokensUsed: () => `"totalTokensUsed" + ${params.tokensUsed || 0}`,
        lastMessageAt: new Date(),
      })
      .where('id = :id', { id: params.conversationId })
      .execute();

    return msg;
  }

  /**
   * Retrieves recent messages formatted as Gemini multi-turn conversation history.
   * Isolates messages strictly by sessionId and chatId.
   */
  async getGeminiHistory(
    sessionId: string,
    chatId: string,
    limit = 10,
  ): Promise<GeminiMessage[]> {
    if (limit <= 0) return [];

    const messages = await this.msgRepo.find({
      where: { sessionId, chatId },
      order: { createdAt: 'DESC' },
      take: limit,
    });

    // Reverse to chronological order (oldest to newest)
    messages.reverse();

    return messages
      .filter(m => m.role === 'user' || m.role === 'model')
      .map(m => ({
        role: m.role as 'user' | 'model',
        text: m.text,
      }));
  }

  /**
   * Retrieves the latest paginated messages for a conversation (returned oldest-to-newest for chat UI).
   */
  async getMessages(
    sessionId: string,
    chatId: string,
    take = 50,
    skip = 0,
  ): Promise<{ messages: AiConversationMessage[]; total: number }> {
    const [messages, total] = await this.msgRepo.findAndCount({
      where: { sessionId, chatId },
      order: { createdAt: 'DESC' },
      take,
      skip,
    });
    return { messages: messages.reverse(), total };
  }

  /**
   * Lists all conversations with search and pagination.
   */
  async listConversations(params: {
    sessionId?: string;
    whatsappAccountId?: string;
    search?: string;
    status?: string;
    take?: number;
    skip?: number;
  }): Promise<{ items: AiConversation[]; total: number }> {
    const qb = this.convRepo.createQueryBuilder('c');

    if (params.sessionId) {
      qb.andWhere('c.sessionId = :sessionId', { sessionId: params.sessionId });
    }

    if (params.whatsappAccountId && params.whatsappAccountId !== 'all') {
      qb.andWhere('c.whatsappAccountId = :waId', { waId: params.whatsappAccountId });
    }

    if (params.status) {
      qb.andWhere('c.status = :status', { status: params.status });
    }

    if (params.search) {
      qb.andWhere('(c.chatId LIKE :search OR c.contactName LIKE :search)', {
        search: `%${params.search}%`,
      });
    }

    qb.orderBy('c.lastMessageAt', 'DESC')
      .take(params.take || 20)
      .skip(params.skip || 0);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  /**
   * Resets / clears message history for a conversation.
   */
  async clearConversation(sessionId: string, chatId: string): Promise<void> {
    const conv = await this.convRepo.findOne({ where: { sessionId, chatId } });
    if (conv) {
      await this.msgRepo.delete({ conversationId: conv.id });
      conv.totalMessages = 0;
      conv.totalTokensUsed = 0;
      await this.convRepo.save(conv);
    }
  }

  /**
   * Completely deletes a conversation.
   */
  async deleteConversation(sessionId: string, chatId: string): Promise<void> {
    const conv = await this.convRepo.findOne({ where: { sessionId, chatId } });
    if (conv) {
      await this.msgRepo.delete({ conversationId: conv.id });
      await this.convRepo.delete({ id: conv.id });
    }
  }

  /**
   * Updates contact AI controls (pause, resume, allowlist, blocklist, custom prompt).
   */
  async updateContactSettings(
    sessionId: string,
    chatId: string,
    patch: Partial<ContactAiSettings>,
  ): Promise<ContactAiSettings> {
    const contact = await this.getOrCreateContactSettings(sessionId, chatId);
    Object.assign(contact, patch);
    return this.contactRepo.save(contact);
  }

  /**
   * Triggers human takeover for a contact: pauses automated AI replies.
   */
  async pauseAiForContact(
    sessionId: string,
    chatId: string,
    reason: string = 'human_takeover',
  ): Promise<ContactAiSettings> {
    const contact = await this.getOrCreateContactSettings(sessionId, chatId);
    contact.aiPaused = true;
    contact.pausedReason = reason;
    contact.pausedAt = new Date();
    return this.contactRepo.save(contact);
  }

  /**
   * Explicitly resumes automated AI replies for a contact.
   */
  async resumeAiForContact(sessionId: string, chatId: string): Promise<ContactAiSettings> {
    const contact = await this.getOrCreateContactSettings(sessionId, chatId);
    contact.aiPaused = false;
    contact.pausedReason = null;
    contact.pausedAt = null;
    return this.contactRepo.save(contact);
  }
}
