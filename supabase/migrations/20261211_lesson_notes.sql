ALTER TABLE public.lessons ADD COLUMN IF NOT EXISTS notes_path text;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('lesson-notes', 'lesson-notes', false, 20971520, ARRAY['application/pdf'])
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = 20971520, allowed_mime_types = EXCLUDED.allowed_mime_types;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Admins manage lesson notes') THEN
    CREATE POLICY "Admins manage lesson notes" ON storage.objects FOR ALL TO authenticated
    USING (bucket_id = 'lesson-notes' AND public.has_role(auth.uid(), 'admin'))
    WITH CHECK (bucket_id = 'lesson-notes' AND public.has_role(auth.uid(), 'admin'));
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Enrolled learners read lesson notes') THEN
    CREATE POLICY "Enrolled learners read lesson notes" ON storage.objects FOR SELECT TO authenticated
    USING (
      bucket_id = 'lesson-notes' AND EXISTS (
        SELECT 1 FROM public.lessons l
        JOIN public.courses c ON c.id = l.course_id
        JOIN public.enrollments e ON e.course_id = l.course_id
        WHERE l.notes_path = name AND l.is_published = true AND c.is_published = true
          AND e.user_id = auth.uid() AND e.status <> 'removed'
      )
    );
  END IF;
END $$;
