import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CrmFollowUp } from '../entities/crm-follow-up.entity';
import { CrmContact } from '../entities/crm-contact.entity';
import { CrmContactsService } from './crm-contacts.service';
import { CreateFollowUpDto, UpdateFollowUpDto } from '../dto/crm.dto';
import { EventsGateway } from '../../events/events.gateway';

@Injectable()
export class CrmFollowUpsService {
  constructor(
    @InjectRepository(CrmFollowUp, 'data')
    private readonly followUpRepo: Repository<CrmFollowUp>,
    @InjectRepository(CrmContact, 'data')
    private readonly contactRepo: Repository<CrmContact>,
    private readonly contactsService: CrmContactsService,
    @Optional()
    private readonly eventsGateway?: EventsGateway,
  ) {}

  async list(filters: {
    status?: string;
    type?: string;
    contactId?: string;
    whatsappAccountId?: string;
    sessionId?: string;
    take?: number;
    skip?: number;
  }) {
    // Auto-flag overdue pending follow-ups
    const nowIso = new Date().toISOString();
    await this.followUpRepo
      .createQueryBuilder()
      .update(CrmFollowUp)
      .set({ status: 'overdue' })
      .where('status = :pending AND scheduledAt < :now', { pending: 'pending', now: nowIso })
      .execute();

    const qb = this.followUpRepo.createQueryBuilder('f');
    if (filters.status && filters.status !== 'all') {
      qb.andWhere('f.status = :status', { status: filters.status });
    }
    if (filters.type && filters.type !== 'all') {
      qb.andWhere('f.type = :type', { type: filters.type });
    }
    if (filters.contactId) {
      qb.andWhere('f.contactId = :contactId', { contactId: filters.contactId });
    }
    if (filters.whatsappAccountId && filters.whatsappAccountId !== 'all') {
      qb.andWhere('f.whatsappAccountId = :waId', { waId: filters.whatsappAccountId });
    }
    if (filters.sessionId && filters.sessionId !== 'all') {
      const sessionContacts = await this.contactRepo.find({
        where: { sessionId: filters.sessionId },
        select: { id: true },
      });
      const ids = sessionContacts.map(c => c.id);
      if (ids.length === 0) return { items: [], total: 0 };
      qb.andWhere('f.contactId IN (:...ids)', { ids });
    }
    qb.orderBy('f.scheduledAt', 'ASC')
      .take(filters.take || 50)
      .skip(filters.skip || 0);

    const [items, total] = await qb.getManyAndCount();

    // Enrich with contact info
    const contactIds = Array.from(new Set(items.map(i => i.contactId)));
    const contacts = contactIds.length
      ? await this.contactRepo.createQueryBuilder('c').where('c.id IN (:...ids)', { ids: contactIds }).getMany()
      : [];
    const contactMap = new Map(contacts.map(c => [c.id, c]));

    return {
      items: items.map(f => ({
        ...f,
        contact: contactMap.get(f.contactId) || null,
      })),
      total,
    };
  }

  async create(dto: CreateFollowUpDto): Promise<CrmFollowUp> {
    const scheduledAt = new Date(dto.scheduledAt);
    const contact = await this.contactRepo.findOne({ where: { id: dto.contactId } });
    const followUp = await this.followUpRepo.save(
      this.followUpRepo.create({
        contactId: dto.contactId,
        whatsappAccountId: dto.whatsappAccountId || contact?.originAccountId || null,
        conversationId: dto.conversationId || null,
        type: dto.type || 'follow_up',
        scheduledAt,
        assignedAgentId: dto.assignedAgentId || null,
        notes: dto.notes || null,
        status: 'pending',
      }),
    );

    // Update contact nextFollowUpAt and leadStatus if it's a scheduled call
    const contactUpdate: Record<string, unknown> = { nextFollowUpAt: dto.scheduledAt };
    if (dto.type === 'call' && contact && !['booked', 'past_customer'].includes(contact.leadStatus)) {
      contactUpdate.leadStatus = 'call_scheduled';
    }
    await this.contactsService.update(dto.contactId, contactUpdate as any);
    await this.contactsService.logActivity(
      dto.contactId,
      'follow_up',
      `${dto.type === 'call' ? 'Call' : 'Follow-up'} scheduled for ${scheduledAt.toLocaleString()}`,
    );

    this.eventsGateway?.emitCrmUpdate('crm:followup_updated', { followUp, action: 'created' });
    return followUp;
  }

  async update(id: string, dto: UpdateFollowUpDto): Promise<CrmFollowUp> {
    const f = await this.followUpRepo.findOne({ where: { id } });
    if (!f) throw new NotFoundException('Follow-up not found');

    Object.assign(f, {
      ...dto,
      scheduledAt: dto.scheduledAt ? new Date(dto.scheduledAt) : f.scheduledAt,
      completedAt: dto.status === 'completed' ? new Date() : f.completedAt,
    });
    const saved = await this.followUpRepo.save(f);
    this.eventsGateway?.emitCrmUpdate('crm:followup_updated', { followUp: saved, action: 'updated' });
    return saved;
  }

  async delete(id: string): Promise<void> {
    await this.followUpRepo.delete({ id });
    this.eventsGateway?.emitCrmUpdate('crm:followup_updated', { followUpId: id, action: 'deleted' });
  }
}
