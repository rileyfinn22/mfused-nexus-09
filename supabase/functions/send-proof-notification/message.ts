export const DEFAULT_PROOF_MESSAGE = "VibePKG has uploaded proofs for your review. Please review and approve them, or let us know if something needs to change.";

export function validateArtworkMessage(type: 'proof' | 'question', value: unknown): string {
  if (value === undefined && type === 'proof') return DEFAULT_PROOF_MESSAGE;
  if (typeof value !== 'string' || !value.trim()) throw new Error('Message is required');
  if (value.trim().length > 5000) throw new Error('Message must be 5,000 characters or fewer');
  return value.trim();
}