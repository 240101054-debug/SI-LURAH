const config = require('../config/env');
const { services } = require('../data/services');
const profile = require('../data/kanigoroProfile');

const serviceIntents = [
  { slug: 'surat-domisili', words: ['domisili', 'tinggal di', 'alamat tinggal'] },
  { slug: 'surat-pengantar', words: ['surat pengantar', 'pengantar umum'] },
  { slug: 'surat-keterangan-usaha', words: ['usaha', 'warung', 'toko', 'bisnis', 'sku'] },
  { slug: 'sktm', words: ['sktm', 'tidak mampu', 'keringanan', 'bantuan biaya', 'beasiswa'] },
  { slug: 'surat-keterangan-lainnya', words: ['keterangan lainnya', 'surat keterangan'] },
  { slug: 'surat-pindah', words: ['pindah', 'keluar desa', 'pindah alamat'] },
  { slug: 'surat-datang', words: ['datang', 'pendatang', 'baru tinggal'] },
  { slug: 'ktp', words: ['ktp', 'kartu tanda penduduk', 'e-ktp'] },
  { slug: 'kartu-keluarga', words: ['kartu keluarga', ' kk', 'kk baru', 'perubahan kk'] },
  { slug: 'akta-kelahiran', words: ['akta lahir', 'akta kelahiran', 'kelahiran anak'] },
  { slug: 'akta-kematian', words: ['akta mati', 'akta kematian', 'meninggal'] },
];

function normalize(text) {
  return ` ${String(text || '').toLowerCase().replace(/[^a-z0-9\s-]/g, ' ')} `;
}

function findServiceIntent(text) {
  const normalized = normalize(text);
  let best = null;
  for (const intent of serviceIntents) {
    const score = intent.words.reduce((total, word) => total + (normalized.includes(word) ? word.length : 0), 0);
    if (score && (!best || score > best.score)) best = { ...intent, score };
  }
  if (!best) return null;
  return services.find((service) => service.slug === best.slug) || null;
}

function localAnswer(input) {
  const raw = String(input || '').trim().toLowerCase();
  const numericMenus = {
    1: ['layanan_administrasi', '/layanan/administrasi', 'Layanan Administrasi'],
    2: ['layanan_kependudukan', '/layanan/kependudukan', 'Layanan Kependudukan'],
    3: ['informasi', '/informasi', 'Informasi Kalurahan'],
    4: ['pengaduan', '/pengaduan', 'Pengaduan Masyarakat'],
    5: ['cek_status', '/cek-status', 'Cek Status Permohonan'],
    6: ['kontak', '/kontak', 'Hubungi Petugas'],
  };
  if (numericMenus[raw]) {
    const [intent, path, title] = numericMenus[raw];
    return {
      intent,
      text: `Baik, Bapak/Ibu memilih ${title}. Silakan lanjutkan melalui tombol berikut.`,
      path,
      title,
    };
  }
  const text = normalize(input);
  const service = findServiceIntent(input);

  if (/\b(halo|hai|assalamu|selamat|menu|mulai)\b/.test(text) && !service) {
    return {
      intent: 'menu',
      text: 'Assalamu\'alaikum, selamat datang di SIKELURAH Kalurahan Kanigoro. Saya asisten digital pelayanan kalurahan. Bapak/Ibu dapat mengetik kebutuhan secara langsung, misalnya “saya mau membuat surat domisili”, “syarat SKTM apa saja”, atau “cek status permohonan”.',
      path: null,
      title: 'Menu SIKELURAH',
    };
  }

  if (service) {
    const asksRequirements = /(syarat|persyaratan|dokumen|berkas|perlu apa|dibawa)/.test(text);
    const requirements = service.requirements?.length
      ? service.requirements.map((item, index) => `${index + 1}. ${item}`).join('\n')
      : 'Persyaratan belum terisi.';
    const path = service.online ? `/pengajuan/${service.slug}` : `/layanan/${service.category}/${service.slug}`;
    return {
      intent: service.slug,
      text: asksRequirements
        ? `Untuk ${service.name}, persyaratan awal yang tercatat adalah:\n${requirements}\n\nCatatan: persyaratan masih perlu diverifikasi petugas kalurahan sebelum digunakan sebagai ketentuan resmi. ${service.online ? 'Bapak/Ibu dapat melanjutkan pengajuan melalui tombol berikut.' : 'Layanan ini bersifat informasi/pengantar sesuai kewenangan kalurahan.'}`
        : `Baik, Bapak/Ibu dapat mengurus ${service.name} melalui SIKELURAH. ${service.description}\n\n${service.online ? 'Isi formulir dan unggah persyaratan melalui tombol berikut. Setelah dikirim, sistem membuat kode registrasi dan PDF draft yang dapat diunduh.' : 'SIKELURAH menyediakan informasi dan pengantar awal sesuai kewenangan kalurahan; dokumen kependudukan diterbitkan instansi berwenang.'}`,
      path,
      title: service.name,
    };
  }

  if (/(pengaduan|lapor|keluhan|jalan rusak|sampah|drainase|lampu jalan)/.test(text)) {
    return {
      intent: 'pengaduan',
      text: 'Bapak/Ibu dapat menyampaikan pengaduan melalui formulir SIKELURAH. Isi kategori, uraian kejadian, nomor WhatsApp, dan foto pendukung bila ada. Setelah terkirim, Bapak/Ibu menerima kode PGD untuk memantau tanggapan petugas.',
      path: '/pengaduan',
      title: 'Pengaduan Masyarakat',
    };
  }

  if (/(cek status|status permohonan|status surat|kode registrasi|sudah jadi|proses saya)/.test(text)) {
    return {
      intent: 'cek_status',
      text: 'Untuk mengecek status, kirim kode registrasi permohonan, misalnya SKL-ABCD-1234, atau buka halaman cek status dan masukkan kode beserta nomor WhatsApp yang digunakan saat pengajuan.',
      path: '/cek-status',
      title: 'Cek Status Permohonan',
    };
  }

  if (/(alamat kantor|kantor kalurahan|lokasi kantor|jam layanan|jam buka|telepon|kontak|hubungi petugas)/.test(text)) {
    return {
      intent: 'kontak',
      text: `Kantor Kalurahan Kanigoro tercatat beralamat di ${profile.address}. Jam layanan dan kontak resmi masih perlu dikonfirmasi kalurahan. Informasi profil dapat dibuka melalui tombol berikut.`,
      path: '/informasi',
      title: 'Informasi Kalurahan',
    };
  }

  if (/(jumlah penduduk|penduduk|rumah tangga|dusun|profil|kanigoro)/.test(text)) {
    return {
      intent: 'profil',
      text: `Kalurahan Kanigoro memiliki ${profile.hamlets.length} dusun, ${profile.stats.rt} RT, dan ${profile.stats.rw} RW. Data agregat yang dimuat mencatat ${profile.stats.households.toLocaleString('id-ID')} baris rumah tangga dan ${profile.stats.residents.toLocaleString('id-ID')} anggota rumah tangga. Data pribadi warga tidak ditampilkan ke publik.`,
      path: '/informasi',
      title: 'Profil Kanigoro',
    };
  }

  if (/(pdf|unduh|download|cetak|draft)/.test(text)) {
    return {
      intent: 'pdf',
      text: 'Setelah formulir pengajuan dikirim, SIKELURAH membuat PDF draft A4 yang dapat dilihat, diunduh, dan dicetak. PDF draft ber-watermark BELUM DISAHKAN. Dokumen final diterbitkan setelah pemeriksaan petugas, penomoran, dan tanda tangan elektronik pejabat melalui PSrE.',
      path: '/layanan/administrasi',
      title: 'Layanan Administrasi',
    };
  }

  return {
    intent: 'unknown',
    text: 'Mohon maaf, saya belum memahami kebutuhan Bapak/Ibu. Silakan tulis layanan yang dibutuhkan, misalnya “surat domisili”, “syarat membuat KK”, “pengaduan jalan rusak”, atau ketik MENU untuk melihat pilihan layanan.',
    path: null,
    title: 'Bantuan SIKELURAH',
  };
}

async function apiAnswer(input, fallback) {
  if (config.ai.mode !== 'api' || !config.ai.apiUrl || !config.ai.apiKey || !config.ai.model) {
    return fallback;
  }
  try {
    const response = await fetch(config.ai.apiUrl, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${config.ai.apiKey}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: config.ai.model,
        temperature: 0.2,
        messages: [
          {
            role: 'system',
            content: [
              'Anda adalah asisten digital SIKELURAH Kalurahan Kanigoro.',
              'Jawab singkat dalam Bahasa Indonesia yang sopan.',
              'Jangan mengarang persyaratan resmi, biaya, jadwal, atau kewenangan.',
              'Jangan meminta atau menampilkan NIK, nomor KK, tanggal lahir, atau data pribadi.',
              'Arahkan pengajuan, pengaduan, dan cek status ke website SIKELURAH.',
              'Dokumen draft belum sah; dokumen final memerlukan pemeriksaan petugas dan TTE PSrE pejabat.',
              `Jawaban lokal terverifikasi sebagai konteks: ${fallback.text}`,
            ].join(' '),
          },
          { role: 'user', content: String(input).slice(0, 1000) },
        ],
      }),
    });
    if (!response.ok) return fallback;
    const data = await response.json();
    const text = data?.choices?.[0]?.message?.content?.trim();
    if (!text) return fallback;
    return { ...fallback, text: text.slice(0, 1500), source: 'ai_api' };
  } catch {
    return fallback;
  }
}

async function answerQuestion(input) {
  const fallback = localAnswer(input);
  const answer = await apiAnswer(input, fallback);
  return { ...answer, source: answer.source || 'local_ai' };
}

module.exports = { answerQuestion, localAnswer, findServiceIntent };
