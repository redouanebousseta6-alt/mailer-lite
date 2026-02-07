# Local Development Setup

## Prerequisites

- Node.js 20+
- pnpm 9+
- Docker and Docker Compose
- Git

## Quick Start

### 1. Clone and Install Dependencies

```bash
git clone <your-repo>
cd mailer-lite
pnpm install
```

### 2. Environment Setup

```bash
cp .env.example .env
```

Edit `.env` with your settings. For local development, the defaults work with Docker Compose.

**Important settings:**
```env
# Generate real secrets for these
JWT_ACCESS_SECRET=your-32-character-secret-here-minimum
JWT_REFRESH_SECRET=another-32-character-secret-here

# Your test domains
MAIL_DOMAINS=example.com,test.local
```

### 3. Start Infrastructure

```bash
# Start PostgreSQL, Redis, MinIO
cd infra
docker-compose up -d postgres redis minio
```

Wait for services to be healthy:
```bash
docker-compose ps
```

### 4. Database Setup

```bash
cd apps/api
pnpm run db:generate  # Generate Prisma client
pnpm run db:migrate   # Run migrations
pnpm run db:seed      # Create admin user
```

### 5. Start Development Servers

In separate terminals:

```bash
# Terminal 1: API Server
pnpm run dev:api

# Terminal 2: Worker
pnpm run dev:worker

# Terminal 3: LMTP Server
pnpm run dev:lmtp

# Terminal 4: Web Frontend
pnpm run dev:web
```

Or run all at once (less visibility into logs):
```bash
pnpm run dev
```

### 6. Access the Application

- **Web UI**: http://localhost:3000
- **API**: http://localhost:3001
- **MinIO Console**: http://localhost:9001 (minioadmin/minioadmin)

### 7. Test Email Delivery (Local)

For local testing without a real MX setup, you can use telnet or swaks:

```bash
# Install swaks (Swiss Army Knife for SMTP)
# macOS: brew install swaks
# Ubuntu: apt install swaks

# Send a test email (LMTP server must be running)
swaks --to test@example.com \
      --from sender@example.org \
      --server localhost:2525 \
      --protocol LMTP \
      --body "This is a test email"
```

Or use telnet:
```bash
telnet localhost 2525
LHLO test
MAIL FROM:<sender@test.com>
RCPT TO:<your-mailbox@example.com>
DATA
Subject: Test Email
From: sender@test.com
To: your-mailbox@example.com

Hello, this is a test!
.
QUIT
```

## Project Structure

```
mailer-lite/
├── apps/
│   ├── api/           # Fastify REST API + WebSocket
│   ├── worker/        # BullMQ job processors
│   ├── lmtp/          # LMTP server for Postfix
│   └── web/           # Next.js frontend
├── packages/
│   └── shared/        # Shared types, schemas, constants
├── infra/
│   ├── docker-compose.yml
│   └── postfix/       # Postfix configuration
├── docs/              # Documentation
└── .env.example       # Environment template
```

## Common Tasks

### Reset Database

```bash
cd apps/api
pnpm run db:migrate reset  # WARNING: Deletes all data
pnpm run db:seed
```

### View Database

```bash
cd apps/api
pnpm run db:studio
```
Opens Prisma Studio at http://localhost:5555

### View Queue

Install BullMQ Board or use the Redis CLI:
```bash
redis-cli
KEYS bull:*
```

### Check Logs

```bash
# Docker logs
docker-compose logs -f postgres
docker-compose logs -f redis

# Application logs are in the terminal running the dev server
```

## Troubleshooting

### "Connection refused" errors
- Ensure Docker containers are running: `docker-compose ps`
- Check container health: `docker-compose logs postgres`

### Database migration errors
- Reset and re-run: `pnpm run db:migrate reset`
- Check DATABASE_URL in .env matches docker-compose

### Redis connection errors
- Ensure Redis is running: `docker-compose up -d redis`
- Check REDIS_URL in .env

### LMTP "recipient not found"
- Create a mailbox first via the web UI
- Ensure the domain matches MAIL_DOMAINS in .env

### Attachments not downloading
- Ensure MinIO is running: `docker-compose up -d minio`
- Create bucket manually if needed via MinIO console
