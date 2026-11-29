import { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, MapPin, Calendar, Users, Sparkles, AlertCircle } from 'lucide-react';
import { crmApi } from '../services/api';
import './crm/CrmShared.css';

interface PublicBookingFormProps {
  token: string;
}

const fieldGroupStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 6,
  minWidth: 0,
};

const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: '0.8rem',
  fontWeight: 600,
  color: '#2B2B33',
};

const inputStyle: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  padding: '10px 12px',
  borderRadius: 10,
  border: '1px solid #CBD5E1',
  background: '#FFFFFF',
  color: '#2B2B33',
  fontSize: '0.9rem',
  fontFamily: 'inherit',
  outline: 'none',
};

export function PublicBookingForm({ token }: PublicBookingFormProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formData, setFormData] = useState<any>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedResult, setSubmittedResult] = useState<any>(null);

  const [values, setValues] = useState({
    fullName: '',
    whatsappNumber: '',
    email: '',
    city: '',
    travelStartDate: '',
    returnDate: '',
    adults: 2,
    children: 0,
    childrenAges: '',
    rooms: 1,
    hotelCategory: '4 Star',
    mealPlan: 'Veg' as 'Veg' | 'Jain' | 'Regular',
    flightRequired: false,
    visaRequired: false,
    specialRequests: '',
  });

  useEffect(() => {
    let active = true;
    crmApi
      .getPublicBookingForm(token)
      .then(res => {
        if (!active) return;
        setFormData(res);
        if (res.status === 'submitted' && res.bookingNumber) {
          setSubmittedResult({ bookingNumber: res.bookingNumber, packageName: res.packageName });
        }
        const pre = res.prefillData || {};
        setValues(v => ({
          ...v,
          fullName: pre.fullName || '',
          whatsappNumber: pre.whatsappNumber || '',
          email: pre.email || '',
          travelStartDate: pre.travelStartDate || '',
          returnDate: pre.returnDate || '',
          adults: Number(pre.adults) || 2,
          children: Number(pre.children) || 0,
          childrenAges: pre.childrenAges || '',
          rooms: Number(pre.rooms) || 1,
          hotelCategory: pre.hotelCategory || '4 Star',
        }));
      })
      .catch(err => {
        if (active) setError(err.message || 'Invalid or expired booking link');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await crmApi.submitPublicBookingForm(token, {
        ...values,
        adults: Number(values.adults),
        children: Number(values.children || 0),
        rooms: Number(values.rooms || 1),
      });
      setSubmittedResult(res);
    } catch (err: any) {
      setError(err.message || 'Failed to submit booking form');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', background: '#FAF8F4', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Loader2 className="animate-spin" size={32} color="#C89B3C" />
      </div>
    );
  }

  if (error && !formData) {
    return (
      <div style={{ minHeight: '100vh', background: '#FAF8F4', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
        <div style={{ maxWidth: 460, width: '100%', background: '#fff', borderRadius: 16, padding: 28, border: '1px solid #EAE4D7', textAlign: 'center' }}>
          <AlertCircle size={40} color="#EF4444" style={{ marginBottom: 12 }} />
          <h2 style={{ margin: '0 0 8px', color: '#2B2B33' }}>Booking Link Unavailable</h2>
          <p style={{ color: '#5A5B66', fontSize: '0.92rem' }}>{error}</p>
        </div>
      </div>
    );
  }

  const unitPrice = Number(formData?.packagePrice || 0);
  const childPrice = Number(formData?.childPrice || 0);
  const estimatedTotal = unitPrice * (Number(values.adults) || 1) + childPrice * (Number(values.children) || 0);

  return (
    <div style={{ minHeight: '100vh', background: '#FAF8F4', padding: '24px 14px 48px', fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}>
      <div style={{ maxWidth: 720, margin: '0 auto' }}>
        <div
          style={{
            background: '#fff',
            borderRadius: 16,
            padding: '20px 24px',
            border: '1px solid #EAE4D7',
            borderLeft: '4px solid #C89B3C',
            marginBottom: 18,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <img src="/jainam-logo.png" alt="Jainam Tours & Travels" style={{ height: 44, objectFit: 'contain' }} />
            <div>
              <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#8F6918', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                One Travela & True Mate
              </div>
              <h1 style={{ fontSize: '1.25rem', margin: 0, color: '#2B2B33' }}>Package Booking Confirmation</h1>
            </div>
          </div>
          {formData?.packageCode && (
            <span style={{ background: 'rgba(200,155,60,0.14)', color: '#8F6918', padding: '4px 10px', borderRadius: 999, fontSize: '0.76rem', fontWeight: 700 }}>
              {formData.packageCode}
            </span>
          )}
        </div>

        {/* Selected Package Summary */}
        <div
          style={{
            background: 'linear-gradient(135deg, #2B2B33 0%, #1B1C24 100%)',
            color: '#fff',
            borderRadius: 16,
            padding: '18px 22px',
            marginBottom: 18,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div>
            <div style={{ fontSize: '0.72rem', color: '#D4AF37', fontWeight: 700, textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: 5 }}>
              <Sparkles size={13} /> Selected Package
            </div>
            <div style={{ fontSize: '1.15rem', fontWeight: 700, marginTop: 4 }}>{formData?.packageName}</div>
            <div style={{ fontSize: '0.84rem', color: '#CFCBC0', marginTop: 4, display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <MapPin size={14} color="#D4AF37" /> {formData?.destination}
              </span>
              {formData?.duration && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <Calendar size={14} color="#D4AF37" /> {formData.duration}
                </span>
              )}
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Users size={14} color="#D4AF37" /> {formData?.currency || 'INR'} {unitPrice.toLocaleString()} / person
              </span>
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '0.72rem', color: '#CFCBC0' }}>Estimated Total</div>
            <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#D4AF37' }}>
              {formData?.currency || 'INR'} {estimatedTotal.toLocaleString()}
            </div>
          </div>
        </div>

        {submittedResult ? (
          <div style={{ background: '#fff', borderRadius: 16, padding: 32, border: '1px solid #16A34A', textAlign: 'center' }}>
            <CheckCircle2 size={48} color="#16A34A" style={{ marginBottom: 12 }} />
            <h2 style={{ margin: '0 0 8px', color: '#2B2B33' }}>Booking Details Submitted!</h2>
            <p style={{ color: '#5A5B66', fontSize: '0.94rem', marginBottom: 16 }}>
              Thank you! Your booking request for <strong>{formData?.packageName}</strong> has been received and a confirmation has been sent to your WhatsApp.
            </p>
            <div style={{ display: 'inline-block', background: '#FAF8F4', border: '1px solid #EAE4D7', padding: '10px 20px', borderRadius: 10 }}>
              <span style={{ fontSize: '0.78rem', color: '#5A5B66' }}>Booking Reference</span>
              <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#8F6918' }}>{submittedResult.bookingNumber}</div>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            style={{
              background: '#fff',
              borderRadius: 16,
              padding: '24px 24px 28px',
              border: '1px solid #EAE4D7',
              boxShadow: '0 4px 20px rgba(43, 43, 51, 0.05)',
              display: 'grid',
              gap: 18,
            }}
          >
            {error && (
              <div style={{ padding: '10px 14px', borderRadius: 8, background: 'rgba(239,68,68,0.08)', color: '#B93232', fontSize: '0.86rem' }}>
                {error}
              </div>
            )}

            <div style={{ fontWeight: 700, fontSize: '0.96rem', color: '#2B2B33', borderBottom: '1px solid #EAE4D7', paddingBottom: 8 }}>
              1. Customer Details
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }}>
              <div style={fieldGroupStyle}>
                <label style={labelStyle}>Full Name *</label>
                <input style={inputStyle} required value={values.fullName} onChange={e => setValues({ ...values, fullName: e.target.value })} placeholder="Enter your full name" />
              </div>
              <div style={fieldGroupStyle}>
                <label style={labelStyle}>WhatsApp Number *</label>
                <input style={inputStyle} required value={values.whatsappNumber} onChange={e => setValues({ ...values, whatsappNumber: e.target.value })} placeholder="+91 98765 43210" />
              </div>
              <div style={fieldGroupStyle}>
                <label style={labelStyle}>Email Address</label>
                <input type="email" style={inputStyle} value={values.email} onChange={e => setValues({ ...values, email: e.target.value })} placeholder="you@example.com" />
              </div>
              <div style={fieldGroupStyle}>
                <label style={labelStyle}>Departure City *</label>
                <input style={inputStyle} required value={values.city} onChange={e => setValues({ ...values, city: e.target.value })} placeholder="Ahmedabad / Mumbai / Delhi" />
              </div>
            </div>

            <div style={{ fontWeight: 700, fontSize: '0.96rem', color: '#2B2B33', borderBottom: '1px solid #EAE4D7', paddingBottom: 8, marginTop: 4 }}>
              2. Travel & Room Details
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14 }}>
              <div style={fieldGroupStyle}>
                <label style={labelStyle}>Travel Start Date *</label>
                <input type="date" style={inputStyle} required value={values.travelStartDate} onChange={e => setValues({ ...values, travelStartDate: e.target.value })} />
              </div>
              <div style={fieldGroupStyle}>
                <label style={labelStyle}>Return Date</label>
                <input type="date" style={inputStyle} value={values.returnDate} onChange={e => setValues({ ...values, returnDate: e.target.value })} />
              </div>
              <div style={fieldGroupStyle}>
                <label style={labelStyle}>Adults *</label>
                <input type="number" min={1} style={inputStyle} required value={values.adults} onChange={e => setValues({ ...values, adults: Number(e.target.value) })} />
              </div>
              <div style={fieldGroupStyle}>
                <label style={labelStyle}>Children</label>
                <input type="number" min={0} style={inputStyle} value={values.children} onChange={e => setValues({ ...values, children: Number(e.target.value) })} />
              </div>
              <div style={fieldGroupStyle}>
                <label style={labelStyle}>Children Ages</label>
                <input style={inputStyle} value={values.childrenAges} onChange={e => setValues({ ...values, childrenAges: e.target.value })} placeholder="e.g. 5, 9" />
              </div>
              <div style={fieldGroupStyle}>
                <label style={labelStyle}>Rooms *</label>
                <input type="number" min={1} style={inputStyle} required value={values.rooms} onChange={e => setValues({ ...values, rooms: Number(e.target.value) })} />
              </div>
            </div>

            <div style={{ fontWeight: 700, fontSize: '0.96rem', color: '#2B2B33', borderBottom: '1px solid #EAE4D7', paddingBottom: 8, marginTop: 4 }}>
              3. Preferences & Special Requests
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14 }}>
              <div style={fieldGroupStyle}>
                <label style={labelStyle}>Hotel Category</label>
                <select style={inputStyle} value={values.hotelCategory} onChange={e => setValues({ ...values, hotelCategory: e.target.value })}>
                  <option value="3 Star">3 Star</option>
                  <option value="4 Star">4 Star</option>
                  <option value="5 Star">5 Star</option>
                  <option value="Luxury Resort">Luxury Resort</option>
                </select>
              </div>
              <div style={fieldGroupStyle}>
                <label style={labelStyle}>Meal Plan</label>
                <select style={inputStyle} value={values.mealPlan} onChange={e => setValues({ ...values, mealPlan: e.target.value as any })}>
                  <option value="Veg">Veg</option>
                  <option value="Jain">Jain</option>
                  <option value="Regular">Regular</option>
                </select>
              </div>
              <div style={fieldGroupStyle}>
                <label style={labelStyle}>Flight Required</label>
                <select style={inputStyle} value={values.flightRequired ? 'yes' : 'no'} onChange={e => setValues({ ...values, flightRequired: e.target.value === 'yes' })}>
                  <option value="no">No</option>
                  <option value="yes">Yes</option>
                </select>
              </div>
              <div style={fieldGroupStyle}>
                <label style={labelStyle}>Visa Required</label>
                <select style={inputStyle} value={values.visaRequired ? 'yes' : 'no'} onChange={e => setValues({ ...values, visaRequired: e.target.value === 'yes' })}>
                  <option value="no">No</option>
                  <option value="yes">Yes</option>
                </select>
              </div>
            </div>

            <div style={fieldGroupStyle}>
              <label style={labelStyle}>Special Requests / Notes</label>
              <textarea
                style={{ ...inputStyle, minHeight: 88, resize: 'vertical' }}
                rows={3}
                value={values.specialRequests}
                onChange={e => setValues({ ...values, specialRequests: e.target.value })}
                placeholder="Any anniversary/honeymoon setup, wheelchair, flight timing, or ID notes..."
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              style={{
                background: 'linear-gradient(135deg, #C89B3C 0%, #A67B20 100%)',
                color: '#fff',
                border: 'none',
                borderRadius: 10,
                padding: '14px 20px',
                fontSize: '0.98rem',
                fontWeight: 700,
                cursor: 'pointer',
                width: '100%',
                boxShadow: '0 4px 14px rgba(200, 155, 60, 0.28)',
              }}
            >
              {submitting ? 'Submitting Booking...' : 'Confirm & Submit Booking Details'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
