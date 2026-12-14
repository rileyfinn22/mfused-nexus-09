export type ArtworkSide = 'front' | 'back';

/**
 * Production artwork is versioned per side. A missing side marker means front;
 * back, reverse, and verso are equivalent names for the reverse side.
 */
export function artworkSide(filename: string | null | undefined): ArtworkSide {
  return /(^|[^a-z])(back|reverse|verso)([^a-z]|$)/i.test(filename || '') ? 'back' : 'front';
}
