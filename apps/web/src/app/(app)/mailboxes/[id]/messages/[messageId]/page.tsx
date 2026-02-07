'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Spinner } from '@/components/ui/spinner';
import { formatBytes, cn } from '@/lib/utils';
import { toast } from '@/hooks/use-toast';
import {
  ArrowLeft,
  Star,
  Trash2,
  Download,
  Paperclip,
  Mail,
  Calendar,
  FileText,
} from 'lucide-react';
import type { MessageDetail } from '@mailer-lite/shared';

export default function MessageDetailPage() {
  const params = useParams();
  const router = useRouter();
  const mailboxId = params.id as string;
  const messageId = params.messageId as string;

  const [message, setMessage] = useState<MessageDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [showHtml, setShowHtml] = useState(true);

  useEffect(() => {
    loadMessage();
  }, [messageId]);

  async function loadMessage() {
    try {
      const response = await api.get<{ message: MessageDetail }>(`/messages/${messageId}`);
      if (response.success && response.data) {
        setMessage(response.data.message);
        // Default to HTML if available
        setShowHtml(!!response.data.message.html);
      }
    } finally {
      setIsLoading(false);
    }
  }

  async function toggleStar() {
    if (!message) return;
    const response = await api.post<{ isStarred: boolean }>(`/messages/${messageId}/star`);
    if (response.success && response.data) {
      setMessage((prev) => prev ? { ...prev, isStarred: response.data!.isStarred } : null);
    }
  }

  async function deleteMessage() {
    if (!confirm('Delete this message permanently?')) return;

    const response = await api.delete(`/messages/${messageId}`);
    if (response.success) {
      toast({ title: 'Message deleted', variant: 'success' });
      router.push(`/mailboxes/${mailboxId}`);
    }
  }

  async function downloadAttachment(attachmentId: string, filename: string) {
    const response = await api.get<{ url: string }>(`/attachments/${attachmentId}/download`);
    if (response.success && response.data) {
      // Open in new tab or trigger download
      const link = document.createElement('a');
      link.href = response.data.url;
      link.download = filename;
      link.target = '_blank';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  }

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <Spinner size="lg" />
      </div>
    );
  }

  if (!message) {
    return (
      <div className="flex h-full flex-col items-center justify-center">
        <Mail className="h-12 w-12 text-gray-300" />
        <h3 className="mt-4 text-lg font-medium text-gray-900">Message not found</h3>
        <Link href={`/mailboxes/${mailboxId}`} className="mt-4">
          <Button variant="outline">Back to inbox</Button>
        </Link>
      </div>
    );
  }

  const formattedDate = new Date(message.receivedAt).toLocaleString();

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="border-b border-gray-200 bg-white px-8 py-4">
        <Link
          href={`/mailboxes/${mailboxId}`}
          className="mb-4 inline-flex items-center gap-2 text-sm text-gray-600 hover:text-gray-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to inbox
        </Link>
        <div className="flex items-start justify-between">
          <h1 className="text-xl font-bold text-gray-900">{message.subject}</h1>
          <div className="flex items-center gap-2">
            <button
              onClick={toggleStar}
              className={cn(
                'rounded-lg p-2 transition-colors',
                message.isStarred
                  ? 'text-yellow-500 hover:bg-yellow-50'
                  : 'text-gray-400 hover:bg-gray-100'
              )}
            >
              <Star className={cn('h-5 w-5', message.isStarred && 'fill-current')} />
            </button>
            <button
              onClick={deleteMessage}
              className="rounded-lg p-2 text-gray-400 hover:bg-red-50 hover:text-red-600"
            >
              <Trash2 className="h-5 w-5" />
            </button>
          </div>
        </div>
      </div>

      {/* Message content */}
      <div className="flex-1 overflow-auto p-8">
        {/* Metadata */}
        <Card className="mb-6 p-6">
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary-100 text-primary-600">
                <Mail className="h-5 w-5" />
              </div>
              <div>
                <p className="font-medium text-gray-900">{message.from}</p>
                <p className="text-sm text-gray-500">To: {message.to}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 text-sm text-gray-500">
              <Calendar className="h-4 w-4" />
              {formattedDate}
            </div>
            <div className="text-sm text-gray-500">
              Size: {formatBytes(message.sizeBytes)}
            </div>
          </div>
        </Card>

        {/* Attachments */}
        {message.attachments.length > 0 && (
          <Card className="mb-6 p-6">
            <h3 className="mb-4 flex items-center gap-2 font-medium text-gray-900">
              <Paperclip className="h-5 w-5" />
              Attachments ({message.attachments.length})
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              {message.attachments.map((attachment) => (
                <button
                  key={attachment.id}
                  onClick={() => downloadAttachment(attachment.id, attachment.filename)}
                  className="flex items-center gap-3 rounded-lg border border-gray-200 p-3 text-left transition-colors hover:bg-gray-50"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-gray-100">
                    <FileText className="h-5 w-5 text-gray-500" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-gray-900">
                      {attachment.filename}
                    </p>
                    <p className="text-xs text-gray-500">{formatBytes(attachment.sizeBytes)}</p>
                  </div>
                  <Download className="h-4 w-4 shrink-0 text-gray-400" />
                </button>
              ))}
            </div>
          </Card>
        )}

        {/* Content toggle */}
        {message.html && message.text && (
          <div className="mb-4 flex gap-2">
            <Button
              variant={showHtml ? 'default' : 'outline'}
              size="sm"
              onClick={() => setShowHtml(true)}
            >
              HTML
            </Button>
            <Button
              variant={!showHtml ? 'default' : 'outline'}
              size="sm"
              onClick={() => setShowHtml(false)}
            >
              Plain Text
            </Button>
          </div>
        )}

        {/* Body */}
        <Card className="p-6">
          {showHtml && message.html ? (
            <div
              className="prose max-w-none"
              dangerouslySetInnerHTML={{ __html: message.html }}
            />
          ) : (
            <pre className="whitespace-pre-wrap font-sans text-sm text-gray-700">
              {message.text || 'No text content'}
            </pre>
          )}
        </Card>
      </div>
    </div>
  );
}
