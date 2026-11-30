import { Injectable, NotFoundException, BadRequestException, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { LeadForm, LeadFormField, LeadFormStatus, LeadFormType } from '../entities/lead-form.entity';
import { LeadFormSubmission } from '../entities/lead-form-submission.entity';
import { CrmContact } from '../entities/crm-contact.entity';
import { TravelPackage } from '../entities/travel-package.entity';
import { CrmContactsService } from './crm-contacts.service';
import { EventsGateway } from '../../events/events.gateway';
import { createLogger } from '../../../common/services/logger.service';
import { PLUGIN_MESSAGE_PORT, type PluginMessagePort } from '../../../core/plugins/plugin-host-ports';
import { ModuleRef } from '@nestjs/core';
import { normalizePhoneAndDetectCountry } from './phone-country.util';

export interface CreateLeadFormDto {
  title: string;
  description?: string;
  slug?: string;
  formType?: LeadFormType;
  fields?: LeadFormField[];
  sessionId?: string;
  packageId?: string;
  destination?: string;
  headerImageUrl?: string;
  successMessage?: string;
}

export interface PublicSubmitDto {
  // Core contact fields
  fullName?: string;
  whatsappNumber?: string;
  email?: string;
  // Travel requirements
  destination?: string;
  travelStartDate?: string;
  returnDate?: string;
  adults?: number;
  children?: number;
  budget?: number;
  departureCity?: string;
  specialRequirements?: string;
  // Package selection
  packageId?: string;
  packageName?: string;
  // UTM & tracking
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
  utmTerm?: string;
  fbclid?: string;
  gclid?: string;
  landingUrl?: string;
  // Additional free fields
  [key: string]: unknown;
}

/** Default fields for a WhatsApp booking enquiry form */
const DEFAULT_WHATSAPP_FIELDS: LeadFormField[] = [
  { id: 'fullName',       type: 'text',     label: 'Full Name',          required: true,  order: 1 },
  { id: 'whatsappNumber', type: 'phone',    label: 'WhatsApp Number',    required: true,  order: 2 },
  { id: 'email',          type: 'email',    label: 'Email Address',      required: false, order: 3 },
  { id: 'travelStartDate',type: 'date',     label: 'Travel Date',        required: true,  order: 4 },
  { id: 'returnDate',     type: 'date',     label: 'Return Date',        required: false, order: 5 },
  { id: 'adults',         type: 'number',   label: 'Adults',             required: true,  order: 6 },
  { id: 'children',       type: 'number',   label: 'Children',           required: false, order: 7 },
  { id: 'departureCity',  type: 'text',     label: 'Departure City',     required: false, order: 8 },
  { id: 'hotelCategory',  type: 'select',   label: 'Hotel Category',     required: false, order: 9,
    options: ['3 Star', '4 Star', '5 Star', 'Budget', 'Luxury Resort'] },
  { id: 'specialRequirements', type: 'textarea', label: 'Special Requirements', required: false, order: 10 },
];

/** Default fields for an advertisement landing page form */
const DEFAULT_AD_FIELDS: LeadFormField[] = [
  { id: 'fullName',       type: 'text',     label: 'Full Name',          required: true,  order: 1 },
  { id: 'whatsappNumber', type: 'phone',    label: 'WhatsApp Number',    required: true,  order: 2 },
  { id: 'email',          type: 'email',    label: 'Email Address',      required: false, order: 3 },
  { id: 'destination',    type: 'text',     label: 'Dream Destination',  required: false, order: 4 },
  { id: 'travelStartDate',type: 'date',     label: 'Travel Date',        required: false, order: 5 },
  { id: 'adults',         type: 'number',   label: 'No. of Travellers',  required: false, order: 6 },
  { id: 'budget',         type: 'number',   label: 'Budget (₹)',         required: false, order: 7 },
  { id: 'departureCity',  type: 'text',     label: 'Departure City',     required: false, order: 8 },
  { id: 'specialRequirements', type: 'textarea', label: 'Any Special Requirements?', required: false, order: 9 },
];

@Injectable()
export class LeadFormsService {
  private readonly logger = createLogger('LeadFormsService');
  private messagePort?: PluginMessagePort;

  constructor(
    private readonly moduleRef: ModuleRef,
    @InjectRepository(LeadForm, 'data')
    private readonly formRepo: Repository<LeadForm>,
    @InjectRepository(LeadFormSubmission, 'data')
    private readonly submissionRepo: Repository<LeadFormSubmission>,
    @InjectRepository(CrmContact, 'data')
    private readonly contactRepo: Repository<CrmContact>,
    @InjectRepository(TravelPackage, 'data')
    private readonly pkgRepo: Repository<TravelPackage>,
    private readonly contactsService: CrmContactsService,
    @Optional()
    private readonly eventsGateway?: EventsGateway,
  ) {}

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

  // ========== SLUG GENERATION ==========

  private generateSlug(title: string): string {
    const base = title
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .slice(0, 80);
    const suffix = Math.random().toString(36).slice(2, 7);
    return `${base}-${suffix}`;
  }

  // ========== ADMIN: CRUD ==========

  async createForm(dto: CreateLeadFormDto): Promise<LeadForm> {
    const slug = dto.slug?.trim() || this.generateSlug(dto.title);
    const existing = await this.formRepo.findOne({ where: { slug } });
    if (existing) {
      throw new BadRequestException(`Slug "${slug}" is already in use. Choose a different title or slug.`);
    }

    const defaultFields = dto.formType === 'whatsapp_enquiry' ? DEFAULT_WHATSAPP_FIELDS : DEFAULT_AD_FIELDS;
    const form = await this.formRepo.save(
      this.formRepo.create({
        title: dto.title,
        description: dto.description || null,
        slug,
        formType: dto.formType || 'ad_landing_page',
        status: 'draft',
        fields: dto.fields && dto.fields.length > 0 ? dto.fields : defaultFields,
        sessionId: dto.sessionId || null,
        packageId: dto.packageId || null,
        destination: dto.destination || null,
        headerImageUrl: dto.headerImageUrl || null,
        successMessage:
          dto.successMessage ||
          'ખૂબ ખૂબ આભાર! 🙏 અમારી Travel Team ટૂંક સમયમાં WhatsApp પર સંપર્ક કરશે.',
        totalViews: 0,
        totalSubmissions: 0,
      }),
    );
    this.logger.log(`Lead form created: ${form.id} (${form.slug})`);
    return form;
  }

  async listForms(opts: { status?: LeadFormStatus; formType?: LeadFormType; take?: number; skip?: number }) {
    const qb = this.formRepo.createQueryBuilder('f');
    if (opts.status) qb.andWhere('f.status = :status', { status: opts.status });
    if (opts.formType) qb.andWhere('f.formType = :ft', { ft: opts.formType });
    qb.orderBy('f.createdAt', 'DESC').take(opts.take || 50).skip(opts.skip || 0);
    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async findById(id: string): Promise<LeadForm> {
    const form = await this.formRepo.findOne({ where: { id } });
    if (!form) throw new NotFoundException('Lead form not found');
    return form;
  }

  async findBySlug(slug: string): Promise<LeadForm> {
    const form = await this.formRepo.findOne({ where: { slug } });
    if (!form) throw new NotFoundException('Lead form not found');
    return form;
  }

  async updateForm(id: string, dto: Partial<CreateLeadFormDto>): Promise<LeadForm> {
    const form = await this.findById(id);
    if (dto.slug && dto.slug !== form.slug) {
      const existing = await this.formRepo.findOne({ where: { slug: dto.slug } });
      if (existing && existing.id !== id) {
        throw new BadRequestException(`Slug "${dto.slug}" is already in use.`);
      }
    }
    Object.assign(form, {
      ...(dto.title !== undefined && { title: dto.title }),
      ...(dto.description !== undefined && { description: dto.description }),
      ...(dto.slug !== undefined && { slug: dto.slug }),
      ...(dto.formType !== undefined && { formType: dto.formType }),
      ...(dto.fields !== undefined && { fields: dto.fields }),
      ...(dto.sessionId !== undefined && { sessionId: dto.sessionId }),
      ...(dto.packageId !== undefined && { packageId: dto.packageId }),
      ...(dto.destination !== undefined && { destination: dto.destination }),
      ...(dto.headerImageUrl !== undefined && { headerImageUrl: dto.headerImageUrl }),
      ...(dto.successMessage !== undefined && { successMessage: dto.successMessage }),
    });
    return this.formRepo.save(form);
  }

  async publishForm(id: string): Promise<LeadForm> {
    const form = await this.findById(id);
    form.status = 'published';
    return this.formRepo.save(form);
  }

  async unpublishForm(id: string): Promise<LeadForm> {
    const form = await this.findById(id);
    form.status = 'draft';
    return this.formRepo.save(form);
  }

  async deleteForm(id: string): Promise<void> {
    const form = await this.findById(id);
    form.status = 'archived';
    await this.formRepo.save(form);
  }

  async duplicateForm(id: string): Promise<LeadForm> {
    const original = await this.findById(id);
    const newTitle = `${original.title} (Copy)`;
    return this.createForm({
      title: newTitle,
      description: original.description || undefined,
      formType: original.formType,
      fields: original.fields,
      sessionId: original.sessionId || undefined,
      packageId: original.packageId || undefined,
      destination: original.destination || undefined,
      headerImageUrl: original.headerImageUrl || undefined,
      successMessage: original.successMessage || undefined,
    });
  }

  // ========== PUBLIC: GET FORM FOR RENDERING ==========

  async getPublicForm(slug: string) {
    const form = await this.formRepo.findOne({ where: { slug } });
    if (!form || form.status === 'archived') {
      throw new NotFoundException('Form not found');
    }

    // Track view count (fire-and-forget)
    this.formRepo.update({ id: form.id }, { totalViews: form.totalViews + 1 }).catch(() => undefined);

    // Resolve package if linked
    let packageInfo: { name: string; destination: string; pricePerPerson: number; currency: string } | null = null;
    if (form.packageId) {
      const pkg = await this.pkgRepo.findOne({ where: { id: form.packageId } });
      if (pkg) {
        packageInfo = {
          name: pkg.name,
          destination: pkg.destination,
          pricePerPerson: pkg.pricePerPerson || pkg.startingPrice || 0,
          currency: pkg.currency || 'INR',
        };
      }
    }

    return {
      id: form.id,
      title: form.title,
      description: form.description,
      slug: form.slug,
      formType: form.formType,
      fields: form.fields.filter(f => !f.hidden),
      destination: form.destination || packageInfo?.destination,
      packageId: form.packageId,
      packageInfo,
      successMessage: form.successMessage,
      headerImageUrl: form.headerImageUrl,
    };
  }

  // ========== PUBLIC: SUBMIT FORM → CRM CONTACT ==========

  async submitPublicForm(
    slug: string,
    dto: PublicSubmitDto,
    meta: { ipAddress?: string; leadSource?: string },
  ) {
    const form = await this.formRepo.findOne({ where: { slug } });
    if (!form || form.status === 'archived') {
      throw new NotFoundException('Form not found');
    }
    if (form.status === 'draft') {
      throw new BadRequestException('This form is not yet published.');
    }

    const rawPhone = String(dto.whatsappNumber || '').replace(/[^0-9+]/g, '').trim();
    if (!rawPhone) {
      throw new BadRequestException('WhatsApp number is required');
    }

    const phoneInfo = normalizePhoneAndDetectCountry(rawPhone);
    const cleanPhone = phoneInfo.cleanDigits || rawPhone.replace(/\D/g, '');

    // ===== DEDUP: find existing contact using existing CRM service =====
    const { contact, created } = await this.contactsService.findOrCreateFromWhatsApp({
      whatsappNumber: cleanPhone,
      name: dto.fullName?.toString().trim() || undefined,
      source: meta.leadSource || this.inferLeadSource(dto),
    });

    // ===== UPDATE EXISTING CONTACT (never overwrite with empty values) =====
    const updatePayload: Record<string, unknown> = {};
    if (dto.fullName && !contact.name.startsWith('+')) { /* name already set by findOrCreate */ }
    if (dto.email && !contact.email) updatePayload.email = dto.email;
    if (dto.destination && !contact.destination) updatePayload.destination = String(dto.destination);
    else if (dto.destination) updatePayload.destination = String(dto.destination); // always update destination from forms
    if (dto.travelStartDate && !contact.travelStartDate) updatePayload.travelStartDate = String(dto.travelStartDate);
    if (dto.returnDate && !contact.returnDate) updatePayload.returnDate = String(dto.returnDate);
    if (dto.adults && (!contact.adults || contact.adults < Number(dto.adults))) updatePayload.adults = Number(dto.adults);
    if (dto.children !== undefined && contact.children === null) updatePayload.children = Number(dto.children);
    if (dto.budget && (!contact.budget || contact.budget < Number(dto.budget))) updatePayload.budget = Number(dto.budget);
    if (dto.departureCity) {
      const existing = contact.specialRequirements || '';
      if (!existing.includes('From:')) {
        updatePayload.specialRequirements = [existing, `From: ${dto.departureCity}`].filter(Boolean).join(' | ');
      }
    }
    if (dto.specialRequirements) {
      const existing = contact.specialRequirements || '';
      if (!existing.includes(String(dto.specialRequirements))) {
        updatePayload.specialRequirements = [existing, String(dto.specialRequirements)].filter(Boolean).join(' | ');
      }
    }

    // Source attribution
    const resolvedSource = meta.leadSource || this.inferLeadSource(dto);
    if (contact.source === 'whatsapp' || contact.source === 'whatsapp_ai') {
      // Keep more specific source, only override if adding ad source
      if (resolvedSource !== 'whatsapp') updatePayload.source = resolvedSource;
    }

    // UTM campaign
    if (dto.utmCampaign) updatePayload.campaign = String(dto.utmCampaign);

    // Lead status advancement
    if (['new', 'cold'].includes(contact.leadStatus)) {
      updatePayload.leadStatus = 'engaged';
    }

    if (Object.keys(updatePayload).length > 0) {
      await this.contactsService.update(contact.id, updatePayload as any);
    }

    // ===== Resolve package if provided =====
    let resolvedPackageId = dto.packageId?.toString() || form.packageId || null;
    let packageName: string | null = null;
    if (resolvedPackageId) {
      const pkg = await this.pkgRepo.findOne({ where: { id: resolvedPackageId } });
      if (pkg) {
        packageName = pkg.name;
        // Update destination from package if not set
        if (!dto.destination && !contact.destination) {
          await this.contactsService.update(contact.id, { destination: pkg.destination });
        }
      } else {
        resolvedPackageId = null;
      }
    }

    // ===== SAVE SUBMISSION RECORD =====
    const submission = await this.submissionRepo.save(
      this.submissionRepo.create({
        formId: form.id,
        contactId: contact.id,
        packageId: resolvedPackageId || null,
        submittedData: { ...dto },
        leadSource: resolvedSource,
        utmSource: dto.utmSource?.toString() || null,
        utmMedium: dto.utmMedium?.toString() || null,
        utmCampaign: dto.utmCampaign?.toString() || null,
        utmContent: dto.utmContent?.toString() || null,
        utmTerm: dto.utmTerm?.toString() || null,
        fbclid: dto.fbclid?.toString() || null,
        gclid: dto.gclid?.toString() || null,
        landingUrl: dto.landingUrl?.toString() || null,
        ipAddress: meta.ipAddress || null,
        formTitle: form.title,
      }),
    );

    // ===== UPDATE FORM STATS =====
    await this.formRepo.update({ id: form.id }, { totalSubmissions: form.totalSubmissions + 1 });

    // ===== LOG ACTIVITY ON CRM CONTACT =====
    const activityLines = [
      `Source: ${resolvedSource}`,
      `Form: ${form.title}`,
      dto.destination ? `Destination: ${dto.destination}` : null,
      dto.budget ? `Budget: ₹${Number(dto.budget).toLocaleString('en-IN')}` : null,
      dto.adults ? `Travellers: ${dto.adults}` : null,
      dto.travelStartDate ? `Travel Date: ${dto.travelStartDate}` : null,
      packageName ? `Package Interest: ${packageName}` : null,
      dto.specialRequirements ? `Requirements: ${dto.specialRequirements}` : null,
    ].filter(Boolean).join('\n');

    await this.contactsService.logActivity(
      contact.id,
      'form_submission',
      activityLines,
      undefined,
      undefined,
      undefined,
      {
        formId: form.id,
        formSlug: form.slug,
        submissionId: submission.id,
        leadSource: resolvedSource,
        utmCampaign: dto.utmCampaign || null,
        packageId: resolvedPackageId,
      },
    );

    // ===== NOTIFY DASHBOARD =====
    await this.contactsService.createNotification(
      created ? 'New Lead Form Enquiry' : 'Returning Lead: New Enquiry',
      `${contact.name} (${contact.whatsappNumber}) enquired via "${form.title}"${packageName ? ` for ${packageName}` : ''}.`,
      'lead',
      'contact',
      contact.id,
    );

    this.eventsGateway?.emitCrmUpdate('crm:contact_updated', { contact, action: created ? 'created' : 'updated' });

    // ===== SEND WHATSAPP ACKNOWLEDGEMENT (WhatsApp forms only) =====
    if (form.formType === 'whatsapp_enquiry' && form.sessionId) {
      const chatId = `${cleanPhone}@s.whatsapp.net`;
      const port = this.resolveMessagePort();
      if (port) {
        try {
          const ackText = [
            `ખૂબ ખૂબ આભાર, *${contact.name}*! 🙏`,
            ``,
            `અમને તમારી Enquiry મળી ગઈ છે${packageName ? ` (*${packageName}*)` : ''}.`,
            ``,
            `અમારી Travel Team ટૂંક સમયમાં WhatsApp પર સંપર્ક કરશે.`,
            ``,
            `_One Travela & True Mate – Jainam Tours_`,
          ].join('\n');
          await port.sendText(form.sessionId, { chatId, text: ackText });
        } catch (err) {
          this.logger.warn('WhatsApp ack failed after form submit', {
            error: err instanceof Error ? err.message : String(err),
          });
        }
      }
    }

    return {
      success: true,
      contactId: contact.id,
      submissionId: submission.id,
      isNewContact: created,
      successMessage: form.successMessage || 'Your enquiry has been received. We will contact you shortly!',
    };
  }

  // ========== ANALYTICS ==========

  async getAnalytics(opts: { formId?: string; leadSource?: string; startDate?: string; endDate?: string }) {
    const qb = this.submissionRepo.createQueryBuilder('s');
    if (opts.formId) qb.andWhere('s.formId = :formId', { formId: opts.formId });
    if (opts.leadSource) qb.andWhere('s.leadSource = :ls', { ls: opts.leadSource });
    if (opts.startDate) qb.andWhere('s.createdAt >= :start', { start: opts.startDate });
    if (opts.endDate) qb.andWhere('s.createdAt <= :end', { end: opts.endDate });

    const [submissions, totalCount] = await qb.getManyAndCount();

    // Group by source
    const bySource: Record<string, number> = {};
    const byDay: Record<string, number> = {};
    for (const s of submissions) {
      bySource[s.leadSource] = (bySource[s.leadSource] || 0) + 1;
      const day = new Date(s.createdAt).toISOString().slice(0, 10);
      byDay[day] = (byDay[day] || 0) + 1;
    }

    // Forms summary
    const forms = await this.formRepo.find({ order: { totalSubmissions: 'DESC' }, take: 20 });

    return {
      totalSubmissions: totalCount,
      bySource,
      byDay,
      forms: forms.map(f => ({
        id: f.id,
        title: f.title,
        slug: f.slug,
        formType: f.formType,
        status: f.status,
        totalViews: f.totalViews,
        totalSubmissions: f.totalSubmissions,
        conversionRate:
          f.totalViews > 0 ? Math.round((f.totalSubmissions / f.totalViews) * 100) : 0,
      })),
    };
  }

  async listSubmissions(opts: { formId?: string; contactId?: string; take?: number; skip?: number }) {
    const qb = this.submissionRepo.createQueryBuilder('s').orderBy('s.createdAt', 'DESC');
    if (opts.formId) qb.andWhere('s.formId = :formId', { formId: opts.formId });
    if (opts.contactId) qb.andWhere('s.contactId = :contactId', { contactId: opts.contactId });
    qb.take(opts.take || 50).skip(opts.skip || 0);
    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  // ========== HELPERS ==========

  private inferLeadSource(dto: PublicSubmitDto): string {
    if (dto.fbclid) return 'facebook_ads';
    if (dto.gclid) return 'google_ads';
    if (dto.utmSource) {
      const src = String(dto.utmSource).toLowerCase();
      if (src.includes('facebook') || src.includes('fb') || src.includes('instagram') || src.includes('ig')) return 'facebook_ads';
      if (src.includes('google') || src.includes('gads')) return 'google_ads';
      if (src.includes('whatsapp')) return 'whatsapp_ai';
      return src;
    }
    return 'website';
  }
}

