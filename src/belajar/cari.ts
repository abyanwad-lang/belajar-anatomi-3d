import type { Struktur } from './paket';

/** Huruf kecil tanpa diakritik dan tanda baca, untuk mencocokkan ketikan pemain. */
export function normalisasi(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/**
 * Cari struktur dari ketikan: setiap kata ketikan harus muncul sebagai awal kata di
 * nama Latin atau Inggris ("os fem" menemukan Os femoris, "femur" juga). Urutan:
 * nama yang diawali ketikan dulu, lalu yang lebih pendek. Hanya indeks struktur yang
 * `boleh` (mis. yang sedang tampil) yang dikembalikan bila filter diberikan.
 */
export function cariStruktur(daftar: readonly Struktur[], ketikan: string, batas = 30): number[] {
  const q = normalisasi(ketikan);
  if (q.length < 2) return [];
  const kata = q.split(' ');
  const hasil: { i: number; skor: number }[] = [];
  daftar.forEach((s, i) => {
    let terbaik = Infinity;
    for (const nama of [s.la, s.en]) {
      if (!nama) continue;
      const n = normalisasi(nama);
      const katanya = n.split(' ');
      const cocok = kata.every((k) => katanya.some((w) => w.startsWith(k)));
      if (!cocok) continue;
      const skor = (n.startsWith(q) ? 0 : 1000) + n.length;
      terbaik = Math.min(terbaik, skor);
    }
    if (terbaik < Infinity) hasil.push({ i, skor: terbaik });
  });
  hasil.sort((a, b) => a.skor - b.skor || daftar[a.i].sisi.localeCompare(daftar[b.i].sisi));
  return hasil.slice(0, batas).map((h) => h.i);
}
