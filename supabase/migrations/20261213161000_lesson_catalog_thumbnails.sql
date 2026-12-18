-- A public course outline must not expose the unlisted YouTube video IDs.
ALTER TABLE public.lessons
  ADD COLUMN IF NOT EXISTS thumbnail_url text,
  ADD COLUMN IF NOT EXISTS thumbnail_path text;

CREATE OR REPLACE FUNCTION public.list_public_course_lessons(p_course_id uuid)
RETURNS TABLE (
  id uuid,
  title text,
  module_title text,
  duration_seconds integer,
  thumbnail_url text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT l.id, l.title, l.module_title, l.duration_seconds, l.thumbnail_url
  FROM public.lessons AS l
  JOIN public.courses AS c ON c.id = l.course_id
  WHERE l.course_id = p_course_id
    AND l.is_published = true
    AND c.is_published = true
  ORDER BY l.position, l.created_at, l.id;
$$;

REVOKE ALL ON FUNCTION public.list_public_course_lessons(uuid) FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.list_public_course_lessons(uuid) TO anon, authenticated;

-- Replacing a lesson image should reclaim its previous Storage object.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects'
      AND policyname = 'Admins delete course thumbnails'
  ) THEN
    CREATE POLICY "Admins delete course thumbnails"
    ON storage.objects FOR DELETE TO authenticated
    USING (bucket_id = 'course-thumbnails' AND public.has_role(auth.uid(), 'admin'));
  END IF;
END $$;
