import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CrmContact } from '../entities/crm-contact.entity';
import { CrmLeadActivity } from '../entities/crm-lead-activity.entity';
import { TravelPackage } from '../entities/travel-package.entity';
import { CrmQuotation } from '../entities/crm-quotation.entity';
import { CrmBooking } from '../entities/crm-booking.entity';
import { CrmFollowUp } from '../entities/crm-follow-up.entity';
import { CrmTeamMember } from '../entities/crm-team-member.entity';
import { AiConversation } from '../../ai/entities/ai-conversation.entity';

export type DateRangePreset =
  | 'today'
  | 'yesterday'
  | 'last_7_days'
  | 'last_30_days'
  | 'this_month'
  | 'last_month'
  | 'custom'
  | 'all';

@Injectable()
export class CrmDashboardService {
  constructor(
    @InjectRepository(CrmContact, 'data')
    private readonly contactRepo: Repository<CrmContact>,
    @InjectRepository(CrmLeadActivity, 'data')
    private readonly activityRepo: Repository<CrmLeadActivity>,
    @InjectRepository(TravelPackage, 'data')
    private readonly pkgRepo: Repository<TravelPackage>,
    @InjectRepository(CrmQuotation, 'data')
    private readonly quoteRepo: Repository<CrmQuotation>,
    @InjectRepository(CrmBooking, 'data')
    private readonly bookingRepo: Repository<CrmBooking>,
    @InjectRepository(CrmFollowUp, 'data')
    private readonly followUpRepo: Repository<CrmFollowUp>,
    @InjectRepository(CrmTeamMember, 'data')
    private readonly teamRepo: Repository<CrmTeamMember>,
    @InjectRepository(AiConversation, 'data')
    private readonly aiConvRepo: Repository<AiConversation>,
  ) {}

  resolveDateRange(preset: string = 'last_30_days', startDate?: string, endDate?: string): { start: Date | null; end: Date | null } {
    const now = new Date();
    const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
    const endOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);

    switch (preset) {
      case 'today':
        return { start: startOfDay(now), end: endOfDay(now) };
      case 'yesterday': {
        const y = new Date(now);
        y.setDate(y.getDate() - 1);
        return { start: startOfDay(y), end: endOfDay(y) };
      }
      case 'last_7_days': {
        const s = new Date(now);
        s.setDate(s.getDate() - 6);
        return { start: startOfDay(s), end: endOfDay(now) };
      }
      case 'last_30_days': {
        const s = new Date(now);
        s.setDate(s.getDate() - 29);
        return { start: startOfDay(s), end: endOfDay(now) };
      }
      case 'this_month':
        return { start: new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0), end: endOfDay(now) };
      case 'last_month':
        return {
          start: new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0),
          end: new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999),
        };
      case 'custom':
        return {
          start: startDate ? startOfDay(new Date(startDate)) : null,
          end: endDate ? endOfDay(new Date(endDate)) : null,
        };
      default:
        return { start: null, end: null };
    }
  }

  private inRange(dateVal: Date | string | null | undefined, start: Date | null, end: Date | null): boolean {
    if (!start && !end) return true;
    if (!dateVal) return false;
    const d = dateVal instanceof Date ? dateVal : new Date(dateVal);
    if (start && d < start) return false;
    if (end && d > end) return false;
    return true;
  }

  async getDashboardData(
    preset: string = 'last_30_days',
    startDate?: string,
    endDate?: string,
    accountId?: string,
    sessionId?: string,
  ) {
    const { start, end } = this.resolveDateRange(preset, startDate, endDate);
    const filterAccountId = accountId && accountId !== 'all' ? accountId : null;
    const filterSessionId = sessionId && sessionId !== 'all' ? sessionId : null;

    const [rawContacts, rawQuotes, rawBookings, rawFollowUps, allPackages, allTeam, recentActivities, activeConvs] =
      await Promise.all([
        this.contactRepo.createQueryBuilder('c').where('c.deletedAt IS NULL').orderBy('c.createdAt', 'DESC').getMany(),
        this.quoteRepo.find({ order: { createdAt: 'DESC' } }),
        this.bookingRepo.find({ order: { createdAt: 'DESC' } }),
        this.followUpRepo.find({ order: { scheduledAt: 'ASC' } }),
        this.pkgRepo.createQueryBuilder('p').where('p.deletedAt IS NULL').getMany(),
        this.teamRepo.find(),
        this.activityRepo.find({ order: { createdAt: 'DESC' }, take: 15 }),
        filterSessionId
          ? this.aiConvRepo.count({ where: { status: 'active', sessionId: filterSessionId } })
          : filterAccountId
          ? this.aiConvRepo.count({ where: { status: 'active', whatsappAccountId: filterAccountId } })
          : this.aiConvRepo.count({ where: { status: 'active' } }),
      ]);

    const allContacts = rawContacts.filter(c => {
      if (filterSessionId && c.sessionId !== filterSessionId) return false;
      if (filterAccountId && c.originAccountId !== filterAccountId) return false;
      return true;
    });
    const sessionContactIds = filterSessionId ? new Set(allContacts.map(c => c.id)) : null;

    const allQuotes = rawQuotes.filter(q => {
      if (sessionContactIds && !sessionContactIds.has(q.contactId)) return false;
      if (filterAccountId && q.whatsappAccountId !== filterAccountId) return false;
      return true;
    });
    const allBookings = rawBookings.filter(b => {
      if (sessionContactIds && !sessionContactIds.has(b.contactId)) return false;
      if (filterAccountId && b.whatsappAccountId !== filterAccountId) return false;
      return true;
    });
    const allFollowUps = rawFollowUps.filter(f => {
      if (sessionContactIds && !sessionContactIds.has(f.contactId)) return false;
      if (filterAccountId && f.whatsappAccountId !== filterAccountId) return false;
      return true;
    });

    const contacts = allContacts.filter(c => this.inRange(c.createdAt, start, end));
    const quotes = allQuotes.filter(q => this.inRange(q.createdAt, start, end));
    const bookings = allBookings.filter(b => this.inRange(b.createdAt, start, end));

    const totalContacts = contacts.length;
    const newLeads = contacts.filter(c => c.leadStatus === 'new').length;
    const qualifiedLeads = contacts.filter(c => c.leadStatus === 'qualified').length;
    const engagedLeads = contacts.filter(c => c.leadStatus === 'engaged').length;
    const quotesSent = quotes.filter(q => q.status !== 'draft').length;
    const scheduledCalls = allFollowUps.filter(f => f.type === 'call' && f.status === 'pending').length;
    const activeBookingsList = bookings.filter(b => b.bookingStatus !== 'cancelled');
    const confirmedBookings = activeBookingsList.filter(
      b => b.bookingStatus === 'confirmed' || b.bookingStatus === 'completed',
    );
    const lostLeads = contacts.filter(c => c.leadStatus === 'lost').length;
    const conversionRate = totalContacts > 0 ? Number(((confirmedBookings.length / totalContacts) * 100).toFixed(1)) : 0;

    // Sales metrics (distinguish confirmed revenue vs pending booking value)
    const totalBookingValue = activeBookingsList.reduce((sum, b) => sum + (b.totalAmount || 0), 0);
    const confirmedRevenue = confirmedBookings.reduce((sum, b) => sum + (b.advancePayment || 0), 0);
    const pendingPayments = activeBookingsList.reduce((sum, b) => sum + (b.remainingPayment || 0), 0);
    const quoteToBookingRate = quotesSent > 0 ? Number(((confirmedBookings.length / quotesSent) * 100).toFixed(1)) : 0;

    // Sales by employee
    const salesByEmployee = allTeam.map(m => {
      const empBookings = activeBookingsList.filter(b => b.assignedAgentId === m.id);
      return {
        id: m.id,
        name: m.name,
        role: m.role,
        bookings: empBookings.length,
        bookingValue: empBookings.reduce((s, b) => s + (b.totalAmount || 0), 0),
        confirmedRevenue: empBookings
          .filter(b => b.bookingStatus === 'confirmed' || b.bookingStatus === 'completed')
          .reduce((s, b) => s + (b.advancePayment || 0), 0),
      };
    });

    // Monthly sales chart (last 6 months from allBookings)
    const monthlyMap = new Map<string, { month: string; bookingValue: number; confirmedRevenue: number; count: number }>();
    for (let i = 5; i >= 0; i--) {
      const d = new Date();
      d.setMonth(d.getMonth() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleString('en-US', { month: 'short', year: '2-digit' });
      monthlyMap.set(key, { month: label, bookingValue: 0, confirmedRevenue: 0, count: 0 });
    }
    for (const b of allBookings) {
      if (b.bookingStatus === 'cancelled') continue;
      const key = (b.bookingDate || new Date(b.createdAt).toISOString()).slice(0, 7);
      const entry = monthlyMap.get(key);
      if (entry) {
        entry.bookingValue += b.totalAmount || 0;
        if (b.bookingStatus === 'confirmed' || b.bookingStatus === 'completed') {
          entry.confirmedRevenue += b.advancePayment || 0;
        }
        entry.count += 1;
      }
    }

    // Top performing packages
    const pkgStatsMap = new Map<string, { name: string; destination: string; bookings: number; revenue: number }>();
    for (const b of activeBookingsList) {
      const key = b.packageName;
      const cur = pkgStatsMap.get(key) || { name: b.packageName, destination: b.destination, bookings: 0, revenue: 0 };
      cur.bookings += 1;
      cur.revenue += b.totalAmount || 0;
      pkgStatsMap.set(key, cur);
    }
    const topPackages = Array.from(pkgStatsMap.values()).sort((a, b) => b.revenue - a.revenue).slice(0, 5);

    // Operations metrics
    const todayStr = new Date().toISOString().slice(0, 10);
    const upcomingTrips = allBookings
      .filter(b => b.bookingStatus !== 'cancelled' && b.bookingStatus !== 'completed' && b.travelDate >= todayStr)
      .sort((a, b) => a.travelDate.localeCompare(b.travelDate))
      .slice(0, 10);

    const pendingCustomerDetails = allContacts.filter(
      c => !['lost', 'cold'].includes(c.leadStatus) && (!c.destination || !c.travelStartDate || !c.adults),
    ).length;

    // Marketing metrics
    const leadsBySourceMap = new Map<string, number>();
    const campaignMap = new Map<string, { campaign: string; leads: number; booked: number }>();
    const destInterestMap = new Map<string, number>();

    for (const c of contacts) {
      const src = c.source || 'whatsapp';
      leadsBySourceMap.set(src, (leadsBySourceMap.get(src) || 0) + 1);
      if (c.campaign) {
        const cur = campaignMap.get(c.campaign) || { campaign: c.campaign, leads: 0, booked: 0 };
        cur.leads += 1;
        if (c.leadStatus === 'booked' || c.leadStatus === 'past_customer') cur.booked += 1;
        campaignMap.set(c.campaign, cur);
      }
      if (c.destination) {
        destInterestMap.set(c.destination, (destInterestMap.get(c.destination) || 0) + 1);
      }
    }

    const upcomingFollowUps = allFollowUps
      .filter(f => f.status === 'pending' || f.status === 'overdue')
      .slice(0, 8);

    return {
      range: { preset, start, end },
      overview: {
        totalContacts,
        newLeads,
        qualifiedLeads,
        engagedLeads,
        activeConversations: activeConvs,
        totalQuotesSent: quotesSent,
        scheduledCalls,
        totalBookings: activeBookingsList.length,
        lostLeads,
        conversionRate,
        recentInquiries: contacts.slice(0, 8),
        recentActivities,
        upcomingFollowUps,
      },
      sales: {
        totalSales: confirmedBookings.length,
        totalBookingValue,
        confirmedRevenue,
        pendingPayments,
        quoteToBookingConversion: quoteToBookingRate,
        salesByEmployee,
        topPackages,
        monthlySales: Array.from(monthlyMap.values()),
      },
      operations: {
        upcomingTripsCount: upcomingTrips.length,
        activeBookingsCount: allBookings.filter(b => b.bookingStatus === 'confirmed' || b.bookingStatus === 'in_progress').length,
        pendingCustomerDetails,
        pendingPaymentsCount: allBookings.filter(b => b.bookingStatus !== 'cancelled' && b.remainingPayment > 0).length,
        upcomingTrips,
      },
      marketing: {
        whatsappInquiries: contacts.filter(c => c.source === 'whatsapp').length,
        newCustomers: contacts.filter(c => c.leadStatus !== 'past_customer').length,
        returningCustomers: contacts.filter(c => c.leadStatus === 'past_customer').length,
        leadsBySource: Array.from(leadsBySourceMap.entries()).map(([name, value]) => ({ name, value })),
        campaignPerformance: Array.from(campaignMap.values()),
        packageInterest: Array.from(destInterestMap.entries())
          .map(([destination, inquiries]) => ({ destination, inquiries }))
          .sort((a, b) => b.inquiries - a.inquiries)
          .slice(0, 8),
      },
      analytics: {
        funnel: [
          { stage: 'New', count: newLeads },
          { stage: 'Engaged', count: engagedLeads },
          { stage: 'Qualified', count: qualifiedLeads },
          { stage: 'Hot', count: contacts.filter(c => c.leadStatus === 'hot').length },
          { stage: 'Quote Sent', count: contacts.filter(c => c.leadStatus === 'quote_sent').length },
          { stage: 'Call Scheduled', count: contacts.filter(c => c.leadStatus === 'call_scheduled').length },
          { stage: 'Booked', count: contacts.filter(c => c.leadStatus === 'booked').length },
          { stage: 'Past Customer', count: contacts.filter(c => c.leadStatus === 'past_customer').length },
        ],
        mostViewedPackages: [...allPackages].sort((a, b) => b.viewCount - a.viewCount).slice(0, 5),
        mostQuotedPackages: [...allPackages].sort((a, b) => b.quoteCount - a.quoteCount).slice(0, 5),
        mostBookedPackages: [...allPackages].sort((a, b) => b.bookingCount - a.bookingCount).slice(0, 5),
        lostLeadRate: totalContacts > 0 ? Number(((lostLeads / totalContacts) * 100).toFixed(1)) : 0,
      },
    };
  }
}
