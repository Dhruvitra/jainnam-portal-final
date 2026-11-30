import { TravelPackagesService } from '../../crm/services/travel-packages.service';
import { extractTravelRequirements } from '../../crm/services/travel-requirement-extractor';
import { WhatsAppCloudService } from '../../crm/services/whatsapp-cloud.service';
import { AiAutoReplyService } from '../services/ai-auto-reply.service';
import { PLUGIN_SESSION_PORT } from '../../../core/plugins/plugin-host-ports';

describe('Package Knowledge, Read Receipts & AI Reliability Tests', () => {
  it('TravelPackagesService returns exact total count, category split, pagination >3, and single package details', async () => {
    const mockPackages = Array.from({ length: 12 }, (_, idx) => ({
      id: `pkg-${idx + 1}`,
      packageCode: `JT-${100 + idx}`,
      name: idx < 7 ? `Dubai Package ${idx + 1}` : `Kashmir Package ${idx + 1}`,
      destination: idx < 7 ? 'Dubai' : 'Kashmir',
      country: idx < 7 ? 'Dubai' : 'India',
      category: idx < 7 ? 'International Packages' : 'Domestic Packages',
      days: 5,
      nights: 4,
      startingPrice: 25000 + idx * 5000,
      pricePerPerson: 25000 + idx * 5000,
      currency: 'INR',
      featured: idx === 0,
      isActive: true,
      deletedAt: null,
    }));

    const makeQb = () => {
      let filtered = [...mockPackages];
      const qb: any = {
        where: jest.fn(() => qb),
        andWhere: jest.fn((sql: string, params: Record<string, any>) => {
          if (params?.d) {
            const term = String(params.d).replace(/%/g, '').toLowerCase();
            filtered = filtered.filter(
              p => p.destination.toLowerCase().includes(term) || p.name.toLowerCase().includes(term),
            );
          }
          if (params?.maxP) {
            filtered = filtered.filter(p => p.startingPrice <= params.maxP);
          }
          return qb;
        }),
        orderBy: jest.fn(() => qb),
        addOrderBy: jest.fn(() => qb),
        take: jest.fn((n: number) => {
          qb._take = n;
          return qb;
        }),
        skip: jest.fn((n: number) => {
          qb._skip = n;
          return qb;
        }),
        getMany: jest.fn(async () => filtered),
        getManyAndCount: jest.fn(async () => {
          const s = qb._skip || 0;
          const t = qb._take || filtered.length;
          return [filtered.slice(s, s + t), filtered.length];
        }),
        getOne: jest.fn(async () => filtered[0] || null),
      };
      return qb;
    };

    const repo = {
      find: jest.fn(async () => mockPackages),
      findAndCount: jest.fn(async ({ take = 8, skip = 0 }: any) => [
        mockPackages.slice(skip, skip + take),
        mockPackages.length,
      ]),
      findOne: jest.fn(async ({ where }: any) => {
        const arr = Array.isArray(where) ? where : [where];
        for (const w of arr) {
          const found = mockPackages.find(p => (w.id && p.id === w.id) || (w.packageCode && p.packageCode === w.packageCode));
          if (found) return found;
        }
        return null;
      }),
      createQueryBuilder: jest.fn(() => makeQb()),
    };

    const svc = new TravelPackagesService(repo as any);

    const counts = await svc.getTotalPackageCount();
    expect(counts.total).toBe(12);
    expect(counts.international).toBe(7);
    expect(counts.domestic).toBe(5);

    const page1 = await svc.getAllActivePackages(1, 5);
    expect(page1.items.length).toBe(5);
    expect(page1.total).toBe(12);
    expect(page1.totalPages).toBe(3);

    const dubaiAll = await svc.getPackagesByDestination('Dubai', 1, 10);
    expect(dubaiAll.total).toBe(7);
    expect(dubaiAll.items.length).toBe(7);

    const below40k = await svc.searchPackagesForAi({ maxPriceInr: 40000, limit: 10, page: 1 });
    expect(below40k.total).toBe(4);

    const detail = await svc.getPackageDetails('JT-100');
    expect(detail?.name).toBe('Dubai Package 1');
  });

  it('extracts package count, catalogue, pagination, below-budget, top-N, and detail intents', () => {
    expect(extractTravelRequirements('How many packages do we have?').packageQueryType).toBe('count');
    expect(extractTravelRequirements('Show me all packages').packageQueryType).toBe('catalogue');
    expect(extractTravelRequirements('Show me all Dubai packages').packageQueryType).toBe('destination_all');
    expect(extractTravelRequirements('Show me domestic and international packages').packageQueryType).toBe('category_split');
    expect(extractTravelRequirements('Which packages are available below ₹50,000?').packageQueryType).toBe('budget_below');
    expect(extractTravelRequirements('Which packages are available below ₹50,000?').maxBudgetInr).toBe(50000);
    expect(extractTravelRequirements('Show me the best 5 packages').requestedLimit).toBe(5);
    expect(extractTravelRequirements('show next').packageQueryType).toBe('next_page');
  });

  it('OpenWA markMessageReadSafely calls engine.sendSeen, avoids duplicate calls, and never fakes false results', async () => {
    const sendSeen = jest.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    const moduleRef = {
      get: jest.fn((token: unknown) => {
        if (token === PLUGIN_SESSION_PORT) {
          return { getEngine: () => ({ sendSeen }) };
        }
        return undefined;
      }),
    };
    const svc = new AiAutoReplyService(
      moduleRef as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      { create: jest.fn(), save: jest.fn() } as any,
      { findOne: jest.fn() } as any,
    );

    const okRes = await svc.markMessageReadSafely('sess-1', '919876543210@s.whatsapp.net', 'MSG-1');
    expect(okRes.status).toBe('sent');
    expect(sendSeen).toHaveBeenCalledWith('919876543210@s.whatsapp.net', ['MSG-1']);

    // Duplicate message ID is skipped
    const dupRes = await svc.markMessageReadSafely('sess-1', '919876543210@s.whatsapp.net', 'MSG-1');
    expect(dupRes.status).toBe('skipped');

    // Engine returning false reports failed (never fakes blue tick)
    const failRes = await svc.markMessageReadSafely('sess-1', '919876543210@s.whatsapp.net', 'MSG-2');
    expect(failRes.status).toBe('failed');
  });

  it('WhatsAppCloudService.markMessageAsRead posts official Graph API read receipt with retry', async () => {
    const originalFetch = global.fetch;
    const mockFetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ success: true }) });
    global.fetch = mockFetch as any;
    try {
      const configRepo = {
        findOne: jest.fn(async () => ({
          id: 'acc-1',
          phoneNumberId: '123456789',
          isDefault: true,
        })),
      };
      process.env.WHATSAPP_ACCESS_TOKEN = 'test-cloud-token';
      const cloudSvc = new WhatsAppCloudService(configRepo as any, {} as any);
      const res = await cloudSvc.markMessageAsRead('wamid.ABC123', 'acc-1');
      expect(res.ok).toBe(true);
      expect(mockFetch).toHaveBeenCalledTimes(1);
      expect(mockFetch.mock.calls[0][0]).toContain('/123456789/messages');
      expect(JSON.parse(mockFetch.mock.calls[0][1].body)).toEqual({
        messaging_product: 'whatsapp',
        status: 'read',
        message_id: 'wamid.ABC123',
      });
    } finally {
      global.fetch = originalFetch;
      delete process.env.WHATSAPP_ACCESS_TOKEN;
    }
  });
});

