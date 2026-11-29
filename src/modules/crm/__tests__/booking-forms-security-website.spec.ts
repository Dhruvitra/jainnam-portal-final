import { NotFoundException, BadRequestException } from '@nestjs/common';
import { CrmBookingFormsService } from '../services/crm-booking-forms.service';
import { CrmBookingForm } from '../entities/crm-booking-form.entity';
import { TravelPackage } from '../entities/travel-package.entity';
import { CrmContact } from '../entities/crm-contact.entity';
import { CrmContactsService } from '../services/crm-contacts.service';
import { CrmBookingsService } from '../services/crm-bookings.service';
import { ModuleRef } from '@nestjs/core';

describe('CrmBookingFormsService - Security, Token Protection & Website Enquiry', () => {
  let service: CrmBookingFormsService;
  let mockFormRepo: any;
  let mockPkgRepo: any;
  let mockContactRepo: any;
  let mockContactsService: any;
  let mockBookingsService: any;
  let mockEventsGateway: any;
  let mockModuleRef: any;

  beforeEach(() => {
    mockFormRepo = {
      create: jest.fn(dto => ({ ...dto })),
      save: jest.fn(entity => Promise.resolve({ id: 'form-uuid-1', ...entity })),
      findOne: jest.fn(),
    };

    mockPkgRepo = {
      findOne: jest.fn(),
      createQueryBuilder: jest.fn(),
    };

    mockContactRepo = {
      findOne: jest.fn(),
      save: jest.fn(c => Promise.resolve(c)),
    };

    mockContactsService = {
      findOrCreateFromWhatsApp: jest.fn(),
      update: jest.fn().mockResolvedValue({}),
      logActivity: jest.fn().mockResolvedValue({}),
      createNotification: jest.fn().mockResolvedValue({}),
    };

    mockBookingsService = {
      create: jest.fn().mockResolvedValue({
        id: 'booking-1',
        bookingNumber: 'OT-2026-0001',
        packageName: 'Dubai Special',
        destination: 'Dubai',
        totalAmount: 110000,
        currency: 'INR',
      }),
    };

    mockEventsGateway = {
      emitCrmUpdate: jest.fn(),
    };

    mockModuleRef = {
      get: jest.fn(),
    };

    service = new CrmBookingFormsService(
      mockModuleRef as unknown as ModuleRef,
      mockFormRepo,
      mockPkgRepo,
      mockContactRepo,
      mockContactsService as unknown as CrmContactsService,
      mockBookingsService as unknown as CrmBookingsService,
      mockEventsGateway,
    );
  });

  describe('1. Booking Form Token Generation', () => {
    it('generates a 64-character unguessable crypto token and creates public URL', async () => {
      mockPkgRepo.findOne.mockResolvedValue({
        id: 'pkg-dubai',
        packageCode: 'DXB-01',
        name: 'Dubai Luxury Tour',
        destination: 'Dubai',
        duration: '5 Days / 4 Nights',
        pricePerPerson: 55000,
        currency: 'INR',
      });

      mockContactRepo.findOne.mockResolvedValue({
        id: 'contact-1',
        name: 'Rohan Sharma',
        whatsappNumber: '919876543210',
        chatId: '919876543210@s.whatsapp.net',
      });

      const res = await service.createBookingForm({
        packageId: 'pkg-dubai',
        contactId: 'contact-1',
        baseUrl: 'https://portal.onetravela.com',
      });

      expect(res.form.token).toBeDefined();
      expect(res.form.token.length).toBe(64); // 32 bytes hex = 64 characters
      expect(res.url).toBe(`https://portal.onetravela.com/booking-form/${res.form.token}`);
      expect(res.form.status).toBe('pending');
      expect(res.form.packageName).toBe('Dubai Luxury Tour');
      expect(res.form.prefillData).toMatchObject({
        fullName: 'Rohan Sharma',
        whatsappNumber: '919876543210',
      });
    });
  });

  describe('2. Security & Token Protection Check ("this form link open to another any not open")', () => {
    it('throws NotFoundException when an invalid or unauthenticated token is accessed', async () => {
      mockFormRepo.findOne.mockResolvedValue(null);

      await expect(service.getPublicForm('forged-or-nonexistent-token')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('rejects access and marks expired if the token expiry date has passed', async () => {
      const pastDate = new Date(Date.now() - 24 * 60 * 60 * 1000); // 1 day ago
      mockFormRepo.findOne.mockResolvedValue({
        token: 'expired-token-123',
        status: 'pending',
        expiresAt: pastDate,
        isReusable: false,
      });

      await expect(service.getPublicForm('expired-token-123')).rejects.toThrow(
        BadRequestException,
      );
      expect(mockFormRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'expired' }),
      );
    });

    it('masks private customer prefillData when an already-submitted booking form is opened by another person', async () => {
      mockFormRepo.findOne.mockResolvedValue({
        token: 'already-submitted-token',
        status: 'submitted',
        isReusable: false,
        packageId: 'pkg-1',
        packageName: 'Dubai Tour',
        destination: 'Dubai',
        bookingNumber: 'OT-2026-0001',
        submittedAt: new Date(),
        prefillData: {
          fullName: 'Private Customer Name',
          whatsappNumber: '919999999999',
          email: 'secret@example.com',
        },
      });

      mockPkgRepo.findOne.mockResolvedValue({
        id: 'pkg-1',
        name: 'Dubai Tour',
        destination: 'Dubai',
      });

      const result = await service.getPublicForm('already-submitted-token');

      expect(result.status).toBe('submitted');
      expect(result.alreadySubmitted).toBe(true);
      expect(result.bookingNumber).toBe('OT-2026-0001');
      // CRITICAL PRIVACY & SECURITY CHECK:
      expect(result.prefillData).toBeNull();
    });

    it('rejects re-submission when a form token is already submitted', async () => {
      mockFormRepo.findOne.mockResolvedValue({
        token: 'token-abc',
        status: 'submitted',
        bookingNumber: 'OT-2026-0001',
        bookingId: 'booking-1',
        isReusable: false,
      });

      const res = await service.submitPublicForm('token-abc', {
        fullName: 'Hacker',
        whatsappNumber: '919999999999',
        travelStartDate: '2026-12-01',
        adults: 2,
      });

      expect(res.alreadySubmitted).toBe(true);
      expect(res.bookingNumber).toBe('OT-2026-0001');
      expect(mockBookingsService.create).not.toHaveBeenCalled();
    });
  });

  describe('3. External Website Enquiry & Ads Submit Button Integration', () => {
    it('accepts external website enquiry, deduplicates in existing CRM Contacts, and adds tags', async () => {
      const existingContact = {
        id: 'contact-ladies-1',
        name: '+919876500000',
        whatsappNumber: '919876500000',
        tags: [],
        specialRequirements: '',
      };

      mockContactsService.findOrCreateFromWhatsApp.mockResolvedValue({
        contact: existingContact,
        created: false,
      });

      mockPkgRepo.findOne.mockResolvedValue({
        id: 'pkg-ladies-dubai',
        name: 'Dubai Ladies Special Tour',
        destination: 'Dubai',
        pricePerPerson: 45000,
        currency: 'INR',
      });

      const result = await service.submitWebsiteEnquiry(
        {
          fullName: 'Pooja Patel',
          whatsappNumber: '+91 98765 00000',
          email: 'pooja@example.com',
          destination: 'Dubai',
          packageId: 'pkg-ladies-dubai',
          travelStartDate: '2026-12-10',
          returnDate: '2026-12-15',
          adults: 2,
          departureCity: 'Ahmedabad',
          specialRequirements: 'Ladies group tour, Jain food preferred',
          source: 'website',
          utmCampaign: 'winter_ladies_special',
        },
        { ipAddress: '103.21.244.2' },
      );

      expect(result.success).toBe(true);
      expect(result.contactId).toBe('contact-ladies-1');
      expect(result.bookingNumber).toBe('OT-2026-0001');

      // Verify contact update in existing CRM Contacts
      expect(mockContactsService.update).toHaveBeenCalledWith(
        'contact-ladies-1',
        expect.objectContaining({
          name: 'Pooja Patel',
          email: 'pooja@example.com',
          destination: 'Dubai',
          travelStartDate: '2026-12-10',
          specialRequirements: expect.stringContaining('[Ladies Tour]'),
          leadStatus: 'hot',
        }),
      );

      // Verify activity and notification logged
      expect(mockContactsService.logActivity).toHaveBeenCalled();
      expect(mockContactsService.createNotification).toHaveBeenCalledWith(
        'New Website / Ads Lead',
        expect.stringContaining('Pooja Patel'),
        'lead',
        'contact',
        'contact-ladies-1',
      );
      expect(mockEventsGateway.emitCrmUpdate).toHaveBeenCalledWith(
        'crm:contact_updated',
        expect.anything(),
      );
    });

    it('rejects website submission when whatsappNumber is missing', async () => {
      await expect(
        service.submitWebsiteEnquiry({
          fullName: 'No Phone User',
          whatsappNumber: '',
        } as any),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('4. Repetitive Greeting Stripping on Ongoing WhatsApp Conversations', () => {
    it('strips repetitive "Namaste Dhruvik bhai! 🙏" or "Namaste Dhruvik bhai! 😊" on ongoing conversations', () => {
      const { validateConsultantReply } = require('../../ai/services/travel-consultant-context.util');

      const ongoingReply1 =
        'Namaste Dhruvik bhai! 🙏\n\nThat\'s wonderful! To finalize and confirm your booking for the *Thailand Mice Tour (Code: JT-111)*...';
      const cleaned1 = validateConsultantReply(ongoingReply1, true);
      expect(cleaned1).toBe(
        'That\'s wonderful! To finalize and confirm your booking for the *Thailand Mice Tour (Code: JT-111)*...',
      );

      const ongoingReply2 =
        'Namaste Dhruvik bhai! 😊\n\nI completely understand your desire to get the best possible deal!';
      const cleaned2 = validateConsultantReply(ongoingReply2, true);
      expect(cleaned2).toBe('I completely understand your desire to get the best possible deal!');

      // On new conversation (isOngoingConversation: false), the greeting should be preserved
      const firstMessage =
        'Namaste Dhruvik bhai! 🙏\n\nWelcome to One Travela & True Mate. How can I help you today?';
      const preserved = validateConsultantReply(firstMessage, false);
      expect(preserved).toContain('Namaste Dhruvik bhai!');
    });
  });
});
