-- Align the 3 simulated Oslo activities whose titles mention a weekend or Sunday
-- with matching calendar weekdays (Sat Jan 2, Sun Jan 3, Sun Jan 10, 2027).
begin;

update public.activities
set activity_date = '2027-01-02'
where id = '51a00000-0000-4000-8000-000000000116'
  and title = 'Botanical Garden weekend stroll'
  and activity_date is distinct from '2027-01-02';

update public.activities
set activity_date = '2027-01-03'
where id = '51a00000-0000-4000-8000-000000000127'
  and title = 'Sunday waffles & casual board games'
  and activity_date is distinct from '2027-01-03';

update public.activities
set activity_date = '2027-01-10'
where id = '51a00000-0000-4000-8000-000000000120'
  and title = 'Weekend coffee & language exchange'
  and activity_date is distinct from '2027-01-10';

commit;
