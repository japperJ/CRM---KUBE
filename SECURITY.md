# Security Policy

## Supported Versions

| Version | Supported          | Security Status |
| ------- | ------------------ | --------------- |
| 1.0.x   | :white_check_mark: | Production Ready (Reviewed 2026-02-02) |
| < 1.0   | :x:                | Not Supported   |

## Latest Security Review

**Date**: 2026-02-02  
**Status**: ✅ PRODUCTION READY  
**Report**: See [SECURITY_REVIEW_PRODUCTION_READY.md](./SECURITY_REVIEW_PRODUCTION_READY.md)

### Key Findings
- 0 Critical vulnerabilities
- 0 High severity issues
- All medium issues resolved
- CodeQL scan: 0 alerts
- Code review: Passed

## Reporting a Vulnerability

We take security seriously. If you discover a security vulnerability, please report it responsibly.

### How to Report

1. **DO NOT** create a public GitHub issue
2. Email security concerns to: security@crm.local
3. Include detailed description and steps to reproduce
4. Allow 48 hours for initial response
5. Allow 7 days for vulnerability assessment
6. Coordinate disclosure timeline

### What to Include

- Type of vulnerability
- Affected versions
- Step-by-step reproduction
- Potential impact
- Suggested fix (if any)

## Security Measures

### Current Implementations

1. **Authentication**: JWT tokens with refresh token rotation
2. **Authorization**: Role-based access control (RBAC)
3. **Data Protection**: 
   - Passwords hashed with bcrypt (10 rounds)
   - API keys stored with hash + prefix
   - Webhook secrets encrypted at rest
4. **Transport**: HTTPS/TLS in production
5. **Rate Limiting**: 100 req/min per token/IP
6. **Input Validation**: All inputs validated and sanitized
7. **SQL Injection Prevention**: Prisma ORM with parameterized queries
8. **XSS Prevention**: Helmet.js with CSP headers

### Phase 1 Security Implementations (Completed 2026-01-30)

**Row-Level Security (RLS)**
- Multi-tenant data isolation via PostgreSQL RLS policies
- Organization context enforced at database level
- Automatic filtering based on JWT/API key organizationId
- See `docs/multi-tenancy.md` for implementation details

**Rate Limiting**
- 100 requests per minute per token/IP
- Ban threshold: 10 consecutive violations
- Headers: X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset

**API Key Security**
- Keys stored with bcrypt hash + prefix index
- Single comparison vs loop (performance optimized)
- Prefix-based lookup for efficient validation

**Input Validation**
- All inputs validated with Zod schemas
- Strict type checking and sanitization
- Prevents injection attacks

**Security Headers (Helmet.js)**
- Content-Security-Policy
- Strict-Transport-Security (HSTS)
- X-Content-Type-Options
- X-Frame-Options
- X-XSS-Protection
- Referrer-Policy

### Production Security Review (Completed 2026-02-02)

**SQL Injection Prevention**
- Fixed SQL injection vulnerabilities in RLS context setting
- Replaced `$executeRawUnsafe` with parameterized `$queryRaw`
- Added UUID validation before all raw queries
- All database access properly parameterized

**Docker Security Hardening**
- All containers run as non-root users
- Multi-stage builds for minimal attack surface
- Security updates applied in base images
- Health checks implemented for all services

**CORS Configuration**
- Environment-based CORS configuration
- No hardcoded origins
- Production-ready defaults

**Security Scanning**
- CodeQL analysis: 0 vulnerabilities
- Code review: Passed with no blocking issues
- Comprehensive security audit completed

### Security Headers

- Content-Security-Policy
- Strict-Transport-Security (HSTS)
- X-Content-Type-Options
- X-Frame-Options
- X-XSS-Protection
- Referrer-Policy

### Audit & Compliance

- Audit logs for sensitive operations
- Data retention policies (GDPR compliant)
- Regular vulnerability scanning
- Dependency updates monitored

## Best Practices for Users

1. Use strong, unique passwords
2. Enable MFA when available
3. Rotate API keys regularly
4. Monitor account activity
5. Report suspicious activity immediately

## Security Update Policy

- Critical vulnerabilities: Patch within 24 hours
- High severity: Patch within 7 days
- Medium severity: Patch within 30 days
- Low severity: Patch in next release
