import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { contactsApi } from '../api/contacts';
import { companiesApi } from '../api/companies';
import { dealsApi } from '../api/deals';
import { activitiesApi } from '../api/activities';
import useCurrentUser from '../hooks/useCurrentUser';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { reportsApi } from '../api/reports';
import DashboardKPIGrid from '../components/DashboardKPIGrid';
import AreaLineChart from '../components/charts/AreaLineChart';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Users, Building2, Briefcase, Calendar } from 'lucide-react';
import ActivityForm from '../components/ActivityForm';

interface Stats {
  totalContacts: number;
  totalCompanies: number;
  totalDeals: number;
  totalActivities: number;
}

const Dashboard: React.FC = () => {
  const [stats, setStats] = useState<Stats>({
    totalContacts: 0,
    totalCompanies: 0,
    totalDeals: 0,
    totalActivities: 0,
  });
  const [loading, setLoading] = useState(true);
  const [mine, setMine] = useState(false);
  const { currentUser } = useCurrentUser();
  const [timeseriesNote, setTimeseriesNote] = useState<string | null>(null);
  const [toggleLocked, setToggleLocked] = useState(false);
  const [showActivityForm, setShowActivityForm] = useState(false);
  const [showQuickCreate, setShowQuickCreate] = useState(false);
  const [recentActivities, setRecentActivities] = useState<any[]>([]);
  const [timeseries, setTimeseries] = React.useState<any[]>([]);
  const [timeseriesMode, setTimeseriesMode] = React.useState<'current'|'lastMonth'>('current');

  const fetchAllStats = async (ownerIdParam?: string, opts?: { noRetry?: boolean }) => {
    try {
      // If "mine" is enabled, apply owner/user filters where supported
      const owner = ownerIdParam ?? (mine && currentUser ? currentUser.id : undefined);
      // debug
      // eslint-disable-next-line no-console
      console.debug('[Dashboard] fetchAllStats owner=', owner);
      const config = opts?.noRetry ? { headers: { 'x-no-retry': '1' }, no429Retry: true } : undefined;

      // Use bundled dashboard endpoint to fetch metrics, timeseries and recent activities in one request
      try {
        const now = new Date();
        const start = new Date(now.getFullYear(), now.getMonth() - 11, 1).toISOString();
        // If this is the "mine" case, call the owner-scoped endpoint. Otherwise, call the global bundle.
        let bundleRes: any;
        if (owner && currentUser && owner === currentUser.id) {
          bundleRes = await reportsApi.getDashboardMine({ startDate: start, endDate: now.toISOString(), limit: 5 }, config as any);
        } else {
          bundleRes = await reportsApi.getDashboardBundle({ startDate: start, endDate: now.toISOString(), limit: 5 }, config as any);
        }
        const bundle = bundleRes.data.data;
        if (bundle.metrics) setMetrics(bundle.metrics);
        if (bundle.timeseries) setTimeseries(bundle.timeseries || []);
        if (bundle.recentActivities) setRecentActivities(bundle.recentActivities || []);
      } catch (err) {
        // fallback to older behavior if bundle not available or fails
        console.warn('Dashboard bundle not available, falling back to individual requests', err);
      }

      // still fetch counts for contacts/companies/deals/activities (small requests)
      const dealParams: any = { limit: 1 };
      if (owner) dealParams.ownerId = owner;
      const contactsReq = contactsApi.list({ limit: 1 }, config as any);
      const companiesReq = companiesApi.list({ limit: 1 }, config as any);
      const dealsReq = dealsApi.list(dealParams, config as any);
      const activitiesReq = owner ? activitiesApi.listByUser(owner, { limit: 1 }, config as any) : activitiesApi.list({ limit: 1 }, config as any);

      const [contactsRes, companiesRes, dealsRes, activitiesRes] = await Promise.all([
        contactsReq,
        companiesReq,
        dealsReq,
        activitiesReq,
      ]);

      setStats({
        totalContacts: contactsRes.data.meta.total,
        totalCompanies: companiesRes.data.meta.total,
        totalDeals: dealsRes.data.meta.total,
        totalActivities: activitiesRes.data.meta.total,
      });
    } catch (error: any) {
      console.error('Failed to fetch stats:', error);
      if (error?.response?.status === 429) {
        setTimeseriesNote('Too many requests — please slow down and try again in a few seconds.');
      }
    } finally {
      setLoading(false);
    }
  };

  const refreshActivitiesCount = async (ownerIdParam?: string, opts?: { noRetry?: boolean }) => {
    try {
      const owner = ownerIdParam ?? (mine && currentUser ? currentUser.id : undefined);
      const config = opts?.noRetry ? { headers: { 'x-no-retry': '1' }, no429Retry: true } : undefined;
      const activitiesRes = owner ? await activitiesApi.listByUser(owner, { limit: 1 }, config as any) : await activitiesApi.list({ limit: 1 }, config as any);
      setStats(prev => ({ ...prev, totalActivities: activitiesRes.data.meta.total }));
    } catch (error) {
      console.error('Failed to refresh activities count:', error);
    }
  };

  const fetchRecentActivities = async (limit = 5, ownerIdParam?: string) => {
    try {
      const owner = ownerIdParam ?? (mine && currentUser ? currentUser.id : undefined);
      // eslint-disable-next-line no-console
      console.debug('[Dashboard] fetchRecentActivities owner=', owner, 'limit=', limit);
      const res = owner ? await activitiesApi.listByUser(owner, { limit }) : await activitiesApi.list({ limit });
      setRecentActivities(res.data.data || []);
    } catch (err) {
      console.error('Failed to fetch recent activities:', err);
      setRecentActivities([]);
    }
  };

  useEffect(() => {
    // whenever mine, currentUser or timeseries mode changes, refresh dashboard data
    // run sequentially to avoid bursting many parallel requests and hitting rate limits
    (async () => {
      const owner = mine && currentUser ? currentUser.id : undefined;
      try {
        await fetchAllStats(owner);
        await fetchRecentActivities(5, owner);
        await fetchReports(owner);
      } catch (err) {
        console.error('[Dashboard] initial load error', err);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mine, currentUser, timeseriesMode]);

  const [metrics, setMetrics] = React.useState<any | null>(null);

  const fetchReports = async (ownerIdParam?: string, opts?: { noRetry?: boolean }) => {
    try {
      setTimeseriesNote(null);
      const now = new Date();
      const start = new Date(now.getFullYear(), now.getMonth() - 11, 1).toISOString();

      const owner = ownerIdParam ?? (mine && currentUser ? currentUser.id : undefined);
      // eslint-disable-next-line no-console
      console.debug('[Dashboard] fetchReports owner=', owner, 'start=', start, 'mode=', timeseriesMode);
      const metricsParams: any = { startDate: start, endDate: now.toISOString() };
      if (owner) metricsParams.ownerId = owner;

      const config = opts?.noRetry ? { headers: { 'x-no-retry': '1' }, no429Retry: true } : undefined;

      const m = await reportsApi.getDashboardMetrics(metricsParams, config as any);
      setMetrics(m.data.data);

      // Timeseries: either monthly range (current) or daily last-month
      if (timeseriesMode === 'lastMonth') {
        // previous calendar month — send date-only strings (YYYY-MM-DD) to avoid timezone shifting when server buckets by day
        const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        const formatDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const startDate = formatDate(new Date(prev.getFullYear(), prev.getMonth(), 1));
        const lastDay = new Date(prev.getFullYear(), prev.getMonth() + 1, 0).getDate();
        const endDate = formatDate(new Date(prev.getFullYear(), prev.getMonth(), lastDay));
        try {
          const timeseriesParams: any = { startDate, endDate, granularity: 'day' };
          // debug-friendly log in browser
          // eslint-disable-next-line no-console
          console.debug('[Dashboard] lastMonth timeseries request', timeseriesParams);
          if (owner) timeseriesParams.ownerId = owner;
          const t = await reportsApi.getOpportunitiesTimeseries(timeseriesParams as any, config as any);
          // eslint-disable-next-line no-console
          console.debug('[Dashboard] timeseries (daily) fetched len=', (t.data.data || []).length, 'owner=', owner);
          const data = t.data.data || [];
          // validate response looks like daily data (YYYY-MM-DD labels and length matches the month)
          const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
          const expectedDays = new Date(prev.getFullYear(), prev.getMonth() + 1, 0).getDate();
          const looksDaily = data.length === expectedDays && data.every((r: any) => /^\d{4}-\d{2}-\d{2}$/.test(r.month));
          if (!looksDaily) {
            console.warn('[Dashboard] daily timeseries response did not look like daily data, aborting and showing note', data);
            setTimeseriesNote('Daily timeseries not available; please try again later.');
            setTimeseries([]);
          } else {
            setTimeseries(data);
          }
        } catch (err: any) {
          console.warn('Failed to fetch daily timeseries', err);
          if (err?.response?.status === 429) {
            setTimeseriesNote('Too many requests when fetching daily timeseries; please try again later.');
          } else {
            setTimeseriesNote('Daily timeseries not available; please try again later.');
          }
          // do NOT fall back to global monthly data for the Last month view — leave timeseries empty
          setTimeseries([]);
        }
      } else {
        // Try to request owner-scoped timeseries if mine is set; API may not support ownerId for timeseries
        try {
          const timeseriesParams: any = { startDate: start, endDate: now.toISOString() };
          if (owner) timeseriesParams.ownerId = owner;
          // cast to any because signature may not include ownerId
          const t = await reportsApi.getOpportunitiesTimeseries(timeseriesParams as any, config as any);
          // eslint-disable-next-line no-console
          console.debug('[Dashboard] timeseries fetched len=', (t.data.data || []).length, 'owner=', owner);
          setTimeseries(t.data.data || []);
        } catch (err: any) {
          // Backend may not support owner-level timeseries — fall back to global and show note
          console.warn('Owner-level timeseries not available, falling back to global', err);
          if (err?.response?.status === 429) {
            setTimeseriesNote('Too many requests when fetching timeseries; please slow down.');
          } else {
            setTimeseriesNote('Owner-level timeseries not available; showing global data.');
          }
          const t = await reportsApi.getOpportunitiesTimeseries({ startDate: start, endDate: now.toISOString() }, config as any);
          // eslint-disable-next-line no-console
          console.debug('[Dashboard] timeseries fallback fetched len=', (t.data.data || []).length);
          setTimeseries(t.data.data || []);
        }
      }
    } catch (err) {
      console.error('Failed to fetch reports', err);
    }
  };

  // Quick create form state
  const [quickLoading, setQuickLoading] = useState(false);
  const [companyName, setCompanyName] = useState('');
  const [contactFirstName, setContactFirstName] = useState('');
  const [contactLastName, setContactLastName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [dealName, setDealName] = useState('');
  const [dealValue, setDealValue] = useState('');
  const [quickError, setQuickError] = useState<string | null>(null);

  const handleFormSuccess = async () => {
    setShowActivityForm(false);
    // Refresh activities count after creating a new activity
    await refreshActivitiesCount();
    await fetchRecentActivities();
  };

  const handleQuickCreateSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setQuickError(null);
    if (!companyName.trim() || !dealName.trim()) {
      setQuickError('Company name and Deal name are required');
      return;
    }

    setQuickLoading(true);
    try {
      // 1) Create company
      const compRes = await companiesApi.create({ name: companyName.trim() });
      const company = compRes.data.data;

      // 2) Optionally create contact
      let contactId: string | undefined;
      if (contactFirstName.trim() || contactLastName.trim() || contactEmail.trim()) {
        const payload: any = {
          firstName: contactFirstName.trim() || 'Unknown',
          lastName: contactLastName.trim() || '',
          companyId: company.id,
        };
        if (contactEmail.trim()) payload.emails = [contactEmail.trim()];
        const contactRes = await contactsApi.create(payload as any);
        contactId = contactRes.data.data.id;
      }

      // 3) Create deal/opportunity
      const dealPayload: any = {
        accountId: company.id,
        name: dealName.trim(),
      };
      if (dealValue.trim()) dealPayload.value = Number(dealValue);
      if (contactId) dealPayload.contactId = contactId;

      await dealsApi.create(dealPayload);

      // Refresh dashboard
      await fetchAllStats();
      await fetchRecentActivities();

      // Reset & close
      setCompanyName('');
      setContactFirstName('');
      setContactLastName('');
      setContactEmail('');
      setDealName('');
      setDealValue('');
      setShowQuickCreate(false);
    } catch (err) {
      console.error('Quick create failed', err);
      setQuickError(err instanceof Error ? err.message : 'Failed to create');
    } finally {
      setQuickLoading(false);
    }
  };

  const statCards = [
    { 
      label: 'Total Contacts', 
      value: stats.totalContacts, 
      icon: Users, 
      color: 'text-blue-600 bg-blue-100', 
      link: '/contacts' 
    },
    { 
      label: 'Companies', 
      value: stats.totalCompanies, 
      icon: Building2, 
      color: 'text-green-600 bg-green-100', 
      link: '/companies' 
    },
    { 
      label: 'Active Deals', 
      value: stats.totalDeals, 
      icon: Briefcase, 
      color: 'text-purple-600 bg-purple-100', 
      link: '/deals' 
    },
    { 
      label: 'Activities', 
      value: stats.totalActivities, 
      icon: Calendar, 
      color: 'text-orange-600 bg-orange-100', 
      link: '/activities' 
    },
  ];

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-xl text-gray-600 dark:text-gray-400">Loading dashboard...</div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <div className="flex items-center gap-4">
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Dashboard</h1>
          <div className="ml-4">
            <Button
              variant={mine ? undefined : 'outline'}
              size="sm"
              onClick={async () => {
                if (toggleLocked) return;
                // lock button for 5 seconds to prevent rapid repeated toggles that
                // can generate bursts of requests (and trigger 429s)
                setToggleLocked(true);
                // compute the new state synchronously so we can pass ownerId to fetches
                const newMine = !mine;
                const owner = newMine && currentUser ? currentUser.id : undefined;
                setMine(newMine);
                try {
                  // fetch immediately with explicit owner param to avoid races
                  // opt-out of automatic retries for interactive toggle to avoid retry amplification
                  await fetchAllStats(owner, { noRetry: true });
                  await fetchRecentActivities(5, owner);
                  await fetchReports(owner, { noRetry: true });
                } catch (err) {
                  // surface transient errors to the user via timeseriesNote
                  // eslint-disable-next-line no-console
                  console.error('[Dashboard] toggle fetch error', err);
                  setTimeseriesNote('Error fetching dashboard data. If this repeats, refresh the page.');
                } finally {
                  // keep a longer lock (5s) to reduce UI-driven request bursts
                  setTimeout(() => setToggleLocked(false), 5000);
                }
              }}
              disabled={!currentUser || toggleLocked}
            >
              {mine ? 'My Dashboard' : 'Show mine'}
            </Button>
          </div>
        </div>
        <p className="text-gray-600 dark:text-gray-400 mt-2">Welcome back! Here's an overview of your CRM.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <Link key={card.label} to={card.link}>
              <Card className="hover:shadow-lg transition-shadow cursor-pointer dark:bg-gray-800 dark:border-gray-700">
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <CardTitle className="text-sm font-medium text-gray-600 dark:text-gray-400">
                    {card.label}
                  </CardTitle>
                  <div className={`p-2 rounded-lg ${card.color} dark:opacity-90`}>
                    <Icon className="w-5 h-5" />
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="text-3xl font-bold text-gray-900 dark:text-white">{card.value}</div>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>

      {/* KPI grid from reports */}
      <div className="pt-6">
        <DashboardKPIGrid metrics={metrics} />
      </div>

      {/* Time-series chart */}
      <div className="pt-6">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <button data-testid="timeseries-mode-current" className={`px-3 py-1 rounded ${timeseriesMode === 'current' ? 'bg-gray-200 dark:bg-gray-700' : 'bg-transparent'}`} onClick={() => setTimeseriesMode('current')}>Current</button>
            <button data-testid="timeseries-mode-lastmonth" className={`px-3 py-1 rounded ${timeseriesMode === 'lastMonth' ? 'bg-gray-200 dark:bg-gray-700' : 'bg-transparent'}`} onClick={() => setTimeseriesMode('lastMonth')}>Last month</button>
          </div>
          {timeseriesNote && <div className="text-sm text-yellow-600">{timeseriesNote}</div>}
        </div>
        <AreaLineChart data={timeseries} granularity={timeseriesMode === 'lastMonth' ? 'day' : 'month'} />
        {timeseriesMode === 'lastMonth' && <div data-testid="timeseries-lastmonth-note" className="text-sm text-gray-600 mt-2">Showing previous calendar month — deals per day (created)</div>}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="dark:bg-gray-800 dark:border-gray-700">
          <CardHeader>
            <CardTitle className="dark:text-white">Recent Activity</CardTitle>
          </CardHeader>
          <CardContent>
            {recentActivities.length === 0 ? (
              <p className="text-gray-600 dark:text-gray-400">No recent activities</p>
            ) : (
              <ul className="space-y-3">
                {recentActivities.map((act) => (
                  <li key={act.id} className="flex items-start gap-3">
                    <div className="text-sm font-medium text-gray-900 dark:text-white">{act.type}</div>
                    <div className="text-sm text-gray-600 dark:text-gray-400">{act.subject || act.description || <span className="italic">(no subject)</span>}</div>
                    <div className="ml-auto text-xs text-gray-500 dark:text-gray-400">{new Date(act.createdAt).toLocaleString()}</div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="dark:bg-gray-800 dark:border-gray-700">
          <CardHeader>
            <CardTitle className="dark:text-white">Quick Actions</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Link to="/contacts">
              <Button className="w-full justify-start pl-3" variant="outline" size="sm">
                <Users className="w-4 h-4 mr-2" /> Add Contact
              </Button>
            </Link>
            <Link to="/companies">
              <Button className="w-full justify-start pl-3" variant="outline" size="sm">
                <Building2 className="w-4 h-4 mr-2" /> Add Company
              </Button>
            </Link>
            <Link to="/deals">
              <Button className="w-full justify-start pl-3" variant="outline" size="sm">
                <Briefcase className="w-4 h-4 mr-2" /> Create Deal
              </Button>
            </Link>
            <Button 
              className="w-full justify-start pl-3" 
              variant="outline"
              size="sm"
              onClick={() => setShowActivityForm(true)}
            >
              <Calendar className="w-4 h-4 mr-2" /> Add Activity
            </Button>
            <Button
              className="w-full justify-start pl-3"
              variant="outline"
              size="sm"
              onClick={() => setShowQuickCreate(true)}
            >
              <Briefcase className="w-4 h-4 mr-2" /> Quick: Company + Contact + Deal
            </Button>
          </CardContent>
        </Card>

        <Dialog open={showActivityForm} onOpenChange={setShowActivityForm}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>New Activity</DialogTitle>
            </DialogHeader>
            <ActivityForm
              onSuccess={handleFormSuccess}
              onCancel={() => setShowActivityForm(false)}
            />
          </DialogContent>
        </Dialog>
        <Dialog open={showQuickCreate} onOpenChange={setShowQuickCreate}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Quick Create: Company → Contact → Deal</DialogTitle>
            </DialogHeader>

            <form onSubmit={handleQuickCreateSubmit} className="space-y-4 max-h-[80vh] overflow-y-auto">
              {quickError && (
                <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded">{quickError}</div>
              )}

              <div>
                <Label htmlFor="companyName">Company name</Label>
                <Input id="companyName" required value={companyName} onChange={e => setCompanyName(e.target.value)} />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="contactFirst">Contact first name</Label>
                  <Input id="contactFirst" value={contactFirstName} onChange={e => setContactFirstName(e.target.value)} />
                </div>
                <div>
                  <Label htmlFor="contactLast">Contact last name</Label>
                  <Input id="contactLast" value={contactLastName} onChange={e => setContactLastName(e.target.value)} />
                </div>
              </div>

              <div>
                <Label htmlFor="contactEmail">Contact email (optional)</Label>
                <Input id="contactEmail" type="email" value={contactEmail} onChange={e => setContactEmail(e.target.value)} />
              </div>

              <div>
                <Label htmlFor="dealName">Deal name</Label>
                <Input id="dealName" required value={dealName} onChange={e => setDealName(e.target.value)} />
              </div>

              <div>
                <Label htmlFor="dealValue">Deal value (optional)</Label>
                <Input id="dealValue" type="number" value={dealValue} onChange={e => setDealValue(e.target.value)} />
              </div>

              <div className="flex gap-3 pt-4 border-t">
                <Button type="submit" className="flex-1" disabled={quickLoading}>{quickLoading ? 'Creating...' : 'Create all'}</Button>
                <Button type="button" variant="outline" onClick={() => setShowQuickCreate(false)} className="flex-1">Cancel</Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
};

export default Dashboard;
