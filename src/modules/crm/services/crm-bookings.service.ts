import { Injectable, NotFoundException, Optional, Inject, forwardRef } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CrmBooking } from '../entities/crm-booking.entity';
import { CrmPayment } from '../entities/crm-payment.entity';
import { CrmContact } from '../entities/crm-contact.entity';
import { TravelPackage } from '../entities/travel-package.entity';
import { WhatsAppCloudConfig } from '../entities/whatsapp-cloud-config.entity';
import { CrmContactsService } from './crm-contacts.service';
import { CreateBookingDto, RecordPaymentDto, UpdateBookingDto } from '../dto/crm.dto';
import { EventsGateway } from '../../events/events.gateway';
import { CrmGoogleSheetsService } from './crm-google-sheets.service';

@Injectable()
export class CrmBookingsService {
  constructor(
    @InjectRepository(CrmBooking, 'data')
    private readonly bookingRepo: Repository<CrmBooking>,
    @InjectRepository(CrmPayment, 'data')
    private readonly paymentRepo: Repository<CrmPayment>,
    @InjectRepository(CrmContact, 'data')
    private readonly contactRepo: Repository<CrmContact>,
    @InjectRepository(TravelPackage, 'data')
    private readonly pkgRepo: Repository<TravelPackage>,
    @InjectRepository(WhatsAppCloudConfig, 'data')
    private readonly accountRepo: Repository<WhatsAppCloudConfig>,
    private readonly contactsService: CrmContactsService,
    @Optional()
    private readonly eventsGateway?: EventsGateway,
    @Optional()
    @Inject(forwardRef(() => CrmGoogleSheetsService))
    private readonly googleSheetsService?: CrmGoogleSheetsService,
  ) {}

  async list(filters: {
    bookingStatus?: string;
    paymentStatus?: string;
    contactId?: string;
    assignedAgentId?: string;
    whatsappAccountId?: string;
    sessionId?: string;
    search?: string;
    take?: number;
    skip?: number;
  }) {
    const qb = this.bookingRepo.createQueryBuilder('b');
    if (filters.bookingStatus && filters.bookingStatus !== 'all') {
      qb.andWhere('b.bookingStatus = :bs', { bs: filters.bookingStatus });
    }
    if (filters.paymentStatus && filters.paymentStatus !== 'all') {
      qb.andWhere('b.paymentStatus = :ps', { ps: filters.paymentStatus });
    }
    if (filters.contactId) {
      qb.andWhere('b.contactId = :contactId', { contactId: filters.contactId });
    }
    if (filters.assignedAgentId) {
      qb.andWhere('b.assignedAgentId = :assignedAgentId', { assignedAgentId: filters.assignedAgentId });
    }
    if (filters.whatsappAccountId && filters.whatsappAccountId !== 'all') {
      qb.andWhere('b.whatsappAccountId = :waId', { waId: filters.whatsappAccountId });
    }
    if (filters.sessionId && filters.sessionId !== 'all') {
      const sessionContacts = await this.contactRepo.find({
        where: { sessionId: filters.sessionId },
        select: { id: true },
      });
      const ids = sessionContacts.map(c => c.id);
      if (ids.length === 0) return { items: [], total: 0 };
      qb.andWhere('b.contactId IN (:...ids)', { ids });
    }
    if (filters.search?.trim()) {
      const s = `%${filters.search.trim().toLowerCase()}%`;
      qb.andWhere(
        '(LOWER(b.bookingNumber) LIKE :s OR LOWER(b.customerName) LIKE :s OR LOWER(b.destination) LIKE :s OR LOWER(b.packageName) LIKE :s)',
        { s },
      );
    }
    qb.orderBy('b.createdAt', 'DESC')
      .take(filters.take || 50)
      .skip(filters.skip || 0);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async findById(id: string): Promise<{ booking: CrmBooking; payments: CrmPayment[] }> {
    const booking = await this.bookingRepo.findOne({ where: { id } });
    if (!booking) throw new NotFoundException('Booking not found');
    const payments = await this.paymentRepo.find({ where: { bookingId: id }, order: { paidAt: 'DESC' } });
    return { booking, payments };
  }

  async create(dto: CreateBookingDto): Promise<CrmBooking> {
    const advance = dto.advancePayment || 0;
    const remaining = Math.max(0, dto.totalAmount - advance);
    const paymentStatus = advance <= 0 ? 'unpaid' : remaining === 0 ? 'paid' : 'partially_paid';
    const bookingNumber = `BK-${new Date().getFullYear()}-${Date.now().toString().slice(-5)}`;
    const account = dto.whatsappAccountId
      ? await this.accountRepo.findOne({ where: { id: dto.whatsappAccountId } })
      : await this.accountRepo.findOne({ where: { isDefault: true } });

    const booking = await this.bookingRepo.save(
      this.bookingRepo.create({
        ...dto,
        whatsappAccountId: account?.id || dto.whatsappAccountId || null,
        businessName: account?.businessName || 'One Travela',
        businessNumber: account?.displayPhoneNumber || null,
        bookingNumber,
        children: dto.children || 0,
        rooms: dto.rooms || 1,
        advancePayment: advance,
        remainingPayment: remaining,
        currency: dto.currency || 'INR',
        paymentStatus,
        bookingStatus: 'pending',
        bookingDate: new Date().toISOString().slice(0, 10),
      }),
    );

    if (advance > 0) {
      await this.paymentRepo.save(
        this.paymentRepo.create({
          bookingId: booking.id,
          amount: advance,
          method: 'advance',
          paidAt: new Date(),
          notes: 'Initial advance payment at booking creation',
        }),
      );
    }

    if (dto.packageId) {
      const pkg = await this.pkgRepo.findOne({ where: { id: dto.packageId } });
      if (pkg) {
        pkg.bookingCount = (pkg.bookingCount || 0) + 1;
        await this.pkgRepo.save(pkg);
      }
    }

    await this.contactsService.logActivity(
      dto.contactId,
      'booking_created',
      `Booking ${bookingNumber} created (${booking.currency} ${booking.totalAmount})`,
    );
    await this.contactsService.createNotification(
      'New Booking Created',
      `${booking.customerName} booked ${booking.packageName} (${bookingNumber}).`,
      'booking',
      'booking',
      booking.id,
    );
    this.eventsGateway?.emitCrmUpdate('crm:booking_updated', { booking, action: 'created' });
    this.googleSheetsService?.syncBooking(booking).catch(() => {});
    return booking;
  }

  async update(id: string, dto: UpdateBookingDto): Promise<CrmBooking> {
    const { booking } = await this.findById(id);
    const oldStatus = booking.bookingStatus;
    Object.assign(booking, dto);
    const saved = await this.bookingRepo.save(booking);

    // Update CRM lead status ONLY when booking is explicitly confirmed or completed
    if (dto.bookingStatus && dto.bookingStatus !== oldStatus) {
      if (dto.bookingStatus === 'confirmed') {
        await this.contactsService.update(saved.contactId, { leadStatus: 'booked' });
      } else if (dto.bookingStatus === 'completed') {
        await this.contactsService.update(saved.contactId, { leadStatus: 'past_customer' });
      }
      await this.contactsService.logActivity(
        saved.contactId,
        'booking_status',
        `Booking ${saved.bookingNumber} status changed to ${dto.bookingStatus}`,
      );
    }

    this.eventsGateway?.emitCrmUpdate('crm:booking_updated', { booking: saved, action: 'updated' });
    this.googleSheetsService?.syncBooking(saved).catch(() => {});
    return saved;
  }

  async recordPayment(id: string, dto: RecordPaymentDto): Promise<{ booking: CrmBooking; payment: CrmPayment }> {
    const { booking } = await this.findById(id);
    const payment = await this.paymentRepo.save(
      this.paymentRepo.create({
        bookingId: id,
        amount: dto.amount,
        method: dto.method || 'bank_transfer',
        reference: dto.reference || null,
        paidAt: new Date(),
        notes: dto.notes || null,
      }),
    );

    booking.advancePayment = (booking.advancePayment || 0) + dto.amount;
    booking.remainingPayment = Math.max(0, booking.totalAmount - booking.advancePayment);
    booking.paymentStatus =
      booking.remainingPayment === 0 ? 'paid' : booking.advancePayment > 0 ? 'partially_paid' : 'unpaid';

    const saved = await this.bookingRepo.save(booking);
    await this.contactsService.logActivity(
      booking.contactId,
      'payment_recorded',
      `Payment of ${booking.currency} ${dto.amount} recorded for ${booking.bookingNumber}`,
    );
    this.eventsGateway?.emitCrmUpdate('crm:booking_updated', { booking: saved, action: 'payment_recorded' });
    return { booking: saved, payment };
  }
}
