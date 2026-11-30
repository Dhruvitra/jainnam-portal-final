import { Injectable, NotFoundException, Optional, Inject, forwardRef } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as crypto from 'crypto';
import { WhatsAppCloudConfig } from '../entities/whatsapp-cloud-config.entity';
import { CreateWhatsAppAccountDto, UpdateWhatsAppAccountDto, UpdateWhatsAppCloudConfigDto } from '../dto/crm.dto';
import { CrmContactsService } from './crm-contacts.service';
import { AiAutoReplyService } from '../../ai/services/ai-auto-reply.service';
import { createLogger } from '../../../common/services/logger.service';

@Injectable()
export class WhatsAppCloudService {
  private readonly logger = createLogger('WhatsAppCloudService');
  private readonly processedCloudMsgIds = new Set<string>();

  constructor(
    @InjectRepository(WhatsAppCloudConfig, 'data')
    private readonly configRepo: Repository<WhatsAppCloudConfig>,
    @Inject(forwardRef(() => CrmContactsService))
    private readonly contactsService: CrmContactsService,
    @Optional()
    private readonly aiAutoReplyService?: AiAutoReplyService,
  ) {}

  private getEncryptionKey(): Buffer {
    const rawSecret = process.env.WA_CLOUD_ENCRYPTION_KEY || process.env.API_KEY_SECRET || 'onetravela-default-secret-key-32';
    return crypto.createHash('sha256').update(rawSecret).digest();
  }

  private encryptToken(token: string): string {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.getEncryptionKey(), iv);
    const encrypted = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
  }

  private decryptToken(payload: string): string {
    const [ivHex, tagHex, encHex] = payload.split(':');
    if (!ivHex || !tagHex || !encHex) return '';
    const decipher = crypto.createDecipheriv('aes-256-gcm', this.getEncryptionKey(), Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([decipher.update(Buffer.from(encHex, 'hex')), decipher.final()]);
    return decrypted.toString('utf8');
  }

  private maskAccount(cfg: WhatsAppCloudConfig) {
    const hasToken = Boolean(cfg.accessTokenEncrypted || (cfg.isDefault && process.env.WHATSAPP_ACCESS_TOKEN));
    const { accessTokenEncrypted: _omit, ...rest } = cfg;
    return {
      ...rest,
      accessTokenConfigured: hasToken,
      accessTokenMasked: hasToken ? 'EAA...configured' : '',
      webhookUrl: '/api/crm/whatsapp-cloud/webhook',
    };
  }

  private resolveToken(cfg: WhatsAppCloudConfig): string | undefined {
    if (cfg.accessTokenEncrypted) {
      return this.decryptToken(cfg.accessTokenEncrypted);
    }
    if (cfg.isDefault && process.env.WHATSAPP_ACCESS_TOKEN) {
      return process.env.WHATSAPP_ACCESS_TOKEN;
    }
    return undefined;
  }

  async getOrCreateConfig(): Promise<WhatsAppCloudConfig> {
    let cfg = await this.configRepo.findOne({ where: { isDefault: true } });
    if (!cfg) {
      cfg = await this.configRepo.findOne({ where: {}, order: { createdAt: 'ASC' } });
      if (cfg) {
        cfg.isDefault = true;
        if (!cfg.accountName) cfg.accountName = 'ONE TRAVELA – MAIN';
        if (!cfg.businessName) cfg.businessName = 'One Travela';
        cfg = await this.configRepo.save(cfg);
      }
    }
    if (!cfg) {
      cfg = await this.configRepo.save(
        this.configRepo.create({
          accountName: 'ONE TRAVELA – MAIN',
          businessName: 'One Travela',
          displayPhoneNumber: process.env.WHATSAPP_DISPLAY_NUMBER || '+91 83207 63694',
          phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || null,
          wabaId: process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || null,
          webhookVerifyToken: process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || 'onetravela_verify_token',
          isDefault: true,
          isEnabled: false,
          autoReply: true,
          autoLeadCreation: true,
          autoLeadClassification: true,
          packageMatching: true,
          followUpReminders: true,
          aiEnabled: true,
          connectionStatus: 'not_configured',
        }),
      );
    }
    return cfg;
  }

  async listAccounts() {
    await this.getOrCreateConfig();
    const accounts = await this.configRepo.find({
      order: { isDefault: 'DESC', createdAt: 'ASC' },
    });
    return accounts.map(acc => this.maskAccount(acc));
  }

  async getAccountById(id: string): Promise<WhatsAppCloudConfig> {
    const acc = await this.configRepo.findOne({ where: { id } });
    if (!acc) throw new NotFoundException('WhatsApp account not found');
    return acc;
  }

  async getMaskedAccountById(id: string) {
    const acc = await this.getAccountById(id);
    return this.maskAccount(acc);
  }

  async createAccount(dto: CreateWhatsAppAccountDto) {
    await this.getOrCreateConfig();
    if (dto.isDefault) {
      await this.configRepo.update({ isDefault: true }, { isDefault: false });
    }
    const { accessToken, ...rest } = dto;
    const entity = this.configRepo.create({
      ...rest,
      accessTokenEncrypted: accessToken?.trim() ? this.encryptToken(accessToken.trim()) : null,
      webhookVerifyToken: dto.webhookVerifyToken?.trim() || `wa_verify_${crypto.randomBytes(8).toString('hex')}`,
      connectionStatus: dto.phoneNumberId && accessToken?.trim() ? 'disconnected' : 'not_configured',
      isEnabled: false,
    });
    const saved = await this.configRepo.save(entity);
    return this.maskAccount(saved);
  }

  async updateAccount(id: string, dto: UpdateWhatsAppAccountDto) {
    const acc = await this.getAccountById(id);
    if (dto.isDefault) {
      await this.configRepo.update({ isDefault: true }, { isDefault: false });
    }
    if (dto.accessToken && dto.accessToken.trim()) {
      acc.accessTokenEncrypted = this.encryptToken(dto.accessToken.trim());
    }
    const { accessToken: _omit, ...rest } = dto;
    Object.assign(acc, rest);
    if (!acc.phoneNumberId || !this.resolveToken(acc)) {
      acc.connectionStatus = 'not_configured';
    }
    const saved = await this.configRepo.save(acc);
    return this.maskAccount(saved);
  }

  async setDefaultAccount(id: string) {
    const acc = await this.getAccountById(id);
    await this.configRepo.update({ isDefault: true }, { isDefault: false });
    acc.isDefault = true;
    const saved = await this.configRepo.save(acc);
    return this.maskAccount(saved);
  }

  async disconnectAccount(id: string) {
    const acc = await this.getAccountById(id);
    acc.isEnabled = false;
    acc.connectionStatus = 'disconnected';
    const saved = await this.configRepo.save(acc);
    return this.maskAccount(saved);
  }

  async connectAccount(id: string) {
    const result = await this.testConnection(id);
    const acc = await this.getAccountById(id);
    if (result.ok) {
      acc.isEnabled = true;
      acc.connectionStatus = 'connected';
      acc.lastConnectedAt = new Date();
      acc.lastError = null;
      await this.configRepo.save(acc);
    }
    return { ...result, account: this.maskAccount(acc) };
  }

  async deleteAccount(id: string): Promise<{ deleted: boolean }> {
    const acc = await this.getAccountById(id);
    const wasDefault = acc.isDefault;
    await this.configRepo.delete({ id });
    if (wasDefault) {
      const next = await this.configRepo.findOne({ where: {}, order: { createdAt: 'ASC' } });
      if (next) {
        next.isDefault = true;
        await this.configRepo.save(next);
      }
    }
    return { deleted: true };
  }

  async getMaskedConfig() {
    const cfg = await this.getOrCreateConfig();
    return this.maskAccount(cfg);
  }

  async updateConfig(dto: UpdateWhatsAppCloudConfigDto) {
    const cfg = await this.getOrCreateConfig();
    return this.updateAccount(cfg.id, dto);
  }

  async testConnection(accountId?: string): Promise<{ ok: boolean; status: string; message: string }> {
    const cfg = accountId ? await this.getAccountById(accountId) : await this.getOrCreateConfig();
    const token = this.resolveToken(cfg);

    if (!cfg.phoneNumberId || !token) {
      cfg.connectionStatus = 'not_configured';
      cfg.lastError = 'Phone Number ID and Access Token are required';
      await this.configRepo.save(cfg);
      return { ok: false, status: 'not_configured', message: 'Phone Number ID and Access Token are required' };
    }

    try {
      const res = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(cfg.phoneNumberId)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const err = await res.text().catch(() => '');
        const status = res.status === 401 || res.status === 403 ? 'auth_error' : 'error';
        cfg.connectionStatus = status;
        cfg.lastError = `Meta Graph API returned ${res.status}: ${err.slice(0, 150)}`;
        await this.configRepo.save(cfg);
        return { ok: false, status, message: cfg.lastError };
      }
      cfg.connectionStatus = 'connected';
      cfg.lastVerifiedAt = new Date();
      cfg.lastConnectedAt = cfg.lastConnectedAt || new Date();
      cfg.lastError = null;
      await this.configRepo.save(cfg);
      return { ok: true, status: 'connected', message: 'WhatsApp Business Cloud API connected successfully' };
    } catch (err) {
      cfg.connectionStatus = 'error';
      cfg.lastError = err instanceof Error ? err.message : 'Connection failed';
      await this.configRepo.save(cfg);
      return { ok: false, status: 'error', message: cfg.lastError };
    }
  }

  async verifyWebhook(mode?: string, token?: string, challenge?: string): Promise<string | null> {
    if (mode !== 'subscribe' || !token) return null;
    await this.getOrCreateConfig();
    const accounts = await this.configRepo.find();
    const matched = accounts.find(
      acc => acc.webhookVerifyToken === token || (acc.isDefault && process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN === token),
    );
    if (matched) {
      return challenge || '';
    }
    return null;
  }

  async sendCloudTextMessage(toNumber: string, text: string, accountId?: string): Promise<boolean> {
    const cfg = accountId ? await this.getAccountById(accountId) : await this.getOrCreateConfig();
    const token = this.resolveToken(cfg);

    if (!cfg.phoneNumberId || !token) {
      this.logger.warn('Cannot send Cloud API message: credentials not configured', { accountId: cfg.id });
      return false;
    }

    const res = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(cfg.phoneNumberId)}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: toNumber.replace(/[^\d]/g, ''),
        type: 'text',
        text: { body: text },
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      cfg.lastError = `Send failed (${res.status}): ${errText.slice(0, 150)}`;
      await this.configRepo.save(cfg);
      this.logger.error('Cloud API send failed', new Error(errText.slice(0, 200)));
      return false;
    }

    cfg.lastMessageAt = new Date();
    cfg.lastError = null;
    await this.configRepo.save(cfg);
    return true;
  }

  async handleInboundWebhook(payload: Record<string, unknown>): Promise<{ processed: number }> {
    const entries = (payload?.entry as Array<Record<string, unknown>>) || [];
    let processed = 0;

    for (const entry of entries) {
      const changes = (entry.changes as Array<Record<string, unknown>>) || [];
      for (const change of changes) {
        const value = (change.value as Record<string, unknown>) || {};
        const metadata = (value.metadata as Record<string, unknown>) || {};
        const incomingPhoneNumberId = metadata.phone_number_id ? String(metadata.phone_number_id) : undefined;
        const contacts = (value.contacts as Array<Record<string, unknown>>) || [];
        const messages = (value.messages as Array<Record<string, unknown>>) || [];

        let account = incomingPhoneNumberId
          ? await this.configRepo.findOne({ where: { phoneNumberId: incomingPhoneNumberId } })
          : null;
        if (!account) {
          account = await this.getOrCreateConfig();
        }

        if (account && typeof this.configRepo?.save === 'function') {
          account.lastWebhookAt = new Date();
          if (messages.length > 0) account.lastMessageAt = new Date();
          await this.configRepo.save(account);
        }

        for (const msg of messages) {
          const msgId = String(msg.id || '');
          if (!msgId || this.processedCloudMsgIds.has(msgId)) continue;
          this.processedCloudMsgIds.add(msgId);
          if (this.processedCloudMsgIds.size > 10000) {
            const first = this.processedCloudMsgIds.values().next().value;
            if (first) this.processedCloudMsgIds.delete(first);
          }

          const from = String(msg.from || '');
          const textBody = String(((msg.text as Record<string, unknown>) || {}).body || '');
          const profileName = String(((contacts[0]?.profile as Record<string, unknown>) || {}).name || '');

          await this.contactsService.findOrCreateFromWhatsApp({
            whatsappNumber: from,
            chatId: `${from}@s.whatsapp.net`,
            name: profileName || undefined,
            messagePreview: textBody,
            source: 'whatsapp_cloud',
            originAccountId: account?.id,
            originAccountName: account?.accountName,
          });
          await this.markMessageAsRead(msgId, account?.id, incomingPhoneNumberId).catch(() => undefined);
          processed++;
        }
      }
    }

    return { processed };
  }

  /**
   * Sends an official WhatsApp Cloud API read receipt (blue double tick) for an incoming message.
   */
  async markMessageAsRead(
    incomingMessageId: string,
    accountId?: string,
    phoneNumberIdOverride?: string,
  ): Promise<{ ok: boolean; error?: string }> {
    if (!incomingMessageId?.trim()) return { ok: false, error: 'Missing incoming message ID' };
    const cfg = accountId ? await this.getAccountById(accountId) : await this.getOrCreateConfig();
    const token = this.resolveToken(cfg);
    const phoneNumberId = phoneNumberIdOverride || cfg.phoneNumberId;

    if (!phoneNumberId || !token) {
      return { ok: false, error: 'WhatsApp Cloud credentials not configured' };
    }

    const url = `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`;
    let lastErr = '';
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            status: 'read',
            message_id: incomingMessageId,
          }),
        });
        if (res.ok) {
          this.logger.log('WhatsApp Cloud read receipt sent', {
            messageId: incomingMessageId,
            phoneNumberId,
            attempt,
          });
          return { ok: true };
        }
        lastErr = `Graph API ${res.status}: ${(await res.text().catch(() => '')).slice(0, 160)}`;
        if (res.status < 500 && res.status !== 429) break;
      } catch (err) {
        lastErr = err instanceof Error ? err.message : String(err);
      }
      if (attempt < 2) await new Promise(r => setTimeout(r, 400));
    }

    this.logger.warn('WhatsApp Cloud read receipt failed', {
      messageId: incomingMessageId,
      phoneNumberId,
      error: lastErr,
    });
    return { ok: false, error: lastErr };
  }
}
