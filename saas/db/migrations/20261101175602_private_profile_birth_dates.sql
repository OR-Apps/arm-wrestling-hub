-- Store an optional account birth date independently of phone contacts and historical tournament eligibility snapshots.
create table app.user_birth_dates (
 user_id uuid primary key references app.users(id),
 birth_date date check (birth_date is null or (isfinite(birth_date) and birth_date >= date '0001-01-01' and birth_date <= current_date)),
 updated_at timestamptz not null default now()
);
alter table app.user_birth_dates enable row level security;
-- Account settings stay self-only, including for administrators; support sessions cannot read or edit this private account field.
create policy birth_dates_self on app.user_birth_dates for all to app_runtime
 using(user_id=private.actor_id() and private.active_actor() and nullif(current_setting('app.support_id',true),'') is null)
 with check(user_id=private.actor_id() and private.active_actor() and nullif(current_setting('app.support_id',true),'') is null);
revoke all on app.user_birth_dates from public,anon,authenticated;
grant select,insert,update on app.user_birth_dates to app_runtime;
