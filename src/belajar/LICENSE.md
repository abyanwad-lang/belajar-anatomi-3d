# Lisensi modul Belajar (atlas anatomi 3D)

Modul ini, yaitu

- `src/belajar/**` (penampil, kuis, pencarian, indeks nama `data/*.json`),
- `public/assets/anatomi/**` (model GLB),
- `tools/build-z-anatomy.py` dan `tools/pack-z-anatomy.mjs` (alat konversi),

dibagikan dengan lisensi **Creative Commons Attribution-ShareAlike 4.0 International
(CC BY-SA 4.0)**, <https://creativecommons.org/licenses/by-sa/4.0/>.

Lisensi ini mengikuti modelnya. Menurut panduan Z-Anatomy, kode yang dibuat untuk
membaca model dan tidak berfungsi tanpanya ikut menjadi karya turunan. Aplikasi
tempat modul ini dipasang (IGD Sim: kasus, mesin simulasi, akun, pembayaran) bukan
bagian dari modul dan tidak tercakup lisensi ini. Modul ini tidak mengimpor apa pun
dari aplikasi itu; akses, bahasa, dan navigasi diterima lewat props `BelajarScreen`.

## Sumber dan atribusi

- **Z-Anatomy**, The libre 3D atlas of anatomy, CC BY-SA 4.0.
  Gauthier Kervyn (desain, 3D, anatomi), Marcin Zielinski (add-on Blender),
  Lluis Vinent (aplikasi). <https://www.z-anatomy.com/>
  Snapshot: <https://github.com/Z-Anatomy/Models-of-human-anatomy>, commit
  `4a317a3b751835be3f4dcbc5550d3b7cd2cb8e97` (didorong 2026-12-16), diunduh
  2026-12-21. Z-Anatomy menyatakan karya yang dibagikan sebelum 2027 berlisensi
  CC BY-SA 4.0; versi sesudahnya CC BY-NC-SA 4.0 dan **tidak boleh** dipakai di sini
  tanpa lisensi komersial.
- **BodyParts3D**, © The Database Center for Life Science (DBCLS), Kousaku Okubo,
  CC BY 4.0. <https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html>
- **Brain for Blender** (Brainder), Anderson Winkler, CC BY-SA 3.0 Unported; turunannya
  dibagikan di sini dengan versi lisensi yang lebih baru, CC BY-SA 4.0. Rujukan
  Z-Anatomy untuk korteks serebri. <https://brainder.org/brain-for-blender>
- **Cranial Nerves and Foramina**, University of Dundee, CAHID, CC BY 4.0 menurut
  Z-Anatomy. Rujukan Z-Anatomy untuk saraf kranial.
- Nama Latin dari leksikon TA2 (Terminologia Anatomica 2) milik Z-Anatomy
  (`TA2.csv` pada snapshot yang sama).

## Perubahan dari sumber

- Hanya struktur yang tampil di template Z-Anatomy; penanda titik, label teks,
  simpul grup, area origo/insersio, dan struktur varian (nama berkurung) dibuang.
- Modifier dievaluasi, kurva (pembuluh, saraf) diubah jadi mesh, lalu tiap paket
  didesimasi seragam ke anggaran segitiganya (`ANGGARAN` di build-z-anatomy.py).
  Di paket kardio kurva dibuat ulang dengan resolusi lebih kasar (`RESOLUSI_KURVA`)
  dan hanya objek mesh yang didesimasi.
- Nama: tanda titik di ujung dan catatan penyunting dibuang, nama Latin yang tidak ada
  di TA2 (cabang kortikal a. cerebri media) diambil dari Terminologia Neuroanatomica.
  Dua kurva tanpa nama di sumber ("????????", "?x") tidak diambil.
- Paket saraf: nama kerja FreeSurfer di korteks diganti nama Destrieux dkk. 2010;
  sumbu dan garis bantu bola mata serta cangkang segmennya dibuang; warna korteks per lobus.
- Material Z-Anatomy diganti material polos bernama kategori jaringan; warnanya
  ditentukan penampil.
- Dimampatkan gltfpack (EXT_meshopt_compression, KHR_mesh_quantization).

## Yang sengaja tidak disertakan

Komponen pihak ketiga di Z-Anatomy yang berlisensi non-komersial:

- *Anatomy of the Inner Ear* (University of Dundee School of Medicine, CC BY-NC-SA 4.0):
  membran timpani, malleus, incus, stapes, tuba auditiva, vestibulum, cochlea, serta
  n. vestibularis dan n. cochlearis yang menelusurinya. Batang n. VIII tetap ada.
- *Kidney* (Lissie Cowley, CC BY-NC 4.0), termasuk pembuluh intrarenal yang ditelusuri
  dari ginjal itu (a./v. renalis dan cabang hilusnya gambar Z-Anatomy sendiri dan tetap ada).

Struktur yang asalnya tidak bisa dipastikan: Z-Anatomy menyebut rujukan "White matter"
(University of Washington) tanpa lisensi, jadi *White matter of telencephalon* dan
*Septum pellucidum* tidak diambil.

Tes `__tests__/belajar.test.ts` menolak paket yang memuat semua itu.
