import React, { useState, useEffect } from 'react';
import { usersApi, type User } from '../api/users';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface UserFormProps {
  user?: User;
  onSuccess: () => void;
  onCancel: () => void;
}

const UserForm: React.FC<UserFormProps> = ({ user, onSuccess, onCancel }) => {
  const [formData, setFormData] = useState({
    email: user?.email || '',
    password: '',
    passwordConfirm: '',
    role: user?.role || 'user',
    name: user?.name || '',
    phone: user?.phone || '',
    organizationId: user?.organizationId || localStorage.getItem('organizationId') || '00000000-0000-0000-0000-000000000001',
  });
  const [currentUserRole, setCurrentUserRole] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      if (user) {
        const payload: any = {
          name: formData.name || undefined,
          phone: formData.phone || undefined,
        };
        if (formData.password) {
          if (formData.password !== formData.passwordConfirm) {
            setError('Passwords do not match');
            setLoading(false);
            return;
          }
          payload.password = formData.password;
        }
        // only include role when creating/updating by admin
        if (currentUserRole === 'admin') {
          payload.role = formData.role;
        }
        await usersApi.update(user.id, payload);
      } else {
        if (!formData.password) {
          setError('Password is required for new users');
          setLoading(false);
          return;
        }
        if (formData.password !== formData.passwordConfirm) {
          setError('Passwords do not match');
          setLoading(false);
          return;
        }
        const payload = {
          email: formData.email,
          password: formData.password,
          role: formData.role,
          name: formData.name || undefined,
          phone: formData.phone || undefined,
          organizationId: formData.organizationId,
        };
        await usersApi.create(payload);
      }
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save user');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const fetchCurrentUserRole = async () => {
      try {
        const token = localStorage.getItem('token');
        if (!token) return;
        const parts = token.split('.');
        if (parts.length < 2) return;
        const payload = JSON.parse(atob(parts[1]));
        const userId = payload.userId as string | undefined;
        if (!userId) return;
        const res = await usersApi.get(userId);
        setCurrentUserRole(res.data.data.role);
      } catch (err) {
        // ignore
      }
    };
    fetchCurrentUserRole();
  }, []);

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded">
          {error}
        </div>
      )}

      <div>
        <Label htmlFor="email">Email</Label>
        <Input
          id="email"
          type="email"
          autoComplete="email"
          required
          disabled={!!user}
          value={formData.email}
          onChange={(e) => setFormData({ ...formData, email: e.target.value })}
        />
        {user && (
          <p className="text-xs text-gray-500 mt-1">Email cannot be changed after creation</p>
        )}
      </div>

      {!user && (
        <div>
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            type="password"
            autoComplete="new-password"
            required={!user}
            value={formData.password}
            onChange={(e) => setFormData({ ...formData, password: e.target.value })}
          />
          <div className="mt-2">
            <Label htmlFor="passwordConfirm">Retype Password</Label>
            <Input
              id="passwordConfirm"
              type="password"
              autoComplete="new-password"
              required={!user}
              value={formData.passwordConfirm}
              onChange={(e) => setFormData({ ...formData, passwordConfirm: e.target.value })}
            />
          </div>
        </div>
      )}

      {user && (
        <div>
          <Label htmlFor="password">New Password</Label>
          <Input
            id="password"
            type="password"
            autoComplete="new-password"
            placeholder="Leave blank to keep current password"
            value={formData.password}
            onChange={(e) => setFormData({ ...formData, password: e.target.value })}
          />
          <div className="mt-2">
            <Label htmlFor="passwordConfirm">Retype New Password</Label>
            <Input
              id="passwordConfirm"
              type="password"
              autoComplete="new-password"
              placeholder="Retype new password"
              value={formData.passwordConfirm}
              onChange={(e) => setFormData({ ...formData, passwordConfirm: e.target.value })}
            />
          </div>
        </div>
      )}

      {currentUserRole === 'admin' && (
        <div>
          <Label htmlFor="role">Role</Label>
          <select
            id="role"
            value={formData.role}
            onChange={(e) => setFormData({ ...formData, role: e.target.value })}
            className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-300 focus:ring focus:ring-blue-200 focus:ring-opacity-50"
          >
            <option value="user">User</option>
            <option value="admin">Admin</option>
          </select>
        </div>
      )}

      <div>
        <Label htmlFor="name">Name</Label>
        <Input
          id="name"
          type="text"
          value={formData.name}
          onChange={(e) => setFormData({ ...formData, name: e.target.value })}
        />
      </div>

      <div>
        <Label htmlFor="phone">Phone</Label>
        <Input
          id="phone"
          type="tel"
          autoComplete="tel"
          placeholder="+1234567890"
          value={formData.phone}
          onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
        />
      </div>

      <div className="flex gap-3 pt-4 border-t">
        <Button
          type="submit"
          disabled={loading}
          className="flex-1"
        >
          {loading ? 'Saving...' : user ? 'Update User' : 'Create User'}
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

export default UserForm;
