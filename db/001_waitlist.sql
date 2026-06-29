create table if not exists waitlist_signups (
  id bigserial primary key,
  email text not null,
  source text,
  created_at timestamptz not null default now()
);

create unique index if not exists waitlist_signups_email_idx
  on waitlist_signups (email);
