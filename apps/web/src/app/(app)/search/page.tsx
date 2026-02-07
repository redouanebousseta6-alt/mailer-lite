'use client';

import { useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { Spinner } from '@/components/ui/spinner';
import { formatRelativeTime, cn } from '@/lib/utils';
import { Search, Star, Paperclip } from 'lucide-react';
import type { MessageListItem, MessageListResponse } from '@mailer-lite/shared';

export default function SearchPage() {
  const [query, setQuery] = useState('');
  const [messages, setMessages] = useState<(MessageListItem & { mailboxId?: string })[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim()) return;

    setIsLoading(true);
    setHasSearched(true);

    try {
      const response = await api.get<MessageListResponse>(
        `/messages/search?query=${encodeURIComponent(query)}&page=1&limit=20`
      );
      if (response.success && response.data) {
        setMessages(response.data.messages);
        setTotal(response.data.total);
        setHasMore(response.data.hasMore);
        setPage(1);
      }
    } finally {
      setIsLoading(false);
    }
  }

  async function loadMore() {
    const nextPage = page + 1;
    const response = await api.get<MessageListResponse>(
      `/messages/search?query=${encodeURIComponent(query)}&page=${nextPage}&limit=20`
    );
    if (response.success && response.data) {
      setMessages((prev) => [...prev, ...response.data!.messages]);
      setHasMore(response.data.hasMore);
      setPage(nextPage);
    }
  }

  return (
    <div className="p-8">
      <h1 className="mb-6 text-2xl font-bold text-gray-900">Search Messages</h1>

      <form onSubmit={handleSearch} className="mb-8">
        <div className="flex gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by subject, sender, or content..."
              className="pl-10"
            />
          </div>
          <Button type="submit" disabled={isLoading || !query.trim()}>
            {isLoading ? <Spinner size="sm" className="mr-2" /> : null}
            Search
          </Button>
        </div>
      </form>

      {isLoading ? (
        <div className="flex justify-center py-12">
          <Spinner size="lg" />
        </div>
      ) : hasSearched ? (
        messages.length === 0 ? (
          <Card className="p-12 text-center">
            <Search className="mx-auto h-12 w-12 text-gray-300" />
            <h3 className="mt-4 text-lg font-medium text-gray-900">No results found</h3>
            <p className="mt-2 text-gray-500">
              Try a different search term
            </p>
          </Card>
        ) : (
          <div>
            <p className="mb-4 text-sm text-gray-500">
              Found {total} message{total !== 1 ? 's' : ''}
            </p>
            <Card className="divide-y divide-gray-100">
              {messages.map((message) => (
                <Link
                  key={message.id}
                  href={`/mailboxes/${message.mailboxId}/messages/${message.id}`}
                  className={cn(
                    'flex items-start gap-4 px-6 py-4 transition-colors hover:bg-gray-50',
                    !message.isRead && 'bg-primary-50/50'
                  )}
                >
                  <Star
                    className={cn(
                      'mt-1 h-5 w-5 shrink-0',
                      message.isStarred
                        ? 'fill-yellow-500 text-yellow-500'
                        : 'text-gray-300'
                    )}
                  />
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
            </Card>

            {hasMore && (
              <div className="mt-4 text-center">
                <Button variant="outline" onClick={loadMore}>
                  Load more
                </Button>
              </div>
            )}
          </div>
        )
      ) : (
        <Card className="p-12 text-center">
          <Search className="mx-auto h-12 w-12 text-gray-300" />
          <h3 className="mt-4 text-lg font-medium text-gray-900">Search your messages</h3>
          <p className="mt-2 text-gray-500">
            Search by subject, sender email, or message content
          </p>
        </Card>
      )}
    </div>
  );
}
