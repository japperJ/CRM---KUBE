import React, { useState, useEffect } from 'react';
import { activitiesApi, type Activity, type ActivityCreatePayload, type ActivityUpdatePayload } from '../api/activities';
import { contactsApi, type Contact } from '../api/contacts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface ActivityFormProps {
  activity?: Activity;
  onSuccess: () => void;
  onCancel: () => void;
}

const ActivityForm: React.FC<ActivityFormProps> = ({ activity, onSuccess, onCancel }) => {
  const [formData, setFormData] = useState({
    type: activity?.type || 'call',
    subject: activity?.subject || '',
    description: activity?.description || '',
    contactId: activity?.contactId || '',
    dueDate: activity?.dueDate ? activity.dueDate.split('T')[0] : '',
    completedAt: activity?.completedAt ? activity.completedAt.split('T')[0] : '',
  });
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingContacts, setLoadingContacts] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchContacts = async () => {
      try {
        setLoadingContacts(true);
        const response = await contactsApi.list({ limit: 1000 });
        setContacts(response.data.data);
      } catch (err) {
        console.error('Failed to fetch contacts:', err);
      } finally {
        setLoadingContacts(false);
      }
    };

    fetchContacts();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      if (activity) {
        const payload: ActivityUpdatePayload = {
          type: formData.type,
          subject: formData.subject.trim() || undefined,
          description: formData.description.trim() || undefined,
          contactId: formData.contactId || undefined,
          dueDate: formData.dueDate || undefined,
          completedAt: formData.completedAt || undefined,
        };
        await activitiesApi.update(activity.id, payload);
      } else {
        const payload: ActivityCreatePayload = {
          type: formData.type,
          subject: formData.subject.trim() || undefined,
          description: formData.description.trim() || undefined,
          contactId: formData.contactId || undefined,
          dueDate: formData.dueDate || undefined,
          completedAt: formData.completedAt || undefined,
        };
        await activitiesApi.create(payload);
      }
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save activity');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded dark:bg-red-900 dark:border-red-700 dark:text-red-200">
          {error}
        </div>
      )}

      <div>
        <Label htmlFor="type">Type</Label>
        <select
          id="type"
          required
          value={formData.type}
          onChange={(e) => setFormData({ ...formData, type: e.target.value })}
          className="flex h-10 w-full rounded-md border border-input bg-white dark:bg-gray-800 px-3 py-2 text-sm text-gray-900 dark:text-white ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 dark:border-gray-700"
        >
          <option value="call">Call</option>
          <option value="email">Email</option>
          <option value="meeting">Meeting</option>
          <option value="task">Task</option>
          <option value="note">Note</option>
        </select>
      </div>

      <div>
        <Label htmlFor="subject">Subject</Label>
        <Input
          id="subject"
          type="text"
          placeholder="Brief summary"
          value={formData.subject}
          onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
        />
      </div>

      <div>
        <Label htmlFor="description">Description</Label>
        <textarea
          id="description"
          placeholder="Detailed notes..."
          value={formData.description}
          onChange={(e) => setFormData({ ...formData, description: e.target.value })}
          rows={4}
          className="flex w-full rounded-md border border-input bg-white dark:bg-gray-800 px-3 py-2 text-sm text-gray-900 dark:text-white ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 dark:border-gray-700"
        />
      </div>

      <div>
        <Label htmlFor="contact">Contact</Label>
        {loadingContacts ? (
          <div className="text-sm text-gray-500 dark:text-gray-400 py-2">Loading contacts...</div>
        ) : (
          <select
            id="contact"
            value={formData.contactId}
            onChange={(e) => setFormData({ ...formData, contactId: e.target.value })}
            className="flex h-10 w-full rounded-md border border-input bg-white dark:bg-gray-800 px-3 py-2 text-sm text-gray-900 dark:text-white ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 dark:border-gray-700"
          >
            <option value="">No Contact</option>
            {contacts.map((contact) => (
              <option key={contact.id} value={contact.id}>
                {contact.firstName} {contact.lastName}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <Label htmlFor="dueDate">Due Date</Label>
          <Input
            id="dueDate"
            type="date"
            value={formData.dueDate}
            onChange={(e) => setFormData({ ...formData, dueDate: e.target.value })}
          />
        </div>

        <div>
          <Label htmlFor="completedAt">Completed Date</Label>
          <Input
            id="completedAt"
            type="date"
            value={formData.completedAt}
            onChange={(e) => setFormData({ ...formData, completedAt: e.target.value })}
          />
        </div>
      </div>

      <div className="flex gap-3 pt-4 border-t dark:border-gray-700">
        <Button
          type="submit"
          disabled={loading}
          className="flex-1"
        >
          {loading ? 'Saving...' : activity ? 'Update Activity' : 'Create Activity'}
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

export default ActivityForm;
