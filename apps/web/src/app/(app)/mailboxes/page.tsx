'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { useWebSocket } from '@/hooks/use-websocket';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { formatRelativeTime } from '@/lib/utils';
import { Inbox, Plus, Copy, Check, Trash2 } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import type { MailboxResponse, MessageListItem } from '@mailer-lite/shared';

export default function MailboxesPage() {
  const [mailboxes, setMailboxes] = useState<MailboxResponse[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleNewMessage = useCallback((mailboxId: string, message: MessageListItem) => {
    setMailboxes((prev) =>
      prev.map((m) =>
        m.id === mailboxId
          ? { ...m, messageCount: m.messageCount + 1, unreadCount: m.unreadCount + 1 }
          : m
      )
    );
    toast({
      title: 'New email received',
      description: `From: ${message.from}`,
      variant: 'success',
    });
  }, []);

  const { subscribe } = useWebSocket({ onNewMessage: handleNewMessage });

  useEffect(() => {
    loadMailboxes();
  }, []);

  useEffect(() => {
    // Subscribe to all mailboxes for real-time updates
    mailboxes.forEach((m) => subscribe(m.id));
  }, [mailboxes, subscribe]);

  async function loadMailboxes() {
    try {
      const response = await api.get<{ mailboxes: MailboxResponse[] }>('/mailboxes');
      if (response.success && response.data) {
        setMailboxes(response.data.mailboxes);
      }
    } finally {
      setIsLoading(false);
    }
  }

  async function copyToClipboard(mailbox: MailboxResponse) {
    await navigator.clipboard.writeText(mailbox.fullAddress);
    setCopiedId(mailbox.id);
    setTimeout(() => setCopiedId(null), 2000);
  }

  async function deleteMailbox(id: string) {
    if (!confirm('Delete this mailbox and all its messages?')) return;

    const response = await api.delete(`/mailboxes/${id}`);
    if (response.success) {
      setMailboxes((prev) => prev.filter((m) => m.id !== id));
      toast({ title: 'Mailbox deleted', variant: 'success' });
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
    <div className="p-8">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Mailboxes</h1>
          <p className="mt-1 text-gray-500">Manage your email addresses</p>
        </div>
        <Link href="/mailboxes/new">
          <Button>
            <Plus className="mr-2 h-4 w-4" />
            New Mailbox
          </Button>
        </Link>
      </div>

      {mailboxes.length === 0 ? (
        <Card className="p-12 text-center">
          <Inbox className="mx-auto h-12 w-12 text-gray-400" />
          <h3 className="mt-4 text-lg font-medium text-gray-900">No mailboxes yet</h3>
          <p className="mt-2 text-gray-500">Create your first mailbox to start receiving emails</p>
          <Link href="/mailboxes/new" className="mt-6 inline-block">
            <Button>
              <Plus className="mr-2 h-4 w-4" />
              Create Mailbox
            </Button>
          </Link>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {mailboxes.map((mailbox) => (
            <Card key={mailbox.id} className="p-6 hover:shadow-md transition-shadow">
              <div className="flex items-start justify-between">
                <div className="min-w-0 flex-1">
                  {mailbox.label && (
                    <p className="text-sm font-medium text-gray-900">{mailbox.label}</p>
                  )}
                  <p className="mt-1 truncate text-sm text-gray-600">{mailbox.fullAddress}</p>
                </div>
                <div className="flex gap-1">
                  <button
                    onClick={() => copyToClipboard(mailbox)}
                    className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
                    title="Copy address"
                  >
                    {copiedId === mailbox.id ? (
                      <Check className="h-4 w-4 text-green-500" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                  </button>
                  <button
                    onClick={() => deleteMailbox(mailbox.id)}
                    className="rounded-lg p-2 text-gray-400 hover:bg-red-50 hover:text-red-600"
                    title="Delete mailbox"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="mt-4 flex items-center gap-4">
                <div className="flex items-center gap-1.5">
                  <div className="flex h-6 w-6 items-center justify-center rounded-full bg-gray-100 text-xs font-medium text-gray-600">
                    {mailbox.messageCount}
                  </div>
                  <span className="text-sm text-gray-500">messages</span>
                </div>
                {mailbox.unreadCount > 0 && (
                  <div className="flex items-center gap-1.5">
                    <div className="flex h-6 w-6 items-center justify-center rounded-full bg-primary-100 text-xs font-medium text-primary-600">
                      {mailbox.unreadCount}
                    </div>
                    <span className="text-sm text-gray-500">unread</span>
                  </div>
                )}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-gray-100 pt-4">
                <span className="text-xs text-gray-400">
                  Created {formatRelativeTime(mailbox.createdAt)}
                </span>
                <Link
                  href={`/mailboxes/${mailbox.id}`}
                  className="text-sm font-medium text-primary-600 hover:text-primary-700"
                >
                  View inbox →
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
