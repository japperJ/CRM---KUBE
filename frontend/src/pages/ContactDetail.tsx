import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { contactsApi, type Contact } from '../api/contacts';
import { activitiesApi, type Activity } from '../api/activities';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const activityTypeColors: Record<string, string> = {
  call: 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200',
  email: 'bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200',
  meeting: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200',
  task: 'bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-200',
  note: 'bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200',
};

const ContactDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [contact, setContact] = useState<Contact | null>(null);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [deals, setDeals] = useState<any[]>([]);
  const [loadingDeals, setLoadingDeals] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadingActivities, setLoadingActivities] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) {
      setError('No contact ID provided');
      setLoading(false);
      return;
    }

    const fetchContact = async () => {
      try {
        setLoading(true);
        setError(null);
        const response = await contactsApi.get(id);
        setContact(response.data.data);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load contact');
      } finally {
        setLoading(false);
      }
    };

    const fetchActivities = async () => {
      try {
        setLoadingActivities(true);
        const response = await activitiesApi.listByContact(id, { limit: 50 });
        setActivities(response.data.data);
      } catch (err) {
        console.error('Failed to load activities:', err);
      } finally {
        setLoadingActivities(false);
      }
    };

    const fetchDeals = async () => {
      try {
        setLoadingDeals(true);
        // fetch opportunities filtered by contactId
        const res = await (await import('../api/deals')).dealsApi.list({ contactId: id, limit: 50 } as any);
        setDeals(res.data.data);
      } catch (err) {
        console.error('Failed to load deals:', err);
      } finally {
        setLoadingDeals(false);
      }
    };

    fetchContact();
    fetchActivities();
    fetchDeals();
  }, [id]);

  if (loading) {
    return <div className="contact-detail loading text-gray-600 dark:text-gray-400">Loading...</div>;
  }

  if (error) {
    return <div className="contact-detail error text-red-600 dark:text-red-400">Error: {error}</div>;
  }

  if (!contact) {
    return <div className="contact-detail not-found text-gray-600 dark:text-gray-400">Contact not found</div>;
  }

  return (
    <div className="contact-detail space-y-6">
      <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-6">Contact Details</h1>
      <div className="contact-info bg-white dark:bg-gray-800 rounded-lg shadow p-8 space-y-4">
        <div className="field">
          <label className="font-medium text-gray-700 dark:text-gray-300">First Name:</label>
          <span className="text-gray-900 dark:text-white">{contact.firstName}</span>
        </div>
        <div className="field">
          <label className="font-medium text-gray-700 dark:text-gray-300">Last Name:</label>
          <span className="text-gray-900 dark:text-white">{contact.lastName}</span>
        </div>
        <div className="field">
          <label className="font-medium text-gray-700 dark:text-gray-300">ID:</label>
          <span className="text-gray-600 dark:text-gray-400 text-sm font-mono">{contact.id}</span>
        </div>
        <div className="field">
          <label className="font-medium text-gray-700 dark:text-gray-300">Organization ID:</label>
          <span className="text-gray-600 dark:text-gray-400 text-sm font-mono">{contact.organizationId}</span>
        </div>
        {contact.companyId && (
          <div className="field">
            <label className="font-medium text-gray-700 dark:text-gray-300">Company ID:</label>
            <span className="text-gray-600 dark:text-gray-400 text-sm font-mono">{contact.companyId}</span>
          </div>
        )}
        <div className="field">
          <label className="font-medium text-gray-700 dark:text-gray-300">Created:</label>
          <span className="text-gray-600 dark:text-gray-400">{new Date(contact.createdAt).toLocaleString()}</span>
        </div>
        <div className="field">
          <label className="font-medium text-gray-700 dark:text-gray-300">Updated:</label>
          <span className="text-gray-600 dark:text-gray-400">{new Date(contact.updatedAt).toLocaleString()}</span>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Activity Timeline</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="mb-4">
            <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-2">Deals</h3>
            {loadingDeals ? (
              <div className="text-sm text-gray-500 dark:text-gray-400">Loading deals...</div>
            ) : deals.length === 0 ? (
              <div className="text-sm text-gray-500 dark:text-gray-400">No deals for this contact.</div>
            ) : (
              <div className="space-y-2 mb-4">
                {deals.map((d) => (
                  <div key={d.id} className="p-3 border rounded bg-gray-50 dark:bg-gray-900">
                    <div className="font-medium text-gray-900 dark:text-white">{d.name}</div>
                    <div className="text-xs text-gray-500 dark:text-gray-400">Stage: {d.stage} • Value: {d.value ? `$${d.value}` : '-'}</div>
                    {d.owner && <div className="text-xs text-gray-500 dark:text-gray-400">Owner: {d.owner.name || d.owner.email}</div>}
                  </div>
                ))}
              </div>
            )}
          </div>
          {loadingActivities ? (
            <div className="text-gray-500 dark:text-gray-400">Loading activities...</div>
          ) : activities.length === 0 ? (
            <div className="text-gray-500 dark:text-gray-400 text-center py-8">
              No activities yet. Activities will appear here when created.
            </div>
          ) : (
            <div className="space-y-4">
              {activities.map((activity) => (
                <div
                  key={activity.id}
                  className="border-l-4 border-gray-300 dark:border-gray-600 pl-4 pb-4"
                >
                  <div className="flex items-center gap-2 mb-2">
                    <Badge className={activityTypeColors[activity.type] || activityTypeColors.note}>
                      {activity.type}
                    </Badge>
                    <span className="text-sm text-gray-500 dark:text-gray-400">
                      {new Date(activity.createdAt).toLocaleString()}
                    </span>
                    {activity.completedAt && (
                      <Badge className="bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200">
                        ✓ Completed
                      </Badge>
                    )}
                  </div>
                  {activity.subject && (
                    <div className="font-medium text-gray-900 dark:text-white mb-1">
                      {activity.subject}
                    </div>
                  )}
                  {activity.user && (
                    <div className="text-sm text-gray-600 dark:text-gray-400">Owner: {activity.user.name || activity.user.email}</div>
                  )}
                  {activity.description && (
                    <div className="text-sm text-gray-600 dark:text-gray-400">
                      {activity.description}
                    </div>
                  )}
                  {activity.dueDate && !activity.completedAt && (
                    <div className="text-sm text-orange-600 dark:text-orange-400 mt-1">
                      Due: {new Date(activity.dueDate).toLocaleDateString()}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default ContactDetail;
