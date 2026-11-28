-- Support cases carry the topic the user picked before messaging support.
alter table public.support_tickets drop constraint if exists support_tickets_issue_type_check;
alter table public.support_tickets add constraint support_tickets_issue_type_check
  check (char_length(issue_type) <= 40); -- topics: product, order, payment, messaging, scam, account, other (+ older values)
alter table public.support_tickets drop constraint if exists support_tickets_priority_check;
alter table public.support_tickets add constraint support_tickets_priority_check
  check (priority in ('low','normal','high','urgent'));
alter table public.support_tickets drop constraint if exists support_tickets_title_length;
alter table public.support_tickets add constraint support_tickets_title_length check (title is null or char_length(title) <= 200);
create index if not exists support_tickets_topic_idx on public.support_tickets (issue_type, created_at desc);
comment on column public.support_tickets.issue_type is 'Topic chosen by the user before contacting support (see src/support-topics.js).';
