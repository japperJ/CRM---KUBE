import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { usersApi } from '../api/users';
import { activitiesApi } from '../api/activities';
import { dealsApi } from '../api/deals';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const activityTypeColors: Record<string, string> = {
  call: 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200',
  email: 'bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200',
  meeting: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200',
  task: 'bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-200',
  note: 'bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200',
};

const UserDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [user, setUser] = useState<any | null>(null);
  const [activities, setActivities] = useState<any[]>([]);
  const [deals, setDeals] = useState<any[]>([]);
  const [activitiesPage, setActivitiesPage] = useState(1);
  const [activitiesLimit] = useState(20);
  const [activitiesMeta, setActivitiesMeta] = useState<any | null>(null);
  const [dealsPage, setDealsPage] = useState(1);
  const [dealsLimit] = useState(20);
  const [dealsMeta, setDealsMeta] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingActivities, setLoadingActivities] = useState(true);
  const [loadingDeals, setLoadingDeals] = useState(true);

  useEffect(() => {
    if (!id) return;
    const fetchUser = async () => {
      try {
        setLoading(true);
        const res = await usersApi.get(id);
        setUser(res.data.data);
      } catch (err) {
        // ignore
      } finally {
        setLoading(false);
      }
    };

    const fetchActivities = async (page = activitiesPage) => {
      try {
        setLoadingActivities(true);
        const res = await activitiesApi.listByUser(id, { limit: activitiesLimit, page });
        setActivities(res.data.data);
        setActivitiesMeta(res.data.meta || null);
      } catch (err) {
        console.error('Failed to load activities for user', err);
      } finally {
        setLoadingActivities(false);
      }
    };

    const fetchDeals = async (page = dealsPage) => {
      try {
        setLoadingDeals(true);
        const res = await dealsApi.list({ ownerId: id, limit: dealsLimit, page } as any);
        setDeals(res.data.data);
        setDealsMeta(res.data.meta || null);
      } catch (err) {
        console.error('Failed to load deals for user', err);
      } finally {
        setLoadingDeals(false);
      }
    };

    fetchUser();
    fetchActivities(1);
    fetchDeals(1);
  }, [id]);

  useEffect(() => {
    if (!id) return;
    // refetch when activities page changes
    const load = async () => {
      try {
        setLoadingActivities(true);
        const res = await activitiesApi.listByUser(id, { page: activitiesPage, limit: activitiesLimit });
        setActivities(res.data.data);
        setActivitiesMeta(res.data.meta || null);
      } catch (err) {
        console.error('Failed to load activities page', err);
      } finally {
        setLoadingActivities(false);
      }
    };
    load();
  }, [id, activitiesPage, activitiesLimit]);

  useEffect(() => {
    if (!id) return;
    const load = async () => {
      try {
        setLoadingDeals(true);
        const res = await dealsApi.list({ ownerId: id, page: dealsPage, limit: dealsLimit } as any);
        setDeals(res.data.data);
        setDealsMeta(res.data.meta || null);
      } catch (err) {
        console.error('Failed to load deals page', err);
      } finally {
        setLoadingDeals(false);
      }
    };
    load();
  }, [id, dealsPage, dealsLimit]);

  if (loading) return <div className="text-gray-600 dark:text-gray-400">Loading...</div>;
  if (!user) return <div className="text-gray-600 dark:text-gray-400">User not found</div>;

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold text-gray-900 dark:text-white">User Details</h1>

      <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-8 space-y-4">
        <div>
          <label className="font-medium text-gray-700 dark:text-gray-300">Name:</label>
          <div className="text-gray-900 dark:text-white">{user.name || '—'}</div>
        </div>
        <div>
          <label className="font-medium text-gray-700 dark:text-gray-300">Email:</label>
          <div className="text-gray-900 dark:text-white">{user.email}</div>
        </div>
        <div>
          <label className="font-medium text-gray-700 dark:text-gray-300">Role:</label>
          <div className="text-gray-900 dark:text-white">{user.role}</div>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Deals (owned)</CardTitle>
        </CardHeader>
        <CardContent>
          {loadingDeals ? (
            <div className="text-sm text-gray-500 dark:text-gray-400">Loading deals...</div>
          ) : deals.length === 0 ? (
            <div className="text-sm text-gray-500 dark:text-gray-400">No deals for this user.</div>
          ) : (
            <div>
              <div className="space-y-2 mb-4">
                {deals.map((d) => (
                  <div key={d.id} className="p-3 border rounded bg-gray-50 dark:bg-gray-900">
                    <div className="font-medium text-gray-900 dark:text-white">{d.name}</div>
                    <div className="text-xs text-gray-500 dark:text-gray-400">Stage: {d.stage} • Value: {d.value ? `$${d.value}` : '-'}</div>
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-between mt-2">
                <div className="text-sm text-gray-600 dark:text-gray-400">{dealsMeta ? `Page ${dealsMeta.page} · ${dealsMeta.total} deals` : ''}</div>
                <div className="space-x-2">
                  <button
                    className="px-3 py-1 border rounded disabled:opacity-50"
                    onClick={() => setDealsPage((p) => Math.max(1, p - 1))}
                    disabled={dealsPage <= 1}
                  >Prev</button>
                  <button
                    className="px-3 py-1 border rounded disabled:opacity-50"
                    onClick={() => setDealsPage((p) => p + 1)}
                    disabled={dealsMeta && Math.ceil((dealsMeta.total || 0) / (dealsMeta.limit || dealsLimit)) <= dealsPage}
                  >Next</button>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Activity Timeline</CardTitle>
        </CardHeader>
        <CardContent>
          {loadingActivities ? (
            <div className="text-gray-500 dark:text-gray-400">Loading activities...</div>
          ) : activities.length === 0 ? (
            <div className="text-gray-500 dark:text-gray-400 text-center py-8">No activities yet.</div>
          ) : (
            <div>
              <div className="space-y-4">
                {activities.map((activity) => (
                  <div key={activity.id} className="border-l-4 border-gray-300 dark:border-gray-600 pl-4 pb-4">
                    <div className="flex items-center gap-2 mb-2">
                      <Badge className={activityTypeColors[activity.type] || activityTypeColors.note}>{activity.type}</Badge>
                      <span className="text-sm text-gray-500 dark:text-gray-400">{new Date(activity.createdAt).toLocaleString()}</span>
                    </div>
                    {activity.subject && <div className="font-medium text-gray-900 dark:text-white mb-1">{activity.subject}</div>}
                    {activity.user && <div className="text-sm text-gray-600 dark:text-gray-400">Owner: {activity.user.name || activity.user.email}</div>}
                    {activity.contact && <div className="text-sm text-gray-600 dark:text-gray-400">Contact: {activity.contact.firstName} {activity.contact.lastName}</div>}
                    {activity.description && <div className="text-sm text-gray-600 dark:text-gray-400">{activity.description}</div>}
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-between mt-2">
                <div className="text-sm text-gray-600 dark:text-gray-400">{activitiesMeta ? `Page ${activitiesMeta.page} · ${activitiesMeta.total} activities` : ''}</div>
                <div className="space-x-2">
                  <button
                    className="px-3 py-1 border rounded disabled:opacity-50"
                    onClick={() => setActivitiesPage((p) => Math.max(1, p - 1))}
                    disabled={activitiesPage <= 1}
                  >Prev</button>
                  <button
                    className="px-3 py-1 border rounded disabled:opacity-50"
                    onClick={() => setActivitiesPage((p) => p + 1)}
                    disabled={activitiesMeta && (activitiesMeta.totalPages || Math.ceil((activitiesMeta.total || 0) / (activitiesMeta.limit || activitiesLimit))) <= activitiesPage}
                  >Next</button>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default UserDetail;
