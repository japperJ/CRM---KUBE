# Security Documentation & Threat Model

## Security Overview

This document provides a comprehensive overview of the CRM system's security architecture, threat model, and security controls.

## Threat Model

### STRIDE Analysis

| Threat Type | Description | Mitigation |
|-------------|-------------|------------|
| **Spoofing** | Identity impersonation | JWT authentication, API key validation, MFA support |
| **Tampering** | Data modification | Input validation, parameterized queries, digital signatures |
| **Repudiation** | Deny action occurred | Comprehensive audit logging, immutable logs |
| **Information Disclosure** | Data leakage | Encryption at rest/transit, access controls, data masking |
| **Denial of Service** | System unavailability | Rate limiting, circuit breakers, auto-scaling |
| **Elevation of Privilege** | Unauthorized access | RBAC, principle of least privilege, input validation |

### Attack Vectors & Defenses

#### 1. Authentication & Session Management

**Threats**:
- Brute force attacks on passwords
- Session hijacking
- Token theft
- Credential stuffing

**Defenses**:
- bcrypt password hashing (10 rounds minimum)
- JWT with short expiration (15 min access, 7 day refresh)
- HTTP-only cookies for refresh tokens
- Rate limiting on auth endpoints (5 req/min)
- Account lockout after failed attempts

#### 2. API Security

**Threats**:
- Injection attacks (SQL, NoSQL, Command)
- Mass assignment vulnerabilities
- Insecure direct object references (IDOR)
- API abuse/DDoS

**Defenses**:
- Prisma ORM (parameterized queries)
- Strict input validation with Zod schemas
- UUID-based identifiers (harder to guess)
- Rate limiting per token/IP (100 req/min)
- Request size limits (1MB)
- CORS restrictions

#### 3. Data Protection

**Threats**:
- Data exfiltration
- Man-in-the-middle attacks
- Data at rest theft
- Accidental data exposure

**Defenses**:
- TLS 1.3 for all communications
- AES-256 encryption for sensitive data at rest
- API keys stored with bcrypt hash + prefix
- Webhook secrets encrypted with AES-256-GCM
- Database-level encryption (TDE)
- Field-level encryption for PII

#### 4. Webhook Security

**Threats**:
- Webhook spoofing
- Replay attacks
- Man-in-the-middle
- SSRF via webhooks

**Defenses**:
- HMAC-SHA256 request signing
- Timestamp validation (±5 min window)
- IP allowlisting for webhook endpoints
- Circuit breakers for failing endpoints
- Secret rotation support

### Data Flow Diagrams

#### Authentication Flow
```
┌────────────┐         ┌────────────┐         ┌────────────┐
│   Client   │────────▶│  Backend   │────────▶│    DB      │
│            │         │  (Auth)    │         │            │
└────────────┘         └────────────┘         └────────────┘
       │                       │
       │ ◀──── JWT Token ───── │
       │                       │
       │ ──── API Request ────▶│
       │     (with token)      │
       │                       │
       │ ◀──── Response ────── │
```

**Security Controls**:
- TLS encryption
- JWT validation
- Rate limiting
- Audit logging

#### Webhook Delivery Flow
```
┌────────────┐         ┌────────────┐         ┌────────────┐
│    CRM     │         │   Worker   │         │  External  │
│   Event    │────────▶│  (Queue)   │────────▶│  Webhook   │
│  Trigger   │         │            │         │  Endpoint  │
└────────────┘         └────────────┘         └────────────┘
                              │
                              │ HMAC Signature
                              │ + Timestamp
```

**Security Controls**:
- Event signing
- Circuit breaker
- Retry with backoff
- Audit logging

## Security Controls Matrix

| Control | Implementation | Verification |
|---------|---------------|--------------|
| Authentication | JWT + bcrypt | Automated tests |
| Authorization | RBAC (admin/user) | Unit tests |
| Input Validation | Zod schemas | Runtime validation |
| SQL Injection Prevention | Prisma ORM | SAST scanning |
| XSS Prevention | Helmet.js CSP | Security headers scan |
| CSRF Protection | SameSite cookies | Cookie inspection |
| Rate Limiting | @fastify/rate-limit | Load testing |
| Encryption in Transit | TLS 1.3 | SSL Labs scan |
| Encryption at Rest | AES-256 | Database config |
| Audit Logging | AuditLog table | Query verification |
| Secret Management | Environment variables | CI/CD scan |
| Dependency Scanning | npm audit + Trivy | CI pipeline |
| Container Scanning | Trivy | CI pipeline |
| Secret Scanning | TruffleHog | CI pipeline |

## Security Checklist

### Development
- [ ] Input validation on all endpoints
- [ ] Output encoding for dynamic content
- [ ] Authentication on all protected routes
- [ ] Authorization checks for sensitive operations
- [ ] Error handling without information leakage
- [ ] Logging of security events
- [ ] No hardcoded secrets
- [ ] Dependency updates checked

### Deployment
- [ ] HTTPS only (HSTS enabled)
- [ ] Security headers configured
- [ ] Database encrypted at rest
- [ ] Secrets in secure storage (not code)
- [ ] Network segmentation (DB not public)
- [ ] Backup encryption enabled
- [ ] Monitoring and alerting active

### Operations
- [ ] Regular security audits
- [ ] Penetration testing (annual)
- [ ] Vulnerability scanning (continuous)
- [ ] Log review (weekly)
- [ ] Access review (quarterly)
- [ ] Incident response plan tested
- [ ] Security training (annual)

## Compliance

### GDPR Compliance

**Data Subject Rights**:
- Right to access (export data)
- Right to rectification (update data)
- Right to erasure (delete account)
- Right to restrict processing
- Right to data portability
- Right to object

**Implementation**:
- Data export API endpoint
- Soft delete with 30-day purge
- Data retention policies
- Audit logging
- Privacy policy

### Data Retention

| Data Type | Retention Period | Action |
|-----------|-----------------|--------|
| User data | Account lifetime + 30 days | Anonymize |
| Activity logs | 90 days | Delete |
| Audit logs | 7 years | Archive |
| Webhook deliveries | 90 days | Delete |
| Deleted records | 30 days | Purge |
| Session tokens | 15 minutes (access) | Expire |
| Refresh tokens | 7 days | Expire |

## Incident Response

### Severity Levels

1. **Critical**: Data breach, system compromise
2. **High**: Vulnerability exploited, unauthorized access
3. **Medium**: Suspicious activity, policy violation
4. **Low**: Failed login attempts, minor issues

### Response Playbook

**Data Breach**:
1. Isolate affected systems
2. Assess scope and impact
3. Notify stakeholders (within 72h for GDPR)
4. Preserve evidence
5. Remediate vulnerability
6. Post-incident review

**Security Vulnerability**:
1. Validate vulnerability
2. Assess CVSS score
3. Develop fix
4. Test fix
5. Deploy fix
6. Document and communicate

## Security Metrics

| Metric | Target | Measurement |
|--------|--------|-------------|
| Authentication failures | < 1% of logins | Daily |
| Authorization failures | < 0.1% of requests | Daily |
| Rate limit hits | < 5% of requests | Daily |
| Vulnerabilities (critical) | 0 | Weekly scan |
| Vulnerabilities (high) | < 3 | Weekly scan |
| Secrets in code | 0 | Per commit |
| Audit log coverage | 100% of sensitive ops | Monthly |

## Penetration Testing Scope

### In Scope
- All API endpoints (`/v1/*`, `/auth/*`)
- Authentication mechanisms
- Authorization controls
- Data validation
- Session management
- Webhook delivery

### Out of Scope
- Social engineering
- Physical security
- Third-party infrastructure
- DoS/DDoS testing (without approval)

## Security Contacts

- Security Team: security@crm.local
- Incident Response: incident@crm.local
- Emergency: +1-XXX-XXX-XXXX

## References

- [OWASP Top 10](https://owasp.org/www-project-top-ten/)
- [CIS Controls](https://www.cisecurity.org/controls)
- [NIST Cybersecurity Framework](https://www.nist.gov/cyberframework)
- [GDPR Guidelines](https://gdpr.eu/)
