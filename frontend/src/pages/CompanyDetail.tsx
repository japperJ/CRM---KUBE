import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { companiesApi, type Company } from '../api/companies';
import { dealsApi } from '../api/deals';
import { contactsApi, type Contact } from '../api/contacts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const CompanyDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [company, setCompany] = useState<Company | null>(null);
  const [deals, setDeals] = useState<any[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingDeals, setLoadingDeals] = useState(true);
  const [loadingContacts, setLoadingContacts] = useState(true);

  useEffect(() => {
    if (!id) return;

    const fetchCompany = async () => {
      try {
        setLoading(true);
        const res = await companiesApi.get(id);
        setCompany(res.data.data);
      } catch (err) {
        console.error('Failed to load company', err);
      } finally {
        setLoading(false);
      }
    };

    const fetchDeals = async () => {
      try {
        setLoadingDeals(true);
        const res = await dealsApi.list({ accountId: id, limit: 200 } as any);
        setDeals(res.data.data);
      } catch (err) {
        console.error('Failed to load deals for company', err);
      } finally {
        setLoadingDeals(false);
      }
    };

    const fetchContacts = async () => {
      try {
        setLoadingContacts(true);
        const res = await contactsApi.list({ limit: 500 } as any);
        const filtered = res.data.data.filter((c) => c.companyId === id);
        setContacts(filtered);
      } catch (err) {
        console.error('Failed to load contacts for company', err);
      } finally {
        setLoadingContacts(false);
      }
    };

    fetchCompany();
    fetchDeals();
    fetchContacts();
  }, [id]);

  if (loading) return <div className="text-gray-600 dark:text-gray-400">Loading...</div>;
  if (!company) return <div className="text-gray-600 dark:text-gray-400">Company not found</div>;

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Company Details</h1>

      <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-8 space-y-4">
        <div>
          <label className="font-medium text-gray-700 dark:text-gray-300">Name:</label>
          <div className="text-gray-900 dark:text-white">{company.name}</div>
        </div>
        <div>
          <label className="font-medium text-gray-700 dark:text-gray-300">Website:</label>
          <div className="text-gray-900 dark:text-white">{company.website || '—'}</div>
        </div>
        <div>
          <label className="font-medium text-gray-700 dark:text-gray-300">Address:</label>
          <div className="text-gray-900 dark:text-white">{company.address || '—'}</div>
        </div>
        <div>
          <label className="font-medium text-gray-700 dark:text-gray-300">ID:</label>
          <div className="text-sm text-gray-600 dark:text-gray-400 font-mono">{company.id}</div>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Contacts</CardTitle>
        </CardHeader>
        <CardContent>
          {loadingContacts ? (
            <div className="text-sm text-gray-500 dark:text-gray-400">Loading contacts...</div>
          ) : contacts.length === 0 ? (
            <div className="text-sm text-gray-500 dark:text-gray-400">No contacts for this company.</div>
          ) : (
            <div className="space-y-2">
              {contacts.map((c) => (
                <div key={c.id} className="p-3 border rounded bg-gray-50 dark:bg-gray-900">
                  <Link to={`/contacts/${c.id}`} className="font-medium text-blue-600 dark:text-blue-400">{c.firstName} {c.lastName}</Link>
                  <div className="text-xs text-gray-500 dark:text-gray-400">{c.emails?.map(e => e.email).join(', ') || ''}</div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Deals</CardTitle>
        </CardHeader>
        <CardContent>
          {loadingDeals ? (
            <div className="text-sm text-gray-500 dark:text-gray-400">Loading deals...</div>
          ) : deals.length === 0 ? (
            <div className="text-sm text-gray-500 dark:text-gray-400">No deals for this company.</div>
          ) : (
            <div className="space-y-2">
              {deals.map((d) => (
                <div key={d.id} className="p-3 border rounded bg-gray-50 dark:bg-gray-900">
                  <div className="font-medium text-gray-900 dark:text-white">{d.name}</div>
                  <div className="text-xs text-gray-500 dark:text-gray-400">Stage: {d.stage} • Value: {d.value ? `$${d.value}` : '-'}</div>
                  {d.owner && <div className="text-xs text-gray-500 dark:text-gray-400">Owner: {d.owner.name || d.owner.email}</div>}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default CompanyDetail;
