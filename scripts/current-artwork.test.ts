import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const builder: any = {};
  builder.select = vi.fn(() => builder);
  builder.eq = vi.fn(() => builder);
  builder.in = vi.fn(() => builder);
  builder.order = vi.fn(async () => ({ data: [], error: null }));
  return { builder, from: vi.fn(() => builder) };
});

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: mocks.from },
}));

import { fetchCurrentApprovedArtwork } from '../src/lib/currentArtwork';

describe('current approved artwork', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('excludes unapproved historical uploads', async () => {
    await fetchCurrentApprovedArtwork('company-1', ['SKU-1']);
    expect(mocks.builder.eq).toHaveBeenCalledWith('is_approved', true);
  });

  it('limits files to the order company and product SKUs', async () => {
    await fetchCurrentApprovedArtwork('company-1', ['SKU-1', 'SKU-2']);
    expect(mocks.from).toHaveBeenCalledWith('artwork_files');
    expect(mocks.builder.eq).toHaveBeenCalledWith('company_id', 'company-1');
    expect(mocks.builder.in).toHaveBeenCalledWith('sku', ['SKU-1', 'SKU-2']);
  });
});
