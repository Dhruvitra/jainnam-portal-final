import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Megaphone,
  Copy,
  Check,
  ExternalLink,
  Plus,
  Sparkles,
  Layers,
  TrendingUp,
  Eye,
} from 'lucide-react';
import { crmApi } from '../../services/api';
import { PageHeader } from '../../components/PageHeader';
import { useToast } from '../../hooks/useToast';
import './CrmShared.css';
import './CrmAdForms.css';

export function CrmAdForms() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [selectedPackageId, setSelectedPackageId] = useState('');
  const [campaignTag, setCampaignTag] = useState('');
  const [copiedToken, setCopiedToken] = useState<string | null>(null);

  // Fetch all existing reusable ad forms
  const { data: adForms = [], isLoading, refetch } = useQuery({
    queryKey: ['crm-ad-forms'],
    queryFn: () => crmApi.getAdFormLinks(),
  });

  // Fetch all packages for the dropdown selector
  const { data: packagesData } = useQuery({
    queryKey: ['crm-packages-for-ads'],
    queryFn: () => crmApi.listPackages({ take: 100 }),
  });

  const packages = packagesData?.items || [];

  // Generate Mutation
  const generateMutation = useMutation({
    mutationFn: (payload: { packageId: string; utmCampaign?: string }) =>
      crmApi.generateAdFormLink(payload),
    onSuccess: data => {
      toast.success(`Ads form link created for ${data.package.name}!`);
      queryClient.invalidateQueries({ queryKey: ['crm-ad-forms'] });
      setSelectedPackageId('');
      setCampaignTag('');
    },
    onError: (err: any) => {
      toast.error(err?.message || 'Failed to generate ad form link');
    },
  });

  const handleCopy = (url: string, token: string) => {
    navigator.clipboard.writeText(url).then(() => {
      setCopiedToken(token);
      toast.success('Ads Form Link copied to clipboard!');
      setTimeout(() => setCopiedToken(null), 2500);
    });
  };

  const handleGenerate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPackageId) {
      toast.error('Please select a travel package');
      return;
    }
    generateMutation.mutate({
      packageId: selectedPackageId,
      utmCampaign: campaignTag.trim() || undefined,
    });
  };

  // Find featured/primary package (e.g., Thailand Mice Tour or first one)
  const featuredForm =
    adForms.find(f => f.packageCode === 'JT-111' || f.packageName?.toLowerCase().includes('thailand')) ||
    adForms[0];

  return (
    <div className="crm-page crm-ad-forms-page">
      <PageHeader
        title="Ads Form Links"
        subtitle="Generate, copy, and track reusable booking form links for Instagram, Facebook, and Google Ads"
        actions={
          <button
            className="crm-btn crm-btn-secondary"
            onClick={() => refetch()}
          >
            Refresh Links
          </button>
        }
      />

      {/* Hero Spotlight: Featured Active Ad Package */}
      {featuredForm ? (
        <div className="ad-spotlight-card">
          <div className="spotlight-header">
            <div className="spotlight-badge">
              <Megaphone className="w-4 h-4" />
              <span>ACTIVE AD CAMPAIGN LINK</span>
            </div>
            <span className="spotlight-dest">{featuredForm.destination}</span>
          </div>

          <div className="spotlight-content">
            <div className="spotlight-info">
              <h2>{featuredForm.packageName}</h2>
              <div className="spotlight-meta">
                <span className="meta-tag">Code: {featuredForm.packageCode}</span>
                <span className="meta-tag">Duration: {featuredForm.duration}</span>
                <span className="meta-tag price-tag">
                  {featuredForm.currency} {featuredForm.packagePrice?.toLocaleString()} / person
                </span>
                <span className="meta-tag leads-tag">
                  <TrendingUp className="w-3.5 h-3.5" />
                  {featuredForm.submissionsCount} Lead(s) Generated
                </span>
              </div>
            </div>

            <div className="spotlight-link-box">
              <label>Ready-to-Use Ad Destination URL:</label>
              <div className="url-copy-row">
                <input
                  type="text"
                  readOnly
                  value={featuredForm.url}
                  className="ad-url-input"
                  onClick={e => (e.target as HTMLInputElement).select()}
                />
                <button
                  type="button"
                  className={`copy-btn ${copiedToken === featuredForm.token ? 'copied' : ''}`}
                  onClick={() => handleCopy(featuredForm.url, featuredForm.token)}
                >
                  {copiedToken === featuredForm.token ? (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      <span>Copy Link</span>
                    </>
                  )}
                </button>
                <a
                  href={featuredForm.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="preview-btn"
                  title="Preview how customer sees this form"
                >
                  <Eye className="w-4 h-4" />
                  <span>Preview</span>
                </a>
              </div>
              <p className="url-hint">
                👉 Paste this link into Meta Ads Manager &rarr; Ad Destination URL &rarr; Set CTA to <strong>"Book Now"</strong>
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {/* Generator Section */}
      <div className="ad-generator-card">
        <div className="generator-title">
          <Sparkles className="w-5 h-5 text-amber-500" />
          <div>
            <h3>Generate Form Link for Another Package</h3>
            <p>Select any package to create a reusable, leak-proof public booking form link for your ads.</p>
          </div>
        </div>

        <form onSubmit={handleGenerate} className="generator-form">
          <div className="form-group-flex">
            <label>Select Travel Package:</label>
            <select
              value={selectedPackageId}
              onChange={e => setSelectedPackageId(e.target.value)}
              className="crm-select"
              required
            >
              <option value="">-- Choose a package --</option>
              {packages.map(p => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.packageCode || 'N/A'}) - {p.currency} {p.pricePerPerson || p.startingPrice}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group-flex">
            <label>Campaign Name / Ad Tag (Optional):</label>
            <input
              type="text"
              placeholder="e.g. meta_insta_feed, diwali_special"
              value={campaignTag}
              onChange={e => setCampaignTag(e.target.value)}
              className="crm-input"
            />
          </div>

          <button
            type="submit"
            className="crm-btn crm-btn-primary generate-btn"
            disabled={generateMutation.isPending}
          >
            <Plus className="w-4 h-4" />
            <span>{generateMutation.isPending ? 'Generating...' : 'Generate Ads Link'}</span>
          </button>
        </form>
      </div>

      {/* All Active Ad Campaign Links Table */}
      <div className="ad-table-card">
        <div className="table-header">
          <div>
            <h3>All Active Ad Campaign Form Links ({adForms.length})</h3>
            <p>Every submission through these links automatically updates <strong>/crm/contacts</strong> with live calculated budgets.</p>
          </div>
        </div>

        {isLoading ? (
          <div className="loading-state">Loading Ads Form Links...</div>
        ) : adForms.length === 0 ? (
          <div className="empty-state">
            <Layers className="w-12 h-12 text-gray-400 mx-auto mb-2" />
            <p>No ad form links generated yet. Select a package above to create your first link!</p>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="crm-table">
              <thead>
                <tr>
                  <th>Package & Destination</th>
                  <th>Code</th>
                  <th>Price / Person</th>
                  <th>Campaign / Source</th>
                  <th>Ad Destination Link</th>
                  <th>Leads</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {adForms.map(form => (
                  <tr key={form.id}>
                    <td>
                      <div className="pkg-name-cell">
                        <strong>{form.packageName}</strong>
                        <span className="dest-tag">{form.destination} &bull; {form.duration}</span>
                      </div>
                    </td>
                    <td>
                      <span className="code-pill">{form.packageCode}</span>
                    </td>
                    <td>
                      <span className="price-pill">
                        {form.currency} {form.packagePrice?.toLocaleString()}
                      </span>
                    </td>
                    <td>
                      <span className="source-pill">{form.source}</span>
                    </td>
                    <td>
                      <div className="link-preview-cell">
                        <span className="url-truncated" title={form.url}>
                          {form.url}
                        </span>
                      </div>
                    </td>
                    <td>
                      <span className="submissions-badge">
                        {form.submissionsCount} Leads
                      </span>
                    </td>
                    <td>
                      <div className="actions-cell">
                        <button
                          type="button"
                          className="action-btn copy-action-btn"
                          onClick={() => handleCopy(form.url, form.token)}
                          title="Copy Link to Clipboard"
                        >
                          {copiedToken === form.token ? (
                            <Check className="w-4 h-4 text-emerald-600" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                          <span>{copiedToken === form.token ? 'Copied' : 'Copy'}</span>
                        </button>
                        <a
                          href={form.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="action-btn preview-action-btn"
                          title="Open Form in New Tab"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Guide & Best Practices */}
      <div className="ad-guide-grid">
        <div className="guide-card">
          <h4>📱 How to Use in Facebook & Instagram Ads</h4>
          <ol>
            <li>Click <strong>Copy Link</strong> next to your package above.</li>
            <li>In Facebook Ads Manager, create a <strong>Leads</strong> or <strong>Traffic</strong> campaign.</li>
            <li>In Ad Setup, choose Destination as <strong>Website</strong>.</li>
            <li>Paste your copied link into the <strong>Website URL</strong> field.</li>
            <li>Select Call-To-Action as <strong>Book Now</strong> or <strong>Learn More</strong>.</li>
          </ol>
        </div>

        <div className="guide-card">
          <h4>🌐 How to Use on Your Frontend Website</h4>
          <ol>
            <li>On your website's package card, set the <strong>"Book Now"</strong> button href to this link.</li>
            <li>Or embed our public API: <code>POST /api/crm/public/website-enquiry</code></li>
            <li>Customer submissions directly populate <strong>/crm/contacts</strong> as <em>Hot</em> leads.</li>
            <li>No data leaks: each visitor sees a clean, secure form with prefilled package rates.</li>
          </ol>
        </div>
      </div>
    </div>
  );
}
