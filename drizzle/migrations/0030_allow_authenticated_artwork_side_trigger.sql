REVOKE EXECUTE ON FUNCTION public.artwork_file_side(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.artwork_file_side(text) TO authenticated, service_role;