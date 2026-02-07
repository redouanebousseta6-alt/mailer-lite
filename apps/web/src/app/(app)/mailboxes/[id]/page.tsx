'use client';

import { useEffect, useState, useCallback } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { api } from '@/lib/api';
import { useWebSocket } from '@/hooks/use-websocket';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { formatRelativeTime, cn } from '@/lib/utils';
import { ArrowLeft, Mail, Star, Paperclip, RefreshCw } from 'lucide-react';
import type { MailboxResponse, MessageListItem, MessageListResponse } from '@mailer-lite/shared';

export default function MailboxInboxPage() {
  const params = useParams();
  const mailboxId = params.id as string;

  const [mailbox, setMailbox] = useState<MailboxResponse | null>(null);
  const [messages, setMessages] = useState<MessageListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleNewMessage = useCallback((incomingMailboxId: string, message: MessageListItem) => {
    if (incomingMailboxId === mailboxId) {
      setMessages((prev) => [message, ...prev]);
      setTotal((t) => t + 1);
    }
  }, [mailboxId]);

  const { subscribe, isConnected } = useWebSocket({ onNewMessage: handleNewMessage });

  useEffect(() => {
    loadMailbox();
    loadMessages(1);
  }, [mailboxId]);

  useEffect(() => {
    if (mailboxId) {
      subscribe(mailboxId);
    }
  }, [mailboxId, subscribe]);

  async function loadMailbox() {
    const response = await api.get<{ mailbox: MailboxResponse }>(`/mailboxes/${mailboxId}`);
    if (response.success && response.data) {
      setMailbox(response.data.mailbox);
    }
  }

  async function loadMessages(pageNum: number, refresh = false) {
    if (refresh) {
      setIsRefreshing(true);
    }
    try {
      const response = await api.get<MessageListResponse>(
        `/mailboxes/${mailboxId}/messages?page=${pageNum}&limit=20`
      );
      if (response.success && response.data) {
        if (pageNum === 1) {
          setMessages(response.data.messages);
        } else {
          setMessages((prev) => [...prev, ...response.data!.messages]);
        }
        setTotal(response.data.total);
        setHasMore(response.data.hasMore);
        setPage(pageNum);
      }
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }

  async function toggleStar(messageId: string, e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();

    const response = await api.post<{ isStarred: boolean }>(`/messages/${messageId}/star`);
    if (response.success && response.data) {
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, isStarred: response.data!.isStarred } : m))
      );
    }
  }

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <Spinner size="lg" />
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="border-b border-gray-200 bg-white px-8 py-4">
        <Link
          href="/mailboxes"
          className="mb-2 inline-flex items-center gap-2 text-sm text-gray-600 hover:text-gray-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to mailboxes
        </Link>
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-gray-900">
              {mailbox?.label || mailbox?.fullAddress}
            </h1>
            {mailbox?.label && (
              <p className="text-sm text-gray-500">{mailbox.fullAddress}</p>
            )}
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <div
                className={cn(
                  'h-2 w-2 rounded-full',
                  isConnected ? 'bg-green-500' : 'bg-gray-300'
                )}
              />
              <span className="text-xs text-gray-500">
                {isConnected ? 'Live' : 'Connecting...'}
              </span>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => loadMessages(1, true)}
              disabled={isRefreshing}
            >
              <RefreshCw className={cn('mr-2 h-4 w-4', isRefreshing && 'animate-spin')} />
              Refresh
            </Button>
          </div>
        </div>
      </div>

      {/* Message list */}
      <div className="flex-1 overflow-auto">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <Mail className="h-12 w-12 text-gray-300" />
            <h3 className="mt-4 text-lg font-medium text-gray-900">No messages yet</h3>
            <p className="mt-2 text-gray-500">
              Emails sent to {mailbox?.fullAddress} will appear here
            </p>
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {messages.map((message) => (
              <Link
                key={message.id}
                href={`/mailboxes/${mailboxId}/messages/${message.id}`}
                className={cn(
                  'flex items-start gap-4 px-8 py-4 transition-colors hover:bg-gray-50',
                  !message.isRead && 'bg-primary-50/50'
                )}
              >
                <button
                  onClick={(e) => toggleStar(message.id, e)}
                  className={cn(
                    'mt-1 shrink-0 transition-colors',
                    message.isStarred
                      ? 'text-yellow-500 hover:text-yellow-600'
                      : 'text-gray-300 hover:text-gray-400'
                  )}
                >
                  <Star className={cn('h-5 w-5', message.isStarred && 'fill-current')} />
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-4">
                    <p
                      className={cn(
                        'truncate text-sm',
                        !message.isRead ? 'font-semibold text-gray-900' : 'text-gray-700'
                      )}
                    >
                      {message.from}
                    </p>
                    <div className="flex shrink-0 items-center gap-2">
                      {message.hasAttachments && (
                        <Paperclip className="h-4 w-4 text-gray-400" />
                      )}
                      <span className="text-xs text-gray-500">
                        {formatRelativeTime(message.receivedAt)}
                      </span>
                    </div>
                  </div>
                  <p
                    className={cn(
                      'mt-0.5 truncate text-sm',
                      !message.isRead ? 'font-medium text-gray-900' : 'text-gray-600'
                    )}
                  >
                    {message.subject}
                  </p>
                  <p className="mt-1 truncate text-sm text-gray-500">{message.preview}</p>
                </div>
              </Link>
            ))}
          </div>
        )}

        {hasMore && (
          <div className="p-4 text-center">
            <Button
              variant="outline"
              onClick={() => loadMessages(page + 1)}
            >
              Load more
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
