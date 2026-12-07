-- Data khusus per jenis surat dan template berversi.
ALTER TABLE applications
  ADD COLUMN extra_data JSON NULL AFTER purpose;
