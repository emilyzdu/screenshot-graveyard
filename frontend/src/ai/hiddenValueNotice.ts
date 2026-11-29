// Phase 5A.3a: the server replaces recognisable credential values in AI-written
// text with this exact marker. The notice is shown only when the marker is
// present, so it reflects what actually happened; it never claims that every
// sensitive value was found.
export const CREDENTIAL_HIDDEN_MARKER = '[credential hidden]';
export const CREDENTIAL_HIDDEN_NOTICE =
  'Sensitive credential values were hidden from AI-generated content. Review the details before approving.';

export function hasHiddenCredential(...values: unknown[]): boolean {
  return values.some((value) => {
    if (typeof value === 'string') return value.includes(CREDENTIAL_HIDDEN_MARKER);
    if (value && typeof value === 'object') return hasHiddenCredential(...Object.values(value as Record<string, unknown>));
    return false;
  });
}
