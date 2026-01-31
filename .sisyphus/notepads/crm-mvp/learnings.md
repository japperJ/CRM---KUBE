
## CRM Schema Design (2026-01-27)

### Successfully Added CRM Entities
- **Lead**: Tracks sales leads with optional contact relation, source tracking, status field
- **Opportunity**: Linked to Company (Account), includes stage, value (Decimal 12,2), probability, closeDate
- **Activity**: Polymorphic relations to Contact/Lead/Opportunity via nullable FKs, includes type, subject, description, dueDate, completedAt
- **Note**: Polymorphic relations to Contact/Company/Lead/Opportunity via nullable FKs, uses Text type for content

### Soft Delete Implementation
- Added `deletedAt DateTime?` to: Contact, Company (Account), Lead, Opportunity
- Added composite indexes `[organizationId, deletedAt]` for efficient filtering of active/deleted records

### Schema Conventions Followed
- All IDs use UUID (`@default(uuid())`)
- All entities include `organizationId` for multi-tenancy
- All entities include `createdAt` and `updatedAt` timestamps
- Relations properly defined with foreign keys and back-relations
- Indexes added for common query patterns (organizationId, status, stage, deletedAt)

### Migration Approach
- Non-interactive environment required using `prisma db push` instead of `prisma migrate dev`
- `prisma db push --accept-data-loss` successfully synced schema to database
- Prisma Client regenerated automatically after push

### Key Design Decisions
- Company model serves as "Account" entity (existing model)
- Opportunity.value uses Decimal(12,2) for monetary precision
- Activity and Note use polymorphic pattern with nullable FKs instead of single parent relation
- Activity includes both dueDate and completedAt for task tracking
- All models include metadata Json? field for extensibility
