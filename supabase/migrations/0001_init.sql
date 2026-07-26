-- ጉዳይ ገዳይ / Guday Geday schema.
--
-- Mirrors the shape of the local dev store in src/lib/db/store.ts. Apply this
-- when moving off the JSON file: `supabase db push` or paste into the SQL editor.

create extension if not exists "pgcrypto";

-- Residents. Auth is phone OTP via Supabase Auth; this holds the profile.
create table if not exists profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  phone text,
  preferred_lang text not null default 'am' check (preferred_lang in ('am', 'en')),
  created_at timestamptz not null default now()
);

-- Documents read by the OCR pipeline.
create table if not exists documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  file_name text not null,
  mime_type text not null,
  storage_path text not null,
  ocr_raw text not null,
  ocr_edited text,
  ocr_provider text not null,
  doc_type_id text,
  doc_type_label_am text not null,
  doc_type_label_en text not null,
  summary_am text not null,
  summary_en text not null,
  flags jsonb not null default '[]'::jsonb,
  parsed_fields jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists documents_user_idx on documents (user_id, created_at desc);

-- One fill session per form the user starts.
create table if not exists form_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  form_id text not null,
  values jsonb not null default '{}'::jsonb,
  status text not null default 'draft'
    check (status in ('draft', 'awaiting_payment', 'paid')),
  source_document_id uuid references documents (id) on delete set null,
  payment_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists form_sessions_user_idx
  on form_sessions (user_id, updated_at desc);

-- Telebirr charges. Escrow payments sit in 'held' until the user confirms.
create table if not exists payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  purpose text not null check (purpose in ('form_pdf', 'errand_escrow')),
  reference_id uuid not null,
  amount_etb numeric(10, 2) not null check (amount_etb > 0),
  status text not null default 'pending'
    check (status in ('pending', 'held', 'captured', 'failed', 'refunded')),
  provider text not null default 'telebirr',
  provider_ref text not null,
  mocked boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists payments_reference_idx on payments (reference_id);

create table if not exists errand_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  description text not null default '',
  kebele_office text not null,
  service_id text,
  price_etb numeric(10, 2) not null check (price_etb >= 50),
  status text not null default 'open'
    check (status in ('open', 'accepted', 'in_progress',
                     'awaiting_confirmation', 'completed', 'cancelled')),
  runner_id text,
  runner_name text,
  contact_phone text not null,
  document_ids uuid[] not null default '{}',
  form_session_ids uuid[] not null default '{}',
  payment_id uuid references payments (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists errand_tasks_status_idx on errand_tasks (status, created_at desc);

create table if not exists errand_updates (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references errand_tasks (id) on delete cascade,
  status text not null,
  note text,
  proof_path text,
  actor text not null check (actor in ('user', 'runner', 'system')),
  created_at timestamptz not null default now()
);

create index if not exists errand_updates_task_idx on errand_updates (task_id, created_at);

create table if not exists sms_log (
  id uuid primary key default gen_random_uuid(),
  recipient text not null,
  message text not null,
  mocked boolean not null default false,
  created_at timestamptz not null default now()
);

-- Row level security: a resident sees only their own rows. Runners read tasks
-- through a service-role backend route, not directly, so no runner policy here.
alter table profiles enable row level security;
alter table documents enable row level security;
alter table form_sessions enable row level security;
alter table payments enable row level security;
alter table errand_tasks enable row level security;
alter table errand_updates enable row level security;

create policy "own profile" on profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);

create policy "own documents" on documents
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "own form sessions" on form_sessions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "own payments" on payments
  for select using (auth.uid() = user_id);

create policy "own errand tasks" on errand_tasks
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "updates on own tasks" on errand_updates
  for select using (
    exists (
      select 1 from errand_tasks
      where errand_tasks.id = errand_updates.task_id
        and errand_tasks.user_id = auth.uid()
    )
  );

-- Storage buckets are private; serve files through signed URLs only.
insert into storage.buckets (id, name, public)
values ('uploads', 'uploads', false),
       ('errand-proofs', 'errand-proofs', false)
on conflict (id) do nothing;
