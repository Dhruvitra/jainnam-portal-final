import { LeadFormsService } from '../services/lead-forms.service';
import { LeadForm } from '../entities/lead-form.entity';
import { LeadFormSubmission } from '../entities/lead-form-submission.entity';
import { CrmContact } from '../entities/crm-contact.entity';
import { TravelPackage } from '../entities/travel-package.entity';

describe('LeadFormsService - CRM Contacts Integration & Deduplication', () => {
  let service: LeadFormsService;
  let formRepo: any;
  let submissionRepo: any;
  let contactRepo: any;
  let pkgRepo: any;
  let contactsService: any;
  let moduleRef: any;

  const mockForm: LeadForm = {
    id: 'form-123',
    title: 'Dubai Holiday Ads Form',
    description: 'Enquire for Dubai packages',
    slug: 'dubai-holiday-enquiry',
    formType: 'ad_landing_page',
    status: 'published',
    fields: [
      { id: 'fullName', type: 'text', label: 'Full Name', required: true, order: 1 },
      { id: 'whatsappNumber', type: 'phone', label: 'WhatsApp Number', required: true, order: 2 },
      { id: 'destination', type: 'text', label: 'Destination', required: false, order: 3 },
      { id: 'budget', type: 'number', label: 'Budget', required: false, order: 4 },
    ],
    sessionId: null,
    packageId: null,
    destination: 'Dubai',
    headerImageUrl: null,
    successMessage: 'Thank you!',
    totalViews: 10,
    totalSubmissions: 2,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(() => {
    formRepo = {
      create: jest.fn(d => ({ ...d })),
      save: jest.fn(async d => ({ id: 'form-' + Date.now(), ...d })),
      findOne: jest.fn(async ({ where }) => {
        if (where.slug === 'dubai-holiday-enquiry' || where.id === 'form-123') return { ...mockForm };
        return null;
      }),
      update: jest.fn(async () => ({})),
      createQueryBuilder: jest.fn(() => ({
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        getManyAndCount: jest.fn(async () => [[mockForm], 1]),
      })),
    };

    submissionRepo = {
      create: jest.fn(d => ({ ...d })),
      save: jest.fn(async d => ({ id: 'sub-' + Date.now(), ...d })),
      createQueryBuilder: jest.fn(() => ({
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        getManyAndCount: jest.fn(async () => [[], 0]),
      })),
    };

    contactRepo = {
      findOne: jest.fn(async () => null),
    };

    pkgRepo = {
      findOne: jest.fn(async ({ where }) => {
        if (where.id === 'pkg-dubai') {
          return { id: 'pkg-dubai', name: 'Dubai Extravaganza 5N/6D', destination: 'Dubai', startingPrice: 45000, currency: 'INR' };
        }
        return null;
      }),
    };

    contactsService = {
      findOrCreateFromWhatsApp: jest.fn(async ({ whatsappNumber, name, source }) => {
        return {
          contact: {
            id: 'contact-' + whatsappNumber,
            name: name || `+${whatsappNumber}`,
            whatsappNumber,
            destination: null,
            budget: null,
            leadStatus: 'new',
            source: source || 'whatsapp',
          },
          created: true,
        };
      }),
      update: jest.fn(async (id, dto) => ({ id, ...dto })),
      logActivity: jest.fn(async () => ({ id: 'act-1' })),
      createNotification: jest.fn(async () => {}),
    };

    moduleRef = {
      get: jest.fn(() => undefined),
    };

    service = new LeadFormsService(
      moduleRef,
      formRepo,
      submissionRepo,
      contactRepo,
      pkgRepo,
      contactsService,
    );
  });

  describe('CRM Deduplication & Submission', () => {
    it('Scenario 1: Creates new contact when WhatsApp number does not exist in CRM', async () => {
      const result = await service.submitPublicForm(
        'dubai-holiday-enquiry',
        {
          fullName: 'Dhruvik Patel',
          whatsappNumber: '919876543210',
          destination: 'Dubai',
          budget: 75000,
        },
        { leadSource: 'facebook_ads' },
      );

      expect(result.success).toBe(true);
      expect(result.isNewContact).toBe(true);
      expect(contactsService.findOrCreateFromWhatsApp).toHaveBeenCalledWith(
        expect.objectContaining({
          whatsappNumber: '919876543210',
          name: 'Dhruvik Patel',
          source: 'facebook_ads',
        }),
      );
      // Activity logged on existing CRM contact
      expect(contactsService.logActivity).toHaveBeenCalledWith(
        expect.any(String),
        'form_submission',
        expect.stringContaining('Destination: Dubai'),
        undefined,
        undefined,
        undefined,
        expect.objectContaining({ formSlug: 'dubai-holiday-enquiry', leadSource: 'facebook_ads' }),
      );
    });

    it('Scenario 2: Deduplicates existing customer and updates details instead of creating new row', async () => {
      // Simulate existing contact found
      contactsService.findOrCreateFromWhatsApp.mockResolvedValueOnce({
        contact: {
          id: 'contact-existing-1',
          name: 'Dhruvik Patel',
          whatsappNumber: '919876543210',
          destination: 'Goa',
          budget: 30000,
          leadStatus: 'qualified',
          source: 'whatsapp',
        },
        created: false,
      });

      const result = await service.submitPublicForm(
        'dubai-holiday-enquiry',
        {
          fullName: 'Dhruvik Patel',
          whatsappNumber: '+91 98765 43210',
          destination: 'Dubai',
          budget: 90000,
        },
        { leadSource: 'instagram_ads' },
      );

      expect(result.success).toBe(true);
      expect(result.isNewContact).toBe(false);
      expect(result.contactId).toBe('contact-existing-1');

      // Contact was updated (not recreated)
      expect(contactsService.update).toHaveBeenCalledWith(
        'contact-existing-1',
        expect.objectContaining({
          destination: 'Dubai',
          budget: 90000,
        }),
      );

      // Previous activities preserved; new activity entry added
      expect(contactsService.logActivity).toHaveBeenCalledWith(
        'contact-existing-1',
        'form_submission',
        expect.stringContaining('Budget: ₹90,000'),
        undefined,
        undefined,
        undefined,
        expect.any(Object),
      );
    });

    it('Scenario 3: Links interested travel package and sets destination', async () => {
      const result = await service.submitPublicForm(
        'dubai-holiday-enquiry',
        {
          fullName: 'Jiya Kadia',
          whatsappNumber: '919988776655',
          packageId: 'pkg-dubai',
        },
        { leadSource: 'google_ads' },
      );

      expect(result.success).toBe(true);
      expect(contactsService.update).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          destination: 'Dubai',
        }),
      );
    });

    it('Scenario 4: Captures UTM tags, Facebook click IDs, and source attribution', async () => {
      await service.submitPublicForm(
        'dubai-holiday-enquiry',
        {
          fullName: 'Abhishek Chauhan',
          whatsappNumber: '919123456789',
          utmSource: 'facebook',
          utmMedium: 'cpc',
          utmCampaign: 'dubai_winter_2026',
          fbclid: 'fb_clk_xyz123',
        },
        { leadSource: 'facebook_ads' },
      );

      expect(submissionRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          leadSource: 'facebook_ads',
          utmSource: 'facebook',
          utmCampaign: 'dubai_winter_2026',
          fbclid: 'fb_clk_xyz123',
        }),
      );
    });

    it('Scenario 5: Rejects submissions if WhatsApp number is missing or empty', async () => {
      await expect(
        service.submitPublicForm('dubai-holiday-enquiry', { fullName: 'No Phone' }, {}),
      ).rejects.toThrow('WhatsApp number is required');
    });

    it('Scenario 6: Increments form view count when public form is loaded', async () => {
      const form = await service.getPublicForm('dubai-holiday-enquiry');
      expect(form.slug).toBe('dubai-holiday-enquiry');
      expect(formRepo.update).toHaveBeenCalledWith(
        { id: 'form-123' },
        { totalViews: 11 },
      );
    });
  });
});

