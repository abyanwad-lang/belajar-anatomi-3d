// Atlas Belajar, langkah 2: GLB mentah dari tools/build-z-anatomy.py -> aset siap saji.
//
//   node tools/pack-z-anatomy.mjs rangka
//
// - public/assets/anatomi/<paket>.glb: dimampatkan gltfpack (meshopt + kuantisasi),
//   satu node per struktur (-kn), material kategori dipertahankan (-km);
// - src/belajar/data/<paket>.json: nama Latin (TA2), nama Inggris, sisi, grup, kategori.
//
// Nama Latin diambil dari TA2.csv milik Z-Anatomy (kolom English -> Latin), snapshot
// yang sama dengan modelnya (output/z-anatomy/sources/SNAPSHOT.txt). Semua keluaran
// ini karya turunan Z-Anatomy, jadi CC BY-SA 4.0 (src/belajar/LICENSE.md).
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const paket = process.argv[2];
if (!paket) throw new Error('pakai: node tools/pack-z-anatomy.mjs <paket>');

const RAW = resolve(ROOT, 'output/z-anatomy/raw');
const OUT_GLB = resolve(ROOT, 'public/assets/anatomi');
const OUT_JSON = resolve(ROOT, 'src/belajar/data');
mkdirSync(OUT_GLB, { recursive: true });
mkdirSync(OUT_JSON, { recursive: true });

execFileSync(process.execPath, [
  resolve(ROOT, 'node_modules/gltfpack/cli.js'),
  '-i', resolve(RAW, `${paket}.glb`), '-o', resolve(OUT_GLB, `${paket}.glb`),
  '-cc', '-kn', '-km',
], { stdio: 'inherit' });

// TA2.csv: tiap baris dibungkus kutip, isinya dipisah titik koma.
const ta2 = new Map();
for (const baris of readFileSync(resolve(ROOT, 'output/z-anatomy/sources/TA2.csv'), 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/)) {
  const kol = baris.trim().replace(/^"|"$/g, '').split(';');
  if (kol.length > 2 && kol[1] && !ta2.has(kol[1].trim().toLowerCase())) ta2.set(kol[1].trim().toLowerCase(), kol[2].trim());
}
// Nama yang tidak tercantum di TA2: cabang kortikal a. cerebri media ada di
// Terminologia Neuroanatomica (FIPAT 2017), bukan TA2; sisanya beda tulis.
const LATIN_TAMBAHAN = new Map(Object.entries({
  'proximal lateral striate branches': 'Rami striati laterales proximales',
  'distal lateral striate branches': 'Rami striati laterales distales',
  'insular branches of middle cerebral artery (m2-segment)': 'Rami insulares arteriae mediae cerebri (M2)',
  'anterior temporal branch': 'Ramus temporalis anterior',
  'posterior temporal branch': 'Ramus temporalis posterior',
  'branch to angular gyrus': 'Ramus gyri angularis',
  'temporo-occipital branch': 'Ramus temporooccipitalis',
  'prefrontal artery': 'Arteria prefrontalis',
  'lateral frontobasal artery': 'Arteria frontobasalis lateralis',
  'posterior parietal artery': 'Arteria parietalis posterior',
  'artery of central sulcus': 'Arteria sulci centralis',
  'artery of precentral sulcus': 'Arteria sulci precentralis',
  'middle genicular artery': 'Arteria media genus',
}));
const latin = (en) => ta2.get(en.toLowerCase()) ?? LATIN_TAMBAHAN.get(en.toLowerCase()) ?? '';

/** Salah ketik di nama objek Z-Anatomy; id node tetap nama aslinya. */
function bersihkanNama(en) {
  return en
    .replace(/\s*\(\/\/[^)]*\)$/, '') // catatan penyunting: "Inferior vein of left ventricle (//Posterior '')"
    .replace(/\(M(\d) segment\)$/, '(M$1-segment)')
    .replace(/\.+$/, '')
    .trim();
}

const meta = JSON.parse(readFileSync(resolve(RAW, `${paket}.json`), 'utf8'));
const grup = [];
const idxGrup = new Map();
const kodeGrup = (en) => {
  if (!idxGrup.has(en)) { idxGrup.set(en, grup.length); grup.push({ en, la: latin(en) }); }
  return idxGrup.get(en);
};
const struktur = meta.map((m) => ({
  id: m.node,
  la: latin(bersihkanNama(m.en)),
  en: bersihkanNama(m.en),
  sisi: m.sisi,
  // Akar ("Skeletal system", "Joints") dibuang: sudah dinyatakan oleh paketnya.
  grup: m.grup.slice(1).map(kodeGrup),
  kat: m.kat,
  ...(m.luar ? { luar: true } : {}),
}));

const tanpaLatin = struktur.filter((s) => !s.la).map((s) => s.en);
writeFileSync(resolve(OUT_JSON, `${paket}.json`), JSON.stringify({ paket, grup, struktur }) + '\n');
console.log(`${paket}: ${struktur.length} struktur, ${grup.length} grup, tanpa Latin: ${[...new Set(tanpaLatin)].join(', ') || '-'}`);
