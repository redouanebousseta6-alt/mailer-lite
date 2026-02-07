'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { toast } from '@/hooks/use-toast';
import { ArrowLeft, Shuffle } from 'lucide-react';
import Link from 'next/link';
import type { MailboxResponse } from '@mailer-lite/shared';

export default function NewMailboxPage() {
  const router = useRouter();
  const [domains, setDomains] = useState<string[]>([]);
  const [selectedDomain, setSelectedDomain] = useState('');
  const [customAlias, setCustomAlias] = useState('');
  const [label, setLabel] = useState('');
  const [useCustom, setUseCustom] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    loadDomains();
  }, []);

  async function loadDomains() {
    const response = await api.get<{ domains: string[] }>('/mailboxes/domains');
    if (response.success && response.data) {
      setDomains(response.data.domains);
      if (response.data.domains.length > 0) {
        setSelectedDomain(response.data.domains[0]);
      }
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      const response = await api.post<{ mailbox: MailboxResponse }>('/mailboxes', {
        domain: selectedDomain,
        label: label || undefined,
        customAlias: useCustom && customAlias ? customAlias : undefined,
      });

      if (response.success && response.data) {
        toast({
          title: 'Mailbox created',
          description: response.data.mailbox.fullAddress,
          variant: 'success',
        });
        router.push(`/mailboxes/${response.data.mailbox.id}`);
      } else {
        setError(response.error?.message || 'Failed to create mailbox');
      }
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="p-8">
      <Link
        href="/mailboxes"
        className="mb-6 inline-flex items-center gap-2 text-sm text-gray-600 hover:text-gray-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to mailboxes
      </Link>

      <Card className="max-w-lg">
        <CardHeader>
          <CardTitle>Create New Mailbox</CardTitle>
          <CardDescription>
            Generate a new email address to receive messages
          </CardDescription>
        </CardHeader>
        <form onSubmit={handleSubmit}>
          <CardContent className="space-y-6">
            {error && (
              <div className="rounded-lg bg-red-50 p-3 text-sm text-red-600">
                {error}
              </div>
            )}

            {/* Domain selection */}
            <div className="space-y-2">
              <label className="text-sm font-medium">Domain</label>
              <select
                value={selectedDomain}
                onChange={(e) => setSelectedDomain(e.target.value)}
                className="flex h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm focus:border-primary-500 focus:ring-2 focus:ring-primary-500"
              >
                {domains.map((domain) => (
                  <option key={domain} value={domain}>
                    @{domain}
                  </option>
                ))}
              </select>
            </div>

            {/* Address type toggle */}
            <div className="space-y-3">
              <label className="text-sm font-medium">Address Type</label>
              <div className="flex gap-4">
                <label className="flex items-center gap-2">
                  <input
                    type="radio"
                    checked={!useCustom}
                    onChange={() => setUseCustom(false)}
                    className="h-4 w-4 text-primary-600"
                  />
                  <span className="text-sm">Random address</span>
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="radio"
                    checked={useCustom}
                    onChange={() => setUseCustom(true)}
                    className="h-4 w-4 text-primary-600"
                  />
                  <span className="text-sm">Custom alias</span>
                </label>
              </div>
            </div>

            {/* Custom alias input */}
            {useCustom && (
              <div className="space-y-2">
                <label className="text-sm font-medium">Custom Alias</label>
                <div className="flex items-center gap-2">
                  <Input
                    value={customAlias}
                    onChange={(e) => setCustomAlias(e.target.value.toLowerCase())}
                    placeholder="my-alias"
                    pattern="^[a-z0-9][a-z0-9._-]*[a-z0-9]$"
                    minLength={3}
                    maxLength={64}
                  />
                  <span className="text-gray-500">@{selectedDomain}</span>
                </div>
                <p className="text-xs text-gray-500">
                  3-64 characters, lowercase letters, numbers, dots, hyphens, underscores
                </p>
              </div>
            )}

            {!useCustom && (
              <div className="flex items-center gap-2 rounded-lg bg-gray-50 p-4">
                <Shuffle className="h-5 w-5 text-gray-400" />
                <div>
                  <p className="text-sm font-medium">Random address will be generated</p>
                  <p className="text-xs text-gray-500">
                    Example: swift-forest-123@{selectedDomain}
                  </p>
                </div>
              </div>
            )}

            {/* Optional label */}
            <div className="space-y-2">
              <label className="text-sm font-medium">
                Label <span className="text-gray-400">(optional)</span>
              </label>
              <Input
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="e.g., Newsletter signups"
                maxLength={100}
              />
              <p className="text-xs text-gray-500">
                A friendly name to help you remember what this mailbox is for
              </p>
            </div>
          </CardContent>
          <CardFooter className="flex gap-3">
            <Button type="submit" disabled={isLoading}>
              {isLoading ? 'Creating...' : 'Create Mailbox'}
            </Button>
            <Link href="/mailboxes">
              <Button type="button" variant="outline">
                Cancel
              </Button>
            </Link>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
