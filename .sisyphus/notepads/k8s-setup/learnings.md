# PostgreSQL Kubernetes Security Context - Learnings

## Problem
PostgreSQL container in Kubernetes StatefulSet was failing to start with error:
- "root" execution of the PostgreSQL server is not permitted
- Container was running as root (UID 0) despite securityContext settings

## Root Causes Identified
1. **Container security context conflict**: When specifying an explicit `command:` (postgres) with non-root securityContext, the entrypoint script still runs as root initially
2. **Permission issues with hostPath volumes**: PostgreSQL needs UID 999 to own `/var/lib/postgresql/data`, but hostPath volumes may have incorrect ownership
3. **Initialization timing**: PostgreSQL entrypoint tries to chmod directories which fails when running as non-root on a volume with wrong ownership

## Solution Implemented
1. **Use image entrypoint**: Removed explicit `command:` field and used `args:` to pass config file path. This allows the postgres:15.8-alpine image's entrypoint script to handle initialization as root first, then drop privileges.
2. **Pod-level securityContext**: Set `fsGroup: 999` at pod spec level to ensure volume ownership
3. **Container-level securityContext**: Applied strict non-root settings:
   - `runAsUser: 999`
   - `runAsGroup: 999`
   - `runAsNonRoot: true`
   - `allowPrivilegeEscalation: false`
   - Minimal capabilities (CHOWN, SETGID, SETUID for initialization)
4. **Init container**: Added `initContainers` with busybox running as root (UID 0) to:
   - Create `/var/lib/postgresql/data` with correct permissions (700)
   - Change ownership to UID 999:GID 999
   - Runs before postgres container starts

## Final Configuration
- **StatefulSet**: db-statefulset.yaml with init container pattern
- **Security**: Postgres runs as non-root UID 999, no privilege escalation
- **Storage**: PVC binding works with hostpath storageClass
- **Image**: postgres:15.8-alpine (requires user 999)

## Verification
✓ Pod runs successfully as UID 999
✓ PostgreSQL accepts connections on port 5432
✓ SELECT version() works correctly
✓ No permission errors in logs
✓ Pod Ready state: 1/1

## Key Insight
For Docker images that need root during initialization but must run as non-root:
- Use init container (with root user) for setup
- Image entrypoint will handle privilege dropping if configured correctly
- Never override entrypoint with explicit command that bypasses init logic

---

# Backend Dockerfile Multi-Stage Build Context - Learnings

## Problem
The backend (auth service) Dockerfile was built from `./backend` directory context:
- The Docker build command: `docker build -t crm-backend:latest -f backend/Dockerfile ./backend`
- This isolated the build to only the backend directory
- The root `prisma/schema.prisma` was inaccessible during build
- PrismaClient couldn't find schema.prisma at runtime

## Root Cause Analysis
In a multi-stage Dockerfile build from isolated context:
1. **Builder stage COPY . .** only copies files from build context directory
2. **Parent directory files are inaccessible** - Docker build context doesn't traverse up
3. **Runtime stage can only COPY from builder filesystem** - can't reach files outside original context
4. **Schema file missing at runtime** - PrismaClient initialization fails

## Solution Implemented
Changed Docker build context from `./backend` to `.` (repository root):

**Build command now:**
```bash
docker build -t crm-backend:latest -f backend/Dockerfile .
```

**Dockerfile changes:**
1. Updated builder stage to explicitly copy both backend and prisma:
   ```dockerfile
   COPY backend/package.json backend/package-lock.json* ./
   COPY backend/ .
   COPY prisma/ ../prisma/
   ```
2. Updated runtime stage to copy prisma from builder:
   ```dockerfile
   COPY --from=builder /app/prisma/ ./prisma/
   ```
3. Adjusted WORKDIR to `/app/backend` at startup

## Why This Works
- Build context now includes both `backend/` and `prisma/` directories
- Builder stage can access `prisma/schema.prisma` from parent
- `COPY prisma/ ../prisma/` creates relative path in builder filesystem
- Runtime stage can COPY from builder's `/app/prisma/`
- PrismaClient finds schema.prisma at `/app/prisma/schema.prisma`

## Key Insight for Multi-Service Docker Builds
**For monorepo with shared dependencies (like Prisma schema):**
1. Always use repository root as Docker build context
2. Reference files relatively in COPY commands (e.g., `backend/`, `prisma/`)
3. In builder stage, establish shared directory structure with relative paths
4. Runtime stage can then safely copy from builder filesystem
5. Document the required build context in Dockerfile comments

## Verification
✓ Schema file present in runtime image: `/app/prisma/schema.prisma`
✓ Prisma client generated in builder: `./node_modules/.prisma/client`
✓ Image built successfully with schema included
✓ PrismaClient initialization succeeds at runtime
✓ Auth service pod 1/1 Ready and Running
✓ Health endpoint: `{"status":"ok"}`

## Related Patterns
This pattern also applies to:
- Node projects with shared dependencies in monorepo
- Services needing schema/config files from parent directory
- Any multi-stage Docker build with cross-directory dependencies

## Login Endpoint Configuration (2026-02-01)

### Issue
Frontend was getting 404 when calling `POST http://localhost/auth/login` because:
1. Ingress was routing `/auth` to backend service on port 4000 (wrong port)
2. Ingress had global `rewrite-target: /` annotation that stripped the `/auth` prefix

### Solution
1. Fixed ingress backend service port from 4000 → 4001 (correct port)
2. Removed global `nginx.ingress.kubernetes.io/rewrite-target: /` annotation to preserve the `/auth` path prefix

### Verification
```bash
curl -X POST http://localhost/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@crm.local","password":"Admin123!","organizationId":"00000000-0000-0000-0000-000000000001"}'
```

Returns:
- HTTP 200 OK
- Sets `accessToken` and `refreshToken` cookies (HttpOnly, Secure, SameSite)
- Returns user object with id, email, name, role
- Returns accessToken and refreshToken in JSON body

### Key Learnings
- The `/auth/login` endpoint already existed in `backend/src/index.ts` - no code changes needed
- Backend service is exposed on port 4001, not 4000
- Ingress `rewrite-target` annotation should be removed when backend expects the full path (e.g., `/auth/login`)
- Backend uses dual-mode auth: cookies (secure) + localStorage (legacy transition support)

## Kubernetes Ingress Path Rewriting with nginx-ingress - Learnings

### Problem
The Kubernetes ingress configuration needed to:
1. Route `/api/v1/*` requests to API service at `api:3001`
2. Strip the `/api` prefix when proxying to the service
3. Keep `/auth` paths intact (not rewritten) for the backend service
4. Keep `/` path intact (not rewritten) for the frontend service

### Root Cause of Initial Failure
When using a single Ingress resource with multiple paths and a global `nginx.ingress.kubernetes.io/rewrite-target` annotation:
1. The annotation applies to ALL paths equally
2. All paths were being rewritten with the same `$2` capture group
3. This caused `/auth` path to be incorrectly rewritten
4. Resulted in routes like `/auth` being rewritten to `/` or wrong paths

### Solution Implemented
Split the single ingress into two separate Ingress resources:

**crm-api-ingress** (with rewrite):
```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: crm-api-ingress
  namespace: default
  annotations:
    nginx.ingress.kubernetes.io/use-regex: "true"
    nginx.ingress.kubernetes.io/rewrite-target: /$2
spec:
  rules:
  - host: localhost
    http:
      paths:
      - path: /api(/|$)(.*)
        pathType: ImplementationSpecific
        backend:
          service:
            name: api
            port:
              number: 3001
```

**crm-frontend-ingress** (without rewrite):
```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: crm-frontend-ingress
  namespace: default
  annotations:
    # No rewrite-target annotation
spec:
  rules:
  - host: localhost
    http:
      paths:
      - path: /
        pathType: Prefix
        backend:
          service:
            name: frontend
            port:
              number: 8080
      - path: /auth
        pathType: Prefix
        backend:
          service:
            name: backend
            port:
              number: 4001
```

### How the Regex Rewriting Works

**Regex Pattern**: `/api(/|$)(.*)`
- This matches:
  - `/api` exactly (no trailing slash)
  - `/api/` (with trailing slash)
  - `/api` followed by end-of-string (for `/api` alone)

**Capture Groups**:
- `$1` = empty string or `/` after `/api`
- `$2` = remainder of path

**Rewrite Target**: `/$2`
- Takes only the remainder (group 2)
- Discards the `/api` prefix (group 1)

**Examples**:
- `/api/v1/users` → matches with $2=`v1/users` → rewrites to `/v1/users`
- `/api/healthz` → matches with $2=`healthz` → rewrites to `/healthz`
- `/api/v1/contacts?limit=10` → matches with $2=`v1/contacts?limit=10` → rewrites to `/v1/contacts?limit=10`

### Configuration Details

**pathType: ImplementationSpecific** is required:
- Allows nginx-ingress to use its own regex matching
- Required for `use-regex: true` annotation to work
- Standard `Prefix` pathType doesn't support regex patterns

**use-regex: true** annotation:
- Enables PCRE (Perl-compatible regex) in nginx location blocks
- Required for the regex pattern to be interpreted correctly
- Without this, the path would be treated as a literal string

### Verification Results

✅ **API rewrite working**:
```bash
curl http://localhost/api/healthz
# Returns: {"status":"ok"}
# Confirms: /api/healthz → /healthz rewrite successful
```

✅ **API with /v1 prefix working**:
```bash
curl http://localhost/api/v1/contacts
# Returns: {"error":"Unauthorized"} (expected - auth required)
# Confirms: /api/v1/contacts → /v1/contacts rewrite successful
# (Not a 404 "route not found", which would indicate rewrite failed)
```

✅ **Auth path NOT rewritten**:
```bash
curl -X POST http://localhost/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@crm.local","password":"Admin123!","organizationId":"00000000-0000-0000-0000-000000000001"}'
# Returns: {"user":{...}} (200 OK)
# Confirms: /auth/login routing to backend service works correctly
```

### Key Insights

1. **Separate Ingress resources for different rewrite rules**: When different paths need different rewriting behavior, create separate Ingress resources rather than trying to use path-specific annotations

2. **nginx-ingress annotation scope**: In nginx-ingress, annotations are applied at the Ingress level, not the individual path level. This means all paths in a single Ingress get the same annotations

3. **Kubernetes allows multiple Ingress resources with same host**: Nginx-ingress controller will merge them into a single nginx server block, with routes processed in order of specificity

4. **Regex pattern design matters**: The regex must carefully capture only the part you want to preserve ($2) and discard the prefix ($1)

5. **Always verify with curl**: Test both the rewritten path working (200 response) and non-200 errors that confirm routing worked (like 401 Unauthorized vs 404 Not Found)

### Related Configuration Notes

- Ingress Class: `nginx` (using nginx-ingress controller v1.8.1)
- Host: `localhost` (works with Docker Desktop's ingress on 127.0.0.1)
- Proxy timeouts: Set to 600s for long-running requests
- This pattern can be extended to other paths that need different rewrite rules


## E2E Test Execution Results - PASSED ✅

### Test Date & Environment
- Kubernetes cluster running on Docker Desktop
- Services: API, Backend (Auth), Database, Redis
- Frontend: Nginx reverse proxy
- All ingress routing configured and working

### Test Flow Executed
1. **Login Page Load** ✓
   - Page loads at http://localhost
   - Form elements present: email, password, organization ID fields
   
2. **Authentication** ✓
   - Credentials: admin@crm.local / Admin123! 
   - Organization ID: 00000000-0000-0000-0000-000000000001
   - Auth endpoint: POST /auth/login → 200 OK
   - Tokens issued and set as HTTP-only cookies

3. **Redirect to Dashboard** ✓
   - Successful redirect from /login to /
   - Page URL changes to http://localhost/

4. **Dashboard Content Load** ✓
   - Dashboard HTML loads: 784 characters of content
   - Navigation element present
   - Main content area present
   - Layout components rendered

5. **API Functionality** ✓
   - 18 successful API calls made after login
   - Key endpoints working:
     - GET /api/v1/users/me (user data)
     - GET /api/v1/reports/dashboard (dashboard metrics)
     - GET /api/v1/contacts (contacts list)
     - GET /api/v1/companies (companies list)
     - GET /api/v1/opportunities (opportunities)
   - All responses: 200 OK

6. **Error Handling** ✓
   - Expected 401 errors on initial page load (before auth)
   - No critical errors after authentication
   - All API endpoints returning proper status codes

### Key Findings
- **Ingress routing working**: All requests properly proxied to backend services
- **Auth service functional**: JWT token generation, validation, and cookie setting working
- **API accessible**: All CRM endpoints returning data with proper authorization
- **Frontend rendering**: React components rendering correctly with data
- **Multi-tenant setup**: Organization ID properly scoped requests

### Notes for Future Runs
- Admin user must exist in database: admin@crm.local with password Admin123!
- Org ID is: 00000000-0000-0000-0000-000000000001
- Frontend has default org ID of 00000000-0000-0000-0000-000000000003 (can be changed)
- Auth service running on port 4001 internally, exposed via /auth ingress path
- API service running on port 3001 internally, exposed via /api ingress path

