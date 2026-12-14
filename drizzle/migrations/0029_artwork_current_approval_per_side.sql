CREATE OR REPLACE FUNCTION public.artwork_file_side(_filename text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN lower(COALESCE(_filename, '')) ~ '(^|[^a-z])(back|reverse|verso)([^a-z]|$)' THEN 'back'
    ELSE 'front'
  END;
$$;

WITH ranked AS (
  SELECT
    af.id,
    ROW_NUMBER() OVER (
      PARTITION BY
        af.company_id,
        af.sku,
        COALESCE(af.artwork_type, 'vibe_proof'),
        public.artwork_file_side(af.filename)
      ORDER BY af.approved_at DESC NULLS LAST, af.created_at DESC, af.id DESC
    ) AS version_recency
  FROM public.artwork_files af
  WHERE af.is_approved = true
),
archived AS (
  INSERT INTO public.rejected_artwork_files (
    original_artwork_id,
    company_id,
    sku,
    filename,
    artwork_url,
    preview_url,
    notes,
    rejection_reason,
    rejected_by,
    rejected_at,
    original_created_at,
    artwork_type
  )
  SELECT
    af.id,
    af.company_id,
    af.sku,
    af.filename,
    af.artwork_url,
    af.preview_url,
    af.notes,
    'Archived (replaced by newer approved ' || public.artwork_file_side(af.filename) || ' proof)',
    af.approved_by,
    now(),
    af.created_at,
    af.artwork_type
  FROM ranked r
  JOIN public.artwork_files af ON af.id = r.id
  WHERE r.version_recency > 1
  RETURNING original_artwork_id
)
DELETE FROM public.artwork_files af
USING archived
WHERE af.id = archived.original_artwork_id;

CREATE OR REPLACE FUNCTION public.archive_superseded_artwork_side()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _side text;
BEGIN
  IF NEW.is_approved IS NOT TRUE THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.is_approved IS TRUE THEN
    RETURN NEW;
  END IF;

  _side := public.artwork_file_side(NEW.filename);

  -- Serialize approvals for one company/SKU/type/side so simultaneous approvals
  -- cannot both survive the uniqueness check.
  PERFORM pg_advisory_xact_lock(
    hashtextextended(
      NEW.company_id::text || '|' || NEW.sku || '|' ||
      COALESCE(NEW.artwork_type, 'vibe_proof') || '|' || _side,
      0
    )
  );

  WITH archived AS (
    INSERT INTO public.rejected_artwork_files (
      original_artwork_id,
      company_id,
      sku,
      filename,
      artwork_url,
      preview_url,
      notes,
      rejection_reason,
      rejected_by,
      rejected_at,
      original_created_at,
      artwork_type
    )
    SELECT
      af.id,
      af.company_id,
      af.sku,
      af.filename,
      af.artwork_url,
      af.preview_url,
      af.notes,
      'Archived (replaced by newer approved ' || _side || ' proof)',
      NEW.approved_by,
      now(),
      af.created_at,
      af.artwork_type
    FROM public.artwork_files af
    WHERE af.company_id = NEW.company_id
      AND af.sku = NEW.sku
      AND COALESCE(af.artwork_type, 'vibe_proof') = COALESCE(NEW.artwork_type, 'vibe_proof')
      AND public.artwork_file_side(af.filename) = _side
      AND af.is_approved = true
      AND af.id <> NEW.id
    RETURNING original_artwork_id
  )
  DELETE FROM public.artwork_files af
  USING archived
  WHERE af.id = archived.original_artwork_id;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_archive_superseded_artwork_side ON public.artwork_files;
CREATE TRIGGER trg_archive_superseded_artwork_side
BEFORE INSERT OR UPDATE OF is_approved ON public.artwork_files
FOR EACH ROW
EXECUTE FUNCTION public.archive_superseded_artwork_side();

CREATE UNIQUE INDEX artwork_files_one_approved_side_per_sku
ON public.artwork_files (
  company_id,
  sku,
  (COALESCE(artwork_type, 'vibe_proof')),
  (public.artwork_file_side(filename))
)
WHERE is_approved = true;

REVOKE EXECUTE ON FUNCTION public.artwork_file_side(text) FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.archive_superseded_artwork_side() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.artwork_file_side(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.archive_superseded_artwork_side() TO service_role;