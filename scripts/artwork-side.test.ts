import { describe, expect, it } from 'vitest';
import { artworkSide } from '../src/lib/artworkSide';

describe('artwork approval sides', () => {
  it('allows separate front and back files on one SKU', () => {
    expect(artworkSide('VNY-FP-CrudeBoys-AIO-2g-MangoZ-2026.09.03.pdf')).toBe('front');
    expect(artworkSide('VNY-FP-CrudeBoys-AIO-2g-Back-2026.09.08.pdf')).toBe('back');
  });

  it('treats dated replacements without a back marker as the same front side', () => {
    expect(artworkSide('NY-Fire-Blue Dream-2G-PRINT-2026.01.29.pdf')).toBe('front');
    expect(artworkSide('NY-Fire-BlueDream-1pk-PRINT-2026.04.06.pdf')).toBe('front');
  });

  it('recognizes reverse and verso as back-side names', () => {
    expect(artworkSide('Label reverse v2.pdf')).toBe('back');
    expect(artworkSide('Label_verso_v3.pdf')).toBe('back');
  });
});
