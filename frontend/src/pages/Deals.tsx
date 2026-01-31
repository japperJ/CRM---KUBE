import React, { useState, useEffect } from 'react';
import { dealsApi, type Opportunity } from '../api/deals';
import { companiesApi, type Company } from '../api/companies';
import { contactsApi, type Contact } from '../api/contacts';
import { usersApi, type User } from '../api/users';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Plus, Pencil, Trash2 } from 'lucide-react';

const STAGES = [
  { key: 'prospecting', label: 'Lead', color: 'bg-gray-100' },
  { key: 'qualified', label: 'Qualified', color: 'bg-blue-100' },
  { key: 'proposal', label: 'Proposal', color: 'bg-purple-100' },
  { key: 'negotiation', label: 'Negotiation', color: 'bg-yellow-100' },
  { key: 'closed_won', label: 'Closed Won', color: 'bg-green-100' },
  { key: 'closed_lost', label: 'Closed Lost', color: 'bg-red-100' },
];

const Deals: React.FC = () => {
  const [deals, setDeals] = useState<Opportunity[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState<{ name?: string; accountId?: string; contactId?: string; ownerId?: string; stage?: string }>({});
  const [showForm, setShowForm] = useState(false);
  const [editingDeal, setEditingDeal] = useState<Opportunity | null>(null);
  const [formData, setFormData] = useState({ 
    name: '', 
    description: '',
    accountId: '', 
    value: '', 
    stage: 'prospecting',
    contactId: '',
    ownerId: ''
  });

  const fetchDeals = async (appliedFilters = filters) => {
    try {
      setLoading(true);
      const response = await dealsApi.list({
        page: 1,
        limit: 200,
        contactId: appliedFilters.contactId,
        accountId: appliedFilters.accountId,
        ownerId: appliedFilters.ownerId,
        stage: appliedFilters.stage,
        // name search supported via q param on server if available
        q: appliedFilters.name,
      } as any);
      setDeals(response.data.data);
    } catch (err) {
      console.error('Failed to fetch deals:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchCompanies = async () => {
    try {
      const response = await companiesApi.list({ limit: 100 });
      setCompanies(response.data.data);
    } catch (err) {
      console.error('Failed to fetch companies:', err);
    }
  };

  const fetchContacts = async () => {
    try {
      const res = await contactsApi.list({ limit: 200 });
      setContacts(res.data.data);
    } catch (err) {
      console.error('Failed to fetch contacts:', err);
    }
  };

  const fetchUsers = async () => {
    try {
      const res = await usersApi.list({ limit: 200 });
      setUsers(res.data.data);
    } catch (err) {
      console.error('Failed to fetch users:', err);
    }
  };

  useEffect(() => {
    fetchDeals();
    fetchCompanies();
    fetchContacts();
    fetchUsers();
    // decode current user id from token for default owner selection
    try {
      const token = localStorage.getItem('token');
      if (token) {
        const parts = token.split('.');
        if (parts.length === 3) {
          const payload = JSON.parse(atob(parts[1]));
          if (payload && payload.userId) setCurrentUserId(payload.userId as string);
        }
      }
    } catch (err) {
      // ignore
    }
  }, []);

  const handleApplyFilters = () => {
    // ensure My deals toggle preserved in filters.ownerId
    fetchDeals(filters);
  };

  const handleClearFilters = () => {
    setFilters({});
    fetchDeals({});
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.accountId) {
      alert('Please select a company');
      return;
    }
    try {
      if (editingDeal) {
        await dealsApi.update(editingDeal.id, {
          ...formData,
          value: formData.value ? parseFloat(formData.value) : undefined,
        });
      } else {
        await dealsApi.create({
          ...formData,
          value: formData.value ? parseFloat(formData.value) : undefined,
          organizationId: '00000000-0000-0000-0000-000000000001',
          contactId: formData.contactId || undefined,
          ownerId: formData.ownerId || undefined
        });
      }
      setShowForm(false);
      setEditingDeal(null);
      setFormData({ name: '', description: '', accountId: '', value: '', stage: 'prospecting', contactId: '', ownerId: '' });
      fetchDeals();
    } catch (err) {
      alert(editingDeal ? 'Failed to update deal' : 'Failed to create deal');
    }
  };

  const handleEdit = (deal: Opportunity) => {
    setEditingDeal(deal);
    setFormData({
      name: deal.name,
      description: deal.description || '',
      accountId: deal.accountId,
      value: deal.value ? String(deal.value) : '',
      stage: deal.stage,
      contactId: deal.contactId || '',
      ownerId: deal.ownerId || ''
    });
    setShowForm(true);
  };

  const handleDelete = async (dealId: string) => {
    if (!confirm('Are you sure you want to delete this deal?')) return;
    try {
      await dealsApi.delete(dealId);
      fetchDeals();
    } catch (err) {
      alert('Failed to delete deal');
    }
  };

  const handleCloseForm = () => {
    setShowForm(false);
    setEditingDeal(null);
    setFormData({ name: '', description: '', accountId: '', value: '', stage: 'prospecting', contactId: '', ownerId: '' });
  };

  const handleStageChange = async (dealId: string, newStage: string) => {
    try {
      await dealsApi.update(dealId, { stage: newStage });
      fetchDeals();
    } catch (err) {
      alert('Failed to update deal stage');
    }
  };

  const dealsByStage = STAGES.reduce((acc, stage) => {
    acc[stage.key] = deals.filter((d) => d.stage === stage.key);
    return acc;
  }, {} as Record<string, Opportunity[]>);

  if (loading) {
    return <div className="flex items-center justify-center h-64"><div className="text-xl text-gray-600 dark:text-gray-400">Loading...</div></div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Deals Pipeline</h1>
        <Button onClick={() => {
          // when opening a new form, default owner to current user if available
          setFormData(prev => ({ ...prev, ownerId: currentUserId || '' }));
          setShowForm(true);
        }}>
          <Plus className="w-4 h-4" /> Create Deal
        </Button>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-4 flex flex-col md:flex-row gap-4 items-center">
        <div className="flex items-center gap-3">
          <Button
            className="h-12 px-4"
            variant={filters.ownerId && filters.ownerId === currentUserId ? 'default' : 'outline'}
            onClick={() => {
              // toggle My deals and immediately apply
              setFilters((f) => {
                const next = { ...f };
                if (next.ownerId === currentUserId) {
                  delete next.ownerId;
                } else {
                  next.ownerId = currentUserId || '';
                }
                // apply immediately
                fetchDeals(next);
                return next;
              });
            }}
          >My deals</Button>
        </div>

        <div className="flex-1 grid grid-cols-1 md:grid-cols-4 gap-3 items-center">
          <div className="flex flex-col justify-center">
            <Label className="text-sm mb-1">Deal name</Label>
            <Input className="h-12" value={filters.name || ''} onChange={(e) => setFilters(f => ({ ...f, name: e.target.value }))} placeholder="Search name..." />
          </div>
          <div className="flex flex-col justify-center">
            <Label className="text-sm mb-1">Company</Label>
            <select value={filters.accountId || ''} onChange={(e) => setFilters(f => ({ ...f, accountId: e.target.value }))} className="w-full px-3 h-12 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-900 dark:text-white">
              <option value="">All companies</option>
              {companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div className="flex flex-col justify-center">
            <Label className="text-sm mb-1">Contact</Label>
            <select value={filters.contactId || ''} onChange={(e) => setFilters(f => ({ ...f, contactId: e.target.value }))} className="w-full px-3 h-12 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-900 dark:text-white">
              <option value="">All contacts</option>
              {contacts.map(ct => <option key={ct.id} value={ct.id}>{ct.firstName} {ct.lastName}</option>)}
            </select>
          </div>
          <div className="flex flex-col justify-center">
            <Label className="text-sm mb-1">Stage</Label>
            <select value={filters.stage || ''} onChange={(e) => setFilters(f => ({ ...f, stage: e.target.value }))} className="w-full px-3 h-12 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-900 dark:text-white">
              <option value="">Any</option>
              {STAGES.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button className="h-12 px-6" onClick={handleApplyFilters}>Apply</Button>
          <Button className="h-12 px-4" variant="outline" onClick={handleClearFilters}>Clear</Button>
        </div>
      </div>

      <Dialog open={showForm} onOpenChange={handleCloseForm}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingDeal ? 'Edit Deal' : 'New Deal'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <Label htmlFor="name">Deal Name *</Label>
              <Input 
                id="name"
                required 
                value={formData.name} 
                onChange={(e) => setFormData({ ...formData, name: e.target.value })} 
              />
            </div>
            <div>
              <Label htmlFor="description">Description</Label>
              <textarea
                id="description"
                rows={3}
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white dark:bg-gray-900 dark:text-white text-sm resize-none"
                placeholder="Short note about this deal..."
              />
            </div>
            <div>
              <Label htmlFor="accountId">Company *</Label>
              <select 
                id="accountId"
                required
                value={formData.accountId} 
                onChange={(e) => setFormData({ ...formData, accountId: e.target.value })} 
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white dark:bg-gray-900 dark:text-white"
              >
                <option value="">Select a company...</option>
                {companies.map((company) => (
                  <option key={company.id} value={company.id}>{company.name}</option>
                ))}
              </select>
              {companies.length === 0 && (
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">No companies found. Create one first.</p>
              )}
            </div>
            <div>
              <Label htmlFor="contactId">Primary Contact</Label>
              <select
                id="contactId"
                value={formData.contactId}
                onChange={(e) => setFormData({ ...formData, contactId: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white dark:bg-gray-900 dark:text-white"
              >
                <option value="">(none)</option>
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>{c.firstName} {c.lastName}</option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="ownerId">Owner</Label>
              <select
                id="ownerId"
                value={formData.ownerId}
                onChange={(e) => setFormData({ ...formData, ownerId: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white dark:bg-gray-900 dark:text-white"
              >
                <option value="">(none)</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>{u.name || u.email}</option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="value">Value ($)</Label>
              <Input 
                id="value"
                type="number" 
                step="0.01" 
                value={formData.value} 
                onChange={(e) => setFormData({ ...formData, value: e.target.value })} 
              />
            </div>
            <div>
              <Label htmlFor="stage">Stage</Label>
              <select 
                id="stage"
                value={formData.stage} 
                onChange={(e) => setFormData({ ...formData, stage: e.target.value })} 
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white dark:bg-gray-900 dark:text-white"
              >
                {STAGES.map((stage) => <option key={stage.key} value={stage.key}>{stage.label}</option>)}
              </select>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={handleCloseForm}>Cancel</Button>
              <Button type="submit">{editingDeal ? 'Update Deal' : 'Create Deal'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {STAGES.map((stage) => (
          <div key={stage.key} className="flex flex-col">
            <div className={`${stage.color} rounded-t-lg p-3`}>
              <h3 className="font-semibold text-gray-800 dark:text-gray-900">{stage.label}</h3>
              <p className="text-sm text-gray-600 dark:text-gray-700">{dealsByStage[stage.key]?.length || 0} deals</p>
            </div>
            <div className="border border-t-0 border-gray-200 dark:border-gray-700 rounded-b-lg p-2 space-y-2 min-h-[200px] bg-gray-50 dark:bg-gray-900">
              {dealsByStage[stage.key]?.map((deal) => (
                <Card key={deal.id} className="bg-white dark:bg-gray-800 hover:shadow-md transition-shadow">
                  <CardHeader className="p-3">
                    <div className="flex justify-between items-start">
                      <CardTitle className="text-sm font-medium dark:text-white flex-1">{deal.name}</CardTitle>
                      <div className="flex gap-1 ml-2">
                        <button 
                          onClick={() => handleEdit(deal)}
                          className="p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded"
                          title="Edit deal"
                        >
                          <Pencil className="w-3 h-3 text-gray-500 dark:text-gray-400" />
                        </button>
                        <button 
                          onClick={() => handleDelete(deal.id)}
                          className="p-1 hover:bg-red-100 dark:hover:bg-red-900/30 rounded"
                          title="Delete deal"
                        >
                          <Trash2 className="w-3 h-3 text-red-500 dark:text-red-400" />
                        </button>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="p-3 pt-0 space-y-2">
                    {deal.description && (
                      <p className="text-xs text-gray-600 dark:text-gray-400 line-clamp-2">{deal.description}</p>
                    )}
                    {deal.value && (
                      <Badge variant="secondary">
                        ${Number(deal.value).toLocaleString()}
                      </Badge>
                    )}
                    {deal.account && (
                      <p className="text-xs text-gray-500 dark:text-gray-400">{deal.account.name}</p>
                    )}
                      {deal.contact && (
                        <p className="text-xs text-gray-500 dark:text-gray-400">Contact: {deal.contact.firstName} {deal.contact.lastName}</p>
                      )}
                      {deal.owner && (
                        <p className="text-xs text-gray-500 dark:text-gray-400">Owner: {deal.owner.name || deal.owner.email}</p>
                      )}
                    <select
                      value={deal.stage}
                      onChange={(e) => handleStageChange(deal.id, e.target.value)}
                      className="w-full text-xs border border-gray-300 dark:border-gray-600 rounded px-2 py-1 bg-white dark:bg-gray-900 dark:text-white"
                    >
                      {STAGES.map((s) => (
                        <option key={s.key} value={s.key}>{s.label}</option>
                      ))}
                    </select>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default Deals;
