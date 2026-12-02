-- Allow the private Youth declaration for new and returning competitors.
-- Division age bounds and guardian consent are verified at registration.
alter table app.participant_private
  drop constraint participant_private_category_check,
  add constraint participant_private_category_check
    check (category in ('Men', 'Women', 'Open', 'Youth'));
