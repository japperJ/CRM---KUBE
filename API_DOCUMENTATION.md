# CRM API Documentation

**Version:** 1.0.0  
**Base URL:** `http://localhost:3001` (dev) / `http://localhost:8080/api` (prod)  
**Documentation UI:** `http://localhost:3001/documentation`

---

## Authentication

All API endpoints require authentication via Bearer token in the Authorization header:

```
Authorization: Bearer <token>
```

**Token Types:**
- **JWT Token** - For user authentication (from login)
- **API Key** - For integrations (from Settings > API Keys)

---

## Endpoints

### Contacts

#### List Contacts
```
GET /v1/contacts?q={search}&page={page}&limit={limit}
```

**Query Parameters:**
- `q` (string, optional) - Search by firstName, lastName, or phone
- `page` (integer, default: 1) - Page number
- `limit` (integer, default: 50, max: 100) - Items per page

**Response:**
```json
{
  "data": [
    {
      "id": "uuid",
      "firstName": "John",
      "lastName": "Doe",
      "emails": [{ "id": "uuid", "email": "john@example.com" }],
      "phones": [{ "id": "uuid", "number": "+1234567890" }],
      "company": { "id": "uuid", "name": "Acme Inc" }
    }
  ],
  "meta": {
    "total": 100,
    "page": 1,
    "limit": 50,
    "totalPages": 2
  }
}
```

#### Get Contact
```
GET /v1/contacts/:id
```

**Response:**
```json
{
  "data": {
    "id": "uuid",
    "firstName": "John",
    "lastName": "Doe",
    "emails": [...],
    "phones": [...],
    "company": {...}
  }
}
```

#### Create Contact
```
POST /v1/contacts
```

**Request Body:**
```json
{
  "firstName": "John",
  "lastName": "Doe",
  "emails": ["john@example.com"],
  "phones": [{ "number": "+1234567890", "type": "mobile" }],
  "companyId": "uuid",
  "linkedin": "https://linkedin.com/in/johndoe"
}
```

**Response:** `201 Created`

#### Update Contact
```
PUT /v1/contacts/:id
```

**Request Body:** (partial update supported)
```json
{
  "firstName": "Jane",
  "lastName": "Smith"
}
```

#### Delete Contact
```
DELETE /v1/contacts/:id
```

**Response:** Soft deletes the contact (sets `deletedAt`)

---

### Companies

#### List Companies
```
GET /v1/companies?q={search}&page={page}&limit={limit}
```

#### Get Company
```
GET /v1/companies/:id
```

#### Create Company
```
POST /v1/companies
```

**Request Body:**
```json
{
  "name": "Acme Inc",
  "website": "https://acme.com",
  "address": "123 Main St"
}
```

---

### Opportunities (Deals)

#### List Opportunities
```
GET /v1/opportunities?page={page}&limit={limit}&stage={stage}
```

**Query Parameters:**
- `stage` (string, optional) - Filter by stage (e.g., 'prospecting', 'negotiation', 'closed-won')

#### Create Opportunity
```
POST /v1/opportunities
```

**Request Body:**
```json
{
  "name": "Enterprise Deal",
  "accountId": "company-uuid",
  "value": 50000,
  "stage": "prospecting",
  "probability": 20,
  "closeDate": "2024-06-30"
}
```

---

### Activities

#### List Activities
```
GET /v1/activities?type={type}&contactId={id}&completed={boolean}
```

**Query Parameters:**
- `type` (string) - 'call', 'meeting', 'task', 'email'
- `contactId` (string) - Filter by contact
- `completed` (boolean) - Filter by completion status

#### Create Activity
```
POST /v1/activities
```

**Request Body:**
```json
{
  "type": "call",
  "subject": "Follow-up call",
  "description": "Discuss proposal",
  "contactId": "uuid",
  "dueDate": "2024-01-30T10:00:00Z"
}
```

---

### Users

#### List Users
```
GET /v1/users?page={page}&limit={limit}
```

#### Create User (Admin only)
```
POST /auth/register
```

**Request Body:**
```json
{
  "email": "user@example.com",
  "password": "SecurePass123!",
  "name": "John Doe",
  "organizationId": "uuid",
  "role": "user"
}
```

---

### Reports

#### Dashboard Metrics
```
GET /v1/reports/dashboard-metrics?startDate={date}&endDate={date}
```

**Response:**
```json
{
  "data": {
    "total": 150,
    "openCount": 80,
    "closedWonCount": 45,
    "closedLostCount": 25,
    "pipelineValue": "500000.00",
    "closedWonValue": "250000.00"
  }
}
```

#### Opportunities Timeseries
```
GET /v1/reports/opportunities-timeseries?startDate={date}&endDate={date}
```

---

### Phone Lookup

#### Lookup by Phone
```
GET /v1/lookup/phone?number={phoneNumber}
```

**Response:**
```json
{
  "data": {
    "contact": { ... },
    "company": { ... }
  }
}
```

---

### System

#### Health Check
```
GET /healthz
```

**Response:**
```json
{ "status": "ok" }
```

#### Metrics (Prometheus format)
```
GET /metrics
```

#### API Info
```
GET /
```

**Response:**
```json
{
  "name": "CRM API",
  "version": "1.0.0",
  "status": "running"
}
```

---

## Authentication API (Backend Service)

Base URL: `http://localhost:4001`

### Login
```
POST /auth/login
```

**Request Body:**
```json
{
  "email": "admin@crm.local",
  "password": "Admin123!",
  "organizationId": "00000000-0000-0000-0000-000000000001"
}
```

**Response:**
```json
{
  "user": { ... },
  "accessToken": "jwt-token",
  "refreshToken": "refresh-token"
}
```

**Note:** Also sets HTTP-only cookies for secure authentication.

### Refresh Token
```
POST /auth/refresh
```

**Request Body:**
```json
{ "refreshToken": "refresh-token" }
```

### Logout
```
POST /auth/logout
```

**Response:** Clears authentication cookies.

---

## Webhooks

Subscribe to events via webhook subscriptions.

### Event Types
- `contact.created`
- `contact.updated`
- `contact.deleted`
- `company.created`
- `opportunity.created`
- `opportunity.stage_changed`
- `activity.completed`

### Webhook Payload
```json
{
  "eventType": "contact.created",
  "timestamp": "2024-01-30T10:00:00Z",
  "data": { ... }
}
```

### Headers
- `X-CRM-Event`: Event type
- `X-CRM-Signature`: HMAC-SHA256 signature for verification

---

## Error Responses

All errors follow this format:

```json
{
  "error": "Error message",
  "statusCode": 400
}
```

**Common Status Codes:**
- `200` - Success
- `201` - Created
- `400` - Bad Request
- `401` - Unauthorized
- `404` - Not Found
- `429` - Rate Limited
- `500` - Internal Server Error

---

## Rate Limiting

- **Default:** 100 requests per minute per token
- **Ban threshold:** 10 consecutive violations
- **Headers:**
  - `X-RateLimit-Limit`: Maximum requests
  - `X-RateLimit-Remaining`: Remaining requests
  - `X-RateLimit-Reset`: Reset timestamp

---

## Multi-tenancy

All data is scoped to organizations. The API automatically filters data based on the authenticated user's organization. Users cannot access data from other organizations.

---

## SDK & Client Libraries

**JavaScript/TypeScript:**
```typescript
// API client is auto-generated from OpenAPI spec
// Access at: http://localhost:3001/documentation/json
```

---

## Testing

**Test Credentials:**
- Email: `admin@crm.local`
- Password: `Admin123!`
- Organization: `00000000-0000-0000-0000-000000000001`

**API Testing:**
```bash
# Using curl
curl -X GET http://localhost:3001/v1/contacts \
  -H "Authorization: Bearer <token>"

# Using HTTPie
http GET localhost:3001/v1/contacts \
  Authorization:"Bearer <token>"
```

---

## Support

- **Documentation UI:** http://localhost:3001/documentation
- **OpenAPI Spec:** http://localhost:3001/documentation/json
- **Metrics:** http://localhost:3001/metrics
- **Health:** http://localhost:3001/healthz
