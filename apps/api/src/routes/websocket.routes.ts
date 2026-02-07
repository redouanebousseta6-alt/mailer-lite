import type { FastifyInstance } from 'fastify';
import type { WebSocket } from 'ws';
import { verifyAccessToken } from '../lib/jwt.js';
import { redisSub, redis } from '../lib/redis.js';
import { prisma } from '../lib/prisma.js';
import { logger } from '../lib/logger.js';
import { wsClientMessageSchema, REDIS_CHANNELS } from '@mailer-lite/shared';
import type { JwtPayload, WsMessageNewPayload } from '@mailer-lite/shared';

interface AuthenticatedSocket {
  socket: WebSocket;
  user: JwtPayload;
  subscriptions: Set<string>;
}

const clients = new Map<WebSocket, AuthenticatedSocket>();

// Subscribe to Redis channel for new messages
let redisSubscribed = false;

async function setupRedisSubscription() {
  if (redisSubscribed) return;

  await redisSub.subscribe(REDIS_CHANNELS.NEW_MESSAGE, (err) => {
    if (err) {
      logger.error(err, 'Failed to subscribe to Redis channel');
      return;
    }
    logger.info('Subscribed to new-message channel');
  });

  redisSub.on('message', (channel, message) => {
    if (channel !== REDIS_CHANNELS.NEW_MESSAGE) return;

    try {
      const payload = JSON.parse(message) as WsMessageNewPayload;
      broadcastToMailboxSubscribers(payload.mailboxId, {
        type: 'message:new',
        payload,
      });
    } catch (error) {
      logger.error(error, 'Failed to parse Redis message');
    }
  });

  redisSubscribed = true;
}

function broadcastToMailboxSubscribers(mailboxId: string, message: object) {
  const jsonMessage = JSON.stringify(message);

  for (const client of clients.values()) {
    if (client.subscriptions.has(mailboxId)) {
      try {
        client.socket.send(jsonMessage);
      } catch (error) {
        logger.error(error, 'Failed to send WebSocket message');
      }
    }
  }
}

async function verifyMailboxOwnership(mailboxId: string, userId: string): Promise<boolean> {
  const mailbox = await prisma.mailbox.findFirst({
    where: { id: mailboxId, userId },
    select: { id: true },
  });
  return !!mailbox;
}

export async function websocketRoutes(fastify: FastifyInstance) {
  // Setup Redis subscription when routes are registered
  await setupRedisSubscription();

  fastify.get('/ws', { websocket: true }, (socket, request) => {
    let clientData: AuthenticatedSocket | null = null;

    // Send initial connected message
    socket.send(JSON.stringify({ type: 'connected', payload: { message: 'Please authenticate' } }));

    // Set authentication timeout
    const authTimeout = setTimeout(() => {
      if (!clientData) {
        socket.send(
          JSON.stringify({ type: 'error', payload: { code: 'AUTH_TIMEOUT', message: 'Authentication timeout' } })
        );
        socket.close(4001, 'Authentication timeout');
      }
    }, 30000); // 30 seconds to authenticate

    socket.on('message', async (data) => {
      try {
        const message = JSON.parse(data.toString());
        const validation = wsClientMessageSchema.safeParse(message);

        if (!validation.success) {
          socket.send(
            JSON.stringify({ type: 'error', payload: { code: 'INVALID_MESSAGE', message: 'Invalid message format' } })
          );
          return;
        }

        const msg = validation.data;

        switch (msg.type) {
          case 'auth': {
            try {
              const payload = await verifyAccessToken(msg.token);
              clearTimeout(authTimeout);

              clientData = {
                socket,
                user: payload,
                subscriptions: new Set(),
              };
              clients.set(socket, clientData);

              socket.send(
                JSON.stringify({ type: 'authenticated', payload: { userId: payload.sub } })
              );
              logger.debug({ userId: payload.sub }, 'WebSocket client authenticated');
            } catch {
              socket.send(
                JSON.stringify({ type: 'error', payload: { code: 'AUTH_FAILED', message: 'Invalid token' } })
              );
              socket.close(4002, 'Authentication failed');
            }
            break;
          }

          case 'subscribe': {
            if (!clientData) {
              socket.send(
                JSON.stringify({ type: 'error', payload: { code: 'NOT_AUTHENTICATED', message: 'Please authenticate first' } })
              );
              return;
            }

            // Verify ownership
            const isOwner = await verifyMailboxOwnership(msg.mailboxId, clientData.user.sub);
            if (!isOwner) {
              socket.send(
                JSON.stringify({ type: 'error', payload: { code: 'FORBIDDEN', message: 'Not your mailbox' } })
              );
              return;
            }

            clientData.subscriptions.add(msg.mailboxId);
            socket.send(
              JSON.stringify({ type: 'subscribed', payload: { mailboxId: msg.mailboxId } })
            );
            logger.debug({ userId: clientData.user.sub, mailboxId: msg.mailboxId }, 'Client subscribed to mailbox');
            break;
          }

          case 'unsubscribe': {
            if (!clientData) return;

            clientData.subscriptions.delete(msg.mailboxId);
            socket.send(
              JSON.stringify({ type: 'unsubscribed', payload: { mailboxId: msg.mailboxId } })
            );
            break;
          }
        }
      } catch (error) {
        logger.error(error, 'WebSocket message handling error');
        socket.send(
          JSON.stringify({ type: 'error', payload: { code: 'INTERNAL_ERROR', message: 'Internal error' } })
        );
      }
    });

    socket.on('close', () => {
      clearTimeout(authTimeout);
      clients.delete(socket);
      if (clientData) {
        logger.debug({ userId: clientData.user.sub }, 'WebSocket client disconnected');
      }
    });

    socket.on('error', (error) => {
      logger.error(error, 'WebSocket error');
      clients.delete(socket);
    });
  });
}

// Helper to publish new message event (called from worker)
export async function publishNewMessage(payload: WsMessageNewPayload) {
  await redis.publish(REDIS_CHANNELS.NEW_MESSAGE, JSON.stringify(payload));
}
