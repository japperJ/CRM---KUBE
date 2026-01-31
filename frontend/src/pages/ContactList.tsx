import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { contactsApi, type Contact } from '../api/contacts';
import ContactForm from '../components/ContactForm';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Plus } from 'lucide-react';

export default function ContactList() {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editingContact, setEditingContact] = useState<Contact | undefined>();
  const [searchTerm, setSearchTerm] = useState('');

  const fetchContacts = async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await contactsApi.list({ q: searchTerm || undefined });
      setContacts(response.data.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchContacts();
  }, [searchTerm]);

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this contact?')) return;

    try {
      await contactsApi.delete(id);
      fetchContacts();
    } catch (err) {
      alert('Failed to delete contact');
    }
  };

  const handleFormSuccess = () => {
    setShowForm(false);
    setEditingContact(undefined);
    fetchContacts();
  };

  if (loading && contacts.length === 0) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-xl text-gray-600 dark:text-gray-400">Loading contacts...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded dark:bg-red-900 dark:border-red-700 dark:text-red-200">
        Error: {error}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Contacts</h1>
        <Button onClick={() => setShowForm(true)}>
          <Plus className="w-4 h-4" /> Add Contact
        </Button>
      </div>

      <Dialog open={showForm || !!editingContact} onOpenChange={(open) => {
        if (!open) {
          setShowForm(false);
          setEditingContact(undefined);
        }
      }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingContact ? 'Edit Contact' : 'New Contact'}</DialogTitle>
          </DialogHeader>
          <ContactForm
            contact={editingContact}
            onSuccess={handleFormSuccess}
            onCancel={() => {
              setShowForm(false);
              setEditingContact(undefined);
            }}
          />
        </DialogContent>
      </Dialog>

      <div className="mb-4">
        <Input
          type="text"
          placeholder="Search contacts..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 shadow-sm">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Company</TableHead>
              <TableHead>Contact Info</TableHead>
              <TableHead>Created</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {contacts.map((contact) => (
              <TableRow key={contact.id}>
                <TableCell className="font-medium">
                  <Link
                    to={`/contacts/${contact.id}`}
                    className="text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300"
                  >
                    {contact.firstName} {contact.lastName}
                  </Link>
                </TableCell>
                <TableCell>
                  {contact.company ? (
                    <span className="text-gray-700 dark:text-gray-300">{contact.company.name}</span>
                  ) : (
                    <span className="text-gray-400 dark:text-gray-500">No company</span>
                  )}
                </TableCell>
                <TableCell>
                  <div className="space-y-1">
                    {contact.emails?.map((e: any) => (
                      <div key={e.id} className="text-sm text-gray-600 dark:text-gray-400">📧 {e.email}</div>
                    ))}
                    {contact.phones?.map((p: any) => (
                      <div key={p.id} className="text-sm text-gray-600 dark:text-gray-400">
                        📞 {p.number} {p.type && <span className="text-xs text-gray-400 dark:text-gray-500">({p.type})</span>}
                      </div>
                    ))}
                    {contact.linkedin && (
                      <div className="text-sm text-gray-600 dark:text-gray-400">
                        🔗 <a href={contact.linkedin} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline dark:text-blue-400">
                          LinkedIn
                        </a>
                      </div>
                    )}
                    {!contact.emails?.length && !contact.phones?.length && !contact.linkedin && (
                      <span className="text-sm text-gray-400 dark:text-gray-500">No contact info</span>
                    )}
                  </div>
                </TableCell>
                <TableCell className="text-gray-500 dark:text-gray-400 text-sm">
                  {new Date(contact.createdAt).toLocaleDateString()}
                </TableCell>
                <TableCell className="text-right space-x-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setEditingContact(contact)}
                  >
                    Edit
                  </Button>
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => handleDelete(contact.id)}
                  >
                    Delete
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>

        {contacts.length === 0 && (
          <div className="text-center py-12 text-gray-500 dark:text-gray-400">
            No contacts found. Create your first contact to get started!
          </div>
        )}
      </div>
    </div>
  );
}
