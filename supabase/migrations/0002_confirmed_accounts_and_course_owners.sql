begin;

create or replace function public.has_confirmed_email()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from auth.users
    where id = auth.uid() and email_confirmed_at is not null
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_confirmed_email() and exists (
    select 1 from public.profiles where id = auth.uid() and role = 'admin'
  );
$$;

-- The admin panel already uses this directory and invitation list.
alter table public.profiles add column if not exists email text;
update public.profiles as p
set email = u.email
from auth.users as u
where p.id = u.id and p.email is distinct from u.email;

create table if not exists public.admin_invites (
  email text primary key,
  invited_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.admin_invites enable row level security;
grant select, insert, update, delete on public.admin_invites to authenticated;
create policy admin_invites_manage on public.admin_invites
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy admin_invites_require_admin on public.admin_invites
  as restrictive for all using (public.is_admin()) with check (public.is_admin());

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  invited_email text;
begin
  delete from public.admin_invites where email = lower(new.email)
    returning email into invited_email;

  insert into public.profiles (id, email, first_name, last_name, birthday, role)
  values (
    new.id,
    new.email,
    new.raw_user_meta_data ->> 'first_name',
    new.raw_user_meta_data ->> 'last_name',
    nullif(new.raw_user_meta_data ->> 'birthday', '')::date,
    case when invited_email is null then 'user' else 'admin' end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create function public.sync_profile_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles set email = new.email where id = new.id;
  return new;
end;
$$;

create trigger on_auth_email_updated
  after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function public.sync_profile_email();

create or replace function public.guard_profile_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role is distinct from old.role and auth.uid() is not null and not public.is_admin() then
    raise exception 'Only admins can change a profile role';
  end if;
  if new.email is distinct from old.email and new.email is distinct from
      (select email from auth.users where id = new.id) then
    raise exception 'Profile email must match the account email';
  end if;
  return new;
end;
$$;

create policy profiles_require_confirmed_email on public.profiles
  as restrictive for all using (public.has_confirmed_email()) with check (public.has_confirmed_email());
drop policy if exists profiles_insert on public.profiles;
create policy profiles_created_by_auth on public.profiles as restrictive for insert with check (false);

do $$
begin
  if to_regclass('public.contact_messages') is not null then
    create policy contact_messages_require_confirmed_email on public.contact_messages
      as restrictive for all using (public.has_confirmed_email()) with check (public.has_confirmed_email());
  end if;
end;
$$;

alter table public.courses add column owner_id uuid
  references public.profiles (id) on delete set null;
create index courses_owner_idx on public.courses (owner_id);

-- 0001 names the bootstrap admin for these four original courses.
-- Keep all other legacy rows unassigned until their owner is verified.
update public.courses as c
set owner_id = p.id
from auth.users as u join public.profiles as p on p.id = u.id
where lower(u.email) = 'tigran@getstarshunt.com'
  and u.email_confirmed_at is not null and p.role = 'admin'
  and c.id in (
    'aa000000-0000-0000-0000-000000000001',
    'aa000000-0000-0000-0000-000000000002',
    'aa000000-0000-0000-0000-000000000003',
    'aa000000-0000-0000-0000-000000000004'
  );

alter table public.courses alter column owner_id set default auth.uid();

grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.courses, public.subcourses,
  public.quizzes, public.quiz_questions to authenticated;
grant select, insert on public.quiz_results to authenticated;

drop policy if exists courses_read on public.courses;
drop policy if exists courses_admin on public.courses;
drop policy if exists subcourses_read on public.subcourses;
drop policy if exists subcourses_admin on public.subcourses;
drop policy if exists quizzes_read on public.quizzes;
drop policy if exists quizzes_admin on public.quizzes;
drop policy if exists quiz_questions_read on public.quiz_questions;
drop policy if exists quiz_questions_admin on public.quiz_questions;

-- Restrictive policies also limit access on installations with additional policies.
create policy courses_access on public.courses as restrictive for all
  using (public.has_confirmed_email() and (not public.is_admin() or owner_id = auth.uid()))
  with check (public.is_admin() and owner_id = auth.uid());
create policy courses_read_confirmed on public.courses for select to authenticated using (true);
create policy courses_manage_owned on public.courses for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy courses_delete_requires_admin on public.courses as restrictive for delete using (public.is_admin());

-- An admin can see a parent through RLS only if they own its course.
create policy subcourses_access on public.subcourses as restrictive for all
  using (exists (select 1 from public.courses where id = course_id))
  with check (public.is_admin() and exists (select 1 from public.courses where id = course_id));
create policy subcourses_read_confirmed on public.subcourses for select to authenticated using (true);
create policy subcourses_manage_owned on public.subcourses for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy subcourses_delete_requires_admin on public.subcourses as restrictive for delete using (public.is_admin());

create policy quizzes_access on public.quizzes as restrictive for all
  using (
    exists (select 1 from public.courses where id = course_id)
    or exists (select 1 from public.subcourses where id = subcourse_id)
  )
  with check (public.is_admin() and (
    exists (select 1 from public.courses where id = course_id)
    or exists (select 1 from public.subcourses where id = subcourse_id)
  ));
create policy quizzes_read_confirmed on public.quizzes for select to authenticated using (true);
create policy quizzes_manage_owned on public.quizzes for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy quizzes_delete_requires_admin on public.quizzes as restrictive for delete using (public.is_admin());

create policy quiz_questions_access on public.quiz_questions as restrictive for all
  using (exists (select 1 from public.quizzes where id = quiz_id))
  with check (public.is_admin() and exists (select 1 from public.quizzes where id = quiz_id));
create policy quiz_questions_read_confirmed on public.quiz_questions for select to authenticated using (true);
create policy quiz_questions_manage_owned on public.quiz_questions for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy quiz_questions_delete_requires_admin on public.quiz_questions as restrictive for delete using (public.is_admin());

create policy quiz_results_course_access on public.quiz_results as restrictive for all
  using (exists (select 1 from public.courses where id = course_id))
  with check (
    exists (select 1 from public.courses where id = quiz_results.course_id)
    and exists (
      select 1 from public.quizzes as q
      left join public.subcourses as s on s.id = q.subcourse_id
      where q.id = quiz_results.quiz_id
        and coalesce(q.course_id, s.course_id) = quiz_results.course_id
        and q.subcourse_id is not distinct from quiz_results.subcourse_id
    )
  );

commit;
