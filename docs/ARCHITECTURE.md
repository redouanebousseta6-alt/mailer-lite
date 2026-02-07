# MailerLite Architecture

## Overview

MailerLite is a private, persistent inbound email service that allows you to:
- Generate email addresses on your domains
- Receive and store emails permanently
- Access emails via a modern web UI with real-time updates

**Key Principle**: Emails are stored persistently and are NEVER automatically deleted unless you configure retention policies (disabled by default).

## System Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              INBOUND EMAIL FLOW                             │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│   Internet (MX)                                                             │
│      │                                                                      │
│      ▼                                                                      │
│   ┌──────────┐     LMTP      ┌──────────┐    BullMQ    ┌──────────┐        │
│   │ Postfix  │ ──────────▶   │  LMTP    │ ──────────▶  │  Worker  │        │
│   │ (MX:25)  │               │  Server  │              │  (Parse) │        │
│   └──────────┘               └──────────┘              └────┬─────┘        │
│                                                              │              │
│                              ┌───────────────────────────────┼──────────┐   │
│                              │                               ▼          │   │
│   ┌──────────┐   REST/WS    ┌┴─────────┐              ┌──────────┐     │   │
│   │ Next.js  │ ◀──────────▶ │ Fastify  │ ◀──────────▶ │PostgreSQL│     │   │
│   │   (UI)   │              │   API    │              └──────────┘     │   │
│   └──────────┘              └────┬─────┘                    ▲          │   │
│                                  │                          │          │   │
│                                  ▼                          │          │   │
│                             ┌──────────┐              ┌─────┴────┐     │   │
│                             │  Redis   │              │  MinIO   │     │   │
│                             │ (Queue)  │              │  (S3)    │     │   │
│                             └──────────┘              └──────────┘     │   │
│                                                                        │   │
│                              Internal Network                          │   │
└────────────────────────────────────────────────────────────────────────────┘
```

## Components

### 1. Postfix (MX Gateway)
- Receives inbound SMTP connections on port 25
- Validates sender/recipient
- Applies rate limiting and anti-spam measures
- Forwards to LMTP server for processing

### 2. LMTP Server (`apps/lmtp`)
- Receives messages from Postfix via LMTP protocol
- Validates recipient domains
- Applies size limits and connection rate limiting
- Enqueues messages to BullMQ for async processing

### 3. Worker (`apps/worker`)
- Processes email parsing jobs from BullMQ
- Parses MIME messages with mailparser
- Filters dangerous attachment types
- Stores message metadata in PostgreSQL
- Uploads attachments to S3/MinIO
- Publishes real-time events via Redis pub/sub

### 4. API Server (`apps/api`)
- Fastify REST API for all operations
- WebSocket endpoint for real-time updates
- JWT authentication (access + refresh tokens)
- Authorization enforcement (users see only their data)
- Rate limiting on auth and API endpoints

### 5. Web Frontend (`apps/web`)
- Next.js 14 with App Router
- Real-time inbox updates via WebSocket
- Responsive UI with Tailwind CSS

### 6. PostgreSQL
- Primary data store
- Users, mailboxes, messages, attachments metadata
- Full-text search capabilities

### 7. Redis
- BullMQ job queues
- Pub/sub for real-time events
- Rate limiting counters

### 8. MinIO/S3
- Attachment file storage
- Presigned URLs for secure downloads

## Data Flow

### Receiving an Email

1. External MTA connects to Postfix on port 25
2. Postfix validates and accepts the message
3. Postfix delivers to LMTP server on port 2525
4. LMTP server validates recipient and enqueues to BullMQ
5. Worker picks up job, parses email
6. Worker stores message in PostgreSQL
7. Worker uploads attachments to S3
8. Worker publishes `new-message` event to Redis
9. API servers receive pub/sub event
10. API broadcasts to subscribed WebSocket clients
11. User sees new email in real-time

### API Request Flow

1. Client sends request with JWT in Authorization header
2. API validates JWT and extracts user ID
3. API checks resource ownership (e.g., mailbox.userId === user.id)
4. API performs operation
5. API returns JSON response

## Security Model

### Authentication
- Email/password registration
- Password hashing with Argon2id
- JWT access tokens (15m expiry)
- Refresh tokens in httpOnly cookies (7d expiry)
- Refresh tokens stored hashed in database

### Authorization
- All API routes (except auth) require valid JWT
- Resource-level authorization checks
- Users can only access their own mailboxes/messages

### Anti-Abuse
- Rate limiting on auth endpoints (10/min per IP)
- Rate limiting on mailbox creation (10/day per user)
- Inbound message size limit (15MB)
- Attachment size limit (10MB total)
- Blocked attachment types (executables, scripts)
- Sender blocklist (admin-managed)

### Network Security
- LMTP server only accessible on internal network
- No outbound email capability
- No bulk mailbox creation
- No public/unauthenticated access

## Data Persistence

**CRITICAL**: This service stores emails permanently by default.

- Messages are stored in PostgreSQL with full content
- Attachments are stored in S3/MinIO
- No automatic TTL or expiration
- Manual delete available per message or mailbox
- Optional admin-configured retention (disabled by default)

## Scaling Considerations

### Horizontal Scaling
- API: Stateless, can run multiple instances behind load balancer
- Worker: Can run multiple instances (BullMQ handles distribution)
- LMTP: Can run multiple instances (Postfix round-robins)

### Database
- Add read replicas for read-heavy workloads
- Partition messages table by date if needed
- Add full-text search indexes for search performance

### Queue
- Redis Cluster for high availability
- Separate Redis instances for queue vs pub/sub

### Storage
- S3 for production (unlimited scaling)
- Configure lifecycle policies for cost optimization
