-- Tables behind the deployed font chooser demo: which languages people try,
-- and what they tell us. Paste into the Supabase SQL editor once per project.
--
-- The demo is a static site with no server of ours in front of it, so the
-- browser posts straight to PostgREST with the project's anon key. That key is
-- public by design; these policies are what actually decide what a visitor can
-- do, which is: add a row to these two tables, and nothing else. In particular
-- there is no SELECT policy, so no visitor can read back what anyone else
-- (or they themselves) wrote. Read it in the Supabase dashboard, or with the
-- service role key, both of which bypass RLS.
--
-- Anyone who reads the page source can therefore post junk rows. That is the
-- price of collecting from a static site; if it becomes a problem the answer is
-- a small edge function holding a secret, not a stricter policy here.

create table if not exists public.font_demo_language_trials (
  id            bigint generated always as identity primary key,
  created_at    timestamptz not null default now(),
  -- The BCP-47 tag the user chose, e.g. 'frm-Latn'. The name and script are
  -- stored alongside so a report reads without joining anything: the chooser
  -- resolves them already, and its data isn't in this database.
  language_tag  text not null,
  language_name text,
  script_code   text,
  -- Random per browser tab; groups one visit's rows, identifies nobody.
  session_id    text
);

create table if not exists public.font_demo_feedback (
  id            bigint generated always as identity primary key,
  created_at    timestamptz not null default now(),
  -- Nullable: the two answers below are the measurement, and someone who ticks
  -- them and writes nothing has still told us the thing we most need.
  message       text,
  -- The close-out questions, and the whole reason an unmoderated test can
  -- report anything. 'yes' | 'no' | 'not_sure', then 1..5 for how sure they are
  -- the font is right. Null means they didn't answer, which is not the same as
  -- 'not_sure' and must stay distinguishable.
  found_font    text,
  confidence    smallint,
  -- Optional, and only ever used to reply to that person.
  email         text,
  -- What they had open when they wrote, so "this font is wrong" has a subject.
  language_tag  text,
  font_family   text,
  session_id    text
);

-- The close-out questions arrived after the table did, so bring an existing
-- table up to date too. Written this way the whole file stays re-runnable.
alter table public.font_demo_feedback
  add column if not exists found_font text,
  add column if not exists confidence smallint;
alter table public.font_demo_feedback alter column message drop not null;

-- Guarded because `add constraint` has no `if not exists`, and re-running the
-- file must not fail.
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'font_demo_feedback_found_font_check'
  ) then
    alter table public.font_demo_feedback
      add constraint font_demo_feedback_found_font_check
      check (found_font is null or found_font in ('yes', 'no', 'not_sure'));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'font_demo_feedback_confidence_check'
  ) then
    alter table public.font_demo_feedback
      add constraint font_demo_feedback_confidence_check
      check (confidence is null or confidence between 1 and 5);
  end if;
end $$;

-- The funnel. Without this an unmoderated test can say what languages people
-- tried and nothing about whether they got anywhere: a language pick and a
-- written note were the only two things we recorded, and neither is an outcome.
--
-- One row per thing that happened, rather than columns on a session row,
-- because the interesting sessions are the ones that stop early and a row that
-- was never written is exactly the signal we want.
create table if not exists public.font_demo_events (
  id           bigint generated always as identity primary key,
  created_at   timestamptz not null default now(),
  session_id   text,
  -- 'demo' for the open demo, 'usertest' for the study harness. The study's
  -- numbers are worthless if daily demo traffic is mixed into them.
  source       text,
  -- session_started | language_chosen | alphabet_ready | searched_more_fonts
  -- | font_chosen | gave_up
  event        text not null,
  language_tag text,
  -- Whatever that event needs to be readable later: the alphabet's origin, the
  -- font family chosen. Free text, since this is read by people, not joined on.
  detail       text
);

create index if not exists font_demo_events_session_idx
  on public.font_demo_events (session_id);
create index if not exists font_demo_events_event_idx
  on public.font_demo_events (event);

-- Which app a row came from, on the two original tables too.
alter table public.font_demo_feedback
  add column if not exists source text;
alter table public.font_demo_language_trials
  add column if not exists source text;

-- Reporting reads these by language and by date; both tables stay small, but
-- the index costs nothing and the language rollup is the whole point.
create index if not exists font_demo_language_trials_tag_idx
  on public.font_demo_language_trials (language_tag);
create index if not exists font_demo_language_trials_created_idx
  on public.font_demo_language_trials (created_at desc);
create index if not exists font_demo_feedback_created_idx
  on public.font_demo_feedback (created_at desc);

alter table public.font_demo_language_trials enable row level security;
alter table public.font_demo_feedback enable row level security;
alter table public.font_demo_events enable row level security;

-- Insert-only, for unauthenticated visitors. Dropping first makes the whole
-- file safe to re-run after an edit.
drop policy if exists anon_insert on public.font_demo_language_trials;
create policy anon_insert on public.font_demo_language_trials
  for insert to anon with check (true);

drop policy if exists anon_insert on public.font_demo_feedback;
create policy anon_insert on public.font_demo_feedback
  for insert to anon with check (true);

drop policy if exists anon_insert on public.font_demo_events;
create policy anon_insert on public.font_demo_events
  for insert to anon with check (true);

-- A rollup for reporting, read in the dashboard.
--
-- security_invoker is the load-bearing line. Without it a view runs as its
-- owner, and since Supabase grants anon SELECT on everything in `public` by
-- default, this view would hand any visitor the very rows the missing SELECT
-- policy above is there to withhold. With it, reading the view applies the
-- reader's own RLS, so anon gets nothing and the dashboard gets everything.
-- The test's headline table: did people finish, and how sure were they. Counted
-- per language, since a font that works for Latin says nothing about Khmer.
-- Rows where found_font is null are people who wrote a note without answering,
-- so they are excluded from the rate rather than counted as failures.
create or replace view public.font_demo_outcomes
  with (security_invoker = on) as
  select
    coalesce(language_tag, '(none)') as language_tag,
    count(*) filter (where found_font is not null) as answered,
    count(*) filter (where found_font = 'yes')      as found,
    count(*) filter (where found_font = 'no')       as not_found,
    count(*) filter (where found_font = 'not_sure') as unsure,
    round(
      100.0 * count(*) filter (where found_font = 'yes')
        / nullif(count(*) filter (where found_font is not null), 0)
    ) as found_pct,
    round(avg(confidence), 1) as avg_confidence,
    count(*) filter (where message is not null and message <> '') as with_comment
  from public.font_demo_feedback
  group by coalesce(language_tag, '(none)')
  order by answered desc;

-- The funnel, counted in sessions rather than events, because a person who
-- searched four times is still one person who searched. Ordered by the shape of
-- the journey, not by size, so the drop-off reads down the page.
create or replace view public.font_demo_funnel
  with (security_invoker = on) as
  select
    event,
    count(distinct session_id) as sessions,
    min(created_at) as first_seen,
    max(created_at) as last_seen
  from public.font_demo_events
  where source = 'usertest'
  group by event
  order by case event
    when 'session_started'     then 1
    when 'language_chosen'     then 2
    when 'alphabet_ready'      then 3
    when 'searched_more_fonts' then 4
    when 'font_chosen'         then 5
    when 'gave_up'             then 6
    else 7
  end;

create or replace view public.font_demo_language_counts
  with (security_invoker = on) as
  select
    language_tag,
    max(language_name) as language_name,
    max(script_code)   as script_code,
    count(*)                     as tries,
    count(distinct session_id)   as sessions,
    max(created_at)              as last_tried
  from public.font_demo_language_trials
  group by language_tag
  order by sessions desc, tries desc;
