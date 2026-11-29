import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  BookOpen,
  Plus,
  Search,
  Edit,
  Trash2,
  CheckCircle,
  XCircle,
  Save,
  X,
  Loader2,
} from 'lucide-react';
import { aiApi, type KnowledgeBaseItem } from '../services/api';
import { PageHeader } from '../components/PageHeader';
import { useToast } from '../hooks/useToast';
import './KnowledgeBase.css';

export function KnowledgeBasePage() {
  const queryClient = useQueryClient();
  const toast = useToast();

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [modalItem, setModalItem] = useState<Partial<KnowledgeBaseItem> | null>(null);

  const { data: items = [], isLoading } = useQuery({
    queryKey: ['ai-knowledge-base'],
    queryFn: () => aiApi.listKnowledgeBase(),
  });

  const saveMutation = useMutation({
    mutationFn: (item: Partial<KnowledgeBaseItem>) => {
      const { id, createdAt: _createdAt, updatedAt: _updatedAt, ...dto } = item as any;
      if (id) {
        return aiApi.updateKnowledgeBase(id, dto);
      } else {
        return aiApi.createKnowledgeBase(dto);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ai-knowledge-base'] });
      setModalItem(null);
      toast.success('Knowledge base saved successfully');
    },
    onError: (err: any) => {
      toast.error(err.message || 'Failed to save article');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => aiApi.deleteKnowledgeBase(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ai-knowledge-base'] });
      toast.success('Article deleted');
    },
  });

  const categories = Array.from(new Set(items.map(i => i.category || 'general')));

  const filteredItems = items.filter(item => {
    const matchesCat = selectedCategory === 'all' || item.category === selectedCategory;
    const matchesSearch =
      !search ||
      item.title.toLowerCase().includes(search.toLowerCase()) ||
      item.content.toLowerCase().includes(search.toLowerCase());
    return matchesCat && matchesSearch;
  });

  return (
    <div className="kb-page">
      <PageHeader
        title="Knowledge Base & Business FAQs"
        subtitle="Add company information, products, pricing, and FAQs that Gemini AI uses to answer customer inquiries accurately"
        actions={
          <button
            className="btn btn-primary"
            onClick={() =>
              setModalItem({
                title: '',
                content: '',
                category: 'faq',
                isActive: true,
              })
            }
          >
            <Plus size={16} /> Add Article / FAQ
          </button>
        }
      />

      <div className="kb-toolbar">
        <div className="search-wrap">
          <Search size={16} className="search-icon" />
          <input
            type="text"
            className="form-control"
            placeholder="Search knowledge documents or FAQs..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>

        <div className="category-pills">
          <button
            className={`pill ${selectedCategory === 'all' ? 'active' : ''}`}
            onClick={() => setSelectedCategory('all')}
          >
            All Categories ({items.length})
          </button>
          {categories.map(cat => (
            <button
              key={cat}
              className={`pill ${selectedCategory === cat ? 'active' : ''}`}
              onClick={() => setSelectedCategory(cat)}
            >
              {cat.toUpperCase()} ({items.filter(i => i.category === cat).length})
            </button>
          ))}
        </div>
      </div>

      <div className="kb-grid">
        {isLoading ? (
          <div className="kb-loading">
            <Loader2 size={32} className="animate-spin" />
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="kb-empty">
            <BookOpen size={48} className="text-muted" />
            <h3>No knowledge documents yet</h3>
            <p>Add company policies, pricing, service details, and FAQs so Gemini can answer accurately.</p>
          </div>
        ) : (
          filteredItems.map(item => (
            <div key={item.id} className={`kb-card ${item.isActive ? '' : 'inactive'}`}>
              <div className="kb-card-header">
                <span className="kb-category-badge">{item.category}</span>
                <div className="kb-card-actions">
                  <button
                    className="btn-icon text-muted"
                    onClick={() =>
                      saveMutation.mutate({ id: item.id, isActive: !item.isActive })
                    }
                    title={item.isActive ? 'Active (Click to deactivate)' : 'Inactive'}
                  >
                    {item.isActive ? (
                      <CheckCircle size={16} className="text-success" />
                    ) : (
                      <XCircle size={16} className="text-danger" />
                    )}
                  </button>
                  <button
                    className="btn-icon text-muted"
                    onClick={() => setModalItem(item)}
                    title="Edit"
                  >
                    <Edit size={16} />
                  </button>
                  <button
                    className="btn-icon text-danger"
                    onClick={() => {
                      if (confirm('Delete this knowledge article?')) {
                        deleteMutation.mutate(item.id);
                      }
                    }}
                    title="Delete"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>

              <h4 className="kb-card-title">{item.title}</h4>
              <p className="kb-card-content">{item.content}</p>
            </div>
          ))
        )}
      </div>

      {modalItem && (
        <div className="modal-overlay" onClick={() => setModalItem(null)}>
          <div className="modal-card" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{modalItem.id ? 'Edit Article' : 'New Knowledge Article / FAQ'}</h3>
              <button className="btn-icon" onClick={() => setModalItem(null)}>
                <X size={18} />
              </button>
            </div>
            <form
              onSubmit={e => {
                e.preventDefault();
                saveMutation.mutate(modalItem);
              }}
            >
              <div className="modal-body">
                <div className="form-group">
                  <label className="form-label">Article / Question Title</label>
                  <input
                    type="text"
                    required
                    className="form-control"
                    placeholder="e.g. What are your business operating hours?"
                    value={modalItem.title || ''}
                    onChange={e => setModalItem({ ...modalItem, title: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Category</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="e.g. faq, pricing, support, policy"
                    value={modalItem.category || ''}
                    onChange={e => setModalItem({ ...modalItem, category: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Knowledge Content / Verified Answer</label>
                  <textarea
                    className="form-control"
                    rows={6}
                    required
                    placeholder="Provide the accurate answer or document content that Gemini AI must reference..."
                    value={modalItem.content || ''}
                    onChange={e => setModalItem({ ...modalItem, content: e.target.value })}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setModalItem(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={saveMutation.isPending}>
                  <Save size={16} /> Save Article
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
export default KnowledgeBasePage;
