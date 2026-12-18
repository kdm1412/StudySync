-- Admins can delete any enrollment
create policy "Admins can delete any enrollment"
on "public"."enrollments"
as PERMISSIVE
for DELETE
to authenticated
using (
  exists (
    select 1 from public.user_roles
    where user_id = auth.uid()
    and role = 'admin'
  )
);
