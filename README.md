# Belajar Anatomi 3D

Atlas anatomi 3D di peramban dengan kuis tunjuk: putar model, nyalakan dan matikan
lapisan (jaringan, regio, otot superfisial/dalam), ketuk struktur untuk melihat nama
Latin (Terminologia Anatomica 2) dan Inggrisnya, lalu uji diri: aplikasi menyebut
satu struktur, kamu mengetuknya.

Ini modul *Belajar* dari [Chiron IGD Sim](https://igd-sim.my.id), diterbitkan
terpisah karena modelnya berlisensi **CC BY-SA 4.0**.

*A browser 3D anatomy atlas with a point-and-tap quiz, built on Z-Anatomy. CC BY-SA 4.0.*

## Menjalankan

```bash
npm install
npm run dev     # demo di http://localhost:5173
npm test        # tes modul
```

Pakai di aplikasi React lain:

```tsx
import { BelajarScreen } from './src/belajar/BelajarScreen';

<BelajarScreen bahasa="id" terbuka={() => true} onTerkunci={() => {}} onKeluar={() => {}} />
```

Model GLB dimampatkan dengan `EXT_meshopt_compression`; bila halamanmu memakai CSP,
`script-src` butuh `'wasm-unsafe-eval'`.

## Paket

Satu GLB dan satu indeks nama per sistem tubuh di `public/assets/anatomi/` dan
`src/belajar/data/`. Yang sudah ada tercantum sebagai `siap: true` di
`src/belajar/paket.ts`; beberapa paket bisa ditampilkan bersama (otot di atas rangka).

## Membangun ulang model

1. Unduh `Z-Anatomy.zip` dan `TA2.csv` dari
   [Z-Anatomy/Models-of-human-anatomy](https://github.com/Z-Anatomy/Models-of-human-anatomy)
   pada commit `4a317a3b751835be3f4dcbc5550d3b7cd2cb8e97` ke `output/z-anatomy/sources/`,
   lalu ekstrak.
2. `blender --background output/z-anatomy/sources/Z-Anatomy/Startup.blend --python tools/build-z-anatomy.py -- <paket>`
3. `node tools/pack-z-anatomy.mjs <paket>`

## Lisensi

CC BY-SA 4.0, lihat `LICENSE`. Sumber, atribusi, perubahan, dan bagian yang sengaja
tidak disertakan: `src/belajar/LICENSE.md`.

- Z-Anatomy, The libre 3D atlas of anatomy (G. Kervyn, M. Zielinski, L. Vinent), CC BY-SA 4.0
- BodyParts3D, © The Database Center for Life Science, CC BY 4.0
