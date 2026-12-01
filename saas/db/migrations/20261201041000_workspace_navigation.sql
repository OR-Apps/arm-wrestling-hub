-- These three presentation settings are safe to read anonymously through the app.
-- Workspace permissions and tournament actions are independent of navigation visibility.
create table app.workspace_navigation (
  path text primary key check (path in ('/pullers', '/organizations', '/challenges')),
  visible boolean not null default true
);
insert into app.workspace_navigation (path) values ('/pullers'), ('/organizations'), ('/challenges');
alter table app.workspace_navigation enable row level security;
revoke all on app.workspace_navigation from public, anon, authenticated, app_runtime;
grant select, update (visible) on app.workspace_navigation to app_runtime;
create policy navigation_read on app.workspace_navigation for select to app_runtime using (true);
-- Only a real, active administrator with an audit reason can edit existing rows.
create policy navigation_edit on app.workspace_navigation for update to app_runtime
  using (private.elevated() and private.active_actor() and nullif(current_setting('app.support_id', true), '') is null)
  with check (private.elevated() and private.active_actor() and nullif(current_setting('app.support_id', true), '') is null);
