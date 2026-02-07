# MailerLite - Private Inbound Email Service

A self-hosted, private email service for receiving emails on your domains. Unlike temporary/disposable email services, **emails are stored permanently** and persist across sessions.

## Features

- **Persistent Storage**: Emails are never auto-deleted (unless you configure retention)
- **Multiple Domains**: Receive mail on any domain you control
- **Real-time Updates**: WebSocket-powered live inbox
- **Modern UI**: Clean, responsive Next.js interface
- **Secure**: JWT auth, rate limiting, attachment filtering
- **Async Processing**: Reliable email ingestion via queue
- **Self-hosted**: Full control over your data

## Quick Start

### Prerequisites

- Node.js 20+
- pnpm 9+
- Docker & Docker Compose

### Installation

```bash
# Clone repository
git clone <your-repo> mailer-lite
cd mailer-lite

# Install dependencies
pnpm install

# Copy environment template
cp .env.example .env
# Edit .env with your settings

# Start infrastructure
cd infra && docker-compose up -d postgres redis minio

# Setup database
cd ../apps/api
pnpm run db:generate
pnpm run db:migrate
pnpm run db:seed

# Start development servers
cd ../..
pnpm run dev
```

### Access

- **Web UI**: http://localhost:3000
- **API**: http://localhost:3001
- Default admin: `admin@localhost` / `ChangeMe123!Admin`

## Architecture

```
┌─────────────┐     ┌──────────┐     ┌──────────┐     ┌──────────┐
│   Postfix   │────▶│   LMTP   │────▶│  Worker  │────▶│PostgreSQL│
│   (MX:25)   │     │  Server  │     │  (Parse) │     │  MinIO   │
└─────────────┘     └──────────┘     └──────────┘     └──────────┘
                                           │
                                           ▼
┌─────────────┐     ┌──────────┐     ┌──────────┐
│   Next.js   │◀───▶│  Fastify │◀───▶│  Redis   │
│    (UI)     │     │   (API)  │     │ (Queue)  │
└─────────────┘     └──────────┘     └──────────┘
```

## Project Structure

```
mailer-lite/
├── apps/
│   ├── api/           # Fastify REST API + WebSocket
│   ├── worker/        # BullMQ email processing
│   ├── lmtp/          # LMTP server (Postfix delivery)
│   └── web/           # Next.js frontend
├── packages/
│   └── shared/        # Shared types, schemas, constants
├── infra/
│   ├── docker-compose.yml
│   └── postfix/       # Postfix MTA configuration
└── docs/              # Documentation
```

## Documentation

- [Architecture](docs/ARCHITECTURE.md) - System design and data flow
- [Local Setup](docs/LOCAL-SETUP.md) - Development environment
- [Production](docs/PRODUCTION.md) - Deployment guide
- [Security](docs/SECURITY.md) - Security considerations
- [API](docs/API.md) - REST and WebSocket API reference

## Key Principles

### No Auto-Deletion

Unlike temporary email services, this system **never automatically deletes emails**. The `RETENTION_ENABLED` setting is `false` by default. You must explicitly:
- Delete individual messages
- Delete entire mailboxes
- Enable and configure retention policies (admin only)

### Private Service

This is designed as a **private** service, not a public temp-mail provider:
- All access requires authentication
- No anonymous mailbox viewing
- No outbound email capability
- Rate limiting on all operations

### Security First

- Argon2id password hashing
- JWT with refresh token rotation
- Dangerous attachment blocking
- Sender blocklist
- Rate limiting

## Production Deployment

1. Configure DNS (MX records pointing to your server)
2. Set environment variables (especially JWT secrets)
3. Deploy with Docker Compose
4. Configure reverse proxy with TLS
5. See [Production Guide](docs/PRODUCTION.md) for details

## License

MIT

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Submit a pull request

Please ensure:
- Code follows existing style
- Tests pass
- Documentation updated if needed
