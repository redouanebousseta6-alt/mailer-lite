# Security Notes

## Design Principles

This is a **private email service**, not a public temp-mail provider. Security measures are designed to:

1. Protect your data from unauthorized access
2. Prevent abuse of your infrastructure
3. Ensure email persistence (no accidental data loss)

## Authentication

### Password Requirements
- Minimum 12 characters
- Must contain uppercase, lowercase, and numbers
- Hashed with Argon2id (memory-hard, resistant to GPU attacks)

### Token Security
- **Access Token**: JWT, 15-minute expiry, stored in memory/localStorage
- **Refresh Token**: JWT, 7-day expiry, httpOnly cookie, hash stored in database
- Refresh tokens can be revoked (logout invalidates the token)
- Access tokens are stateless (cannot be revoked, hence short expiry)

### Session Security
- Refresh tokens are bound to the user
- Multiple sessions allowed (multiple devices)
- Logout revokes only the current session
- "Logout everywhere" can revoke all sessions

## Authorization

### Resource Isolation
- Every API request validates resource ownership
- Users can only see their own mailboxes and messages
- Authorization checks happen at the service layer, not just middleware

### Admin Separation
- Admin flag in user table
- Admin-only endpoints for blocklist management
- Regular users cannot access admin functions

## Rate Limiting

| Endpoint | Limit | Window |
|----------|-------|--------|
| Auth (login/register) | 10 | per minute per IP |
| Mailbox creation | 10 | per day per user |
| Message listing | 60 | per minute per user |
| General API | 100 | per minute per IP |

### Inbound Rate Limiting
- Connection limit per source IP
- Message rate limit per sender domain
- Best-effort spam protection

## Inbound Email Security

### Size Limits
- Maximum message size: 15MB raw
- Maximum attachment size: 10MB per file
- Maximum attachments: 20 per message

### Attachment Filtering

**Blocked by extension:**
- .exe, .com, .bat, .cmd, .scr, .pif, .msi
- .dll, .sys, .drv
- .vbs, .vbe, .js, .jse, .ws, .wsf
- .ps1, .psm1, .psd1, .ps1xml
- .reg, .inf, .scf, .lnk, .hta, .cpl, .msc
- .jar, .class

**Allowed content types:**
- Documents: PDF, Office formats, RTF, plain text
- Images: JPEG, PNG, GIF, WebP, SVG
- Audio/Video: MP3, WAV, MP4, WebM
- Archives: ZIP, RAR, 7z (store but warn)

### Sender Blocklist
- Admin can block by email address
- Admin can block by domain
- Admin can block by regex pattern

### Deduplication
- Messages deduplicated by Message-ID header + mailbox
- Prevents processing same message twice on retry

## Data Security

### Storage Encryption
- Attachments stored in S3 with server-side encryption (SSE-S3)
- Database can use encrypted storage (configure at infrastructure level)
- TLS for all connections in production

### Data Persistence
**CRITICAL: No automatic deletion**
- Messages stored permanently by default
- RETENTION_ENABLED=false by default
- Even when enabled, retention is admin-configured (not per-mailbox)
- Manual deletion always available

### Backup Recommendations
- Daily PostgreSQL backups with point-in-time recovery
- S3 bucket versioning enabled
- Test restore procedures regularly
- Offsite backup copies for disaster recovery

## Network Security

### Internal Services
The following should NEVER be exposed to the internet:
- LMTP server (port 2525) - internal network only
- PostgreSQL (port 5432) - internal network only
- Redis (port 6379) - internal network only
- MinIO (port 9000) - internal or VPN only

### Public Services
- Postfix SMTP (port 25) - internet-facing
- Web UI (port 443) - internet-facing via reverse proxy
- API (port 443) - internet-facing via reverse proxy

### TLS Configuration
- HTTPS required for web UI and API
- Use modern TLS (1.2+)
- Strong cipher suites only
- HSTS enabled

## Anti-Abuse Measures

### No Outbound Email
- This service is receive-only
- No SMTP relay capability
- No message forwarding

### No Bulk Creation
- Rate limit on mailbox creation
- No API for bulk operations
- No import functionality

### No Public Access
- All API endpoints require authentication
- No anonymous mailbox viewing
- No shared mailbox feature

### Monitoring
- Log all authentication attempts
- Log rate limit violations
- Monitor for unusual patterns:
  - Many failed logins
  - Rapid mailbox creation
  - Large attachment uploads

## Incident Response

### Suspected Breach
1. Rotate all JWT secrets immediately
2. Invalidate all refresh tokens
3. Force password reset for affected users
4. Review access logs
5. Check for unauthorized data access

### Abuse Detection
1. Check rate limit logs
2. Add sender to blocklist
3. Review Postfix logs for patterns
4. Consider IP blocking at firewall

### Data Recovery
1. Stop services to prevent further changes
2. Restore from backup
3. Apply any necessary migrations
4. Verify data integrity
5. Resume services

## Compliance Notes

- This is a **private** service for personal use
- Not designed for handling third-party personal data at scale
- If handling EU user data, consider GDPR requirements
- Log retention and data deletion policies should be documented
