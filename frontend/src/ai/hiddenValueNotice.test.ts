import { describe, expect, it } from 'vitest';
import { CREDENTIAL_HIDDEN_MARKER, CREDENTIAL_HIDDEN_NOTICE, hasHiddenCredential } from './hiddenValueNotice';

describe('hasHiddenCredential', () => {
  it('detects the server marker in strings and nested arguments only', () => {
    expect(hasHiddenCredential(`Password: ${CREDENTIAL_HIDDEN_MARKER}`)).toBe(true);
    expect(hasHiddenCredential(null, [{ body: `PIN ${CREDENTIAL_HIDDEN_MARKER}` }])).toBe(true);
    expect(hasHiddenCredential('Seminar 15:00 – 16:30, Room 2.14', { title: 'Lab meeting', n: 3 }, null, undefined)).toBe(false);
  });

  it('does not claim that every sensitive value was found', () => {
    expect(CREDENTIAL_HIDDEN_NOTICE).not.toMatch(/all|every|guarantee/i);
  });
});
