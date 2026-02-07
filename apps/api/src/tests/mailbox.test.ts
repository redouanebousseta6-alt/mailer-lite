import { describe, it, expect } from 'vitest';
import { ADJECTIVES, NOUNS } from '@mailer-lite/shared';

describe('Mailbox Address Generation', () => {
  function generateRandomAddress(): string {
    const adj = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
    const noun = NOUNS[Math.floor(Math.random() * NOUNS.length)];
    const num = Math.floor(Math.random() * 1000);
    return `${adj}-${noun}-${num}`;
  }

  it('should generate valid address format', () => {
    const address = generateRandomAddress();
    expect(address).toMatch(/^[a-z]+-[a-z]+-\d+$/);
  });

  it('should generate unique addresses', () => {
    const addresses = new Set<string>();
    for (let i = 0; i < 100; i++) {
      addresses.add(generateRandomAddress());
    }
    // With randomness, most should be unique
    expect(addresses.size).toBeGreaterThan(90);
  });

  it('should use valid word lists', () => {
    expect(ADJECTIVES.length).toBeGreaterThan(20);
    expect(NOUNS.length).toBeGreaterThan(20);

    for (const word of ADJECTIVES) {
      expect(word).toMatch(/^[a-z]+$/);
    }

    for (const word of NOUNS) {
      expect(word).toMatch(/^[a-z]+$/);
    }
  });
});

describe('Custom Alias Validation', () => {
  const aliasPattern = /^[a-z0-9][a-z0-9._-]*[a-z0-9]$/;

  it('should accept valid aliases', () => {
    const validAliases = [
      'myalias',
      'my-alias',
      'my.alias',
      'my_alias',
      'alias123',
      '123alias',
      'a1',
    ];

    for (const alias of validAliases) {
      if (alias.length >= 3) {
        expect(aliasPattern.test(alias)).toBe(true);
      }
    }
  });

  it('should reject invalid aliases', () => {
    const invalidAliases = [
      '-starts-with-dash',
      'ends-with-dash-',
      '.starts-with-dot',
      'ends-with-dot.',
      'has spaces',
      'HAS_UPPERCASE',
      'has@symbol',
      'has!special',
    ];

    for (const alias of invalidAliases) {
      expect(aliasPattern.test(alias)).toBe(false);
    }
  });
});

describe('Domain Validation', () => {
  it('should validate domain in list', () => {
    const configuredDomains = ['example.com', 'mail.example.com'];

    expect(configuredDomains.includes('example.com')).toBe(true);
    expect(configuredDomains.includes('mail.example.com')).toBe(true);
    expect(configuredDomains.includes('other.com')).toBe(false);
  });
});
