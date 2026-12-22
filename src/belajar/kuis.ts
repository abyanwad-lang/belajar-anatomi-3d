import type { Struktur } from './paket';

/**
 * Kuis tunjuk: aplikasi menyebut satu struktur, pemain mengetuknya di model.
 * Murni: acak disuntikkan, supaya tes bisa menentukan urutannya.
 */
export const SOAL_PER_RONDE = 10;

/**
 * Struktur di bawah ukuran ini (jari-jari bola pembatas, meter) tidak ditanyakan:
 * ligamen kecil di kaki atau tulang pendengaran tidak bisa diketuk dengan jari.
 */
export const RADIUS_MIN_KUIS = 0.012;

export interface Ronde {
  soal: number[];
  ke: number;
  benar: number;
  /** Jawaban tiap soal yang sudah dijawab: indeks yang diketuk, atau -1 bila dilewati. */
  jawaban: number[];
}

export function kandidatKuis(
  daftar: readonly Struktur[], radius: ArrayLike<number>, tampak: ArrayLike<number>,
): number[] {
  const hasil: number[] = [];
  daftar.forEach((s, i) => {
    if (tampak[i] && radius[i] >= RADIUS_MIN_KUIS && s.la) hasil.push(i);
  });
  return hasil;
}

export function mulaiRonde(kandidat: readonly number[], acak: () => number = Math.random): Ronde {
  const pool = [...kandidat];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(acak() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return { soal: pool.slice(0, SOAL_PER_RONDE), ke: 0, benar: 0, jawaban: [] };
}

/**
 * Ketukan benar bila mengenai struktur yang ditanyakan atau kembarannya: objek lain
 * yang nama dan sisinya sama (Z-Anatomy kadang memecah satu struktur jadi dua objek,
 * mis. dua v. inferior ventriculi sinistri). Struktur kiri dan kanan bernama sama tetap
 * dua jawaban berbeda: soal menyebut sisinya.
 */
export function ketukanTepat(daftar: readonly Struktur[], target: number, diketuk: number): boolean {
  if (diketuk === target) return true;
  const a = daftar[target], b = daftar[diketuk];
  return !!a && !!b && a.la === b.la && a.en === b.en && a.sisi === b.sisi;
}

export function jawab(r: Ronde, diketuk: number, daftar: readonly Struktur[] = []): Ronde {
  if (selesai(r) || sudahDijawab(r)) return r;
  const tepat = diketuk >= 0 && ketukanTepat(daftar, r.soal[r.ke], diketuk);
  return { ...r, benar: r.benar + (tepat ? 1 : 0), jawaban: [...r.jawaban, diketuk] };
}

export function lanjut(r: Ronde): Ronde {
  return { ...r, ke: r.ke + 1 };
}

export function sudahDijawab(r: Ronde): boolean {
  return r.jawaban.length > r.ke;
}

export function selesai(r: Ronde): boolean {
  return r.ke >= r.soal.length;
}
