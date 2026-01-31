import React, { useState, useEffect } from 'react';
import { contactsApi, type Contact } from '../api/contacts';
import { companiesApi, type Company } from '../api/companies';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Plus, X } from 'lucide-react';

interface ContactFormProps {
  contact?: Contact;
  onSuccess: () => void;
  onCancel: () => void;
}

const ContactForm: React.FC<ContactFormProps> = ({ contact, onSuccess, onCancel }) => {
  const [formData, setFormData] = useState({
    firstName: contact?.firstName || '',
    lastName: contact?.lastName || '',
    companyId: contact?.companyId || '',
    organizationId: contact?.organizationId || '00000000-0000-0000-0000-000000000001',
  });
  const [emails, setEmails] = useState<string[]>(
    contact?.emails?.map((e: any) => e.email) || ['']
  );
  const [phones, setPhones] = useState<{ number: string; type: string }[]>(
    contact?.phones?.map((p: any) => ({ number: p.number, type: p.type || 'mobile' })) || [{ number: '', type: 'mobile' }]
  );
  const [linkedin, setLinkedin] = useState(contact?.linkedin || '');
  const [companies, setCompanies] = useState<Company[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingCompanies, setLoadingCompanies] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchCompanies = async () => {
      try {
        setLoadingCompanies(true);
        const response = await companiesApi.list({ limit: 1000 });
        setCompanies(response.data.data);
      } catch (err) {
        console.error('Failed to fetch companies:', err);
      } finally {
        setLoadingCompanies(false);
      }
    };

    fetchCompanies();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const payload = {
        ...formData,
        companyId: formData.companyId || undefined,
        emails: emails.filter(e => e.trim()),
        phones: phones.filter(p => p.number.trim()),
        linkedin: linkedin.trim() || undefined,
      };

      if (contact) {
        await contactsApi.update(contact.id, payload);
      } else {
        await contactsApi.create(payload);
      }
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save contact');
    } finally {
      setLoading(false);
    }
  };

  const addEmail = () => setEmails([...emails, '']);
  const removeEmail = (index: number) => setEmails(emails.filter((_, i) => i !== index));
  const updateEmail = (index: number, value: string) => {
    const newEmails = [...emails];
    newEmails[index] = value;
    setEmails(newEmails);
  };

  const addPhone = () => setPhones([...phones, { number: '', type: 'mobile' }]);
  const removePhone = (index: number) => setPhones(phones.filter((_, i) => i !== index));
  const updatePhone = (index: number, field: 'number' | 'type', value: string) => {
    const newPhones = [...phones];
    newPhones[index][field] = value;
    setPhones(newPhones);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 max-h-[90vh] overflow-y-auto">
      {error && (
        <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded">
          {error}
        </div>
      )}

      <div className="grid grid-cols-2 gap-4">
        <div>
          <Label htmlFor="firstName">First Name</Label>
          <Input
            id="firstName"
            type="text"
            required
            value={formData.firstName}
            onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
          />
        </div>

        <div>
          <Label htmlFor="lastName">Last Name</Label>
          <Input
            id="lastName"
            type="text"
            required
            value={formData.lastName}
            onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
          />
        </div>
      </div>

      <div>
        <div className="flex justify-between items-center mb-2">
          <Label>Email Addresses</Label>
          <Button type="button" variant="outline" size="sm" onClick={addEmail}>
            <Plus className="w-3 h-3 mr-1" /> Add Email
          </Button>
        </div>
        <div className="space-y-2">
          {emails.map((email, index) => (
            <div key={index} className="flex gap-2">
              <Input
                type="email"
                placeholder="email@example.com"
                value={email}
                onChange={(e) => updateEmail(index, e.target.value)}
              />
              {emails.length > 1 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => removeEmail(index)}
                >
                  <X className="w-4 h-4" />
                </Button>
              )}
            </div>
          ))}
        </div>
      </div>

      <div>
        <div className="flex justify-between items-center mb-2">
          <Label>Phone Numbers</Label>
          <Button type="button" variant="outline" size="sm" onClick={addPhone}>
            <Plus className="w-3 h-3 mr-1" /> Add Phone
          </Button>
        </div>
        <div className="space-y-2">
          {phones.map((phone, index) => (
            <div key={index} className="flex gap-2">
              <Input
                type="tel"
                placeholder="+1234567890"
                value={phone.number}
                onChange={(e) => updatePhone(index, 'number', e.target.value)}
                className="flex-1"
              />
              <select
                value={phone.type}
                onChange={(e) => updatePhone(index, 'type', e.target.value)}
                className="px-3 py-2 border border-gray-300 rounded-md"
              >
                <option value="mobile">Mobile</option>
                <option value="work">Work</option>
                <option value="home">Home</option>
              </select>
              {phones.length > 1 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => removePhone(index)}
                >
                  <X className="w-4 h-4" />
                </Button>
              )}
            </div>
          ))}
        </div>
      </div>

      <div>
        <Label htmlFor="company">Company</Label>
        {loadingCompanies ? (
          <div className="text-sm text-gray-500 py-2">Loading companies...</div>
        ) : (
          <select
            id="company"
            value={formData.companyId}
            onChange={(e) => setFormData({ ...formData, companyId: e.target.value })}
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            <option value="">No Company</option>
            {companies.map((company) => (
              <option key={company.id} value={company.id}>
                {company.name}
              </option>
            ))}
          </select>
        )}
      </div>

      <div>
        <Label htmlFor="linkedin">LinkedIn Profile</Label>
        <Input
          id="linkedin"
          type="url"
          placeholder="https://linkedin.com/in/username"
          value={linkedin}
          onChange={(e) => setLinkedin(e.target.value)}
        />
      </div>

      <div className="flex gap-3 pt-4 border-t">
        <Button
          type="submit"
          disabled={loading}
          className="flex-1"
        >
          {loading ? 'Saving...' : contact ? 'Update Contact' : 'Create Contact'}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          className="flex-1"
        >
          Cancel
        </Button>
      </div>
    </form>
  );
};

export default ContactForm;
