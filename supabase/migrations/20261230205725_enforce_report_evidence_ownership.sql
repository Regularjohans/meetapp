-- Report references must name a flat object in the reporter's own folder.
-- This also applies to privileged writes; account deletion separately checks
-- ownership before using the service role to remove an object.
alter table public.content_reports
  add constraint content_reports_screenshot_owned_path
  check (
    screenshot_path is null
    or (
      screenshot_path like reporter_id::text || '/%'
      and array_length(string_to_array(screenshot_path, '/'), 1) = 2
      and split_part(screenshot_path, '/', 2) not in ('', '.', '..')
      and strpos(screenshot_path, chr(92)) = 0
    )
  );

-- Keep uploads compatible with the same flat-folder cleanup contract.
alter policy report_evidence_insert_own on storage.objects
  with check (
    bucket_id = 'report-evidence'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and array_length(string_to_array(name, '/'), 1) = 2
    and split_part(name, '/', 2) not in ('', '.', '..')
    and strpos(name, chr(92)) = 0
  );
