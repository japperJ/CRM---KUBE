import { useState, useEffect } from 'react';
import { usersApi, type User } from '../api/users';
import UserForm from '../components/UserForm';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Plus } from 'lucide-react';

export default function UserList() {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editingUser, setEditingUser] = useState<User | undefined>();
  const [currentUserRole, setCurrentUserRole] = useState<string | null>(null);
  const [deletingUser, setDeletingUser] = useState<User | null>(null);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  const fetchUsers = async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await usersApi.list({ q: searchTerm || undefined });
      setUsers(response.data.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, [searchTerm]);

  // fetch current user's role to control create permissions
  useEffect(() => {
    const fetchCurrentUserRole = async () => {
      try {
        const res = await usersApi.getCurrentUser();
        setCurrentUserRole(res.data.data.role);
      } catch (err) {
        // ignore - role will remain null if unauthenticated
      }
    };
    fetchCurrentUserRole();
  }, []);

  const promptDelete = (user: User) => {
    setDeletingUser(user);
    setShowDeleteDialog(true);
  };

  const confirmDelete = async () => {
    if (!deletingUser) return;
    try {
      await usersApi.delete(deletingUser.id);
      setShowDeleteDialog(false);
      setDeletingUser(null);
      fetchUsers();
    } catch (err) {
      alert('Failed to delete user');
    }
  };

  const handleFormSuccess = () => {
    setShowForm(false);
    setEditingUser(undefined);
    fetchUsers();
  };

  if (loading && users.length === 0) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-xl text-gray-600 dark:text-gray-400">Loading users...</div>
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
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Users</h1>
        {currentUserRole === 'admin' && (
          <Button onClick={() => setShowForm(true)}>
            <Plus className="w-4 h-4" /> Add User
          </Button>
        )}
      </div>

      <Dialog open={showForm || !!editingUser} onOpenChange={(open) => {
        if (!open) {
          setShowForm(false);
          setEditingUser(undefined);
        }
      }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingUser ? 'Edit User' : 'New User'}</DialogTitle>
          </DialogHeader>
          <UserForm
            user={editingUser}
            onSuccess={handleFormSuccess}
            onCancel={() => {
              setShowForm(false);
              setEditingUser(undefined);
            }}
          />
        </DialogContent>
      </Dialog>

      <div className="mb-4">
        <Input
          type="text"
          placeholder="Search users..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 shadow-sm">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Phone</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Created</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.map((user) => (
              <TableRow key={user.id}>
                <TableCell className="font-medium dark:text-gray-200">
                  <Link to={`/users/${user.id}`} className="hover:underline">
                    {user.name || <span className="text-gray-400 dark:text-gray-500">No name</span>}
                  </Link>
                </TableCell>
                <TableCell>{user.email}</TableCell>
                <TableCell>
                  {user.phone || <span className="text-gray-400 dark:text-gray-500">—</span>}
                </TableCell>
                <TableCell>
                  <span className="px-2 py-1 text-xs rounded-full bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200">
                    {user.role}
                  </span>
                </TableCell>
                <TableCell className="text-gray-500 dark:text-gray-400 text-sm">
                  {new Date(user.createdAt).toLocaleDateString()}
                </TableCell>
                <TableCell className="text-right space-x-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setEditingUser(user)}
                  >
                    Edit
                  </Button>
                  {currentUserRole === 'admin' && (
                    <>
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => promptDelete(user)}
                      >
                        Delete
                      </Button>

                      <Dialog open={showDeleteDialog} onOpenChange={(open) => {
                        if (!open) {
                          setShowDeleteDialog(false);
                          setDeletingUser(null);
                        }
                      }}>
                        <DialogContent>
                          <DialogHeader>
                            <DialogTitle>Delete user</DialogTitle>
                          </DialogHeader>

                          <div className="py-4">
                            Are you sure you want to delete <strong>{deletingUser?.email}</strong>? This action cannot be undone.
                          </div>

                          <DialogFooter>
                            <Button variant="outline" onClick={() => { setShowDeleteDialog(false); setDeletingUser(null); }}>
                              Cancel
                            </Button>
                            <Button variant="destructive" onClick={confirmDelete}>
                              Delete
                            </Button>
                          </DialogFooter>
                        </DialogContent>
                      </Dialog>
                    </>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>

        {users.length === 0 && (
          <div className="text-center py-12 text-gray-500 dark:text-gray-400">
            No users found. Create your first user to get started!
          </div>
        )}
      </div>
    </div>
  );
}
