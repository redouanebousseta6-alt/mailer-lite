# API Documentation

Base URL: `http://localhost:3001` (development)

## Authentication

All endpoints except `/auth/*` require a valid JWT in the Authorization header:
```
Authorization: Bearer <access_token>
```

### Register

```http
POST /auth/register
Content-Type: application/json

{
  "email": "user@example.com",
  "password": "SecurePassword123"
}
```

Response:
```json
{
  "success": true,
  "data": {
    "user": {
      "id": "uuid",
      "email": "user@example.com",
      "createdAt": "2024-01-01T00:00:00Z",
      "isAdmin": false
    },
    "accessToken": "eyJ...",
    "expiresIn": 900
  }
}
```

### Login

```http
POST /auth/login
Content-Type: application/json

{
  "email": "user@example.com",
  "password": "SecurePassword123"
}
```

### Refresh Token

```http
POST /auth/refresh
```
(Refresh token sent automatically via httpOnly cookie)

### Logout

```http
POST /auth/logout
```

### Get Current User

```http
GET /auth/me
Authorization: Bearer <token>
```

## Mailboxes

### List Mailboxes

```http
GET /mailboxes
Authorization: Bearer <token>
```

Response:
```json
{
  "success": true,
  "data": {
    "mailboxes": [
      {
        "id": "uuid",
        "address": "swift-forest-123",
        "domain": "example.com",
        "fullAddress": "swift-forest-123@example.com",
        "label": "Newsletter signups",
        "createdAt": "2024-01-01T00:00:00Z",
        "isBlocked": false,
        "messageCount": 42,
        "unreadCount": 5
      }
    ]
  }
}
```

### Get Available Domains

```http
GET /mailboxes/domains
Authorization: Bearer <token>
```

### Create Mailbox

```http
POST /mailboxes
Authorization: Bearer <token>
Content-Type: application/json

{
  "domain": "example.com",
  "label": "My mailbox",
  "customAlias": "my-custom-address"  // optional
}
```

### Get Mailbox

```http
GET /mailboxes/:id
Authorization: Bearer <token>
```

### Update Mailbox

```http
PATCH /mailboxes/:id
Authorization: Bearer <token>
Content-Type: application/json

{
  "label": "New label"
}
```

### Delete Mailbox

```http
DELETE /mailboxes/:id
Authorization: Bearer <token>
```

## Messages

### List Messages in Mailbox

```http
GET /mailboxes/:id/messages?page=1&limit=20&unreadOnly=false
Authorization: Bearer <token>
```

Response:
```json
{
  "success": true,
  "data": {
    "messages": [
      {
        "id": "uuid",
        "from": "sender@example.org",
        "subject": "Hello!",
        "receivedAt": "2024-01-01T12:00:00Z",
        "isRead": false,
        "isStarred": false,
        "hasAttachments": true,
        "preview": "This is the start of the message..."
      }
    ],
    "total": 42,
    "page": 1,
    "limit": 20,
    "hasMore": true
  }
}
```

### Get Message Details

```http
GET /messages/:messageId
Authorization: Bearer <token>
```

Response:
```json
{
  "success": true,
  "data": {
    "message": {
      "id": "uuid",
      "mailboxId": "uuid",
      "messageIdHeader": "<msg-123@example.org>",
      "from": "sender@example.org",
      "to": "inbox@example.com",
      "subject": "Hello!",
      "receivedAt": "2024-01-01T12:00:00Z",
      "text": "Plain text content",
      "html": "<html>HTML content</html>",
      "headers": {
        "content-type": "multipart/mixed"
      },
      "sizeBytes": 12345,
      "isRead": true,
      "isStarred": false,
      "attachments": [
        {
          "id": "uuid",
          "filename": "document.pdf",
          "contentType": "application/pdf",
          "sizeBytes": 5678
        }
      ]
    }
  }
}
```

### Mark Message Read/Unread

```http
PATCH /messages/:messageId/read
Authorization: Bearer <token>
Content-Type: application/json

{
  "isRead": true
}
```

### Toggle Star

```http
POST /messages/:messageId/star
Authorization: Bearer <token>
```

### Delete Message

```http
DELETE /messages/:messageId
Authorization: Bearer <token>
```

### Search Messages

```http
GET /messages/search?query=keyword&mailboxId=uuid&page=1&limit=20
Authorization: Bearer <token>
```

## Attachments

### Download Attachment

```http
GET /attachments/:attachmentId/download
Authorization: Bearer <token>
```

Response:
```json
{
  "success": true,
  "data": {
    "url": "https://s3.../presigned-url",
    "filename": "document.pdf",
    "contentType": "application/pdf"
  }
}
```

## Health Checks

### Basic Health

```http
GET /health
```

### Detailed Health

```http
GET /health/ready
```

### Prometheus Metrics

```http
GET /metrics
```

## WebSocket Protocol

Connect to: `ws://localhost:3001/ws`

### Authentication

After connecting, send:
```json
{
  "type": "auth",
  "token": "<access_token>"
}
```

Response:
```json
{
  "type": "authenticated",
  "payload": { "userId": "uuid" }
}
```

### Subscribe to Mailbox

```json
{
  "type": "subscribe",
  "mailboxId": "uuid"
}
```

### Unsubscribe

```json
{
  "type": "unsubscribe",
  "mailboxId": "uuid"
}
```

### New Message Event

Server sends when new email arrives:
```json
{
  "type": "message:new",
  "payload": {
    "mailboxId": "uuid",
    "message": {
      "id": "uuid",
      "from": "sender@example.org",
      "subject": "New email!",
      "receivedAt": "2024-01-01T12:00:00Z",
      "isRead": false,
      "isStarred": false,
      "hasAttachments": false,
      "preview": "Message preview..."
    }
  }
}
```

## Error Responses

All errors follow this format:
```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Human readable message",
    "details": {}  // optional validation details
  }
}
```

### Common Error Codes

| Code | HTTP Status | Description |
|------|-------------|-------------|
| VALIDATION_ERROR | 400 | Invalid input data |
| UNAUTHORIZED | 401 | Missing or invalid token |
| TOKEN_EXPIRED | 401 | Access token expired |
| FORBIDDEN | 403 | Access denied to resource |
| MAILBOX_NOT_FOUND | 404 | Mailbox doesn't exist |
| MESSAGE_NOT_FOUND | 404 | Message doesn't exist |
| EMAIL_EXISTS | 409 | Email already registered |
| ADDRESS_EXISTS | 409 | Mailbox address taken |
| RATE_LIMITED | 429 | Too many requests |
| INTERNAL_ERROR | 500 | Server error |
