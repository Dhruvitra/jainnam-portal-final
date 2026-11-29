import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, LineChart, Line, Legend } from 'recharts';
import { crmApi } from '../../services/api';
import { PageHeader } from '../../components/PageHeader';
import { useWhatsAppAccount } from '../../contexts/WhatsAppAccountContext';
import './CrmShared.css';

export function CrmAnalytics() {
  const { selectedSessionId, activeSession } = useWhatsAppAccount();
  const [preset, setPreset] = useState('last_30_days');

  const { data, isLoading } = useQuery({
    queryKey: ['crm-analytics', preset, selectedSessionId],
    queryFn: () =>
      crmApi.getDashboard({
        preset,
        sessionId: selectedSessionId !== 'all' ? selectedSessionId : undefined,
      }),
  });

  const analytics = data?.analytics || {};
  const sales = data?.sales || {};
  const ov = data?.overview || {};

  return (
    <div className="crm-page">
      <PageHeader
        title="Analytics & Reports"
        subtitle={`Showing Data For: ${activeSession ? activeSession.pushName || activeSession.name : 'All Numbers'} · Live Lead Funnel & Revenue Reports`}
        actions={
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <select className="form-control" value={preset} onChange={e => setPreset(e.target.value)}>
              <option value="last_7_days">Last 7 Days</option>
              <option value="last_30_days">Last 30 Days</option>
              <option value="this_month">This Month</option>
              <option value="all">All Time</option>
            </select>
            <a className="btn btn-secondary" href="/api/crm/contacts/export/csv" target="_blank" rel="noreferrer">
              <Download size={15} /> Export CSV
            </a>
          </div>
        }
      />

      {isLoading ? (
        <div className="crm-card text-muted">Loading analytics...</div>
      ) : (
        <>
          <div className="crm-kpi-grid">
            <div className="crm-kpi-card">
              <div className="crm-kpi-label">Total Inquiries</div>
              <div className="crm-kpi-value">{ov.totalContacts ?? 0}</div>
            </div>
            <div className="crm-kpi-card">
              <div className="crm-kpi-label">Booking Conversion Rate</div>
              <div className="crm-kpi-value">{ov.conversionRate ?? 0}%</div>
            </div>
            <div className="crm-kpi-card">
              <div className="crm-kpi-label">Quote-to-Booking Rate</div>
              <div className="crm-kpi-value">{sales.quoteToBookingConversion ?? 0}%</div>
            </div>
            <div className="crm-kpi-card">
              <div className="crm-kpi-label">Lost Lead Rate</div>
              <div className="crm-kpi-value">{analytics.lostLeadRate ?? 0}%</div>
            </div>
            <div className="crm-kpi-card">
              <div className="crm-kpi-label">Confirmed Revenue</div>
              <div className="crm-kpi-value">₹{(sales.confirmedRevenue ?? 0).toLocaleString()}</div>
            </div>
            <div className="crm-kpi-card">
              <div className="crm-kpi-label">Pending Booking Value</div>
              <div className="crm-kpi-value">₹{(sales.pendingPayments ?? 0).toLocaleString()}</div>
            </div>
          </div>

          <div className="crm-grid-2">
            <div className="crm-card">
              <h3 className="crm-card-title">Lead Conversion Funnel</h3>
              <div style={{ width: '100%', height: 270 }}>
                <ResponsiveContainer>
                  <BarChart data={analytics.funnel || []} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis type="number" allowDecimals={false} />
                    <YAxis dataKey="stage" type="category" width={110} />
                    <Tooltip />
                    <Bar dataKey="count" name="Leads" fill="#C89B3C" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="crm-card">
              <h3 className="crm-card-title">Monthly Revenue Trend</h3>
              <div style={{ width: '100%', height: 270 }}>
                <ResponsiveContainer>
                  <LineChart data={sales.monthlySales || []}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="month" />
                    <YAxis />
                    <Tooltip />
                    <Legend />
                    <Line type="monotone" dataKey="bookingValue" name="Booking Value" stroke="#C89B3C" strokeWidth={2.5} />
                    <Line type="monotone" dataKey="confirmedRevenue" name="Confirmed Revenue" stroke="#2B2B33" strokeWidth={2.5} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="crm-card">
            <h3 className="crm-card-title">Top Packages (Views, Quotes & Bookings)</h3>
            <div className="crm-table-wrap">
              <table className="crm-table">
                <thead>
                  <tr>
                    <th>Package</th>
                    <th>Destination</th>
                    <th>Views</th>
                    <th>Quotes</th>
                    <th>Bookings</th>
                  </tr>
                </thead>
                <tbody>
                  {(analytics.mostViewedPackages || []).map((p: any) => (
                    <tr key={p.id}>
                      <td>
                        <strong>{p.name}</strong>
                      </td>
                      <td>{p.destination}</td>
                      <td>{p.viewCount}</td>
                      <td>{p.quoteCount}</td>
                      <td>{p.bookingCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
