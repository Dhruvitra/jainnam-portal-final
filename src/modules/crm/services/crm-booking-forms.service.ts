import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import { Like, Repository } from 'typeorm';
import * as crypto from 'crypto';
import { CrmBookingForm } from '../entities/crm-booking-form.entity';
import { TravelPackage } from '../entities/travel-package.entity';
import { CrmContact } from '../entities/crm-contact.entity';
import { CrmBooking } from '../entities/crm-booking.entity';
import { CrmContactsService } from './crm-contacts.service';
import { CrmBookingsService } from './crm-bookings.service';
import { CreateBookingFormDto, SubmitBookingFormDto, WebsiteEnquiryDto } from '../dto/crm.dto';
import { PLUGIN_MESSAGE_PORT, type PluginMessagePort } from '../../../core/plugins/plugin-host-ports';
import { EventsGateway } from '../../events/events.gateway';
import { createLogger } from '../../../common/services/logger.service';
import { CurrencyExchangeService } from './currency-exchange.service';
import { normalizePhoneAndDetectCountry } from './phone-country.util';

@Injectable()
export class CrmBookingFormsService {
  private readonly logger = createLogger('CrmBookingFormsService');
  private messagePort?: PluginMessagePort;

  constructor(
    private readonly moduleRef: ModuleRef,
    @InjectRepository(CrmBookingForm, 'data')
    private readonly formRepo: Repository<CrmBookingForm>,
    @InjectRepository(TravelPackage, 'data')
    private readonly pkgRepo: Repository<TravelPackage>,
    @InjectRepository(CrmContact, 'data')
    private readonly contactRepo: Repository<CrmContact>,
    @InjectRepository(CrmBooking, 'data')
    private readonly bookingRepo: Repository<CrmBooking>,
    private readonly contactsService: CrmContactsService,
    private readonly bookingsService: CrmBookingsService,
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

  private buildPublicUrl(token: string, baseUrl?: string): string {
    const cleanBase = (baseUrl || process.env.PUBLIC_URL || process.env.BASE_URL || 'http://localhost:2785')
      .trim()
      .replace(/\/+$/, '');
    return `${cleanBase}/booking-form/${token}`;
  }

  async createBookingForm(dto: CreateBookingFormDto): Promise<{ form: CrmBookingForm; url: string; whatsappSent: boolean }> {
    let pkg = await this.pkgRepo.findOne({
      where: [{ id: dto.packageId }, { packageCode: dto.packageId }],
    });
    if (!pkg && dto.packageId?.trim()) {
      pkg = await this.pkgRepo
        .createQueryBuilder('p')
        .where('LOWER(p.name) LIKE :name', { name: `%${dto.packageId.trim().toLowerCase()}%` })
        .getOne();
    }
    if (!pkg) throw new NotFoundException('Travel package not found');

    let contact: CrmContact | null = null;
    if (dto.contactId) {
      contact = await this.contactRepo.findOne({ where: { id: dto.contactId } });
    } else if (dto.chatId) {
      contact = await this.contactRepo.findOne({ where: { chatId: dto.chatId } });
    }

    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const sessionId = dto.sessionId || contact?.sessionId || null;
    const chatId = dto.chatId || contact?.chatId || (contact?.whatsappNumber ? `${contact.whatsappNumber}@s.whatsapp.net` : null);

    const form = await this.formRepo.save(
      this.formRepo.create({
        token,
        contactId: contact?.id || dto.contactId || null,
        sessionId,
        chatId,
        whatsappAccountId: contact?.originAccountId || null,
        packageId: pkg.id,
        packageCode: pkg.packageCode,
        packageName: pkg.name,
        destination: pkg.destination,
        duration: pkg.duration,
        packagePrice: pkg.pricePerPerson || pkg.startingPrice || 0,
        currency: pkg.currency || 'INR',
        isReusable: Boolean(dto.isReusable),
        source: dto.source || (dto.isReusable ? 'ads' : 'whatsapp_ai'),
        prefillData: {
          fullName: contact?.name && !contact.name.startsWith('+') ? contact.name : '',
          whatsappNumber: contact?.whatsappNumber || (chatId ? chatId.replace(/@.*$/, '') : ''),
          email: contact?.email || '',
          travelStartDate: contact?.travelStartDate || '',
          returnDate: contact?.returnDate || '',
          adults: contact?.adults || 2,
          children: contact?.children || 0,
          childrenAges: contact?.childrenAges || '',
          rooms: contact?.rooms || 1,
          hotelCategory: contact?.hotelPreference || pkg.hotelCategory || '4 Star',
        },
        status: 'pending',
        expiresAt,
      }),
    );

    const url = this.buildPublicUrl(token, dto.baseUrl);
    let whatsappSent = false;

    if (dto.sendWhatsApp && sessionId && chatId) {
      const port = this.resolveMessagePort();
      if (port) {
        try {
          const text = [
            `Thank you for selecting our *${pkg.name}* (${pkg.duration}) package! 🎉`,
            ``,
            `Please complete your booking details using the secure link below:`,
            url,
            ``,
            `Your selected package & price (${pkg.currency} ${(pkg.pricePerPerson || pkg.startingPrice).toLocaleString()} / person) are already pre-filled in the form.`,
          ].join('\n');
          await port.sendText(sessionId, { chatId, text });
          whatsappSent = true;
        } catch (err) {
          this.logger.warn('Failed to send booking form link via WhatsApp', {
            error: err instanceof Error ? err.message : String(err),
          });
        }
      }
    }

    return { form, url, whatsappSent };
  }

  async getAdFormLinks(baseUrl?: string) {
    const forms = await this.formRepo.find({
      where: { isReusable: true },
      order: { createdAt: 'DESC' },
    });

    const results = await Promise.all(
      forms.map(async form => {
        const pkg = await this.pkgRepo.findOne({ where: { id: form.packageId } });
        // Count how many bookings were made with this token or package under source 'ads'
        let submissionsCount = 0;
        try {
          submissionsCount = await this.bookingRepo.count({
            where: [
              { notes: Like(`%${form.token}%`) },
              { packageId: form.packageId, notes: Like('%Ads%') },
            ],
          });
        } catch {
          submissionsCount = 0;
        }

        return {
          id: form.id,
          token: form.token,
          url: this.buildPublicUrl(form.token, baseUrl),
          packageId: form.packageId,
          packageCode: form.packageCode || pkg?.packageCode || 'PKG',
          packageName: pkg?.name || form.packageName,
          destination: pkg?.destination || form.destination,
          duration: pkg?.duration || form.duration,
          packagePrice: pkg ? pkg.pricePerPerson || pkg.startingPrice : form.packagePrice,
          childPrice: pkg?.childPrice || 0,
          currency: pkg?.currency || form.currency,
          source: form.source || 'ads',
          submissionsCount,
          createdAt: form.createdAt,
        };
      }),
    );

    return results;
  }

  async getOrCreateAdFormLink(packageId: string, utmCampaign?: string, baseUrl?: string) {
    let pkg = await this.pkgRepo.findOne({
      where: [{ id: packageId }, { packageCode: packageId }],
    });
    if (!pkg && packageId?.trim()) {
      pkg = await this.pkgRepo
        .createQueryBuilder('p')
        .where('LOWER(p.name) LIKE :name', { name: `%${packageId.trim().toLowerCase()}%` })
        .getOne();
    }
    if (!pkg) {
      throw new NotFoundException(`Travel package "${packageId}" not found`);
    }

    // Check if an active reusable form already exists for this package
    let form = await this.formRepo.findOne({
      where: { packageId: pkg.id, isReusable: true },
      order: { createdAt: 'DESC' },
    });

    if (!form) {
      const token = crypto.randomBytes(32).toString('hex');
      // Set expiration to 10 years for Ads forms (practically indefinite)
      const expiresAt = new Date(Date.now() + 3650 * 24 * 60 * 60 * 1000);

      const newFormEntity = this.formRepo.create({
        token,
        contactId: null,
        sessionId: null,
        chatId: null,
        packageId: pkg.id,
        packageCode: pkg.packageCode,
        packageName: pkg.name,
        destination: pkg.destination,
        duration: pkg.duration,
        packagePrice: pkg.pricePerPerson || pkg.startingPrice || 0,
        currency: pkg.currency || 'INR',
        isReusable: true,
        source: utmCampaign ? `ads_${utmCampaign}` : 'ads',
        prefillData: {},
        status: 'pending',
        expiresAt,
      });
      form = await this.formRepo.save(newFormEntity);
    }

    if (!form) {
      throw new BadRequestException('Could not create or find ad form link');
    }

    const url = this.buildPublicUrl(form.token, baseUrl);
    return {
      form,
      url,
      package: {
        id: pkg.id,
        packageCode: pkg.packageCode,
        name: pkg.name,
        destination: pkg.destination,
        duration: pkg.duration,
        pricePerPerson: pkg.pricePerPerson || pkg.startingPrice || 0,
        currency: pkg.currency || 'INR',
      },
    };
  }

  async getPublicForm(token: string) {
    const form = await this.formRepo.findOne({ where: { token } });
    if (!form) throw new NotFoundException('Booking form link not found or invalid');

    if (!form.isReusable && form.status === 'pending' && form.expiresAt && new Date(form.expiresAt) < new Date()) {
      form.status = 'expired';
      await this.formRepo.save(form);
    }

    if (!form.isReusable && form.status === 'expired') {
      throw new BadRequestException('This booking form link has expired. Please request a new link on WhatsApp.');
    }

    const pkg = await this.pkgRepo.findOne({ where: { id: form.packageId } });

    // Security Check: If a personal booking form is already submitted,
    // NEVER reveal customer private information (phone, email, dates) to any unauthorized person who opens the link.
    if (!form.isReusable && form.status === 'submitted') {
      return {
        token: form.token,
        status: 'submitted',
        alreadySubmitted: true,
        packageId: form.packageId,
        packageCode: form.packageCode,
        packageName: pkg?.name || form.packageName,
        destination: pkg?.destination || form.destination,
        duration: pkg?.duration || form.duration,
        packagePrice: pkg ? pkg.pricePerPerson || pkg.startingPrice : form.packagePrice,
        childPrice: pkg?.childPrice || 0,
        currency: pkg?.currency || form.currency,
        prefillData: null,
        bookingNumber: form.bookingNumber || null,
        submittedAt: form.submittedAt || null,
        expiresAt: form.expiresAt,
        message: 'This booking enquiry has already been submitted and confirmed.',
      };
    }

    return {
      token: form.token,
      status: form.status,
      alreadySubmitted: false,
      isReusable: Boolean(form.isReusable),
      packageId: form.packageId,
      packageCode: form.packageCode,
      packageName: pkg?.name || form.packageName,
      destination: pkg?.destination || form.destination,
      duration: pkg?.duration || form.duration,
      packagePrice: pkg ? pkg.pricePerPerson || pkg.startingPrice : form.packagePrice,
      childPrice: pkg?.childPrice || 0,
      currency: pkg?.currency || form.currency,
      prefillData: form.prefillData,
      bookingNumber: form.bookingNumber || null,
      submittedAt: form.submittedAt || null,
      expiresAt: form.expiresAt,
    };
  }

  async submitPublicForm(token: string, dto: SubmitBookingFormDto) {
    const form = await this.formRepo.findOne({ where: { token } });
    if (!form) throw new NotFoundException('Booking form link not found');

    if (!form.isReusable && form.status === 'submitted') {
      return {
        alreadySubmitted: true,
        bookingNumber: form.bookingNumber,
        bookingId: form.bookingId,
        message: 'This booking enquiry has already been submitted.',
      };
    }

    if (!form.isReusable && form.expiresAt && new Date(form.expiresAt) < new Date()) {
      form.status = 'expired';
      await this.formRepo.save(form);
      throw new BadRequestException('This booking form link has expired.');
    }

    // Never trust prices from the browser — validate against live database package
    const pkg = await this.pkgRepo.findOne({ where: { id: form.packageId } });
    const unitAdultPrice = pkg ? pkg.pricePerPerson || pkg.startingPrice || 0 : form.packagePrice;
    const unitChildPrice = pkg?.childPrice || 0;
    const adults = Math.max(1, Number(dto.adults) || 2);
    const children = Math.max(0, Number(dto.children) || 0);
    const totalAmount = Math.max(0, unitAdultPrice * adults + unitChildPrice * children);

    const cleanPhone = dto.whatsappNumber.replace(/[^\d]/g, '') || dto.whatsappNumber;
    const chatId = form.chatId || `${cleanPhone}@s.whatsapp.net`;

    // 1. Update or create CRM Contact
    let contact: CrmContact | null = null;
    if (form.contactId) {
      contact = await this.contactRepo.findOne({ where: { id: form.contactId } });
    }
    if (!contact) {
      const res = await this.contactsService.findOrCreateFromWhatsApp({
        whatsappNumber: cleanPhone,
        chatId,
        sessionId: form.sessionId || undefined,
        name: dto.fullName,
        source: 'whatsapp_booking_form',
      });
      contact = res.contact;
    }

    await this.contactsService.update(contact.id, {
      name: dto.fullName,
      email: dto.email || contact.email || undefined,
      destination: pkg?.destination || form.destination,
      travelStartDate: dto.travelStartDate,
      returnDate: dto.returnDate || undefined,
      adults,
      children,
      childrenAges: dto.childrenAges || undefined,
      rooms: dto.rooms || 1,
      budget: totalAmount,
      source: 'whatsapp_booking_form',
      campaign: pkg ? `${pkg.name} (${pkg.packageCode || ''})` : form.packageName,
      hotelPreference: dto.hotelCategory || undefined,
      specialRequirements: [
        dto.city ? `City: ${dto.city}` : null,
        dto.mealPlan ? `Meal: ${dto.mealPlan}` : null,
        dto.flightRequired !== undefined ? `Flight: ${dto.flightRequired ? 'Yes' : 'No'}` : null,
        dto.visaRequired !== undefined ? `Visa: ${dto.visaRequired ? 'Yes' : 'No'}` : null,
        `Package: ${pkg?.name || form.packageName}`,
        dto.specialRequests || null,
      ]
        .filter(Boolean)
        .join(' | '),
      leadStatus: 'booked',
    });

    // 2. Create CRM Booking under the exact WhatsApp contact/session
    const bookingNotes = [
      `Submitted via Customer Booking Form (${form.token})`,
      dto.city ? `Departure City: ${dto.city}` : null,
      dto.mealPlan ? `Meal Plan: ${dto.mealPlan}` : null,
      dto.flightRequired !== undefined ? `Flight Required: ${dto.flightRequired ? 'Yes' : 'No'}` : null,
      dto.visaRequired !== undefined ? `Visa Required: ${dto.visaRequired ? 'Yes' : 'No'}` : null,
      dto.hotelCategory ? `Hotel Category: ${dto.hotelCategory}` : null,
      dto.childrenAges ? `Children Ages: ${dto.childrenAges}` : null,
      dto.specialRequests ? `Special Requests: ${dto.specialRequests}` : null,
    ]
      .filter(Boolean)
      .join(' | ');

    const booking = await this.bookingsService.create({
      contactId: contact.id,
      whatsappAccountId: form.whatsappAccountId || contact.originAccountId || undefined,
      packageId: pkg?.id || form.packageId,
      customerName: dto.fullName,
      contactNumber: cleanPhone,
      packageName: pkg?.name || form.packageName,
      destination: pkg?.destination || form.destination,
      travelDate: dto.travelStartDate,
      returnDate: dto.returnDate || undefined,
      adults,
      children,
      rooms: dto.rooms || 1,
      totalAmount,
      advancePayment: 0,
      currency: pkg?.currency || form.currency || 'INR',
      notes: bookingNotes,
    });

    // 3. Mark form submitted (only lock single-use customer tokens; keep reusable ad forms active)
    if (!form.isReusable) {
      form.status = 'submitted';
      form.contactId = contact.id;
      form.bookingId = booking.id;
      form.bookingNumber = booking.bookingNumber;
      form.submittedData = { ...dto };
      form.submittedAt = new Date();
      await this.formRepo.save(form);
    }

    // 4. Notify team on dashboard
    await this.contactsService.createNotification(
      'Booking Form Submitted',
      `${dto.fullName} submitted booking form for ${booking.packageName} (Ref: ${booking.bookingNumber}).`,
      'booking',
      'booking',
      booking.id,
    );
    this.eventsGateway?.emitCrmUpdate('crm:booking_updated', { booking, action: 'form_submitted' });

    // 5. Send WhatsApp thank-you confirmation back to customer
    if (form.sessionId && chatId) {
      const port = this.resolveMessagePort();
      if (port) {
        try {
          const confirmMsg = [
            `Thank you, *${dto.fullName}*! ✅ We have received your booking details for *${booking.packageName}*.`,
            ``,
            `*Booking Reference:* ${booking.bookingNumber}`,
            `*Travel Date:* ${dto.travelStartDate}`,
            `*Travellers:* ${adults} Adult(s)${children ? `, ${children} Child(ren)` : ''}`,
            `*Estimated Total:* ${booking.currency} ${totalAmount.toLocaleString()}`,
            ``,
            `Our travel specialist will review your details and connect with you shortly to finalize your itinerary!`,
          ].join('\n');
          await port.sendText(form.sessionId, { chatId, text: confirmMsg });
        } catch (err) {
          this.logger.warn('Failed to send WhatsApp confirmation after booking form submit', {
            error: err instanceof Error ? err.message : String(err),
          });
        }
      }
    }

    return {
      alreadySubmitted: false,
      bookingNumber: booking.bookingNumber,
      bookingId: booking.id,
      packageName: booking.packageName,
      destination: booking.destination,
      totalAmount: booking.totalAmount,
      currency: booking.currency,
    };
  }

  /**
   * Public enquiry endpoint for external website forms, landing pages, and advertisements.
   * Directly creates/updates contacts in existing CRM (/crm/contacts) with zero authentication barrier.
   */
  async submitWebsiteEnquiry(
    dto: WebsiteEnquiryDto,
    meta?: { ipAddress?: string; leadSource?: string },
  ): Promise<{
    success: boolean;
    message: string;
    contactId: string;
    bookingNumber?: string | null;
    packageName?: string | null;
  }> {
    const rawPhone = String(dto.whatsappNumber || '').trim();
    if (!rawPhone) {
      throw new BadRequestException('WhatsApp number or phone number is required.');
    }

    const phoneInfo = normalizePhoneAndDetectCountry(rawPhone);
    const cleanPhone = phoneInfo.cleanDigits || rawPhone.replace(/\D/g, '');
    const leadSource = meta?.leadSource || dto.source || (dto.utmSource ? `${dto.utmSource}_ads` : 'website');

    // Deduplicate and find or create contact in single CRM Contacts table
    const { contact } = await this.contactsService.findOrCreateFromWhatsApp({
      whatsappNumber: cleanPhone,
      name: dto.fullName?.trim() || undefined,
      source: leadSource,
    });

    // Collect travel information
    const updateData: Record<string, unknown> = {};
    if (dto.fullName && (!contact.name || contact.name.startsWith('+') || contact.name === 'WhatsApp User')) {
      updateData.name = dto.fullName.trim();
    }
    if (dto.email && !contact.email) updateData.email = dto.email.trim();
    if (dto.destination) updateData.destination = dto.destination.trim();
    if (dto.travelStartDate) updateData.travelStartDate = dto.travelStartDate;
    if (dto.returnDate) updateData.returnDate = dto.returnDate;
    if (dto.adults) updateData.adults = Math.max(1, Number(dto.adults) || 1);
    if (dto.children !== undefined) updateData.children = Math.max(0, Number(dto.children) || 0);
    if (dto.budget) updateData.budget = Number(dto.budget) || undefined;

    const tagBadges = ['[Website Lead]'];
    if (
      dto.specialRequirements?.toLowerCase().includes('ladies') ||
      dto.destination?.toLowerCase().includes('ladies')
    ) {
      tagBadges.push('[Ladies Tour]');
    }
    if (dto.utmCampaign) {
      tagBadges.push(`[Ad Campaign: ${dto.utmCampaign}]`);
    }

    const specialNotes = [
      tagBadges.join(' '),
      dto.departureCity ? `Departure City: ${dto.departureCity}` : null,
      dto.specialRequirements ? `Special Requirements: ${dto.specialRequirements}` : null,
      dto.packageName ? `Interested Package: ${dto.packageName}` : null,
      dto.utmSource ? `UTM Source: ${dto.utmSource}` : null,
    ]
      .filter(Boolean)
      .join(' | ');

    if (specialNotes) {
      updateData.specialRequirements = contact.specialRequirements
        ? `${contact.specialRequirements} | ${specialNotes}`
        : specialNotes;
    }

    if (dto.utmCampaign) updateData.campaign = dto.utmCampaign;
    updateData.source = leadSource;
    updateData.leadStatus = 'hot';

    await this.contactsService.update(contact.id, updateData);

    // Check if linked to package
    let pkg: TravelPackage | null = null;
    if (dto.packageId) {
      pkg = await this.pkgRepo.findOne({ where: [{ id: dto.packageId }, { packageCode: dto.packageId }] });
    } else if (dto.packageName) {
      pkg = await this.pkgRepo.findOne({ where: { name: dto.packageName } });
    }

    let bookingNumber: string | null = null;
    if (pkg) {
      const adults = Math.max(1, Number(dto.adults) || 2);
      const children = Math.max(0, Number(dto.children) || 0);
      const unitPrice = pkg.pricePerPerson || pkg.startingPrice || 0;
      const totalAmount = unitPrice * adults + (pkg.childPrice || 0) * children;

      const booking = await this.bookingsService.create({
        contactId: contact.id,
        packageId: pkg.id,
        customerName: dto.fullName || contact.name,
        contactNumber: cleanPhone,
        packageName: pkg.name,
        destination: pkg.destination,
        travelDate: dto.travelStartDate || new Date().toISOString().slice(0, 10),
        returnDate: dto.returnDate || undefined,
        adults,
        children,
        rooms: 1,
        totalAmount,
        advancePayment: 0,
        currency: pkg.currency || 'INR',
        notes: `Submitted via Website / Ads Form. ${specialNotes}`,
      });
      bookingNumber = booking.bookingNumber;
    }

    await this.contactsService.logActivity(
      contact.id,
      'inquiry_created',
      `Website enquiry received from ${dto.fullName} for ${dto.destination || pkg?.destination || 'Travel Package'} (${leadSource})`,
    );

    await this.contactsService.createNotification(
      'New Website / Ads Lead',
      `${dto.fullName} (+${cleanPhone}) submitted an enquiry for ${dto.destination || pkg?.name || 'Travel'}.`,
      'lead',
      'contact',
      contact.id,
    );

    this.eventsGateway?.emitCrmUpdate('crm:contact_updated', { contact, action: 'created' });

    return {
      success: true,
      message: 'Enquiry received successfully. Our travel specialist will contact you shortly.',
      contactId: contact.id,
      bookingNumber,
      packageName: pkg?.name || dto.packageName || null,
    };
  }

  /**
   * Creates or updates a CRM Contact and saves a CRM Booking directly from WhatsApp chat/audio
   * or the Inbox without requiring any external/localhost booking form link.
   */
  async createDirectBookingFromChat(input: {
    sessionId?: string;
    chatId: string;
    contactId?: string;
    packageId: string;
    fullName?: string;
    email?: string;
    city?: string;
    travelStartDate?: string;
    returnDate?: string;
    adults?: number;
    children?: number;
    childrenAges?: string;
    rooms?: number;
    hotelCategory?: string;
    mealPlan?: string;
    flightRequired?: boolean;
    visaRequired?: boolean;
    specialRequests?: string;
    sendWhatsApp?: boolean;
    sourceLabel?: string;
  }): Promise<{
    bookingNumber: string;
    bookingId: string;
    contactId: string;
    packageName: string;
    destination: string;
    totalAmount: number;
    currency: string;
    whatsappSent: boolean;
  }> {
    let pkg = await this.pkgRepo.findOne({
      where: [{ id: input.packageId }, { packageCode: input.packageId }],
    });
    if (!pkg && input.packageId?.trim()) {
      pkg = await this.pkgRepo
        .createQueryBuilder('p')
        .where('LOWER(p.name) LIKE :name', { name: `%${input.packageId.trim().toLowerCase()}%` })
        .getOne();
    }
    if (!pkg) throw new NotFoundException('Travel package not found');

    const cleanPhone = input.chatId.replace(/@.*$/, '').replace(/[^\d]/g, '') || input.chatId.replace(/@.*$/, '');
    let contact: CrmContact | null = null;
    if (input.contactId) {
      contact = await this.contactRepo.findOne({ where: { id: input.contactId } });
    }
    if (!contact && input.chatId) {
      contact = await this.contactRepo.findOne({ where: { chatId: input.chatId } });
    }
    if (!contact) {
      const res = await this.contactsService.findOrCreateFromWhatsApp({
        whatsappNumber: cleanPhone,
        chatId: input.chatId,
        sessionId: input.sessionId,
        name: input.fullName?.trim() || undefined,
        source: 'whatsapp_direct_chat',
      });
      contact = res.contact;
    }

    const resolvedName =
      input.fullName?.trim() ||
      (contact.name && !contact.name.startsWith('+') ? contact.name : `WhatsApp ${cleanPhone}`);
    const adults = Math.max(1, Number(input.adults) || contact.adults || 2);
    const children = Math.max(0, Number(input.children ?? contact.children) || 0);
    const rooms = Math.max(1, Number(input.rooms) || contact.rooms || 1);
    const travelStartDate =
      input.travelStartDate?.trim() || contact.travelStartDate || new Date().toISOString().slice(0, 10);
    const returnDate = input.returnDate?.trim() || contact.returnDate || undefined;

    const unitAdultPrice = pkg.pricePerPerson || pkg.startingPrice || 0;
    const unitChildPrice = pkg.childPrice || 0;
    const baseTotalInr = Math.max(0, unitAdultPrice * adults + unitChildPrice * children);
    const targetCurrency = (contact.preferredCurrency || contact.currency || pkg.currency || 'INR').toUpperCase();

    let totalAmount = baseTotalInr;
    let bookingCurrency = pkg.currency || 'INR';
    let exchangeRate = 1;
    let exchangeRateAt: string | undefined;

    if (targetCurrency !== 'INR') {
      try {
        const fxService = this.moduleRef.get(CurrencyExchangeService, { strict: false });
        if (fxService) {
          const converted = await fxService.convertFromInr(baseTotalInr, targetCurrency, {
            contactId: contact.id,
            source: 'booking',
            log: true,
          });
          totalAmount = converted.convertedAmount;
          bookingCurrency = converted.targetCurrency;
          exchangeRate = converted.exchangeRate;
          exchangeRateAt = converted.rateTimestamp || undefined;
        }
      } catch (err) {
        this.logger.warn('Currency conversion fallback to INR for direct chat booking', {
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    const specialReqText = [
      input.city ? `City: ${input.city}` : null,
      input.mealPlan ? `Meal: ${input.mealPlan}` : null,
      input.flightRequired !== undefined ? `Flight: ${input.flightRequired ? 'Yes' : 'No'}` : null,
      input.visaRequired !== undefined ? `Visa: ${input.visaRequired ? 'Yes' : 'No'}` : null,
      input.specialRequests || null,
    ]
      .filter(Boolean)
      .join(' | ');

    await this.contactsService.update(contact.id, {
      name: resolvedName,
      email: input.email?.trim() || contact.email || undefined,
      destination: pkg.destination,
      travelStartDate,
      returnDate,
      adults,
      children,
      childrenAges: input.childrenAges?.trim() || contact.childrenAges || undefined,
      rooms,
      hotelPreference: input.hotelCategory?.trim() || contact.hotelPreference || pkg.hotelCategory || undefined,
      specialRequirements: specialReqText || contact.specialRequirements || undefined,
      leadStatus: 'booked',
    });

    const bookingNotes = [
      `Saved directly via ${input.sourceLabel || 'WhatsApp Chat'}`,
      input.city ? `Departure City: ${input.city}` : null,
      input.mealPlan ? `Meal Plan: ${input.mealPlan}` : null,
      input.flightRequired !== undefined ? `Flight Required: ${input.flightRequired ? 'Yes' : 'No'}` : null,
      input.visaRequired !== undefined ? `Visa Required: ${input.visaRequired ? 'Yes' : 'No'}` : null,
      input.hotelCategory ? `Hotel Category: ${input.hotelCategory}` : null,
      input.childrenAges ? `Children Ages: ${input.childrenAges}` : null,
      input.specialRequests ? `Special Requests: ${input.specialRequests}` : null,
    ]
      .filter(Boolean)
      .join(' | ');

    const booking = await this.bookingsService.create({
      contactId: contact.id,
      whatsappAccountId: contact.originAccountId || undefined,
      packageId: pkg.id,
      customerName: resolvedName,
      contactNumber: cleanPhone,
      packageName: pkg.name,
      destination: pkg.destination,
      travelDate: travelStartDate,
      returnDate,
      adults,
      children,
      rooms,
      totalAmount,
      advancePayment: 0,
      currency: bookingCurrency,
      baseCurrency: pkg.currency || 'INR',
      baseTotalAmount: baseTotalInr,
      exchangeRate,
      exchangeRateAt,
      notes: bookingNotes,
    });

    let whatsappSent = false;
    if (input.sendWhatsApp && input.sessionId && input.chatId) {
      const port = this.resolveMessagePort();
      if (port) {
        try {
          const confirmMsg = [
            `Thank you, *${resolvedName}*! ✅ Your booking for *${booking.packageName}* has been saved.`,
            ``,
            `*Booking Reference:* ${booking.bookingNumber}`,
            `*Travel Date:* ${travelStartDate}`,
            `*Travellers:* ${adults} Adult(s)${children ? `, ${children} Child(ren)` : ''}`,
            `*Estimated Total:* ${booking.currency} ${totalAmount.toLocaleString()}`,
            ``,
            `Our travel specialist will connect with you shortly to finalize your itinerary!`,
          ].join('\n');
          await port.sendText(input.sessionId, { chatId: input.chatId, text: confirmMsg });
          whatsappSent = true;
        } catch (err) {
          this.logger.warn('Failed to send WhatsApp confirmation for direct chat booking', {
            error: err instanceof Error ? err.message : String(err),
          });
        }
      }
    }

    return {
      bookingNumber: booking.bookingNumber,
      bookingId: booking.id,
      contactId: contact.id,
      packageName: booking.packageName,
      destination: booking.destination,
      totalAmount: booking.totalAmount,
      currency: booking.currency,
      whatsappSent,
    };
  }
}
