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
  // Saraf tepi setipis setengah milimeter: petak 14 bit (0,1 mm) membuatnya bergerigi.
  ...(paket === 'saraf' ? ['-vp', '16'] : []),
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
  'sense organs': 'Organa sensuum',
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
const latin = (en) => (ta2.get(en.toLowerCase()) ?? LATIN_TAMBAHAN.get(en.toLowerCase()) ?? '')
  .replace(/^Trucus\b/, 'Truncus'); // salah ketik di TA2.csv

// Korteks Z-Anatomy memakai parselasi Destrieux dengan nama kerja FreeSurfer
// ("Lat_Fis-post", "Orbital gyri (Frontomarginal gyrus and sulcus*)"). Nama tampilnya
// menurut Destrieux dkk. 2010 (NeuroImage 53:1-15); Latin dari TA2 bila ada, selain itu
// padanan nama Destrieux-nya.
const KORTEKS = new Map(Object.entries({
  'Cingulate sulcus (Marginal part*)': ['Marginal branch of cingulate sulcus'],
  'Anterior occipital sulcus*': ['Anterior occipital sulcus', 'Sulcus occipitalis anterior'],
  'Orbital gyri (Frontomarginal gyrus and sulcus*)': ['Frontomarginal gyrus and sulcus', 'Gyrus et sulcus frontomarginalis'],
  'Paracentral gyrus and sulcus*': ['Paracentral lobule and sulcus', 'Lobulus et sulcus paracentralis'],
  'Transverse frontopolar gyrus and sulcus*': ['Transverse frontopolar gyri and sulci', 'Gyri et sulci frontopolares transversi'],
  'Straight gyrus (Gyrus rectus)': ['Straight gyrus'],
  'Lat_Fis-ant-Vertical': ['Ascending ramus of lateral sulcus', 'Ramus ascendens sulci lateralis'],
  'Lat_Fis-ant-Horizont': ['Anterior ramus of lateral sulcus', 'Ramus anterior sulci lateralis'],
  'Lat_Fis-post': ['Posterior ramus of lateral sulcus', 'Ramus posterior sulci lateralis'],
  'Orbital sulci (H-shaped orbital sulci*)': ['Orbital sulci'],
  'Orbital sulci (Lateral Orbital sulcus*)': ['Lateral orbital sulcus', 'Sulcus orbitalis lateralis'],
  'Precentral sulcus (inferior part)*': ['Inferior part of precentral sulcus', 'Pars inferior sulci precentralis'],
  'Precentral sulcus (Superior part)*': ['Superior part of precentral sulcus', 'Pars superior sulci precentralis'],
  'Inferior occipital gyrus and sulcus*': ['Inferior occipital gyrus and sulcus', 'Gyrus et sulcus occipitalis inferior'],
  'Lateral occipital gyrus (Middle occipital gyrus*)': ['Middle occipital gyrus', 'Gyrus occipitalis medius'],
  'Lunate sulcus': ['Lunate sulcus', 'Sulcus lunatus'],
  'Superior temporal gyrus (Lateral part)': ['Superior temporal gyrus'],
  'Medial occipitotemporal gyrus (Parahippocampal*)': ['Parahippocampal gyrus', 'Gyrus parahippocampalis'],
  'Occipitotemporal sulcus (Lateral part*)': ['Lateral occipitotemporal sulcus', 'Sulcus occipitotemporalis lateralis'],
  'Insula (Subcentral gyrus and ant. and post. sulci*)': ['Subcentral gyrus and sulci', 'Gyrus et sulci subcentrales'],
  'Cingulate gyrus and sulcus (Middle anterior part)': ['Middle anterior part of cingulate gyrus and sulcus', 'Pars media anterior gyri et sulci cinguli'],
  'Cingulate gyrus and sulcus (Middle posterior part)': ['Middle posterior part of cingulate gyrus and sulcus', 'Pars media posterior gyri et sulci cinguli'],
  'Cingulate gyrus and sulcus (Posterior dorsal part)': ['Posterior dorsal part of cingulate gyrus', 'Pars posterior dorsalis gyri cinguli'],
  'Cingulate gyrus (Posteroventral part*)': ['Isthmus of cingulate gyrus'],
  'Posterior transverse collateral sulcus': ['Posterior transverse collateral sulcus', 'Sulcus collateralis transversus posterior'],
  'Sulcus interm_prim-Jensen': ['Primary intermediate sulcus (Jensen)', 'Sulcus intermedius primus'],
}));
for (const [en, la] of KORTEKS.values()) if (la) LATIN_TAMBAHAN.set(en.toLowerCase(), la);

/** Salah ketik di nama objek Z-Anatomy; id node tetap nama aslinya. */
function bersihkanNama(en) {
  if (KORTEKS.has(en)) return KORTEKS.get(en)[0];
  return en
    .replace(/\s{2,}/g, ' ')
    .replace(/'$/, '') // kembaran di sumber: "Central canal'"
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
