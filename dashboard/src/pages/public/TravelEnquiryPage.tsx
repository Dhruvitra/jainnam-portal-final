import { useState, useEffect } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';

interface FormField {
  id: string;
  type: 'text' | 'phone' | 'email' | 'date' | 'select' | 'number' | 'textarea' | 'checkbox';
  label: string;
  placeholder?: string;
  required: boolean;
  options?: string[];
  order: number;
}

interface PublicFormData {
  id: string;
  title: string;
  description?: string;
  slug: string;
  formType: string;
  fields: FormField[];
  destination?: string;
  packageId?: string;
  packageInfo?: {
    name: string;
    destination: string;
    pricePerPerson: number;
    currency: string;
  } | null;
  successMessage?: string;
  headerImageUrl?: string;
}

export function TravelEnquiryPage({ slug: propSlug }: { slug?: string } = {}) {
  let paramSlug: string | undefined;
  let searchParams: URLSearchParams;
  try {
    const params = useParams<{ slug?: string }>();
    paramSlug = params?.slug;
  } catch {
    paramSlug = undefined;
  }

  try {
    const [sp] = useSearchParams();
    searchParams = sp;
  } catch {
    searchParams = new URLSearchParams(window.location.search);
  }

  const slug = propSlug || paramSlug || window.location.pathname.match(/^\/travel-enquiry\/([^/]+)/)?.[1];

  const [formConfig, setFormConfig] = useState<PublicFormData | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [values, setValues] = useState<Record<string, string | number | boolean>>({});

  // Capture UTM params from URL
  const utmSource = searchParams.get('utm_source') || undefined;
  const utmMedium = searchParams.get('utm_medium') || undefined;
  const utmCampaign = searchParams.get('utm_campaign') || undefined;
  const utmContent = searchParams.get('utm_content') || undefined;
  const utmTerm = searchParams.get('utm_term') || undefined;
  const fbclid = searchParams.get('fbclid') || undefined;
  const gclid = searchParams.get('gclid') || undefined;
  const pkgId = searchParams.get('pkg') || undefined;

  useEffect(() => {
    if (!slug) return;
    fetch(`/api/crm/public/travel-enquiry/${encodeURIComponent(slug)}`)
      .then(r => r.json())
      .then(data => {
        if (data?.id) {
          setFormConfig(data);
          // Pre-fill packageId from URL param
          if (pkgId) setValues(v => ({ ...v, packageId: pkgId }));
          if (data.packageId) setValues(v => ({ ...v, packageId: data.packageId }));
        } else {
          setError(data?.message || 'Form not found.');
        }
      })
      .catch(() => setError('Could not load the form. Please try again.'))
      .finally(() => setLoading(false));
  }, [slug]);

  const handleChange = (fieldId: string, value: string | number | boolean) => {
    setValues(v => ({ ...v, [fieldId]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!slug) return;

    // Validate required fields
    for (const field of (formConfig?.fields || [])) {
      if (field.required && !values[field.id]) {
        setError(`Please fill in: ${field.label}`);
        return;
      }
    }

    setSubmitting(true);
    setError(null);

    try {
      const payload = {
        ...values,
        packageId: values.packageId || pkgId || formConfig?.packageId,
        // UTM & tracking
        utmSource,
        utmMedium,
        utmCampaign,
        utmContent,
        utmTerm,
        fbclid,
        gclid,
        landingUrl: window.location.href,
      };

      const res = await fetch(`/api/crm/public/travel-enquiry/${encodeURIComponent(slug)}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (res.ok && data.success) {
        setSubmitted(true);
      } else {
        setError(data?.message || 'Submission failed. Please try again.');
      }
    } catch {
      setError('Network error. Please check your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div style={styles.loadingWrap}>
        <div style={styles.spinner} />
        <p style={styles.loadingText}>Loading...</p>
      </div>
    );
  }

  if (error && !formConfig) {
    return (
      <div style={styles.errorWrap}>
        <div style={styles.errorCard}>
          <h2 style={styles.errorTitle}>⚠️ Form Not Available</h2>
          <p style={styles.errorMsg}>{error}</p>
        </div>
      </div>
    );
  }

  if (submitted && formConfig) {
    return (
      <div style={styles.page}>
        <div style={styles.card}>
          <div style={styles.successIcon}>✅</div>
          <h2 style={styles.successTitle}>Enquiry Received!</h2>
          <p style={styles.successMsg}>{formConfig.successMessage || 'Thank you! We will contact you shortly.'}</p>
          <div style={styles.successDetails}>
            <p>📱 Our travel team will reach you on WhatsApp within a few hours.</p>
            <p>🕐 Business Hours: Monday–Saturday, 9 AM – 7 PM</p>
          </div>
          <a href="https://wa.me/919660212939" style={styles.waBtn} target="_blank" rel="noreferrer">
            💬 Chat on WhatsApp
          </a>
        </div>
      </div>
    );
  }

  return (
    <div style={styles.page}>
      {/* Header */}
      <div style={styles.header}>
        {formConfig?.headerImageUrl ? (
          <img src={formConfig.headerImageUrl} alt="banner" style={styles.headerImg} />
        ) : (
          <div style={styles.headerBanner}>
            <span style={styles.headerIcon}>✈️</span>
            <h1 style={styles.brandName}>One Travela & True Mate</h1>
            <p style={styles.brandTagline}>Jainam Tours – Your Dream Holiday Awaits</p>
          </div>
        )}
      </div>

      <div style={styles.card}>
        {/* Package info if linked */}
        {formConfig?.packageInfo && (
          <div style={styles.packageBadge}>
            <span style={styles.packageIcon}>🏖️</span>
            <div>
              <strong style={styles.packageName}>{formConfig.packageInfo.name}</strong>
              <span style={styles.packageDest}> — {formConfig.packageInfo.destination}</span>
              <div style={styles.packagePrice}>
                {formConfig.packageInfo.currency} {formConfig.packageInfo.pricePerPerson.toLocaleString('en-IN')} / person
              </div>
            </div>
          </div>
        )}

        <h2 style={styles.formTitle}>{formConfig?.title || 'Travel Enquiry'}</h2>
        {formConfig?.description && <p style={styles.formDesc}>{formConfig.description}</p>}

        {error && <div style={styles.errorBanner}>{error}</div>}

        <form onSubmit={handleSubmit} style={styles.form}>
          {(formConfig?.fields || [])
            .sort((a, b) => a.order - b.order)
            .map(field => (
              <div key={field.id} style={styles.fieldWrap}>
                <label style={styles.label}>
                  {field.label}
                  {field.required && <span style={styles.required}> *</span>}
                </label>

                {field.type === 'select' ? (
                  <select
                    style={styles.input}
                    value={String(values[field.id] || '')}
                    onChange={e => handleChange(field.id, e.target.value)}
                    required={field.required}
                  >
                    <option value="">Select {field.label}</option>
                    {(field.options || []).map(opt => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                ) : field.type === 'textarea' ? (
                  <textarea
                    style={{ ...styles.input, minHeight: 90, resize: 'vertical' }}
                    placeholder={field.placeholder || field.label}
                    value={String(values[field.id] || '')}
                    onChange={e => handleChange(field.id, e.target.value)}
                    required={field.required}
                    rows={3}
                  />
                ) : field.type === 'checkbox' ? (
                  <label style={styles.checkboxLabel}>
                    <input
                      type="checkbox"
                      checked={Boolean(values[field.id])}
                      onChange={e => handleChange(field.id, e.target.checked)}
                    />
                    <span style={{ marginLeft: 8 }}>{field.placeholder || field.label}</span>
                  </label>
                ) : (
                  <input
                    type={field.type === 'phone' ? 'tel' : field.type}
                    style={styles.input}
                    placeholder={field.placeholder || (field.type === 'phone' ? '+91 98765 43210' : field.label)}
                    value={String(values[field.id] || '')}
                    onChange={e =>
                      handleChange(
                        field.id,
                        field.type === 'number' ? (e.target.value ? Number(e.target.value) : '') : e.target.value,
                      )
                    }
                    required={field.required}
                    min={field.type === 'number' ? 0 : undefined}
                  />
                )}
              </div>
            ))}

          <button type="submit" style={styles.submitBtn} disabled={submitting}>
            {submitting ? '⏳ Submitting...' : '🚀 Send My Enquiry'}
          </button>
        </form>

        <div style={styles.trustBadges}>
          <span>🔒 100% Secure</span>
          <span>✅ Verified Travel Agency</span>
          <span>⭐ 500+ Happy Customers</span>
        </div>
      </div>

      <div style={styles.footer}>
        <p>© One Travela & True Mate – Jainam Tours</p>
        <p>📞 +91 96602 12939 | 📧 info@onetravela.com</p>
      </div>
    </div>
  );
}

// ===== INLINE STYLES (mobile-first, no external CSS deps) =====
const styles: Record<string, React.CSSProperties> = {
  page: {
    minHeight: '100vh',
    background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    padding: '0 0 40px',
    fontFamily: "'Segoe UI', system-ui, -apple-system, sans-serif",
  },
  loadingWrap: {
    minHeight: '100vh',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    background: '#f8f9fa',
  },
  spinner: {
    width: 48,
    height: 48,
    border: '4px solid #e0e0e0',
    borderTop: '4px solid #667eea',
    borderRadius: '50%',
    animation: 'spin 1s linear infinite',
  },
  loadingText: { color: '#666', fontSize: 16 },
  errorWrap: {
    minHeight: '100vh',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    background: '#f8f9fa',
  },
  errorCard: {
    background: '#fff',
    borderRadius: 16,
    padding: '40px 32px',
    maxWidth: 480,
    textAlign: 'center',
    boxShadow: '0 4px 24px rgba(0,0,0,0.1)',
  },
  errorTitle: { color: '#e53e3e', marginBottom: 12 },
  errorMsg: { color: '#555' },
  header: { width: '100%', maxWidth: 600 },
  headerImg: { width: '100%', maxHeight: 220, objectFit: 'cover', borderRadius: '0 0 24px 24px' },
  headerBanner: {
    background: 'rgba(255,255,255,0.15)',
    backdropFilter: 'blur(10px)',
    textAlign: 'center',
    padding: '40px 20px 32px',
    color: '#fff',
  },
  headerIcon: { fontSize: 48, display: 'block', marginBottom: 8 },
  brandName: { margin: '0 0 6px', fontSize: 26, fontWeight: 700, letterSpacing: '-0.5px' },
  brandTagline: { margin: 0, fontSize: 15, opacity: 0.9 },
  card: {
    background: '#fff',
    borderRadius: 24,
    padding: '32px 24px',
    maxWidth: 560,
    width: '100%',
    margin: '-20px auto 0',
    boxShadow: '0 20px 60px rgba(0,0,0,0.15)',
  },
  packageBadge: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: 12,
    background: 'linear-gradient(135deg, #f0f7ff 0%, #e8f4fd 100%)',
    border: '1.5px solid #bdd7f0',
    borderRadius: 12,
    padding: '14px 16px',
    marginBottom: 20,
  },
  packageIcon: { fontSize: 28, lineHeight: 1 },
  packageName: { fontSize: 16, color: '#1a365d' },
  packageDest: { color: '#555', fontSize: 14 },
  packagePrice: { color: '#2b6cb0', fontWeight: 700, fontSize: 15, marginTop: 4 },
  formTitle: { fontSize: 22, fontWeight: 700, color: '#1a202c', margin: '0 0 8px' },
  formDesc: { color: '#666', fontSize: 14, margin: '0 0 20px', lineHeight: 1.6 },
  errorBanner: {
    background: '#fff5f5',
    border: '1px solid #fed7d7',
    color: '#c53030',
    borderRadius: 8,
    padding: '12px 16px',
    marginBottom: 16,
    fontSize: 14,
  },
  form: { display: 'flex', flexDirection: 'column', gap: 16 },
  fieldWrap: { display: 'flex', flexDirection: 'column', gap: 6 },
  label: { fontSize: 14, fontWeight: 600, color: '#374151' },
  required: { color: '#e53e3e' },
  input: {
    padding: '12px 14px',
    border: '1.5px solid #d1d5db',
    borderRadius: 10,
    fontSize: 15,
    color: '#1a202c',
    background: '#fff',
    outline: 'none',
    transition: 'border-color 0.2s',
    width: '100%',
    boxSizing: 'border-box',
  },
  checkboxLabel: { display: 'flex', alignItems: 'center', fontSize: 14, color: '#374151', cursor: 'pointer' },
  submitBtn: {
    background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
    color: '#fff',
    border: 'none',
    borderRadius: 12,
    padding: '16px',
    fontSize: 17,
    fontWeight: 700,
    cursor: 'pointer',
    marginTop: 8,
    letterSpacing: '0.3px',
    transition: 'opacity 0.2s',
  },
  trustBadges: {
    display: 'flex',
    justifyContent: 'center',
    gap: 16,
    flexWrap: 'wrap',
    marginTop: 20,
    fontSize: 12,
    color: '#6b7280',
  },
  successIcon: { fontSize: 56, textAlign: 'center', marginBottom: 12 },
  successTitle: { textAlign: 'center', fontSize: 24, fontWeight: 700, color: '#276749', margin: '0 0 12px' },
  successMsg: { textAlign: 'center', fontSize: 16, color: '#374151', margin: '0 0 20px', lineHeight: 1.6 },
  successDetails: {
    background: '#f0fff4',
    border: '1px solid #9ae6b4',
    borderRadius: 10,
    padding: '14px 16px',
    marginBottom: 20,
    color: '#276749',
    fontSize: 14,
    lineHeight: 1.8,
  },
  waBtn: {
    display: 'block',
    textAlign: 'center',
    background: '#25d366',
    color: '#fff',
    textDecoration: 'none',
    padding: '14px',
    borderRadius: 10,
    fontWeight: 700,
    fontSize: 16,
  },
  footer: {
    color: 'rgba(255,255,255,0.75)',
    textAlign: 'center',
    marginTop: 32,
    fontSize: 13,
    lineHeight: 1.8,
  },
};

