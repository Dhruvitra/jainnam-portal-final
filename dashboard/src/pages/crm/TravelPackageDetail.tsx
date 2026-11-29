import { useParams, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle, XCircle, MapPin, Clock, Hotel, Utensils } from 'lucide-react';
import { crmApi } from '../../services/api';
import { PageHeader } from '../../components/PageHeader';
import './CrmShared.css';

export function TravelPackageDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const { data: pkg, isLoading } = useQuery({
    queryKey: ['crm-package', id],
    queryFn: () => crmApi.getPackage(id!, true),
    enabled: Boolean(id),
  });

  if (isLoading || !pkg) {
    return (
      <div className="crm-page">
        <div className="crm-card text-muted">Loading package details...</div>
      </div>
    );
  }

  return (
    <div className="crm-page">
      <PageHeader
        title={pkg.name}
        subtitle={`${pkg.destination} • ${pkg.duration} • Code: ${pkg.packageCode}`}
        actions={
          <button className="btn btn-secondary" onClick={() => navigate('/crm/packages')}>
            <ArrowLeft size={15} /> Back to Packages
          </button>
        }
      />

      <div className="crm-kpi-grid">
        <div className="crm-kpi-card">
          <div className="crm-kpi-label">
            Destination <MapPin size={15} />
          </div>
          <div className="crm-kpi-value" style={{ fontSize: '1.15rem' }}>
            {pkg.destination}
          </div>
        </div>
        <div className="crm-kpi-card">
          <div className="crm-kpi-label">
            Duration <Clock size={15} />
          </div>
          <div className="crm-kpi-value" style={{ fontSize: '1.15rem' }}>
            {pkg.duration}
          </div>
        </div>
        <div className="crm-kpi-card">
          <div className="crm-kpi-label">Price Per Person</div>
          <div className="crm-kpi-value" style={{ color: '#0284c7' }}>
            {pkg.currency} {pkg.pricePerPerson.toLocaleString()}
          </div>
        </div>
        <div className="crm-kpi-card">
          <div className="crm-kpi-label">
            Hotel & Meals <Hotel size={15} />
          </div>
          <div style={{ fontWeight: 600 }}>
            {pkg.hotelCategory || 'Standard'} • <Utensils size={13} /> {pkg.meals || 'As per plan'}
          </div>
        </div>
      </div>

      {pkg.description && (
        <div className="crm-card">
          <h3 className="crm-card-title">Package Overview</h3>
          <p style={{ margin: 0, lineHeight: 1.6 }}>{pkg.description}</p>
        </div>
      )}

      <div className="crm-grid-2">
        <div className="crm-card">
          <h3 className="crm-card-title">Inclusions</h3>
          <ul style={{ margin: 0, paddingLeft: '1.2rem' }}>
            {(pkg.inclusions || []).map((inc, idx) => (
              <li key={idx} style={{ marginBottom: 4 }}>
                <CheckCircle size={13} className="text-success" /> {inc}
              </li>
            ))}
          </ul>
        </div>
        <div className="crm-card">
          <h3 className="crm-card-title">Exclusions</h3>
          <ul style={{ margin: 0, paddingLeft: '1.2rem' }}>
            {(pkg.exclusions || []).map((exc, idx) => (
              <li key={idx} style={{ marginBottom: 4 }}>
                <XCircle size={13} className="text-danger" /> {exc}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {(pkg.itinerary || []).length > 0 && (
        <div className="crm-card">
          <h3 className="crm-card-title">Day-wise Itinerary</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {pkg.itinerary.map(day => (
              <div
                key={day.day}
                style={{
                  padding: '0.75rem',
                  borderRadius: 8,
                  border: '1px solid var(--border-color, #e2e8f0)',
                }}
              >
                <strong>
                  Day {day.day}: {day.title}
                </strong>
                <div className="text-muted" style={{ marginTop: 4 }}>
                  {day.description}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
