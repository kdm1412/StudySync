-- Add removed_at column to track when access was removed
alter table public.enrollments add column removed_at timestamptz;

-- Update RLS policy for delete to allow soft delete (update status)
create policy "Admins can update enrollment status"
on public.enrollments
as PERMISSIVE
for UPDATE
to authenticated
using (
  exists (
    select 1 from public.user_roles
    where user_id = auth.uid()
    and role = 'admin'
  )
)
with check (
  exists (
    select 1 from public.user_roles
    where user_id = auth.uid()
    and role = 'admin'
  )
);
