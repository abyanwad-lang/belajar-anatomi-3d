import type { IndeksAtlas } from './paket';

/** Apa yang dimatikan pemain. Semua kosong = seluruh paket tampil. */
export interface Lapisan {
  /** Kategori jaringan yang dimatikan, mis. 'Ligament'. */
  katMati: ReadonlySet<string>;
  /** Grup puncak (indeks ke `IndeksAtlas.grup`) yang dimatikan. */
  grupMati: ReadonlySet<number>;
  /** Struktur yang disembunyikan satu per satu. */
  sembunyi: ReadonlySet<number>;
  /** Bila terisi, hanya struktur ini yang tampil. */
  isolasi: number | null;
  /** Lapisan otot yang dimatikan: 'luar' dibuka untuk melihat otot dalam. */
  lapisMati: ReadonlySet<'luar' | 'dalam'>;
}

/** Semua tampil. */
export const LAPISAN_KOSONG: Lapisan = { katMati: new Set(), grupMati: new Set(), sembunyi: new Set(), isolasi: null, lapisMati: new Set() };

/**
 * Jaringan yang mati saat paket dibuka. Ligamen dan kapsul sendi menyelimuti tulang
 * (ligamentum longitudinale anterius menutup seluruh korpus vertebra dari depan),
 * jadi tampilan pertama tulangnya dulu; pemain menyalakannya lewat Lapisan. Fasia
 * (fascia lata, fascia brachii) membungkus otot seperti kaus kaki, jadi ikut mati. Dura
 * spinalis menutup medula spinalis, dan kornea menutup iris karena penampil ini padat.
 */
export const KAT_MATI_AWAL: readonly string[] = ['Ligament', 'Articular capsule', 'Fascia', 'Dura', 'Eye media'];

export const LAPISAN_AWAL: Lapisan = { ...LAPISAN_KOSONG, katMati: new Set(KAT_MATI_AWAL) };

export function hitungTampak(indeks: IndeksAtlas, l: Lapisan): Uint8Array {
  const t = new Uint8Array(indeks.struktur.length);
  indeks.struktur.forEach((s, i) => {
    if (l.isolasi !== null) { t[i] = i === l.isolasi ? 1 : 0; return; }
    const puncak = s.grup[0];
    const mati = l.katMati.has(s.kat) || (puncak !== undefined && l.grupMati.has(puncak)) || l.sembunyi.has(i)
      || (s.lapis !== undefined && l.lapisMati.has(s.lapis));
    t[i] = mati ? 0 : 1;
  });
  return t;
}

/** Kategori jaringan paket, urut dari yang paling banyak strukturnya. */
export function daftarKategori(indeks: IndeksAtlas): string[] {
  const n = new Map<string, number>();
  for (const s of indeks.struktur) n.set(s.kat, (n.get(s.kat) ?? 0) + 1);
  return [...n.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k);
}

/** Grup puncak paket (mis. Bones of upper limb), dalam urutan kemunculan. */
export function daftarGrupPuncak(indeks: IndeksAtlas): number[] {
  const lihat = new Set<number>();
  for (const s of indeks.struktur) if (s.grup.length) lihat.add(s.grup[0]);
  return [...lihat];
}

export function ubahSet<T>(s: ReadonlySet<T>, x: T): Set<T> {
  const baru = new Set(s);
  if (baru.has(x)) baru.delete(x); else baru.add(x);
  return baru;
}
