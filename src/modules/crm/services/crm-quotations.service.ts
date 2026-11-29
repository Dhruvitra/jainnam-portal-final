import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CrmQuotation } from '../entities/crm-quotation.entity';
import { CrmContact } from '../entities/crm-contact.entity';
import { TravelPackage } from '../entities/travel-package.entity';
import { WhatsAppCloudConfig } from '../entities/whatsapp-cloud-config.entity';
import { CrmContactsService } from './crm-contacts.service';
import { CreateQuotationDto, UpdateQuotationDto } from '../dto/crm.dto';
import { PLUGIN_MESSAGE_PORT, type PluginMessagePort } from '../../../core/plugins/plugin-host-ports';
import { EventsGateway } from '../../events/events.gateway';

@Injectable()
export class CrmQuotationsService {
  private messagePort?: PluginMessagePort;

  constructor(
    private readonly moduleRef: ModuleRef,
    @InjectRepository(CrmQuotation, 'data')
    private readonly quoteRepo: Repository<CrmQuotation>,
    @InjectRepository(CrmContact, 'data')
    private readonly contactRepo: Repository<CrmContact>,
    @InjectRepository(TravelPackage, 'data')
    private readonly pkgRepo: Repository<TravelPackage>,
    @InjectRepository(WhatsAppCloudConfig, 'data')
    private readonly accountRepo: Repository<WhatsAppCloudConfig>,
    private readonly contactsService: CrmContactsService,
    @Optional()
    private readonly eventsGateway?: EventsGateway,
  ) {}

  async list(filters: {
    status?: string;
    contactId?: string;
    whatsappAccountId?: string;
    sessionId?: string;
    search?: string;
    take?: number;
    skip?: number;
  }) {
    const qb = this.quoteRepo.createQueryBuilder('q');
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('q.status = :status', { status: filters.status });
    }
    if (filters.contactId) {
      qb.andWhere('q.contactId = :contactId', { contactId: filters.contactId });
    }
    if (filters.whatsappAccountId && filters.whatsappAccountId !== 'all') {
      qb.andWhere('q.whatsappAccountId = :waId', { waId: filters.whatsappAccountId });
    }
    if (filters.sessionId && filters.sessionId !== 'all') {
      const sessionContacts = await this.contactRepo.find({
        where: { sessionId: filters.sessionId },
        select: { id: true },
      });
      const ids = sessionContacts.map(c => c.id);
      if (ids.length === 0) return { items: [], total: 0 };
      qb.andWhere('q.contactId IN (:...ids)', { ids });
    }
    if (filters.search?.trim()) {
      const s = `%${filters.search.trim().toLowerCase()}%`;
      qb.andWhere(
        '(LOWER(q.quotationNumber) LIKE :s OR LOWER(q.customerName) LIKE :s OR LOWER(q.destination) LIKE :s OR LOWER(q.packageName) LIKE :s)',
        { s },
      );
    }
    qb.orderBy('q.createdAt', 'DESC')
      .take(filters.take || 50)
      .skip(filters.skip || 0);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async findById(id: string): Promise<CrmQuotation> {
    const q = await this.quoteRepo.findOne({ where: { id } });
    if (!q) throw new NotFoundException('Quotation not found');
    return q;
  }

  private computeTotal(
    packagePrice: number,
    travellers: number,
    additionalServices: Array<{ name: string; amount: number }>,
    discount: number,
    taxes: number,
  ): number {
    const base = packagePrice * travellers;
    const extras = (additionalServices || []).reduce((sum, s) => sum + (Number(s.amount) || 0), 0);
    return Math.max(0, base + extras - (discount || 0) + (taxes || 0));
  }

  async create(dto: CreateQuotationDto): Promise<CrmQuotation> {
    const additionalServices = dto.additionalServices || [];
    const discount = dto.discount || 0;
    const taxes = dto.taxes || 0;
    const totalAmount = this.computeTotal(dto.packagePrice, dto.travellers, additionalServices, discount, taxes);

    const quotationNumber = `QT-${new Date().getFullYear()}-${Date.now().toString().slice(-5)}`;
    const account = dto.whatsappAccountId
      ? await this.accountRepo.findOne({ where: { id: dto.whatsappAccountId } })
      : await this.accountRepo.findOne({ where: { isDefault: true } });

    const quote = await this.quoteRepo.save(
      this.quoteRepo.create({
        ...dto,
        whatsappAccountId: account?.id || dto.whatsappAccountId || null,
        businessName: account?.businessName || 'One Travela',
        businessNumber: account?.displayPhoneNumber || null,
        businessEmail: account?.businessEmail || null,
        businessWebsite: account?.businessWebsite || null,
        businessAddress: account?.businessAddress || null,
        businessLogoUrl: account?.logoUrl || null,
        termsAndConditions: dto.termsAndConditions || account?.termsAndConditions || undefined,
        quotationNumber,
        rooms: dto.rooms || 1,
        additionalServices,
        discount,
        taxes,
        totalAmount,
        currency: dto.currency || 'INR',
        status: 'draft',
      }),
    );

    if (dto.packageId) {
      const pkg = await this.pkgRepo.findOne({ where: { id: dto.packageId } });
      if (pkg) {
        pkg.quoteCount = (pkg.quoteCount || 0) + 1;
        await this.pkgRepo.save(pkg);
      }
    }

    await this.contactsService.logActivity(
      dto.contactId,
      'quotation_created',
      `Quotation ${quotationNumber} created for ${dto.packageName} (${quote.currency} ${totalAmount})`,
    );
    this.eventsGateway?.emitCrmUpdate('crm:quotation_updated', { quotation: quote, action: 'created' });
    return quote;
  }

  async update(id: string, dto: UpdateQuotationDto): Promise<CrmQuotation> {
    const quote = await this.findById(id);
    Object.assign(quote, dto);
    quote.totalAmount = this.computeTotal(
      quote.packagePrice,
      quote.travellers,
      quote.additionalServices || [],
      quote.discount,
      quote.taxes,
    );
    const saved = await this.quoteRepo.save(quote);
    this.eventsGateway?.emitCrmUpdate('crm:quotation_updated', { quotation: saved, action: 'updated' });
    return saved;
  }

  async sendViaWhatsApp(id: string, sessionId?: string, customMessage?: string): Promise<CrmQuotation> {
    const quote = await this.findById(id);
    const contact = await this.contactRepo.findOne({ where: { id: quote.contactId } });
    const targetSession = sessionId || contact?.sessionId;
    const targetChatId = contact?.chatId || `${quote.contactNumber.replace(/[^\d]/g, '')}@s.whatsapp.net`;

    const port = this.resolveMessagePort();
    if (!port || !targetSession) {
      throw new Error('No connected WhatsApp session available to send quotation');
    }

    const text =
      customMessage?.trim() ||
      [
        `*ONE TRAVELA & TRUE MATE — Travel Quotation*`,
        `Quotation ID: *${quote.quotationNumber}*`,
        `Dear ${quote.customerName},`,
        ``,
        `Package: *${quote.packageName}*`,
        `Destination: ${quote.destination}`,
        quote.travelDate ? `Travel Date: ${quote.travelDate}` : null,
        `Travellers: ${quote.travellers} | Rooms: ${quote.rooms}`,
        `Total Amount: *${quote.currency} ${quote.totalAmount.toLocaleString()}*`,
        quote.validUntil ? `Valid Until: ${quote.validUntil}` : null,
        ``,
        `Reply here to confirm or request any customization!`,
      ]
        .filter(Boolean)
        .join('\n');

    await port.sendText(targetSession, { chatId: targetChatId, text });

    quote.status = 'sent';
    quote.sentAt = new Date();
    const saved = await this.quoteRepo.save(quote);

    // Update CRM status to Quote Sent ONLY after quotation is actually sent
    if (contact && contact.leadStatus !== 'booked' && contact.leadStatus !== 'past_customer') {
      await this.contactsService.update(contact.id, { leadStatus: 'quote_sent' });
    }
    await this.contactsService.logActivity(
      quote.contactId,
      'quotation_sent',
      `Quotation ${quote.quotationNumber} sent on WhatsApp`,
    );
    this.eventsGateway?.emitCrmUpdate('crm:quotation_updated', { quotation: saved, action: 'sent' });
    return saved;
  }

  renderHtml(quote: CrmQuotation): string {
    const servicesHtml = (quote.additionalServices || [])
      .map(s => `<tr><td>${s.name}</td><td style="text-align:right">${quote.currency} ${Number(s.amount).toLocaleString()}</td></tr>`)
      .join('');
    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Quotation ${quote.quotationNumber}</title>
  <style>
    body { font-family: Arial, sans-serif; color: #1e293b; padding: 32px; max-width: 780px; margin: auto; }
    .header { display: flex; justify-content: space-between; border-bottom: 2px solid #0ea5e9; padding-bottom: 16px; margin-bottom: 24px; }
    .brand { font-size: 22px; font-weight: 700; color: #0284c7; }
    .meta { text-align: right; font-size: 13px; color: #475569; }
    table { width: 100%; border-collapse: collapse; margin-top: 16px; }
    th, td { border-bottom: 1px solid #e2e8f0; padding: 10px 8px; text-align: left; }
    th { background: #f8fafc; font-weight: 600; }
    .total-row td { font-size: 16px; font-weight: 700; border-top: 2px solid #0284c7; }
    .terms { margin-top: 24px; font-size: 12px; color: #64748b; background: #f8fafc; padding: 12px; border-radius: 6px; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">${quote.businessName || 'ONE TRAVELA & TRUE MATE'}</div>
      <div>${[quote.businessNumber, quote.businessEmail, quote.businessWebsite].filter(Boolean).join(' · ') || 'Curated Travel Experiences & Holidays'}</div>
      ${quote.businessAddress ? `<div style="font-size:12px;color:#64748b;margin-top:2px;">${quote.businessAddress}</div>` : ''}
    </div>
    <div class="meta">
      <div><strong>Quotation #:</strong> ${quote.quotationNumber}</div>
      <div><strong>Status:</strong> ${quote.status.toUpperCase()}</div>
      ${quote.validUntil ? `<div><strong>Valid Until:</strong> ${quote.validUntil}</div>` : ''}
    </div>
  </div>
  <p><strong>Prepared For:</strong> ${quote.customerName} (${quote.contactNumber})</p>
  <p><strong>Destination:</strong> ${quote.destination} | <strong>Travel Date:</strong> ${quote.travelDate || 'Flexible'} | <strong>Travellers:</strong> ${quote.travellers} | <strong>Rooms:</strong> ${quote.rooms}</p>
  <table>
    <thead><tr><th>Description</th><th style="text-align:right">Amount</th></tr></thead>
    <tbody>
      <tr><td>${quote.packageName} (${quote.travellers} x ${quote.currency} ${quote.packagePrice.toLocaleString()})</td><td style="text-align:right">${quote.currency} ${(quote.packagePrice * quote.travellers).toLocaleString()}</td></tr>
      ${servicesHtml}
      ${quote.discount ? `<tr><td>Discount</td><td style="text-align:right">- ${quote.currency} ${quote.discount.toLocaleString()}</td></tr>` : ''}
      ${quote.taxes ? `<tr><td>Taxes & GST</td><td style="text-align:right">${quote.currency} ${quote.taxes.toLocaleString()}</td></tr>` : ''}
      <tr class="total-row"><td>Total Amount</td><td style="text-align:right">${quote.currency} ${quote.totalAmount.toLocaleString()}</td></tr>
    </tbody>
  </table>
  ${quote.termsAndConditions ? `<div class="terms"><strong>Terms & Conditions:</strong><br/>${quote.termsAndConditions}</div>` : ''}
</body>
</html>`;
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
