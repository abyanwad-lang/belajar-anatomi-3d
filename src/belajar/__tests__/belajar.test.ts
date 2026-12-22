import { beforeAll, describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { cariStruktur, normalisasi } from '../cari';
import { buatBlok, kameraTujuan, penghalang, type Geometri } from '../halang';
import { jawab, kandidatKuis, lanjut, mulaiRonde, RADIUS_MIN_KUIS, selesai, SOAL_PER_RONDE, sudahDijawab } from '../kuis';
import { hitungTampak, KAT_MATI_AWAL, LAPISAN_AWAL, LAPISAN_KOSONG } from '../lapisan';
import { adaNamaKategori } from '../teks';
import { gabungIndeks, muatIndeks, PAKET, type IndeksPaket, type Struktur } from '../paket';

const ROOT = resolve(__dirname, '../../..');

/** Nama node dari potongan JSON sebuah GLB, tanpa memuat three.js. */
function namaNodeGlb(path: string): string[] {
  const b = readFileSync(path);
  expect(b.toString('ascii', 0, 4)).toBe('glTF');
  const panjang = b.readUInt32LE(12);
  const json = JSON.parse(b.toString('utf8', 20, 20 + panjang)) as { nodes: { name?: string }[] };
  return json.nodes.map((n) => n.name).filter((n): n is string => !!n);
}

describe('paket atlas yang sudah dibangun', () => {
  for (const p of PAKET.filter((x) => x.siap)) {
    describe(p.id, () => {
      let indeks: IndeksPaket;
      beforeAll(async () => { indeks = await muatIndeks[p.id](); });

      it('GLB-nya ada dan setiap struktur indeks punya node bernama sama persis', () => {
        const glb = resolve(ROOT, `public/assets/anatomi/${p.id}.glb`);
        expect(existsSync(glb)).toBe(true);
        const node = new Set(namaNodeGlb(glb));
        const hilang = indeks.struktur.filter((s) => !node.has(s.id)).map((s) => s.id);
        expect(hilang).toEqual([]);
      });

      it('nama node bersih: sisi di akhir, tanpa akhiran duplikat Blender (.001)', () => {
        for (const s of indeks.struktur) {
          expect(s.id).not.toMatch(/\.\d{3}$/);
          if (s.sisi) expect(s.id.endsWith(`.${s.sisi}`)).toBe(true);
        }
        expect(new Set(indeks.struktur.map((s) => s.id)).size).toBe(indeks.struktur.length);
      });

      it('hampir semua struktur punya nama Latin TA2, dan grupnya merujuk ke daftar grup', () => {
        // Yang lolos hanya beberapa (bursa, selubung tendon) yang tak tercantum di TA2: tampil
        // dengan nama Inggris dan tidak ditanyakan di kuis.
        const tanpa = indeks.struktur.filter((s) => !s.la).length;
        expect(tanpa / indeks.struktur.length).toBeLessThan(0.03);
        for (const s of indeks.struktur) for (const g of s.grup) expect(indeks.grup[g]).toBeDefined();
      });

      it('tidak memuat komponen pihak ketiga berlisensi non-komersial', () => {
        // Telinga Dundee (CC BY-NC-SA: membran timpani, tulang pendengaran, telinga dalam) dan
        // ginjal Lissie Cowley (CC BY-NC), termasuk saraf dan pembuluh yang menelusurinya.
        // A./v. renalis, batang n. VIII, dan nukleusnya bukan dari sana.
        const nc = indeks.struktur.filter((s) => (
          /labyrinth|\bcochlea\b|\bcochlear nerve|semicircular|^vestibule|vestibular nerve|kidney|intrarenal/i.test(s.en)
          || /\b(malleus|incus|stapes)\b|tympanic membrane|auditory tube|auditory ossicle/i.test(s.en)
        ));
        expect(nc.map((s) => s.id)).toEqual([]);
        expect(indeks.grup.filter((g) => /auditory ossicle|internal ear|middle ear/i.test(g.en))).toEqual([]);
      });

      it('tidak memuat struktur yang asal dan lisensinya tidak bisa dipastikan', () => {
        const ragu = indeks.struktur.filter((s) => /^(white matter of telencephalon|septum pellucidum)$/i.test(s.en));
        expect(ragu.map((s) => s.id)).toEqual([]);
      });
    });
  }
});

describe('cari', () => {
  const daftar: Struktur[] = [
    { id: 'Femur.r', la: 'Os femoris', en: 'Femur', sisi: 'r', grup: [], kat: 'Bone' },
    { id: 'Femur.l', la: 'Os femoris', en: 'Femur', sisi: 'l', grup: [], kat: 'Bone' },
    { id: 'Scapula.l', la: 'Scapula', en: 'Scapula', sisi: 'l', grup: [], kat: 'Bone' },
    { id: 'Frontal bone', la: 'Os frontale', en: 'Frontal bone', sisi: '', grup: [], kat: 'Bone' },
  ];
  it('mencocokkan awal kata Latin atau Inggris, tanpa peduli huruf besar dan diakritik', () => {
    expect(cariStruktur(daftar, 'os fem')).toEqual([1, 0]);
    expect(cariStruktur(daftar, 'FEMUR')).toHaveLength(2);
    expect(cariStruktur(daftar, 'scáp')).toEqual([2]);
    expect(cariStruktur(daftar, 'bone')).toEqual([3]);
    expect(cariStruktur(daftar, 'x')).toEqual([]);
    expect(normalisasi('Os  coxae,')).toBe('os coxae');
  });
});

describe('kuis', () => {
  it('ronde berisi paling banyak SOAL_PER_RONDE soal tanpa pengulangan', () => {
    const r = mulaiRonde(Array.from({ length: 50 }, (_, i) => i), () => 0.3);
    expect(r.soal).toHaveLength(SOAL_PER_RONDE);
    expect(new Set(r.soal).size).toBe(SOAL_PER_RONDE);
  });

  it('hanya struktur tampak, cukup besar, dan bernama Latin yang ditanyakan', () => {
    const d: Struktur[] = [
      { id: 'a', la: 'A', en: 'a', sisi: '', grup: [], kat: 'Bone' },
      { id: 'b', la: 'B', en: 'b', sisi: '', grup: [], kat: 'Bone' },
      { id: 'c', la: '', en: 'c', sisi: '', grup: [], kat: 'Bone' },
      { id: 'd', la: 'D', en: 'd', sisi: '', grup: [], kat: 'Bone' },
    ];
    expect(kandidatKuis(d, [0.1, RADIUS_MIN_KUIS / 2, 0.1, 0.1], [1, 1, 1, 0])).toEqual([0]);
  });

  it('jawaban benar menambah skor, sisi yang tertukar dihitung salah, dan ronde selesai', () => {
    let r = { soal: [4, 7], ke: 0, benar: 0, jawaban: [] as number[] };
    r = jawab(r, 4);
    expect(sudahDijawab(r)).toBe(true);
    expect(jawab(r, 5)).toBe(r); // ketukan kedua pada soal yang sama diabaikan
    r = lanjut(r);
    r = jawab(r, 8);
    expect(r.benar).toBe(1);
    r = lanjut(r);
    expect(selesai(r)).toBe(true);
  });

  it('kembaran bernama sama dihitung benar, sisi seberangnya tidak', () => {
    const d: Struktur[] = [
      { id: 'V', la: 'Vena inferior ventriculi sinistri', en: 'Inferior vein of left ventricle', sisi: '', grup: [], kat: 'Vein' },
      { id: 'V2', la: 'Vena inferior ventriculi sinistri', en: 'Inferior vein of left ventricle', sisi: '', grup: [], kat: 'Vein' },
      { id: 'F.r', la: 'Os femoris', en: 'Femur', sisi: 'r', grup: [], kat: 'Bone' },
      { id: 'F.l', la: 'Os femoris', en: 'Femur', sisi: 'l', grup: [], kat: 'Bone' },
    ];
    expect(jawab({ soal: [0], ke: 0, benar: 0, jawaban: [] }, 1, d).benar).toBe(1);
    expect(jawab({ soal: [2], ke: 0, benar: 0, jawaban: [] }, 3, d).benar).toBe(0);
    expect(jawab({ soal: [2], ke: 0, benar: 0, jawaban: [] }, -1, d).benar).toBe(0);
  });
});

describe('penghalang jawaban kuis', () => {
  /** Lempeng persegi menghadap kamera di kedalaman z, dua segitiga. */
  function lempeng(daftar: { z: number; x?: number; s?: number }[]): Geometri {
    const posisi: number[] = [];
    const idx: number[] = [];
    const rentang = daftar.map(({ z, x = 0, s = 1 }, k) => {
      posisi.push(x - s, -s, z, x + s, -s, z, x + s, s, z, x - s, s, z);
      idx.push(...[0, 1, 2, 0, 2, 3].map((j) => j + k * 4));
      return { i0: k * 6, iN: 6, v0: k * 4, vN: 4, pusat: { x, y: 0, z }, radius: s * Math.SQRT2 };
    });
    return { posisi, indeks: idx, rentang };
  }
  const kamera = { x: 0, y: 0, z: 10 };
  // Sasaran kecil di z=0; di depannya dua lapis, satu di samping, satu di belakang.
  const g = lempeng([{ z: 0, s: 0.5 }, { z: 3 }, { z: 6 }, { z: 3, x: 5 }, { z: -4, s: 3 }]);

  it('semua lapis di antara kamera dan sasaran, bukan yang di samping atau di belakangnya', () => {
    expect(penghalang(g, kamera, 0, [1, 1, 1, 1, 1])).toEqual([1, 2]);
  });
  it('struktur yang sudah dimatikan pemain tidak dihitung', () => {
    expect(penghalang(g, kamera, 0, [1, 0, 1, 1, 1])).toEqual([2]);
  });
  it('dari belakang, penghalangnya yang di sisi itu', () => {
    expect(penghalang(g, { x: 0, y: 0, z: -10 }, 0, [1, 1, 1, 1, 1])).toEqual([4]);
  });
  it('dihitung dari ujung animasi kamera: arah tetap, sasaran dan jarak baru', () => {
    expect(kameraTujuan({ x: 0, y: 1, z: 5 }, { x: 0, y: 1, z: 0 }, { x: 2, y: 0, z: 0 }, 3)).toEqual({ x: 2, y: 0, z: 3 });
    // Kamera masih di samping, tetapi bidikannya sudah di sasaran: penutupnya yang di depan sasaran.
    const akhir = kameraTujuan({ x: 40, y: 0, z: 10 }, { x: 40, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, 10);
    expect(penghalang(g, akhir, 0, [1, 1, 1, 1, 1])).toEqual([1, 2]);
  });
  it('blok segitiga hanya mempercepat: hasilnya sama dengan memeriksa semuanya', () => {
    // 40 struktur acak (benih tetap), masing-masing 90-300 segitiga: beberapa blok per struktur.
    let b = 11;
    const acak = () => { b = (b * 16807) % 2147483647; return b / 2147483647; };
    const posisi: number[] = [];
    const idx: number[] = [];
    const rentang = Array.from({ length: 40 }, () => {
      const c = [acak() * 6 - 3, acak() * 6 - 3, acak() * 6 - 3];
      const n = 90 + Math.floor(acak() * 210);
      const i0 = idx.length;
      const v0 = posisi.length / 3;
      for (let t = 0; t < n; t++) {
        const p = c.map((x) => x + acak() * 2 - 1);
        for (let q = 0; q < 3; q++) { posisi.push(...p.map((x) => x + acak() * 0.3)); idx.push(v0 + t * 3 + q); }
      }
      return { i0, iN: n * 3, v0, vN: n * 3, pusat: { x: c[0] + 0.15, y: c[1] + 0.15, z: c[2] + 0.15 }, radius: 2.1 };
    });
    const polos: Geometri = { posisi, indeks: idx, rentang };
    const cepat = { ...polos, blok: buatBlok(polos) };
    const tampak = rentang.map(() => 1);
    let ada = 0;
    for (let s = 0; s < rentang.length; s++) {
      const semua = penghalang(polos, kamera, s, tampak);
      expect(penghalang(cepat, kamera, s, tampak)).toEqual(semua);
      ada += semua.length;
    }
    expect(ada).toBeGreaterThan(40);
  });
  it('yang terdepan tidak terhalang apa pun', () => {
    expect(penghalang(g, kamera, 2, [1, 1, 1, 1, 1])).toEqual([]);
  });
});

describe('lapisan', () => {
  const rangka: IndeksPaket = {
    paket: 'rangka',
    grup: [{ en: 'Bones of upper limb', la: 'Ossa membri superioris' }, { en: 'Teeth', la: 'Dentes' }],
    struktur: [
      { id: 'Humerus.r', la: 'Humerus', en: 'Humerus', sisi: 'r', grup: [0], kat: 'Bone' },
      { id: 'Lig.r', la: 'Lig', en: 'Lig', sisi: 'r', grup: [0], kat: 'Ligament' },
      { id: 'Gigi', la: 'Dens', en: 'Tooth', sisi: '', grup: [1], kat: 'Teeth' },
    ],
  };
  const otot: IndeksPaket = {
    paket: 'otot',
    grup: [{ en: 'Muscles of upper limb', la: 'Musculi membri superioris' }],
    struktur: [
      { id: 'Deltoid.r', la: 'Musculus deltoideus', en: 'Deltoid', sisi: 'r', grup: [0], kat: 'Muscle', luar: true },
      { id: 'Supraspinatus.r', la: 'Musculus supraspinatus', en: 'Supraspinatus', sisi: 'r', grup: [0], kat: 'Muscle' },
      // Objek Z-Anatomy yang tertaut di dua koleksi: hanya diambil dari paket pertama.
      { id: 'Lig.r', la: 'Lig', en: 'Lig', sisi: 'r', grup: [0], kat: 'Ligament' },
    ],
  };
  const indeks = gabungIndeks([rangka]);
  it('setiap kategori jaringan di paket yang siap punya nama dua bahasa', async () => {
    for (const p of PAKET.filter((x) => x.siap)) {
      const kat = [...new Set((await muatIndeks[p.id]()).struktur.map((s) => s.kat))];
      expect(kat.filter((k) => !adaNamaKategori(k))).toEqual([]);
    }
  });
  it('paket dibuka dengan ligamen dan kapsul sendi mati, tulang menyala', () => {
    expect(KAT_MATI_AWAL).toContain('Ligament');
    expect(Array.from(hitungTampak(indeks, LAPISAN_AWAL))).toEqual([1, 0, 1]);
    expect(Array.from(hitungTampak(indeks, LAPISAN_KOSONG))).toEqual([1, 1, 1]);
  });
  it('grup puncak, sembunyi satu per satu, dan isolasi', () => {
    expect(Array.from(hitungTampak(indeks, { ...LAPISAN_KOSONG, grupMati: new Set([1]) }))).toEqual([1, 1, 0]);
    expect(Array.from(hitungTampak(indeks, { ...LAPISAN_KOSONG, sembunyi: new Set([0]) }))).toEqual([0, 1, 1]);
    expect(Array.from(hitungTampak(indeks, { ...LAPISAN_AWAL, isolasi: 1 }))).toEqual([0, 1, 0]);
  });
  it('gabungan rangka + otot: urut paket, grup digeser, duplikat dibuang, otot berlapis', () => {
    const g = gabungIndeks([otot, rangka]);
    expect(g.struktur.map((x) => `${x.paket}/${x.id}`)).toEqual([
      'rangka/Humerus.r', 'rangka/Lig.r', 'rangka/Gigi', 'otot/Deltoid.r', 'otot/Supraspinatus.r',
    ]);
    expect(g.grup[g.struktur[3].grup[0]].en).toBe('Muscles of upper limb');
    expect(g.struktur.map((x) => x.lapis ?? '-')).toEqual(['-', '-', '-', 'luar', 'dalam']);
  });
  it('mematikan otot superfisial membuka otot dalam, rangka tidak tersentuh', () => {
    const g = gabungIndeks([rangka, otot]);
    expect(Array.from(hitungTampak(g, { ...LAPISAN_KOSONG, lapisMati: new Set(['luar']) }))).toEqual([1, 1, 1, 0, 1]);
  });
});

describe('kewajiban lisensi CC BY-SA', () => {
  it('modul membawa LICENSE dengan snapshot sumbernya', () => {
    const lisensi = readFileSync(resolve(ROOT, 'src/belajar/LICENSE.md'), 'utf8');
    expect(lisensi).toMatch(/CC BY-SA 4\.0/);
    expect(lisensi).toMatch(/4a317a3b751835be3f4dcbc5550d3b7cd2cb8e97/);
    expect(lisensi).toMatch(/BodyParts3D/);
  });
});
