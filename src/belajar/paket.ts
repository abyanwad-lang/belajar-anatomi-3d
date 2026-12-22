/**
 * Paket sistem tubuh di atlas Belajar. Tiap paket satu GLB dan satu indeks JSON,
 * dibuat oleh tools/build-z-anatomy.py + tools/pack-z-anatomy.mjs, dan baru diunduh
 * saat pemain membukanya. Paket yang belum dibangun tampil sebagai "segera".
 *
 * Bagian dari modul Belajar yang berlisensi CC BY-SA 4.0 (lihat LICENSE.md).
 */
export type PaketId = 'rangka' | 'otot' | 'kardio' | 'saraf' | 'visera' | 'limfoid';

export interface Paket {
  id: PaketId;
  nama: { id: string; en: string };
  /** false = belum dibangun; tombolnya tampil sebagai "segera". */
  siap: boolean;
}

export const PAKET: readonly Paket[] = [
  { id: 'rangka', nama: { id: 'Rangka & sendi', en: 'Skeleton & joints' }, siap: true },
  { id: 'otot', nama: { id: 'Otot', en: 'Muscles' }, siap: true },
  { id: 'kardio', nama: { id: 'Jantung & pembuluh', en: 'Heart & vessels' }, siap: true },
  { id: 'saraf', nama: { id: 'Saraf & indra', en: 'Nerves & senses' }, siap: true },
  { id: 'visera', nama: { id: 'Organ dalam', en: 'Viscera' }, siap: false },
  { id: 'limfoid', nama: { id: 'Limfoid', en: 'Lymphoid' }, siap: false },
];

export const urlModel = (id: PaketId) => `/assets/anatomi/${id}.glb`;

/** Indeks nama per paket, dimuat malas supaya tidak masuk bundel utama. */
export const muatIndeks: Record<PaketId, () => Promise<IndeksPaket>> = {
  rangka: () => import('./data/rangka.json').then((m) => m.default as IndeksPaket),
  otot: () => import('./data/otot.json').then((m) => m.default as IndeksPaket),
  kardio: () => import('./data/kardio.json').then((m) => m.default as IndeksPaket),
  saraf: () => import('./data/saraf.json').then((m) => m.default as IndeksPaket),
  visera: () => Promise.reject(new Error('paket visera belum dibangun')),
  limfoid: () => Promise.reject(new Error('paket limfoid belum dibangun')),
};

export interface Struktur {
  /** Nama node di GLB = nama objek Z-Anatomy, mis. "Femur.r". */
  id: string;
  /** Nama Latin TA2; kosong bila Z-Anatomy tidak punya padanannya. */
  la: string;
  en: string;
  /** 'l' kiri pasien, 'r' kanan pasien, '' garis tengah. */
  sisi: '' | 'l' | 'r';
  /** Indeks ke `IndeksPaket.grup`, dari yang paling umum. */
  grup: number[];
  /** Kategori jaringan, mis. Bone, Ligament (dari material Z-Anatomy). */
  kat: string;
  /** Otot lapisan luar Z-Anatomy ("Superficial muscles"); hanya di paket otot. */
  luar?: boolean;
}

/** Struktur di atlas yang sedang tampil: tahu paket asalnya dan lapisan ototnya. */
export interface StrukturAtlas extends Struktur {
  paket: PaketId;
  /** Hanya untuk paket otot: luar = superfisial, dalam = sisanya. */
  lapis?: 'luar' | 'dalam';
}

/** Gabungan beberapa paket yang ditampilkan bersama (mis. otot di atas rangka). */
export interface IndeksAtlas {
  grup: { en: string; la: string }[];
  struktur: StrukturAtlas[];
}

/**
 * Gabungkan indeks paket, urut sesuai PAKET. Struktur yang sama di dua paket (objek
 * Z-Anatomy yang tertaut ke dua koleksi) hanya diambil dari paket pertama, supaya
 * geometrinya tidak tergambar dua kali.
 */
export function gabungIndeks(daftar: readonly IndeksPaket[]): IndeksAtlas {
  const urut = [...daftar].sort((a, b) => PAKET.findIndex((p) => p.id === a.paket) - PAKET.findIndex((p) => p.id === b.paket));
  const grup: IndeksAtlas['grup'] = [];
  const struktur: StrukturAtlas[] = [];
  const ada = new Set<string>();
  for (const idx of urut) {
    const geser = grup.length;
    grup.push(...idx.grup);
    for (const s of idx.struktur) {
      if (ada.has(s.id)) continue;
      ada.add(s.id);
      struktur.push({
        ...s, paket: idx.paket, grup: s.grup.map((g) => g + geser),
        ...(idx.paket === 'otot' ? { lapis: s.luar ? 'luar' as const : 'dalam' as const } : {}),
      });
    }
  }
  return { grup, struktur };
}

export interface IndeksPaket {
  paket: PaketId;
  grup: { en: string; la: string }[];
  struktur: Struktur[];
}
