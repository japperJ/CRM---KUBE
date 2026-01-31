import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { companiesApi, type Company } from '../api/companies';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Plus, X, Pencil } from 'lucide-react';

type Phone = { number: string; type: string };

const Companies = () => {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState({ 
    name: '', 
    website: '', 
    address: '',
    emails: [] as string[],
    phones: [] as Phone[]
  });
  const [newEmail, setNewEmail] = useState('');
  const [newPhone, setNewPhone] = useState({ number: '', type: 'work' });

  const fetchCompanies = async () => {
    try {
      setLoading(true);
      const response = await companiesApi.list();
      setCompanies(response.data.data);
    } catch (err) {
      console.error('Failed to fetch companies:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCompanies();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingId) {
        await companiesApi.update(editingId, {
          name: formData.name,
          website: formData.website,
          address: formData.address,
          emails: formData.emails,
          phones: formData.phones,
        } as any);
      } else {
        await companiesApi.create({
          name: formData.name,
          website: formData.website,
          address: formData.address,
          emails: formData.emails,
          phones: formData.phones,
          organizationId: '00000000-0000-0000-0000-000000000001',
        } as any);
      }
      setShowForm(false);
      setEditingId(null);
      setFormData({ name: '', website: '', address: '', emails: [], phones: [] });
      fetchCompanies();
    } catch (err) {
      alert(editingId ? 'Failed to update company' : 'Failed to create company');
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this company?')) return;
    try {
      await companiesApi.delete(id);
      fetchCompanies();
    } catch (err) {
      alert('Failed to delete company');
    }
  };

  const handleEdit = (company: Company) => {
    setEditingId(company.id);
    setFormData({
      name: company.name,
      website: company.website || '',
      address: company.address || '',
      emails: company.emails?.map(e => e.email) || [],
      phones: company.phones?.map(p => ({ number: p.number, type: p.type || 'work' })) || [],
    });
    setShowForm(true);
  };

  const handleAddNew = () => {
    setEditingId(null);
    setFormData({ name: '', website: '', address: '', emails: [], phones: [] });
    setShowForm(true);
  };

  const addEmail = () => {
    if (newEmail) {
      setFormData({ ...formData, emails: [...formData.emails, newEmail] });
      setNewEmail('');
    }
  };

  const removeEmail = (index: number) => {
    setFormData({ ...formData, emails: formData.emails.filter((_, i) => i !== index) });
  };

  const addPhone = () => {
    if (newPhone.number) {
      setFormData({ ...formData, phones: [...formData.phones, { ...newPhone }] });
      setNewPhone({ number: '', type: 'work' });
    }
  };

  const removePhone = (index: number) => {
    setFormData({ ...formData, phones: formData.phones.filter((_, i) => i !== index) });
  };

  if (loading) {
    return <div className="flex items-center justify-center h-64"><div className="text-xl text-gray-600 dark:text-gray-400">Loading...</div></div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Companies</h1>
        <Button onClick={handleAddNew}>
          <Plus className="w-4 h-4" /> Add Company
        </Button>
      </div>

      <Dialog open={showForm} onOpenChange={setShowForm}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingId ? 'Edit Company' : 'New Company'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <Label htmlFor="name">Company Name *</Label>
              <Input 
                id="name"
                required 
                value={formData.name} 
                onChange={(e) => setFormData({ ...formData, name: e.target.value })} 
              />
            </div>
            <div>
              <Label htmlFor="website">Website</Label>
              <Input 
                id="website"
                type="url" 
                value={formData.website} 
                onChange={(e) => setFormData({ ...formData, website: e.target.value })} 
              />
            </div>
            <div>
              <Label htmlFor="address">Address</Label>
              <Input 
                id="address"
                value={formData.address} 
                onChange={(e) => setFormData({ ...formData, address: e.target.value })} 
              />
            </div>

            <div>
              <Label>Email Addresses</Label>
              <div className="flex gap-2 mt-2">
                <Input 
                  type="email"
                  placeholder="email@company.com"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && (e.preventDefault(), addEmail())}
                />
                <Button type="button" onClick={addEmail} size="sm">Add</Button>
              </div>
              <div className="mt-2 space-y-1">
                {formData.emails.map((email, idx) => (
                  <Badge key={idx} variant="secondary" className="mr-2">
                    {email}
                    <button type="button" onClick={() => removeEmail(idx)} className="ml-2">
                      <X className="w-3 h-3" />
                    </button>
                  </Badge>
                ))}
              </div>
            </div>

            <div>
              <Label>Phone Numbers</Label>
              <div className="flex gap-2 mt-2">
                <Input 
                  placeholder="+1234567890"
                  value={newPhone.number}
                  onChange={(e) => setNewPhone({ ...newPhone, number: e.target.value })}
                />
                <select 
                  className="border border-gray-300 dark:border-gray-600 rounded-md px-3 bg-white dark:bg-gray-900 dark:text-white"
                  value={newPhone.type}
                  onChange={(e) => setNewPhone({ ...newPhone, type: e.target.value })}
                >
                  <option value="work">Work</option>
                  <option value="mobile">Mobile</option>
                  <option value="fax">Fax</option>
                </select>
                <Button type="button" onClick={addPhone} size="sm">Add</Button>
              </div>
              <div className="mt-2 space-y-1">
                {formData.phones.map((phone, idx) => (
                  <Badge key={idx} variant="secondary" className="mr-2">
                    {phone.number} ({phone.type})
                    <button type="button" onClick={() => removePhone(idx)} className="ml-2">
                      <X className="w-3 h-3" />
                    </button>
                  </Badge>
                ))}
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setShowForm(false)}>Cancel</Button>
              <Button type="submit">{editingId ? 'Update Company' : 'Create Company'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 shadow-sm">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Contact Info</TableHead>
              <TableHead>Website</TableHead>
              <TableHead>Address</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {companies.map((company) => (
              <TableRow key={company.id}>
                <TableCell className="font-medium">
                  <Link to={`/companies/${company.id}`} className="text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300">
                    {company.name}
                  </Link>
                </TableCell>
                <TableCell>
                  <div className="space-y-1">
                    {company.emails?.map((e: any) => (
                      <div key={e.id} className="text-sm text-gray-600 dark:text-gray-400">📧 {e.email}</div>
                    ))}
                    {company.phones?.map((p: any) => (
                      <div key={p.id} className="text-sm text-gray-600 dark:text-gray-400">📞 {p.number} <span className="text-xs text-gray-400 dark:text-gray-500">({p.type})</span></div>
                    ))}
                  </div>
                </TableCell>
                <TableCell className="text-sm text-gray-500 dark:text-gray-400">
                  {company.website ? (
                    <a href={company.website} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline dark:text-blue-400">
                      {company.website}
                    </a>
                  ) : '-'}
                </TableCell>
                <TableCell className="text-sm text-gray-500 dark:text-gray-400">{company.address || '-'}</TableCell>
                <TableCell className="text-right">
                  <div className="flex gap-2 justify-end">
                    <Button variant="outline" size="sm" onClick={() => handleEdit(company)}>
                      <Pencil className="w-4 h-4" />
                    </Button>
                    <Button variant="destructive" size="sm" onClick={() => handleDelete(company.id)}>
                      Delete
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {companies.length === 0 && (
          <div className="text-center py-12 text-gray-500 dark:text-gray-400">
            No companies yet. Create one to get started!
          </div>
        )}
      </div>
    </div>
  );
};

export default Companies;
