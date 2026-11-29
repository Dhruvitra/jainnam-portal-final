import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Bot,
  Briefcase,
  Headphones,
  Coffee,
  Edit3,
  Check,
  Save,
  Loader2,
  Info,
} from 'lucide-react';
import { aiApi } from '../services/api';
import { PageHeader } from '../components/PageHeader';
import { useToast } from '../hooks/useToast';
import './AiPersonality.css';

const ICONS: Record<string, any> = {
  friendly: Bot,
  professional: Briefcase,
  customer_support: Headphones,
  casual: Coffee,
  business: Briefcase,
  custom: Edit3,
};

export function AiPersonalityPage() {
  const queryClient = useQueryClient();
  const toast = useToast();

  const [selectedKey, setSelectedKey] = useState<string>('friendly');
  const [editingPrompt, setEditingPrompt] = useState<string>('');
  const [editingName, setEditingName] = useState<string>('');
  const [editingDesc, setEditingDesc] = useState<string>('');

  const { data: personalities = [] } = useQuery({
    queryKey: ['ai-personalities'],
    queryFn: () => aiApi.getPersonalities(),
  });

  const { data: settings } = useQuery({
    queryKey: ['ai-settings'],
    queryFn: () => aiApi.getSettings(),
  });

  const activeKey = settings?.personality || 'friendly';

  const selectedPersonality = personalities.find(p => p.key === selectedKey);

  useEffect(() => {
    if (selectedPersonality) {
      setEditingName(selectedPersonality.name);
      setEditingDesc(selectedPersonality.description);
      setEditingPrompt(selectedPersonality.systemPrompt);
    }
  }, [selectedPersonality]);

  const setAsActiveMutation = useMutation({
    mutationFn: (key: string) => aiApi.updateSettings({ personality: key }),
    onSuccess: (_, key) => {
      queryClient.invalidateQueries({ queryKey: ['ai-settings'] });
      queryClient.invalidateQueries({ queryKey: ['ai-stats'] });
      toast.success(`Active personality switched to "${personalities.find(p => p.key === key)?.name}"`);
    },
    onError: (err: any) => {
      toast.error(err.message || 'Failed to update active personality');
    },
  });

  const savePromptMutation = useMutation({
    mutationFn: () =>
      aiApi.updatePersonality(selectedKey, {
        name: editingName,
        description: editingDesc,
        systemPrompt: editingPrompt,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ai-personalities'] });
      toast.success('Personality instructions saved!');
    },
    onError: (err: any) => {
      toast.error(err.message || 'Failed to save prompt');
    },
  });

  return (
    <div className="ai-personality-page">
      <PageHeader
        title="AI Personality & Behavior"
        subtitle="Select or customize how your Gemini AI assistant speaks, behaves, and represents your brand"
      />

      <div className="personality-layout">
        {/* Preset Cards Grid */}
        <div className="presets-list">
          {personalities.map(p => {
            const Icon = ICONS[p.key] || Bot;
            const isSelected = p.key === selectedKey;
            const isActive = p.key === activeKey;

            return (
              <div
                key={p.id}
                className={`preset-card ${isSelected ? 'selected' : ''} ${isActive ? 'active-preset' : ''}`}
                onClick={() => setSelectedKey(p.key)}
              >
                <div className="preset-card-top">
                  <div className="preset-icon-wrap">
                    <Icon size={20} />
                  </div>
                  {isActive && (
                    <span className="badge badge-active">
                      <Check size={12} /> Active Preset
                    </span>
                  )}
                </div>

                <h4>{p.name}</h4>
                <p className="preset-desc">{p.description}</p>

                <div className="preset-card-footer">
                  {!isActive ? (
                    <button
                      type="button"
                      className="btn btn-sm btn-outline"
                      onClick={e => {
                        e.stopPropagation();
                        setAsActiveMutation.mutate(p.key);
                      }}
                      disabled={setAsActiveMutation.isPending}
                    >
                      Use This Preset
                    </button>
                  ) : (
                    <span className="text-success text-xs font-bold">Currently in use</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Prompt Editor */}
        <div className="prompt-editor-card">
          <div className="editor-header">
            <div>
              <h3>Editing: {editingName || selectedKey}</h3>
              <p>Customize the underlying system instructions passed to Google Gemini</p>
            </div>
            <button
              className="btn btn-primary"
              onClick={() => savePromptMutation.mutate()}
              disabled={savePromptMutation.isPending}
            >
              {savePromptMutation.isPending ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Save size={16} />
              )}
              Save Prompt
            </button>
          </div>

          <div className="editor-notice">
            <Info size={16} />
            <span>
              Tip: You can use <code>{'{BOT_NAME}'}</code> in the instructions to dynamically insert your configured bot name.
              Always instruct the model to detect and match the user's language (Gujarati, Hindi, English).
            </span>
          </div>

          <div className="form-group mt-2">
            <label className="form-label">System Instructions Prompt</label>
            <textarea
              className="form-control prompt-textarea"
              rows={16}
              value={editingPrompt}
              onChange={e => setEditingPrompt(e.target.value)}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
export default AiPersonalityPage;
