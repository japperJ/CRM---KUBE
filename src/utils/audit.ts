import { logger } from './logger';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export interface AuditLogEntry {
  action: string;
  userId?: string;
  organizationId: string;
  resourceType: string;
  resourceId?: string;
  details: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
  correlationId?: string;
}

export async function logAuditEvent(entry: AuditLogEntry): Promise<void> {
  const timestamp = new Date().toISOString();
  
  logger.info({
    type: 'audit',
    timestamp,
    ...entry
  }, `AUDIT: ${entry.action} on ${entry.resourceType}`);

  try {
    await prisma.$executeRaw`
      INSERT INTO "AuditLog" (
        id, "action", "userId", "organizationId", "resourceType", "resourceId", 
        details, "ipAddress", "userAgent", "correlationId", "createdAt"
      ) VALUES (
        gen_random_uuid(), ${entry.action}, ${entry.userId || null}, 
        ${entry.organizationId}, ${entry.resourceType}, ${entry.resourceId || null},
        ${JSON.stringify(entry.details)}::jsonb, ${entry.ipAddress || null}, 
        ${entry.userAgent || null}, ${entry.correlationId || null}, NOW()
      )
    `;
  } catch (error) {
    logger.error({ error, entry }, 'Failed to persist audit log');
  }
}

export function createAuditLogger(organizationId: string, req?: { ip?: string; headers?: Record<string, string | string[]> }) {
  return {
    log: (action: string, resourceType: string, resourceId: string | undefined, details: Record<string, unknown>, userId?: string) => {
      return logAuditEvent({
        action,
        userId,
        organizationId,
        resourceType,
        resourceId,
        details,
        ipAddress: req?.ip,
        userAgent: typeof req?.headers?.['user-agent'] === 'string' ? req.headers['user-agent'] : undefined,
      });
    },
    
    userCreated: (userId: string, details: Record<string, unknown>) => 
      logAuditEvent({ action: 'USER_CREATED', userId, organizationId, resourceType: 'User', resourceId: userId, details }),
    
    userUpdated: (userId: string, details: Record<string, unknown>) => 
      logAuditEvent({ action: 'USER_UPDATED', userId, organizationId, resourceType: 'User', resourceId: userId, details }),
    
    userDeleted: (userId: string, details: Record<string, unknown>) => 
      logAuditEvent({ action: 'USER_DELETED', userId, organizationId, resourceType: 'User', resourceId: userId, details }),
    
    contactCreated: (contactId: string, userId: string, details: Record<string, unknown>) => 
      logAuditEvent({ action: 'CONTACT_CREATED', userId, organizationId, resourceType: 'Contact', resourceId: contactId, details }),
    
    contactUpdated: (contactId: string, userId: string, details: Record<string, unknown>) => 
      logAuditEvent({ action: 'CONTACT_UPDATED', userId, organizationId, resourceType: 'Contact', resourceId: contactId, details }),
    
    contactDeleted: (contactId: string, userId: string, details: Record<string, unknown>) => 
      logAuditEvent({ action: 'CONTACT_DELETED', userId, organizationId, resourceType: 'Contact', resourceId: contactId, details }),
    
    apiKeyCreated: (apiKeyId: string, userId: string, details: Record<string, unknown>) => 
      logAuditEvent({ action: 'API_KEY_CREATED', userId, organizationId, resourceType: 'APIKey', resourceId: apiKeyId, details }),
    
    apiKeyRevoked: (apiKeyId: string, userId: string, details: Record<string, unknown>) => 
      logAuditEvent({ action: 'API_KEY_REVOKED', userId, organizationId, resourceType: 'APIKey', resourceId: apiKeyId, details }),
    
    login: (userId: string, details: Record<string, unknown>) => 
      logAuditEvent({ action: 'LOGIN', userId, organizationId, resourceType: 'Session', details }),
    
    logout: (userId: string, details: Record<string, unknown>) => 
      logAuditEvent({ action: 'LOGOUT', userId, organizationId, resourceType: 'Session', details }),
    
    permissionDenied: (userId: string | undefined, resourceType: string, action: string, details: Record<string, unknown>) => 
      logAuditEvent({ action: 'PERMISSION_DENIED', userId, organizationId, resourceType, details: { attemptedAction: action, ...details } }),
    
    dataExport: (userId: string, details: Record<string, unknown>) => 
      logAuditEvent({ action: 'DATA_EXPORT', userId, organizationId, resourceType: 'DataExport', details }),
    
    settingsChanged: (userId: string, settingsType: string, details: Record<string, unknown>) => 
      logAuditEvent({ action: 'SETTINGS_CHANGED', userId, organizationId, resourceType: 'Settings', resourceId: settingsType, details }),
  };
}
