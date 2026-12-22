-- Short clips (30s or 60s, 9:16) a studio uploads for the home Clips row, next to the trailer.
ALTER TABLE studio_upload_files DROP CONSTRAINT IF EXISTS studio_upload_files_kind_check;
ALTER TABLE studio_upload_files ADD CONSTRAINT studio_upload_files_kind_check
  CHECK (kind IN ('master', 'stems', 'subtitles', 'trailer', 'package', 'clip'));
