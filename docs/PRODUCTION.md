# Production Deployment Guide

## Prerequisites

- Linux server (Ubuntu 22.04 LTS recommended)
- Docker and Docker Compose
- Domain name with DNS access
- SSL certificate (Let's Encrypt recommended)

## DNS Configuration

### 1. MX Records

Point your domain's MX record to your server:

```
example.com.    IN  MX  10  mail.example.com.
mail.example.com.  IN  A   YOUR_SERVER_IP
```

If handling multiple domains:
```
example.com.    IN  MX  10  mail.example.com.
another.com.    IN  MX  10  mail.example.com.
```

### 2. SPF Record (Recommended)

Since we're receive-only, add a restrictive SPF:
```
example.com.    IN  TXT  "v=spf1 -all"
```

### 3. PTR Record (Reverse DNS)

Ask your hosting provider to set PTR for your IP:
```
YOUR_IP  →  mail.example.com
```

### 4. A Records

```
mail.example.com.     IN  A   YOUR_SERVER_IP
app.example.com.      IN  A   YOUR_SERVER_IP  (for web UI)
api.example.com.      IN  A   YOUR_SERVER_IP  (for API)
```

## Server Setup

### 1. Basic Security

```bash
# Update system
apt update && apt upgrade -y

# Configure firewall
ufw allow 22/tcp    # SSH
ufw allow 25/tcp    # SMTP
ufw allow 80/tcp    # HTTP
ufw allow 443/tcp   # HTTPS
ufw enable

# Disable root SSH, use key-based auth
# Edit /etc/ssh/sshd_config
```

### 2. Install Docker

```bash
curl -fsSL https://get.docker.com | sh
usermod -aG docker $USER
```

### 3. Clone and Configure

```bash
git clone <your-repo> /opt/mailer-lite
cd /opt/mailer-lite

# Create production environment file
cp .env.example .env.production
```

Edit `.env.production`:
```env
NODE_ENV=production

# Generate strong secrets
JWT_ACCESS_SECRET=$(openssl rand -base64 32)
JWT_REFRESH_SECRET=$(openssl rand -base64 32)

# Your domains
MAIL_DOMAINS=example.com,another.com

# Production database password
DATABASE_URL=postgresql://mailer:STRONG_PASSWORD_HERE@postgres:5432/mailer_lite

# Production S3 (use real S3 or keep MinIO with strong credentials)
S3_ACCESS_KEY=production-access-key
S3_SECRET_KEY=production-secret-key

# CRITICAL: Keep retention disabled
RETENTION_ENABLED=false
```

### 4. Production Docker Compose

Create `infra/docker-compose.prod.yml`:
```yaml
version: '3.8'

services:
  postgres:
    image: postgres:16-alpine
    restart: always
    environment:
      POSTGRES_USER: mailer
      POSTGRES_PASSWORD: ${DB_PASSWORD}
      POSTGRES_DB: mailer_lite
    volumes:
      - /data/postgres:/var/lib/postgresql/data

  redis:
    image: redis:7-alpine
    restart: always
    command: redis-server --appendonly yes --requirepass ${REDIS_PASSWORD}
    volumes:
      - /data/redis:/data

  # ... other services with restart: always
```

### 5. Reverse Proxy (Caddy)

Create `infra/caddy/Caddyfile`:
```
app.example.com {
    reverse_proxy web:3000
}

api.example.com {
    reverse_proxy api:3001
}
```

### 6. Deploy

```bash
# Build and start
docker-compose -f infra/docker-compose.prod.yml up -d --build

# Run migrations
docker-compose exec api npx prisma migrate deploy

# Check status
docker-compose ps
docker-compose logs -f
```

## Security Checklist

### Secrets
- [ ] Generate unique JWT secrets (32+ characters)
- [ ] Use strong database password
- [ ] Use strong Redis password
- [ ] Use strong S3 credentials

### Network
- [ ] Firewall configured (only 22, 25, 80, 443 open)
- [ ] LMTP port (2525) not exposed externally
- [ ] MinIO console not exposed (or password protected)
- [ ] Database not exposed externally

### TLS
- [ ] HTTPS enabled for web and API
- [ ] Consider STARTTLS for Postfix (optional for receive-only)

### Monitoring
- [ ] Set up log aggregation
- [ ] Configure alerting for service failures
- [ ] Monitor disk space (especially attachments)
- [ ] Monitor queue length

### Backups
- [ ] Regular PostgreSQL backups
- [ ] S3 bucket versioning or backups
- [ ] Test restore procedure

### Updates
- [ ] Schedule regular security updates
- [ ] Docker image updates
- [ ] Application updates

## Scaling

### Single Server (Small Scale)
- Handles ~1000 emails/day easily
- 2GB RAM, 2 vCPUs minimum
- 50GB+ storage for attachments

### Medium Scale
- Add read replicas for PostgreSQL
- Separate Redis for queue vs pub/sub
- 4GB+ RAM, 4 vCPUs

### Large Scale
- Kubernetes deployment
- Managed PostgreSQL (RDS, Cloud SQL)
- Managed Redis (ElastiCache, Memorystore)
- S3 for attachments
- Multiple API and worker replicas

## Maintenance

### Log Rotation
Docker handles log rotation. Configure in daemon.json:
```json
{
  "log-driver": "json-file",
  "log-opts": {
    "max-size": "10m",
    "max-file": "3"
  }
}
```

### Database Maintenance
```bash
# Vacuum (run weekly)
docker-compose exec postgres psql -U mailer -d mailer_lite -c "VACUUM ANALYZE;"

# Backup
docker-compose exec postgres pg_dump -U mailer mailer_lite > backup.sql
```

### Queue Cleanup
BullMQ auto-cleans completed jobs. Failed jobs retained for debugging.

### Attachment Cleanup
Attachments are only deleted when messages are deleted. Monitor S3 bucket size.
