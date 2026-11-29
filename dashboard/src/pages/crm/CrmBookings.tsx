import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, IndianRupee, CheckCircle, X } from 'lucide-react';
import { crmApi, type CrmBooking } from '../../services/api';
import { PageHeader } from '../../components/PageHeader';
import { useToast } from '../../hooks/useToast';
import { useWhatsAppAccount } from '../../contexts/WhatsAppAccountContext';
import './CrmShared.css';

export function CrmBookings() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { selectedSessionId, activeSession } = useWhatsAppAccount();
  const [statusFilter, setStatusFilter] = useState('all');
  const [showModal, setShowModal] = useState(false);
  const [paymentBooking, setPaymentBooking] = useState<CrmBooking | null>(null);
  const [paymentAmount, setPaymentAmount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState('bank_transfer');
  const [form, setForm] = useState<any>({
    contactId: '',
    packageId: '',
    customerName: '',
    contactNumber: '',
    packageName: '',
    destination: '',
    travelDate: '',
    adults: 2,
    children: 0,
    rooms: 1,
    totalAmount: 0,
    advancePayment: 0,
  });

  const { data, isLoading } = useQuery({
    queryKey: ['crm-bookings', statusFilter, selectedSessionId],
    queryFn: () =>
      crmApi.listBookings({
        bookingStatus: statusFilter,
        sessionId: selectedSessionId !== 'all' ? selectedSessionId : undefined,
      }),
  });

  const { data: contactsData } = useQuery({
    queryKey: ['crm-contacts-select'],
    queryFn: () => crmApi.listContacts({ take: 200 }),
  });

  const { data: packagesData } = useQuery({
    queryKey: ['crm-packages-select'],
    queryFn: () => crmApi.listPackages({ activeOnly: true, take: 200 }),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      crmApi.createBooking({
        ...form,
        adults: Number(form.adults),
        children: Number(form.children || 0),
        rooms: Number(form.rooms || 1),
        totalAmount: Number(form.totalAmount),
        advancePayment: Number(form.advancePayment || 0),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['crm-bookings'] });
      setShowModal(false);
      toast.success('Booking created');
    },
    onError: (e: any) => toast.error(e.message || 'Failed to create booking'),
  });

  const updateStatusMutation = useMutation({
    mutationFn: ({ id, bookingStatus }: { id: string; bookingStatus: CrmBooking['bookingStatus'] }) =>
      crmApi.updateBooking(id, { bookingStatus }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['crm-bookings'] });
      queryClient.invalidateQueries({ queryKey: ['crm-contacts'] });
      toast.success('Booking status updated');
    },
  });

  const paymentMutation = useMutation({
    mutationFn: () => crmApi.recordPayment(paymentBooking!.id, { amount: Number(paymentAmount), method: paymentMethod }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['crm-bookings'] });
      setPaymentBooking(null);
      toast.success('Payment recorded');
    },
    onError: (e: any) => toast.error(e.message || 'Failed to record payment'),
  });

  const bookings = data?.items || [];
  const contacts = contactsData?.items || [];
  const packages = packagesData?.items || [];

  return (
    <div className="crm-page">
      <PageHeader
        title="Booking Management"
        subtitle={`Number: ${activeSession ? activeSession.pushName || activeSession.name : 'All Numbers'} · Track trip bookings & payments`}
        actions={
          <button className="btn btn-primary" onClick={() => setShowModal(true)}>
            <Plus size={15} /> Create Booking
          </button>
        }
      />

      <div className="crm-topbar-controls">
        <div className="crm-switcher-group">
          {['all', 'pending', 'confirmed', 'in_progress', 'completed', 'cancelled'].map(st => (
            <button
              key={st}
              className={`crm-tab-btn ${statusFilter === st ? 'active' : ''}`}
              onClick={() => setStatusFilter(st)}
            >
              {st.replace('_', ' ').toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      <div className="crm-card">
        <div className="crm-table-wrap">
          <table className="crm-table">
            <thead>
              <tr>
                <th>Booking #</th>
                <th>Customer</th>
                <th>Package & Travel Date</th>
                <th>Total / Paid / Balance</th>
                <th>Payment</th>
                <th>Booking Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="text-center text-muted">
                    Loading bookings...
                  </td>
                </tr>
              ) : bookings.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center text-muted">
                    No bookings found.
                  </td>
                </tr>
              ) : (
                bookings.map(b => (
                  <tr key={b.id}>
                    <td>
                      <code>{b.bookingNumber}</code>
                    </td>
                    <td>
                      <strong>{b.customerName}</strong>
                      <div className="text-muted" style={{ fontSize: '0.75rem' }}>
                        +{b.contactNumber}
                      </div>
                    </td>
                    <td>
                      <strong>{b.packageName}</strong>
                      <div className="text-muted" style={{ fontSize: '0.75rem' }}>
                        {b.destination} • {b.travelDate}
                      </div>
                    </td>
                    <td>
                      <div>
                        Total: <strong>{b.currency} {b.totalAmount.toLocaleString()}</strong>
                      </div>
                      {b.baseCurrency && b.baseTotalAmount != null && b.currency !== b.baseCurrency && (
                        <div className="text-muted" style={{ fontSize: '0.72rem' }}>
                          Base: {b.baseCurrency} {Number(b.baseTotalAmount).toLocaleString()}
                          {b.exchangeRate ? ` (Rate: ${Number(b.exchangeRate).toFixed(4)})` : ''}
                        </div>
                      )}
                      <div className="text-muted" style={{ fontSize: '0.75rem' }}>
                        Paid: {b.advancePayment.toLocaleString()} | Bal: {b.remainingPayment.toLocaleString()}
                      </div>
                    </td>
                    <td>
                      <span
                        className={`crm-badge ${b.paymentStatus === 'paid' ? 'green' : b.paymentStatus === 'partially_paid' ? 'amber' : 'red'}`}
                      >
                        {b.paymentStatus.replace('_', ' ')}
                      </span>
                    </td>
                    <td>
                      <select
                        className="form-control"
                        style={{ padding: '0.25rem 0.4rem', fontSize: '0.78rem', width: 'auto' }}
                        value={b.bookingStatus}
                        onChange={e =>
                          updateStatusMutation.mutate({
                            id: b.id,
                            bookingStatus: e.target.value as CrmBooking['bookingStatus'],
                          })
                        }
                      >
                        {['pending', 'confirmed', 'in_progress', 'completed', 'cancelled'].map(st => (
                          <option key={st} value={st}>
                            {st.replace('_', ' ')}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.35rem' }}>
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            setPaymentBooking(b);
                            setPaymentAmount(b.remainingPayment || 0);
                          }}
                        >
                          <IndianRupee size={14} /> Payment
                        </button>
                        {b.bookingStatus === 'pending' && (
                          <button
                            className="btn btn-primary btn-sm"
                            onClick={() => updateStatusMutation.mutate({ id: b.id, bookingStatus: 'confirmed' })}
                          >
                            <CheckCircle size={14} /> Confirm
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showModal && (
        <div className="crm-modal-backdrop" onClick={() => setShowModal(false)}>
          <div className="crm-modal" onClick={e => e.stopPropagation()}>
            <div className="crm-card-header">
              <h3 className="crm-card-title">New Travel Booking</h3>
              <button className="btn-icon" onClick={() => setShowModal(false)}>
                <X size={18} />
              </button>
            </div>
            <div className="crm-form-grid">
              <div>
                <label className="form-label">Customer *</label>
                <select
                  className="form-control"
                  value={form.contactId}
                  onChange={e => {
                    const c = contacts.find(x => x.id === e.target.value);
                    setForm({
                      ...form,
                      contactId: e.target.value,
                      customerName: c?.name || '',
                      contactNumber: c?.whatsappNumber || '',
                      destination: c?.destination || form.destination,
                      travelDate: c?.travelStartDate || form.travelDate,
                      adults: c?.adults || 2,
                    });
                  }}
                >
                  <option value="">-- Select Contact --</option>
                  {contacts.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.name} (+{c.whatsappNumber})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="form-label">Package</label>
                <select
                  className="form-control"
                  value={form.packageId}
                  onChange={e => {
                    const p = packages.find(x => x.id === e.target.value);
                    setForm({
                      ...form,
                      packageId: e.target.value,
                      packageName: p?.name || '',
                      destination: p?.destination || form.destination,
                      totalAmount: (p?.pricePerPerson || 0) * (form.adults || 2),
                    });
                  }}
                >
                  <option value="">-- Choose Package --</option>
                  {packages.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="form-label">Package Name *</label>
                <input
                  className="form-control"
                  value={form.packageName}
                  onChange={e => setForm({ ...form, packageName: e.target.value })}
                />
              </div>
              <div>
                <label className="form-label">Destination *</label>
                <input
                  className="form-control"
                  value={form.destination}
                  onChange={e => setForm({ ...form, destination: e.target.value })}
                />
              </div>
              <div>
                <label className="form-label">Travel Date *</label>
                <input
                  type="date"
                  className="form-control"
                  value={form.travelDate}
                  onChange={e => setForm({ ...form, travelDate: e.target.value })}
                />
              </div>
              <div>
                <label className="form-label">Total Amount *</label>
                <input
                  type="number"
                  className="form-control"
                  value={form.totalAmount}
                  onChange={e => setForm({ ...form, totalAmount: e.target.value })}
                />
              </div>
              <div>
                <label className="form-label">Advance Payment</label>
                <input
                  type="number"
                  className="form-control"
                  value={form.advancePayment}
                  onChange={e => setForm({ ...form, advancePayment: e.target.value })}
                />
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button className="btn btn-secondary" onClick={() => setShowModal(false)}>
                Cancel
              </button>
              <button className="btn btn-primary" onClick={() => createMutation.mutate()} disabled={createMutation.isPending}>
                Create Booking
              </button>
            </div>
          </div>
        </div>
      )}

      {paymentBooking && (
        <div className="crm-modal-backdrop" onClick={() => setPaymentBooking(null)}>
          <div className="crm-modal" style={{ maxWidth: 420 }} onClick={e => e.stopPropagation()}>
            <div className="crm-card-header">
              <h3 className="crm-card-title">Record Payment — {paymentBooking.bookingNumber}</h3>
              <button className="btn-icon" onClick={() => setPaymentBooking(null)}>
                <X size={18} />
              </button>
            </div>
            <div>
              <label className="form-label">Amount ({paymentBooking.currency})</label>
              <input
                type="number"
                className="form-control"
                value={paymentAmount}
                onChange={e => setPaymentAmount(Number(e.target.value))}
              />
            </div>
            <div>
              <label className="form-label">Method</label>
              <select className="form-control" value={paymentMethod} onChange={e => setPaymentMethod(e.target.value)}>
                <option value="bank_transfer">Bank Transfer / NEFT / IMPS</option>
                <option value="upi">UPI</option>
                <option value="card">Card</option>
                <option value="cash">Cash</option>
              </select>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button className="btn btn-secondary" onClick={() => setPaymentBooking(null)}>
                Cancel
              </button>
              <button className="btn btn-primary" onClick={() => paymentMutation.mutate()} disabled={paymentMutation.isPending}>
                Record Payment
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
