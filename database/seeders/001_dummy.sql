-- Layanan/persyaratan masih dummy dan wajib diverifikasi. Profil wilayah memakai data Kanigoro yang diberikan Reyes.
INSERT INTO service_categories (id, slug, name, sort_order) VALUES
  (1, 'administrasi', 'Layanan Administrasi', 1),
  (2, 'kependudukan', 'Layanan Kependudukan', 2)
ON DUPLICATE KEY UPDATE name = VALUES(name), sort_order = VALUES(sort_order);

INSERT INTO services (category_id, slug, name, description, is_online, is_verified) VALUES
  (1, 'surat-domisili', 'Surat Keterangan Domisili', 'Surat keterangan tempat tinggal warga.', TRUE, FALSE),
  (1, 'surat-pengantar', 'Surat Pengantar', 'Surat pengantar administrasi warga.', TRUE, FALSE),
  (1, 'surat-keterangan-usaha', 'Surat Keterangan Usaha', 'Surat keterangan usaha warga.', TRUE, FALSE),
  (1, 'sktm', 'Surat Keterangan Tidak Mampu (SKTM)', 'Surat keterangan tidak mampu.', TRUE, FALSE),
  (2, 'ktp', 'Kartu Tanda Penduduk (KTP)', 'Informasi dan pengantar sesuai kewenangan kelurahan.', FALSE, FALSE),
  (1, 'surat-keterangan-lainnya', 'Surat Keterangan Lainnya', 'Surat keterangan administrasi lain sesuai kewenangan kalurahan.', TRUE, FALSE),
  (2, 'kartu-keluarga', 'Kartu Keluarga (KK)', 'Informasi dan pengantar sesuai kewenangan kelurahan.', FALSE, FALSE),
  (2, 'surat-pindah', 'Surat Pengantar Pindah', 'Pengantar dan pengajuan awal pindah sesuai kewenangan kalurahan.', TRUE, FALSE),
  (2, 'surat-datang', 'Surat Pengantar Datang', 'Pengantar dan pengajuan awal datang/menetap di Kanigoro.', TRUE, FALSE),
  (2, 'akta-kelahiran', 'Pengantar Akta Kelahiran', 'Informasi dan pengantar akta kelahiran sesuai kewenangan kalurahan.', FALSE, FALSE),
  (2, 'akta-kematian', 'Pengantar Akta Kematian', 'Informasi dan pengantar akta kematian sesuai kewenangan kalurahan.', FALSE, FALSE)
ON DUPLICATE KEY UPDATE name = VALUES(name), description = VALUES(description);

-- Persyaratan dummy; wajib diverifikasi kelurahan.
INSERT INTO service_requirements (service_id, name, is_required, accepted_types, sort_order)
SELECT s.id, req.name, TRUE, 'pdf,jpg,jpeg,png', req.sort_order
FROM services s
JOIN (
  SELECT 'surat-domisili' AS slug, 'KTP' AS name, 1 AS sort_order
  UNION ALL SELECT 'surat-domisili', 'Kartu Keluarga', 2
  UNION ALL SELECT 'surat-pengantar', 'KTP', 1
  UNION ALL SELECT 'surat-pengantar', 'Kartu Keluarga', 2
  UNION ALL SELECT 'surat-keterangan-usaha', 'KTP', 1
  UNION ALL SELECT 'surat-keterangan-usaha', 'Kartu Keluarga', 2
  UNION ALL SELECT 'sktm', 'KTP', 1
  UNION ALL SELECT 'sktm', 'Kartu Keluarga', 2
  UNION ALL SELECT 'ktp', 'Persyaratan resmi diverifikasi kelurahan', 1
  UNION ALL SELECT 'surat-keterangan-lainnya', 'KTP', 1
  UNION ALL SELECT 'surat-keterangan-lainnya', 'Kartu Keluarga', 2
  UNION ALL SELECT 'kartu-keluarga', 'Persyaratan resmi diverifikasi kelurahan', 1
  UNION ALL SELECT 'surat-pindah', 'KTP', 1
  UNION ALL SELECT 'surat-pindah', 'Kartu Keluarga', 2
  UNION ALL SELECT 'surat-datang', 'KTP', 1
  UNION ALL SELECT 'surat-datang', 'Kartu Keluarga', 2
  UNION ALL SELECT 'akta-kelahiran', 'Persyaratan resmi diverifikasi kelurahan', 1
  UNION ALL SELECT 'akta-kematian', 'Persyaratan resmi diverifikasi kelurahan', 1
) req ON req.slug = s.slug
WHERE NOT EXISTS (
  SELECT 1 FROM service_requirements existing
  WHERE existing.service_id = s.id AND existing.name = req.name
);

INSERT INTO village_profiles (id, name, organization_text, address, operating_hours, official_phone, official_email)
VALUES (
  1,
  'Kalurahan Kanigoro',
  'Dusun: Bengkak, Gebang, Gedang Klutuk, Kanigoro, Klumpit, Kranon, Mendak, Ngresik, Sawah, Widoro',
  'Jl. Pantai Ngrenehan KM 6,5, Mendak 003/003, Kanigoro, Saptosari, Gunungkidul',
  'Belum diverifikasi',
  'Belum diverifikasi',
  'Belum diverifikasi'
)
ON DUPLICATE KEY UPDATE
  name = VALUES(name),
  organization_text = VALUES(organization_text),
  address = VALUES(address);
