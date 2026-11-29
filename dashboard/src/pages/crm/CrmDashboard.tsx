import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  LayoutDashboard,
  TrendingUp,
  Briefcase,
  Megaphone,
  Calendar,
  Users,
  CheckCircle,
  MessageSquare,
  FileText,
  PhoneCall,
  IndianRupee,
  Plane,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import { crmApi } from '../../services/api';
import { useWhatsAppAccount } from '../../contexts/WhatsAppAccountContext';
import './CrmShared.css';

type DashboardView = 'overview' | 'sales' | 'operations' | 'marketing';

const DATE_PRESETS = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: 'last_7_days', label: 'Last 7 Days' },
  { value: 'last_30_days', label: 'Last 30 Days' },
  { value: 'this_month', label: 'This Month' },
  { value: 'last_month', label: 'Last Month' },
  { value: 'custom', label: 'Custom Range' },
  { value: 'all', label: 'All Time' },
];

const COLORS = ['#C89B3C', '#2B2B33', '#16A34A', '#F59E0B', '#E5C77B', '#6C6D78'];

export function CrmDashboard() {
  const { selectedSessionId, activeSession } = useWhatsAppAccount();
  const [view, setView] = useState<DashboardView>('overview');
  const [preset, setPreset] = useState('last_30_days');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ['crm-dashboard', preset, startDate, endDate, selectedSessionId],
    queryFn: () =>
      crmApi.getDashboard({
        preset,
        startDate: preset === 'custom' ? startDate : undefined,
        endDate: preset === 'custom' ? endDate : undefined,
        sessionId: selectedSessionId !== 'all' ? selectedSessionId : undefined,
      }),
    refetchInterval: 30_000,
  });

  const ov = data?.overview || {};
  const sales = data?.sales || {};
  const ops = data?.operations || {};
  const mkt = data?.marketing || {};

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const todayLabel = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' });

  return (
    <div className="crm-page">
      <div className="crm-hero-bar">
        <div>
          <h1 className="crm-hero-title">
            {greeting}, {activeSession ? activeSession.pushName || activeSession.name : 'One Travela Team'}
          </h1>
          <div style={{ fontSize: '0.8rem', color: '#667085', marginTop: 4 }}>
            Active Number: <strong>{activeSession ? activeSession.pushName || activeSession.name : 'All Numbers'}</strong>
            {activeSession?.phone ? ` (+${activeSession.phone})` : ''}
          </div>
          <div className="crm-hero-sub">
            {todayLabel} • Real-time WhatsApp AI Automation, Leads & Revenue Command Center
          </div>
        </div>
        <button className="btn btn-secondary btn-sm" onClick={() => refetch()} disabled={isFetching}>
          <RefreshCw size={14} className={isFetching ? 'animate-spin' : ''} /> Refresh
        </button>
      </div>

      <div className="crm-topbar-controls">
        <div className="crm-switcher-group">
          <button
            className={`crm-tab-btn ${view === 'overview' ? 'active' : ''}`}
            onClick={() => setView('overview')}
          >
            <LayoutDashboard size={15} /> Overview Dashboard
          </button>
          <button className={`crm-tab-btn ${view === 'sales' ? 'active' : ''}`} onClick={() => setView('sales')}>
            <TrendingUp size={15} /> Sales Dashboard
          </button>
          <button
            className={`crm-tab-btn ${view === 'operations' ? 'active' : ''}`}
            onClick={() => setView('operations')}
          >
            <Briefcase size={15} /> Operations Dashboard
          </button>
          <button
            className={`crm-tab-btn ${view === 'marketing' ? 'active' : ''}`}
            onClick={() => setView('marketing')}
          >
            <Megaphone size={15} /> Marketing Dashboard
          </button>
        </div>

        <div className="crm-switcher-group" style={{ alignItems: 'center' }}>
          <Calendar size={16} className="text-muted" />
          <select
            className="form-control"
            style={{ width: 'auto' }}
            value={preset}
            onChange={e => setPreset(e.target.value)}
          >
            {DATE_PRESETS.map(p => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
          {preset === 'custom' && (
            <>
              <input
                type="date"
                className="form-control"
                style={{ width: 'auto' }}
                value={startDate}
                onChange={e => setStartDate(e.target.value)}
              />
              <input
                type="date"
                className="form-control"
                style={{ width: 'auto' }}
                value={endDate}
                onChange={e => setEndDate(e.target.value)}
              />
            </>
          )}
        </div>
      </div>

      {isLoading ? (
        <div className="crm-card" style={{ alignItems: 'center', padding: '3rem' }}>
          <Loader2 size={28} className="animate-spin" />
        </div>
      ) : (
        <>
          {view === 'overview' && (
            <>
              <div className="crm-kpi-grid">
                <div className="crm-kpi-card">
                  <div className="crm-kpi-label">
                    Total Contacts <Users size={16} />
                  </div>
                  <div className="crm-kpi-value">{ov.totalContacts ?? 0}</div>
                </div>
                <div className="crm-kpi-card">
                  <div className="crm-kpi-label">
                    New Leads <Users size={16} />
                  </div>
                  <div className="crm-kpi-value">{ov.newLeads ?? 0}</div>
                </div>
                <div className="crm-kpi-card">
                  <div className="crm-kpi-label">
                    Qualified Leads <CheckCircle size={16} />
                  </div>
                  <div className="crm-kpi-value">{ov.qualifiedLeads ?? 0}</div>
                </div>
                <div className="crm-kpi-card">
                  <div className="crm-kpi-label">
                    Active Conversations <MessageSquare size={16} />
                  </div>
                  <div className="crm-kpi-value">{ov.activeConversations ?? 0}</div>
                </div>
                <div className="crm-kpi-card">
                  <div className="crm-kpi-label">
                    Quotes Sent <FileText size={16} />
                  </div>
                  <div className="crm-kpi-value">{ov.totalQuotesSent ?? 0}</div>
                </div>
                <div className="crm-kpi-card">
                  <div className="crm-kpi-label">
                    Scheduled Calls <PhoneCall size={16} />
                  </div>
                  <div className="crm-kpi-value">{ov.scheduledCalls ?? 0}</div>
                </div>
                <div className="crm-kpi-card">
                  <div className="crm-kpi-label">
                    Total Bookings <Plane size={16} />
                  </div>
                  <div className="crm-kpi-value">{ov.totalBookings ?? 0}</div>
                </div>
                <div className="crm-kpi-card">
                  <div className="crm-kpi-label">
                    Conversion Rate <TrendingUp size={16} />
                  </div>
                  <div className="crm-kpi-value">{ov.conversionRate ?? 0}%</div>
                </div>
              </div>

              <div className="crm-grid-2">
                <div className="crm-card">
                  <div className="crm-card-header">
                    <h3 className="crm-card-title">Recent Customer Inquiries</h3>
                  </div>
                  <div className="crm-table-wrap">
                    <table className="crm-table">
                      <thead>
                        <tr>
                          <th>Customer</th>
                          <th>Destination</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(ov.recentInquiries || []).length === 0 ? (
                          <tr>
                            <td colSpan={3} className="text-muted text-center">
                              No inquiries in this period
                            </td>
                          </tr>
                        ) : (
                          (ov.recentInquiries || []).map((c: any) => (
                            <tr key={c.id}>
                              <td>
                                <strong>{c.name}</strong>
                                <div className="text-muted" style={{ fontSize: '0.75rem' }}>
                                  +{c.whatsappNumber}
                                </div>
                              </td>
                              <td>{c.destination || '—'}</td>
                              <td>
                                <span className="crm-badge blue">{c.leadStatus.replace('_', ' ')}</span>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="crm-card">
                  <div className="crm-card-header">
                    <h3 className="crm-card-title">Upcoming Follow-ups & Recent Activities</h3>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                    {(ov.upcomingFollowUps || []).slice(0, 4).map((f: any) => (
                      <div
                        key={f.id}
                        style={{
                          padding: '0.55rem 0.75rem',
                          borderRadius: '8px',
                          border: '1px solid var(--border-color, #e2e8f0)',
                          fontSize: '0.84rem',
                        }}
                      >
                        <strong>{f.type === 'call' ? 'Call' : 'Follow-up'}</strong> —{' '}
                        {new Date(f.scheduledAt).toLocaleString()}
                        {f.notes && <div className="text-muted">{f.notes}</div>}
                      </div>
                    ))}
                    {(ov.recentActivities || []).slice(0, 5).map((a: any) => (
                      <div key={a.id} style={{ fontSize: '0.82rem', color: 'var(--text-muted, #475569)' }}>
                        • {a.description}
                      </div>
                    ))}
                    {(ov.upcomingFollowUps || []).length === 0 && (ov.recentActivities || []).length === 0 && (
                      <div className="text-muted">No recent activities yet.</div>
                    )}
                  </div>
                </div>
              </div>
            </>
          )}

          {view === 'sales' && (
            <>
              <div className="crm-kpi-grid">
                <div className="crm-kpi-card">
                  <div className="crm-kpi-label">
                    Confirmed Sales <CheckCircle size={16} />
                  </div>
                  <div className="crm-kpi-value">{sales.totalSales ?? 0}</div>
                </div>
                <div className="crm-kpi-card">
                  <div className="crm-kpi-label">
                    Total Booking Value <IndianRupee size={16} />
                  </div>
                  <div className="crm-kpi-value">₹{(sales.totalBookingValue ?? 0).toLocaleString()}</div>
                </div>
                <div className="crm-kpi-card">
                  <div className="crm-kpi-label">
                    Confirmed Revenue (Paid) <IndianRupee size={16} />
                  </div>
                  <div className="crm-kpi-value">₹{(sales.confirmedRevenue ?? 0).toLocaleString()}</div>
                </div>
                <div className="crm-kpi-card">
                  <div className="crm-kpi-label">
                    Pending Payments <IndianRupee size={16} />
                  </div>
                  <div className="crm-kpi-value">₹{(sales.pendingPayments ?? 0).toLocaleString()}</div>
                </div>
                <div className="crm-kpi-card">
                  <div className="crm-kpi-label">
                    Quote-to-Booking <TrendingUp size={16} />
                  </div>
                  <div className="crm-kpi-value">{sales.quoteToBookingConversion ?? 0}%</div>
                </div>
              </div>

              <div className="crm-grid-2">
                <div className="crm-card">
                  <h3 className="crm-card-title">Monthly Sales & Confirmed Revenue</h3>
                  <div style={{ width: '100%', height: 260 }}>
                    <ResponsiveContainer>
                      <BarChart data={sales.monthlySales || []}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="month" />
                        <YAxis />
                        <Tooltip />
                        <Legend />
                        <Bar dataKey="bookingValue" name="Booking Value" fill="#C89B3C" radius={[6, 6, 0, 0]} />
                        <Bar dataKey="confirmedRevenue" name="Confirmed Revenue" fill="#2B2B33" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="crm-card">
                  <h3 className="crm-card-title">Sales Performance by Employee</h3>
                  <div className="crm-table-wrap">
                    <table className="crm-table">
                      <thead>
                        <tr>
                          <th>Employee</th>
                          <th>Bookings</th>
                          <th>Booking Value</th>
                          <th>Confirmed Revenue</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(sales.salesByEmployee || []).map((e: any) => (
                          <tr key={e.id}>
                            <td>
                              <strong>{e.name}</strong>
                              <div className="text-muted" style={{ fontSize: '0.75rem' }}>
                                {e.role}
                              </div>
                            </td>
                            <td>{e.bookings}</td>
                            <td>₹{e.bookingValue.toLocaleString()}</td>
                            <td>₹{e.confirmedRevenue.toLocaleString()}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </>
          )}

          {view === 'operations' && (
            <>
              <div className="crm-kpi-grid">
                <div className="crm-kpi-card">
                  <div className="crm-kpi-label">Upcoming Trips</div>
                  <div className="crm-kpi-value">{ops.upcomingTripsCount ?? 0}</div>
                </div>
                <div className="crm-kpi-card">
                  <div className="crm-kpi-label">Active Bookings</div>
                  <div className="crm-kpi-value">{ops.activeBookingsCount ?? 0}</div>
                </div>
                <div className="crm-kpi-card">
                  <div className="crm-kpi-label">Pending Customer Details</div>
                  <div className="crm-kpi-value">{ops.pendingCustomerDetails ?? 0}</div>
                </div>
                <div className="crm-kpi-card">
                  <div className="crm-kpi-label">Bookings w/ Pending Payment</div>
                  <div className="crm-kpi-value">{ops.pendingPaymentsCount ?? 0}</div>
                </div>
              </div>

              <div className="crm-card">
                <h3 className="crm-card-title">Upcoming Trips & Travel Dates</h3>
                <div className="crm-table-wrap">
                  <table className="crm-table">
                    <thead>
                      <tr>
                        <th>Booking #</th>
                        <th>Customer</th>
                        <th>Package / Destination</th>
                        <th>Travel Date</th>
                        <th>Travellers</th>
                        <th>Booking Status</th>
                        <th>Payment</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(ops.upcomingTrips || []).length === 0 ? (
                        <tr>
                          <td colSpan={7} className="text-muted text-center">
                            No upcoming trips scheduled
                          </td>
                        </tr>
                      ) : (
                        (ops.upcomingTrips || []).map((b: any) => (
                          <tr key={b.id}>
                            <td>
                              <code>{b.bookingNumber}</code>
                            </td>
                            <td>{b.customerName}</td>
                            <td>
                              <strong>{b.packageName}</strong> ({b.destination})
                            </td>
                            <td>{b.travelDate}</td>
                            <td>
                              {b.adults}A {b.children ? `+ ${b.children}C` : ''}
                            </td>
                            <td>
                              <span className="crm-badge green">{b.bookingStatus}</span>
                            </td>
                            <td>
                              <span className="crm-badge amber">{b.paymentStatus.replace('_', ' ')}</span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {view === 'marketing' && (
            <>
              <div className="crm-kpi-grid">
                <div className="crm-kpi-card">
                  <div className="crm-kpi-label">WhatsApp Inquiries</div>
                  <div className="crm-kpi-value">{mkt.whatsappInquiries ?? 0}</div>
                </div>
                <div className="crm-kpi-card">
                  <div className="crm-kpi-label">New Customers</div>
                  <div className="crm-kpi-value">{mkt.newCustomers ?? 0}</div>
                </div>
                <div className="crm-kpi-card">
                  <div className="crm-kpi-label">Returning Customers</div>
                  <div className="crm-kpi-value">{mkt.returningCustomers ?? 0}</div>
                </div>
              </div>

              <div className="crm-grid-2">
                <div className="crm-card">
                  <h3 className="crm-card-title">Leads by Source</h3>
                  <div style={{ width: '100%', height: 250 }}>
                    <ResponsiveContainer>
                      <PieChart>
                        <Pie data={mkt.leadsBySource || []} dataKey="value" nameKey="name" outerRadius={85} label>
                          {(mkt.leadsBySource || []).map((_: any, i: number) => (
                            <Cell key={i} fill={COLORS[i % COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip />
                        <Legend />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="crm-card">
                  <h3 className="crm-card-title">Package & Destination Interest</h3>
                  <div style={{ width: '100%', height: 250 }}>
                    <ResponsiveContainer>
                      <BarChart data={mkt.packageInterest || []}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="destination" />
                        <YAxis allowDecimals={false} />
                        <Tooltip />
                        <Bar dataKey="inquiries" name="Inquiries" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
