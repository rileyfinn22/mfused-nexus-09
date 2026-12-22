import { describe, expect, it } from 'vitest';
import { selectProofRecipients } from '../supabase/functions/send-proof-notification/recipients';

describe('Proof notification recipient selection', () => {
  it('sends only selected emails, not everyone in the company', () => {
    expect(selectProofRecipients(['carrie@example.com'], ['carrie@example.com', 'other@example.com'])).toEqual(['carrie@example.com']);
  });
  it('does not expand one selection to the four available company contacts', () => {
    const contacts = ['art@example.com', 'buyer@example.com', 'finance@example.com', 'owner@example.com'];
    expect(selectProofRecipients(['buyer@example.com'], contacts)).toEqual(['buyer@example.com']);
  });
  it('never falls back to all company recipients when no selection is provided', () => {
    expect(() => selectProofRecipients(undefined, ['other@example.com'])).toThrow();
    expect(() => selectProofRecipients([], ['other@example.com'])).toThrow();
  });
  it('rejects recipients from another company', () => {
    expect(() => selectProofRecipients(['outsider@example.com'], ['carrie@example.com'])).toThrow();
  });
  it('deduplicates and normalizes selected addresses', () => {
    expect(selectProofRecipients([' Carrie@example.com ', 'carrie@example.com'], ['carrie@example.com'])).toEqual(['carrie@example.com']);
  });
});
import { DEFAULT_PROOF_MESSAGE, validateArtworkMessage } from '../supabase/functions/send-proof-notification/message';
describe('Artwork email messages', () => {
  it('keeps the standard proof message when staff do not edit it', () => {
    expect(validateArtworkMessage('proof', undefined)).toBe(DEFAULT_PROOF_MESSAGE);
  });
  it('requires a written question', () => {
    expect(() => validateArtworkMessage('question', '  ')).toThrow();
  });
});
