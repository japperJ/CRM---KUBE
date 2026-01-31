import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().email('Invalid email format'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  organizationId: z.string().uuid('Invalid organization ID'),
});

export const registerSchema = z.object({
  email: z.string().email('Invalid email format'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  name: z.string().min(1, 'Name is required').optional(),
  phone: z.string().optional(),
  organizationId: z.string().uuid('Invalid organization ID'),
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(1, 'Refresh token is required'),
});

export const createContactSchema = z.object({
  firstName: z.string().min(1, 'First name is required'),
  lastName: z.string().min(1, 'Last name is required'),
  companyId: z.string().uuid('Invalid company ID').optional(),
  linkedin: z.string().url('Invalid LinkedIn URL').optional(),
  emails: z.array(z.object({
    email: z.string().email('Invalid email format'),
    type: z.string().optional(),
  })).optional(),
  phones: z.array(z.object({
    number: z.string().min(1, 'Phone number is required'),
    type: z.string().optional(),
  })).optional(),
});

export const createCompanySchema = z.object({
  name: z.string().min(1, 'Company name is required'),
  website: z.string().url('Invalid website URL').optional(),
  address: z.string().optional(),
  emails: z.array(z.object({
    email: z.string().email('Invalid email format'),
    type: z.string().optional(),
  })).optional(),
  phones: z.array(z.object({
    number: z.string().min(1, 'Phone number is required'),
    type: z.string().optional(),
  })).optional(),
});

export const createUserSchema = z.object({
  email: z.string().email('Invalid email format'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  name: z.string().min(1, 'Name is required').optional(),
  phone: z.string().optional(),
  role: z.enum(['admin', 'user']).default('user'),
});

export const updateUserSchema = z.object({
  name: z.string().min(1, 'Name is required').optional(),
  phone: z.string().optional(),
  password: z.string().min(8, 'Password must be at least 8 characters').optional(),
  role: z.enum(['admin', 'user']).optional(),
});

export const createActivitySchema = z.object({
  type: z.enum(['call', 'email', 'meeting', 'task', 'note']),
  subject: z.string().min(1, 'Subject is required').optional(),
  description: z.string().optional(),
  contactId: z.string().uuid('Invalid contact ID').optional(),
  leadId: z.string().uuid('Invalid lead ID').optional(),
  opportunityId: z.string().uuid('Invalid opportunity ID').optional(),
  dueDate: z.string().datetime().optional(),
});

export const createDealSchema = z.object({
  name: z.string().min(1, 'Deal name is required'),
  description: z.string().optional(),
  stage: z.enum(['prospecting', 'qualification', 'proposal', 'negotiation', 'closed_won', 'closed_lost']),
  value: z.number().positive('Value must be positive').optional(),
  probability: z.number().min(0).max(100).optional(),
  closeDate: z.string().datetime().optional(),
  accountId: z.string().uuid('Invalid account ID'),
  contactId: z.string().uuid('Invalid contact ID').optional(),
});

export const uuidParamSchema = z.object({
  id: z.string().uuid('Invalid ID format'),
});

export const paginationSchema = z.object({
  page: z.coerce.number().min(1).default(1),
  limit: z.coerce.number().min(1).max(100).default(50),
  q: z.string().optional(),
});
