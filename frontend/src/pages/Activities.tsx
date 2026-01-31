import { useState, useEffect } from 'react';
import { activitiesApi, type Activity } from '../api/activities';
import ActivityForm from '../components/ActivityForm';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Plus, CheckCircle, RotateCcw } from 'lucide-react';

const activityTypeColors: Record<string, string> = {
  call: 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200',
  email: 'bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200',
  meeting: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200',
  task: 'bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-200',
  note: 'bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200',
};

export default function Activities() {
  const [activities, setActivities] = useState<Activity[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editingActivity, setEditingActivity] = useState<Activity | undefined>();
  const [typeFilter, setTypeFilter] = useState('');
  const [completedFilter, setCompletedFilter] = useState('');

  const fetchActivities = async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await activitiesApi.list({ 
        type: typeFilter || undefined,
        completed: (completedFilter as 'true' | 'false' | undefined) || undefined
      });
      setActivities(response.data.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchActivities();
  }, [typeFilter, completedFilter]);

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this activity?')) return;

    try {
      await activitiesApi.delete(id);
      fetchActivities();
    } catch (err) {
      alert('Failed to delete activity');
    }
  };

  const handleMarkComplete = async (activity: Activity) => {
    try {
      await activitiesApi.update(activity.id, {
        completedAt: new Date().toISOString()
      });
      fetchActivities();
    } catch (err) {
      alert('Failed to mark activity as complete');
    }
  };

  const handleSetPending = async (activity: Activity) => {
    if (!confirm('Set this activity back to pending?')) return;

    try {
      await activitiesApi.update(activity.id, {
        completedAt: null
      });
      fetchActivities();
    } catch (err: any) {
      const msg = err?.response?.data?.error || (err instanceof Error ? err.message : 'Failed to set activity to pending');
      alert(msg);
    }
  };

  const handleFormSuccess = () => {
    setShowForm(false);
    setEditingActivity(undefined);
    fetchActivities();
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Activities</h1>
        <Button onClick={() => setShowForm(true)}>
          <Plus className="w-4 h-4" /> Add Activity
        </Button>
      </div>

      <Dialog open={showForm || !!editingActivity} onOpenChange={(open) => {
        if (!open) {
          setShowForm(false);
          setEditingActivity(undefined);
        }
      }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingActivity ? 'Edit Activity' : 'New Activity'}</DialogTitle>
          </DialogHeader>
          <ActivityForm
            activity={editingActivity}
            onSuccess={handleFormSuccess}
            onCancel={() => {
              setShowForm(false);
              setEditingActivity(undefined);
            }}
          />
        </DialogContent>
      </Dialog>

      {error && (
        <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded dark:bg-red-900 dark:border-red-700 dark:text-red-200">
          Error: {error}
        </div>
      )}

      {loading && activities.length === 0 ? (
        <div className="flex items-center justify-center h-64">
          <div className="text-xl text-gray-600 dark:text-gray-400">Loading activities...</div>
        </div>
      ) : (
        <>
          <div className="flex gap-4 mb-4">
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="px-3 py-2 border border-gray-300 rounded-md dark:bg-gray-800 dark:border-gray-700 dark:text-white"
        >
          <option value="">All Types</option>
          <option value="call">Call</option>
          <option value="email">Email</option>
          <option value="meeting">Meeting</option>
          <option value="task">Task</option>
          <option value="note">Note</option>
        </select>

        <select
          value={completedFilter}
          onChange={(e) => setCompletedFilter(e.target.value)}
          className="px-3 py-2 border border-gray-300 rounded-md dark:bg-gray-800 dark:border-gray-700 dark:text-white"
        >
          <option value="">All Activities</option>
          <option value="false">Pending</option>
          <option value="true">Completed</option>
        </select>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 shadow-sm">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Type</TableHead>
              <TableHead>Subject</TableHead>
              <TableHead>Contact</TableHead>
              <TableHead>Owner</TableHead>
              <TableHead>Due Date</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {activities.map((activity) => (
              <TableRow key={activity.id}>
                <TableCell>
                  <Badge className={activityTypeColors[activity.type] || activityTypeColors.note}>
                    {activity.type}
                  </Badge>
                </TableCell>
                <TableCell className="font-medium">
                  <div className="text-gray-900 dark:text-white">
                    {activity.subject || <span className="text-gray-400 dark:text-gray-500 italic">No subject</span>}
                  </div>
                  {activity.description && (
                    <div className="text-sm text-gray-500 dark:text-gray-400 mt-1 truncate max-w-md">
                      {activity.description}
                    </div>
                  )}
                </TableCell>
                <TableCell>
                  {activity.contact ? (
                    <span className="text-gray-700 dark:text-gray-300">
                      {activity.contact.firstName} {activity.contact.lastName}
                    </span>
                  ) : (
                    <span className="text-gray-400 dark:text-gray-500">No contact</span>
                  )}
                </TableCell>
                <TableCell>
                  {activity.user ? (
                    <span className="text-gray-700 dark:text-gray-300">{activity.user.name || activity.user.email}</span>
                  ) : (
                    <span className="text-gray-400 dark:text-gray-500">(system)</span>
                  )}
                </TableCell>
                <TableCell className="text-gray-500 dark:text-gray-400 text-sm">
                  {activity.dueDate ? new Date(activity.dueDate).toLocaleDateString() : '-'}
                </TableCell>
                <TableCell>
                  {activity.completedAt ? (
                    <Badge className="bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200">
                      ✓ Completed
                    </Badge>
                  ) : (
                    <Badge className="bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200">
                      Pending
                    </Badge>
                  )}
                </TableCell>
                <TableCell className="text-right">
                  <div className="inline-flex items-center gap-2 justify-end">
                    {!activity.completedAt ? (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleMarkComplete(activity)}
                        title="Mark as complete"
                      >
                        <CheckCircle className="w-4 h-4" />
                      </Button>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleSetPending(activity)}
                        title="Set to pending"
                      >
                        <RotateCcw className="w-4 h-4" />
                      </Button>
                    )}
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setEditingActivity(activity)}
                    >
                      Edit
                    </Button>
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => handleDelete(activity.id)}
                    >
                      Delete
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>

        {activities.length === 0 && (
          <div className="text-center py-12 text-gray-500 dark:text-gray-400">
            No activities found. Create your first activity to get started!
          </div>
        )}
      </div>
        </>
      )}
    </div>
  );
}
