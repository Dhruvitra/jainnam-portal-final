import { extractTravelRequirements } from '../services/travel-requirement-extractor';
import { TravelPackagesService } from '../services/travel-packages.service';
import { WhatsAppCloudService } from '../services/whatsapp-cloud.service';
import { CrmBookingFormsService } from '../services/crm-booking-forms.service';

describe('ONE TRAVELA & TRUE MATE — CRM & AI Workflow Tests', () => {
  it('TC-1 & TC-2: Extracts destination, dates, travellers, rooms, budget, and preferences from natural messages', () => {
    const res1 = extractTravelRequirements('Hello, I want a Kashmir tour package for 2 adults and 1 child in January, 1 room, budget 50k, 4 star hotel by cab');
    expect(res1.destination).toBe('Kashmir');
    expect(res1.adults).toBe(2);
    expect(res1.children).toBe(1);
    expect(res1.rooms).toBe(1);
    expect(res1.budget).toBe(50000);
    expect(res1.travelStartDate?.toLowerCase()).toContain('january');
    expect(res1.hotelPreference).toContain('4 star');
    expect(res1.transportPreference).toBe('cab');
  });

  it('TC-3: Handles lakh budget and duration parsing', () => {
    const res = extractTravelRequirements('Dubai 5 nights package for 4 adults, budget 1.5 lakh');
    expect(res.destination).toBe('Dubai');
    expect(res.adults).toBe(4);
    expect(res.budget).toBe(150000);
    expect(res.tripDuration).toBe('5 Nights / 6 Days');
  });

  it('TC-4: Dynamic TravelPackagesService.matchPackagesForAi ranks matching packages from DB', async () => {
    const mockPackages = [
      {
        id: 'p1',
        packageCode: 'OT-DXB-1',
        name: 'Dubai Luxury Escape',
        destination: 'Dubai',
        days: 5,
        nights: 4,
        startingPrice: 45000,
        pricePerPerson: 48000,
        hotelCategory: '4 Star',
        featured: true,
        isActive: true,
      },
      {
        id: 'p2',
        packageCode: 'OT-DXB-2',
        name: 'Dubai Ultra VIP',
        destination: 'Dubai',
        days: 7,
        nights: 6,
        startingPrice: 120000,
        pricePerPerson: 130000,
        hotelCategory: '5 Star',
        featured: false,
        isActive: true,
      },
    ];
    const mockQb: any = {
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue(mockPackages),
    };
    const mockRepo: any = {
      createQueryBuilder: jest.fn().mockReturnValue(mockQb),
    };
    const service = new TravelPackagesService(mockRepo);
    const matched = await service.matchPackagesForAi({
      destination: 'Dubai',
      budget: 50000,
      days: 5,
      hotelPreference: '4 Star',
    });
    expect(matched.length).toBe(2);
    expect(matched[0].packageCode).toBe('OT-DXB-1');
  });

  it('TC-10: WhatsAppCloudService deduplicates repeated webhook message IDs', async () => {
    const mockContactsService: any = {
      findOrCreateFromWhatsApp: jest.fn().mockResolvedValue({ contact: { id: 'c1' }, created: true }),
    };
    const mockConfigRepo: any = {
      findOne: jest.fn().mockResolvedValue({ id: 'cfg1', webhookVerifyToken: 'verify123' }),
    };
    const service = new WhatsAppCloudService(mockConfigRepo, mockContactsService);

    const payload = {
      entry: [
        {
          changes: [
            {
              value: {
                contacts: [{ profile: { name: 'Aarav' } }],
                messages: [{ id: 'wamid.dup.1', from: '919876543210', text: { body: 'Hi Dubai package' } }],
              },
            },
          ],
        },
      ],
    };

    const first = await service.handleInboundWebhook(payload);
    const second = await service.handleInboundWebhook(payload);
    expect(first.processed).toBe(1);
    expect(second.processed).toBe(0);
    expect(mockContactsService.findOrCreateFromWhatsApp).toHaveBeenCalledTimes(1);
  });

  it('TC-11: WhatsAppCloudService routes inbound webhooks by phone_number_id and never exposes access tokens', async () => {
    const accounts = [
      {
        id: 'acc-onetravela',
        accountName: 'ONE TRAVELA – MAIN',
        businessName: 'One Travela',
        phoneNumberId: 'pnid-111',
        accessTokenEncrypted: 'iv:tag:secret',
        isDefault: true,
      },
      {
        id: 'acc-truemate',
        accountName: 'TRUE MATE – BUSINESS',
        businessName: 'True Mate',
        phoneNumberId: 'pnid-222',
        accessTokenEncrypted: 'iv2:tag2:secret2',
        isDefault: false,
      },
    ];
    const mockContactsService: any = {
      findOrCreateFromWhatsApp: jest.fn().mockResolvedValue({ contact: { id: 'c2' }, created: true }),
    };
    const mockConfigRepo: any = {
      findOne: jest.fn(({ where }: any) => {
        if (where?.phoneNumberId) return Promise.resolve(accounts.find(a => a.phoneNumberId === where.phoneNumberId) || null);
        if (where?.isDefault) return Promise.resolve(accounts[0]);
        return Promise.resolve(accounts[0]);
      }),
      find: jest.fn().mockResolvedValue(accounts),
      save: jest.fn(x => Promise.resolve(x)),
    };
    const service = new WhatsAppCloudService(mockConfigRepo, mockContactsService);

    const listed = await service.listAccounts();
    expect(listed).toHaveLength(2);
    expect((listed[0] as any).accessTokenEncrypted).toBeUndefined();
    expect((listed[1] as any).accessTokenEncrypted).toBeUndefined();

    await service.handleInboundWebhook({
      entry: [
        {
          changes: [
            {
              value: {
                metadata: { phone_number_id: 'pnid-222' },
                contacts: [{ profile: { name: 'Meera' } }],
                messages: [{ id: 'wamid.tm.1', from: '919999988888', text: { body: 'Bali package' } }],
              },
            },
          ],
        },
      ],
    });

    expect(mockContactsService.findOrCreateFromWhatsApp).toHaveBeenCalledWith(
      expect.objectContaining({
        originAccountId: 'acc-truemate',
        originAccountName: 'TRUE MATE – BUSINESS',
      }),
    );
  });

  it('TC-12: CrmBookingFormsService creates booking form, validates DB price, and prevents duplicate submission', async () => {
    const savedForms: any[] = [];
    const mockFormRepo: any = {
      create: jest.fn(x => x),
      save: jest.fn(x => {
        if (!x.id) x.id = 'form-1';
        savedForms[0] = x;
        return Promise.resolve(x);
      }),
      findOne: jest.fn(({ where }: any) => Promise.resolve(savedForms.find(f => f.token === where?.token) || null)),
    };
    const mockPkgRepo: any = {
      findOne: jest.fn().mockResolvedValue({
        id: 'pkg-dubai',
        packageCode: 'PKG-DXB',
        name: 'Dubai 5N/6D',
        destination: 'Dubai',
        duration: '5 Nights / 6 Days',
        pricePerPerson: 35000,
        childPrice: 20000,
        currency: 'INR',
      }),
    };
    const mockContactRepo: any = {
      findOne: jest.fn().mockResolvedValue({
        id: 'c-1',
        name: 'Aarav',
        whatsappNumber: '919876543210',
        sessionId: 'sess-1',
        chatId: '919876543210@s.whatsapp.net',
      }),
    };
    const mockContactsService: any = {
      update: jest.fn().mockResolvedValue({}),
      createNotification: jest.fn().mockResolvedValue({}),
    };
    const mockBookingsService: any = {
      create: jest.fn().mockResolvedValue({
        id: 'bk-1',
        bookingNumber: 'BK-2026-12345',
        packageName: 'Dubai 5N/6D',
        destination: 'Dubai',
        totalAmount: 90000,
        currency: 'INR',
      }),
    };
    const mockModuleRef: any = { get: jest.fn().mockReturnValue(null) };

    const service = new CrmBookingFormsService(
      mockModuleRef,
      mockFormRepo,
      mockPkgRepo,
      mockContactRepo,
      mockContactsService,
      mockBookingsService,
    );

    const created = await service.createBookingForm({
      contactId: 'c-1',
      packageId: 'pkg-dubai',
      sendWhatsApp: false,
    });
    expect(created.url).toContain('/booking-form/');
    expect(created.form.packageName).toBe('Dubai 5N/6D');

    const submitted = await service.submitPublicForm(created.form.token, {
      fullName: 'Aarav Shah',
      whatsappNumber: '919876543210',
      city: 'Ahmedabad',
      travelStartDate: '2026-12-20',
      adults: 2,
      children: 1,
      mealPlan: 'Jain',
    });
    expect(submitted.bookingNumber).toBe('BK-2026-12345');
    expect(mockBookingsService.create).toHaveBeenCalledWith(
      expect.objectContaining({
        totalAmount: 90000, // 2 * 35000 + 1 * 20000 computed from DB, not client
        packageId: 'pkg-dubai',
      }),
    );

    const duplicate = await service.submitPublicForm(created.form.token, {
      fullName: 'Aarav Shah',
      whatsappNumber: '919876543210',
      travelStartDate: '2026-12-20',
      adults: 2,
    });
    expect(duplicate.alreadySubmitted).toBe(true);
    expect(mockBookingsService.create).toHaveBeenCalledTimes(1);
  });
});
