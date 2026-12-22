/**
 * Struktur yang menutupi sebuah sasaran dari arah kamera. Dipakai kuis: sesudah jawaban
 * salah, kamera dibawa ke jawaban yang benar, tetapi vertebra di balik sternum tetap
 * tidak terlihat sebelum penutupnya ditembuskan.
 *
 * Murni (tanpa three.js) supaya bisa diuji tanpa WebGL. Garis ditarik dari kamera ke
 * beberapa titik sasaran; bola pembatas menyaring struktur lebih dulu, jadi hanya
 * segitiga struktur yang mungkin kena yang diperiksa.
 */
export interface RentangHalang {
  i0: number; iN: number; v0: number; vN: number;
  pusat: { x: number; y: number; z: number }; radius: number;
}

export interface Geometri {
  posisi: ArrayLike<number>;
  /** Indeks penuh, sebelum struktur yang mati dibuang. */
  indeks: ArrayLike<number>;
  rentang: readonly RentangHalang[];
  /** Bola pembatas per blok segitiga (`buatBlok`); tanpa ini semua segitiga diperiksa. */
  blok?: Float32Array;
}

/** Segitiga per blok. Saraf dan pembuluh berbola besar, jadi tanpa blok hampir semuanya diperiksa. */
const SEGITIGA_PER_BLOK = 64;
const INDEKS_PER_BLOK = SEGITIGA_PER_BLOK * 3;

/** Awal tiap struktur dibulatkan ke bloknya sendiri: blok ke-n struktur s ada di `mulaiBlok`. */
function mulaiBlok(rentang: readonly RentangHalang[]): number[] {
  let n = 0;
  return rentang.map((r) => { const m = n; n += Math.ceil(r.iN / INDEKS_PER_BLOK); return m; });
}
const awalBlok = new WeakMap<object, number[]>();

/** Hitung sekali per model: [x, y, z, radius] tiap blok, berurutan menurut struktur. */
export function buatBlok(g: Geometri): Float32Array {
  const mulai = mulaiBlok(g.rentang);
  awalBlok.set(g.rentang, mulai);
  const total = g.rentang.reduce((a, r) => a + Math.ceil(r.iN / INDEKS_PER_BLOK), 0);
  const blok = new Float32Array(total * 4);
  g.rentang.forEach((r, s) => {
    for (let b = 0, j0 = r.i0; j0 < r.i0 + r.iN; b++, j0 += INDEKS_PER_BLOK) {
      const j1 = Math.min(j0 + INDEKS_PER_BLOK, r.i0 + r.iN);
      const min = [Infinity, Infinity, Infinity];
      const maks = [-Infinity, -Infinity, -Infinity];
      for (let j = j0; j < j1; j++) for (let k = 0; k < 3; k++) {
        const x = g.posisi[g.indeks[j] * 3 + k];
        if (x < min[k]) min[k] = x;
        if (x > maks[k]) maks[k] = x;
      }
      const o = (mulai[s] + b) * 4;
      for (let k = 0; k < 3; k++) blok[o + k] = (min[k] + maks[k]) / 2;
      // Sedikit dilebihkan supaya pembulatan Float32 tidak membuang segitiga di tepi bola.
      blok[o + 3] = (Math.hypot(maks[0] - min[0], maks[1] - min[1], maks[2] - min[2]) / 2) * 1.0001 + 1e-6;
    }
  });
  return blok;
}

/** Banyaknya titik sasaran yang dicoba, tersebar rata di sepanjang verteksnya. */
export const TITIK_UJI = 32;

type Titik = { x: number; y: number; z: number };

/**
 * Posisi kamera di ujung animasi fokus: arah pandangnya tetap, sasaran dan jaraknya baru.
 * Penghalang dihitung dari sini, karena saat jawaban dibuka kamera masih bergerak.
 */
export function kameraTujuan(kamera: Titik, bidikan: Titik, ke: Titik, jarak: number): Titik {
  const x = kamera.x - bidikan.x;
  const y = kamera.y - bidikan.y;
  const z = kamera.z - bidikan.z;
  const f = jarak / (Math.hypot(x, y, z) || 1);
  return { x: ke.x + x * f, y: ke.y + y * f, z: ke.z + z * f };
}

export function penghalang(
  g: Geometri, kamera: Titik, sasaran: number, tampak: ArrayLike<number>,
): number[] {
  const r = g.rentang[sasaran];
  if (!r?.vN) return [];
  const n = Math.min(TITIK_UJI, r.vN);
  const kena = new Set<number>();
  const mulai = g.blok ? awalBlok.get(g.rentang) : undefined;
  for (let k = 0; k < n; k++) {
    const v = (r.v0 + Math.floor((k * r.vN) / n)) * 3;
    const dx = g.posisi[v] - kamera.x;
    const dy = g.posisi[v + 1] - kamera.y;
    const dz = g.posisi[v + 2] - kamera.z;
    for (let s = 0; s < g.rentang.length; s++) {
      if (s === sasaran || !tampak[s] || kena.has(s)) continue;
      const q = g.rentang[s];
      if (!q.iN || !garisKenaBola(kamera, dx, dy, dz, q.pusat.x, q.pusat.y, q.pusat.z, q.radius)) continue;
      if (!g.blok || !mulai) {
        if (garisKenaMesh(g, q.i0, q.i0 + q.iN, kamera, dx, dy, dz)) kena.add(s);
        continue;
      }
      for (let b = mulai[s] * 4, j = q.i0; j < q.i0 + q.iN; b += 4, j += INDEKS_PER_BLOK) {
        if (garisKenaBola(kamera, dx, dy, dz, g.blok[b], g.blok[b + 1], g.blok[b + 2], g.blok[b + 3])
          && garisKenaMesh(g, j, Math.min(j + INDEKS_PER_BLOK, q.i0 + q.iN), kamera, dx, dy, dz)) { kena.add(s); break; }
      }
    }
  }
  return [...kena].sort((a, b) => a - b);
}

function garisKenaBola(
  o: Titik, dx: number, dy: number, dz: number, px: number, py: number, pz: number, radius: number,
): boolean {
  const lx = px - o.x;
  const ly = py - o.y;
  const lz = pz - o.z;
  const dd = dx * dx + dy * dy + dz * dz;
  if (dd === 0) return false;
  const t = Math.max(0, Math.min(1, (lx * dx + ly * dy + lz * dz) / dd));
  const ex = lx - t * dx;
  const ey = ly - t * dy;
  const ez = lz - t * dz;
  return ex * ex + ey * ey + ez * ez <= radius * radius;
}

/** Moller-Trumbore dua sisi; hanya kena di antara kamera dan titik sasaran yang dihitung. */
function garisKenaMesh(g: Geometri, j0: number, j1: number, o: Titik, dx: number, dy: number, dz: number): boolean {
  const { posisi: p, indeks } = g;
  for (let j = j0; j < j1; j += 3) {
    const a = indeks[j] * 3;
    const b = indeks[j + 1] * 3;
    const c = indeks[j + 2] * 3;
    const e1x = p[b] - p[a], e1y = p[b + 1] - p[a + 1], e1z = p[b + 2] - p[a + 2];
    const e2x = p[c] - p[a], e2y = p[c + 1] - p[a + 1], e2z = p[c + 2] - p[a + 2];
    const hx = dy * e2z - dz * e2y, hy = dz * e2x - dx * e2z, hz = dx * e2y - dy * e2x;
    const det = e1x * hx + e1y * hy + e1z * hz;
    if (det === 0) continue;
    const f = 1 / det;
    const sx = o.x - p[a], sy = o.y - p[a + 1], sz = o.z - p[a + 2];
    const u = f * (sx * hx + sy * hy + sz * hz);
    if (u < 0 || u > 1) continue;
    const kx = sy * e1z - sz * e1y, ky = sz * e1x - sx * e1z, kz = sx * e1y - sy * e1x;
    const w = f * (dx * kx + dy * ky + dz * kz);
    if (w < 0 || u + w > 1) continue;
    const t = f * (e2x * kx + e2y * ky + e2z * kz);
    if (t > 0 && t < 0.999) return true;
  }
  return false;
}
