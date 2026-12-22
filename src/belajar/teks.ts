/**
 * Teks antarmuka atlas Belajar, Indonesia dan Inggris. Modul ini tidak memakai
 * i18n aplikasi induk supaya bisa berdiri sendiri (dibuka sebagai CC BY-SA).
 */
export type Bahasa = 'id' | 'en';

const KAMUS = {
  judul: ['Belajar Anatomi', 'Learn Anatomy'],
  atlas: ['Atlas', 'Atlas'],
  kuis: ['Kuis', 'Quiz'],
  kembali: ['Kembali', 'Back'],
  cari: ['Cari nama Latin atau Inggris', 'Search Latin or English name'],
  lapisan: ['Lapisan', 'Layers'],
  jaringan: ['Jaringan', 'Tissue'],
  regio: ['Bagian', 'Region'],
  semua: ['Tampilkan semua', 'Show all'],
  sembunyikan: ['Sembunyikan', 'Hide'],
  isolasi: ['Isolasi', 'Isolate'],
  fokus: ['Fokus', 'Focus'],
  tutup: ['Tutup', 'Close'],
  memuat: ['Memuat model', 'Loading model'],
  gagal: ['Model gagal dimuat. Periksa koneksi lalu coba lagi.', 'The model failed to load. Check your connection and try again.'],
  cobaLagi: ['Coba lagi', 'Try again'],
  segera: ['segera', 'soon'],
  premium: ['Premium', 'Premium'],
  gratis: ['gratis', 'free'],
  ketukStruktur: ['Ketuk sebuah struktur untuk melihat namanya.', 'Tap a structure to see its name.'],
  kuisTunjuk: ['Ketuk', 'Tap'],
  benar: ['Benar', 'Correct'],
  salah: ['Bukan, itu', 'No, that is'],
  lanjut: ['Lanjut', 'Next'],
  lewati: ['Lewati', 'Skip'],
  skor: ['Skor', 'Score'],
  mainLagi: ['Main lagi', 'Play again'],
  selesai: ['Selesai', 'Done'],
  soal: ['Soal', 'Question'],
  kuisKosong: ['Tidak ada struktur yang cukup besar di lapisan yang tampil.', 'No structure large enough in the visible layers.'],
  kanan: ['kanan', 'right'],
  kiri: ['kiri', 'left'],
  sumber: ['Model: Z-Anatomy & BodyParts3D, CC BY-SA 4.0', 'Model: Z-Anatomy & BodyParts3D, CC BY-SA 4.0'],
  hasilKosong: ['Tidak ditemukan.', 'Nothing found.'],
  kedalaman: ['Kedalaman otot', 'Muscle depth'],
  ototLuar: ['Otot superfisial', 'Superficial muscles'],
  ototDalam: ['Otot dalam', 'Deep muscles'],
  minimalSatu: ['Minimal satu paket tampil.', 'Keep at least one package visible.'],
} as const satisfies Record<string, readonly [string, string]>;

export type KunciTeks = keyof typeof KAMUS;

export function teks(b: Bahasa, k: KunciTeks): string {
  return KAMUS[k][b === 'id' ? 0 : 1];
}

/** Nama kategori jaringan Z-Anatomy dalam bahasa pemain; yang tak dikenal tampil apa adanya. */
const KATEGORI: Record<string, readonly [string, string]> = {
  Bone: ['Tulang', 'Bone'],
  Cartilage: ['Kartilago', 'Cartilage'],
  Ligament: ['Ligamen', 'Ligament'],
  'Articular capsule': ['Kapsul sendi', 'Joint capsule'],
  Teeth: ['Gigi', 'Teeth'],
  Fat: ['Lemak', 'Fat'],
  Muscle: ['Otot', 'Muscle'],
  Tendon: ['Tendon', 'Tendon'],
  Fascia: ['Fasia', 'Fascia'],
  Bursa: ['Bursa', 'Bursa'],
  'Tendon sheath': ['Selubung tendon', 'Tendon sheath'],
  Suture: ['Sutura', 'Suture'],
  Myocardium: ['Miokardium', 'Myocardium'],
  Valve: ['Katup', 'Valve'],
  Artery: ['Arteri', 'Artery'],
  Vein: ['Vena', 'Vein'],
  'Pulmonary artery': ['Arteri pulmonalis', 'Pulmonary artery'],
  'Pulmonary vein': ['Vena pulmonalis', 'Pulmonary vein'],
  Cortex: ['Korteks serebri', 'Cerebral cortex'],
  Nucleus: ['Nukleus & ganglia basal', 'Nuclei & basal ganglia'],
  'White matter': ['Substansia alba', 'White matter'],
  Ventricle: ['Ventrikel', 'Ventricles'],
  'Choroid plexus': ['Pleksus koroideus', 'Choroid plexus'],
  Dura: ['Dura mater', 'Dura mater'],
  Brainstem: ['Batang otak', 'Brainstem'],
  Cerebellum: ['Serebelum', 'Cerebellum'],
  'Spinal grey': ['Medula spinalis, substansia grisea', 'Spinal cord, grey matter'],
  'Spinal white': ['Medula spinalis, substansia alba', 'Spinal cord, white matter'],
  Nerve: ['Saraf & ganglion', 'Nerves & ganglia'],
  Eye: ['Mata & kelenjar lakrimal', 'Eye & lacrimal apparatus'],
  'Eye media': ['Kornea, lensa & isi bola mata', 'Cornea, lens & ocular media'],
  Lain: ['Lainnya', 'Other'],
};

export const adaNamaKategori = (kat: string): boolean => kat in KATEGORI;

export function namaKategori(b: Bahasa, kat: string): string {
  const k = KATEGORI[kat];
  return k ? k[b === 'id' ? 0 : 1] : kat;
}

export function namaSisi(b: Bahasa, sisi: '' | 'l' | 'r'): string {
  if (!sisi) return '';
  return teks(b, sisi === 'l' ? 'kiri' : 'kanan');
}
