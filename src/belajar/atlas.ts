import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { buatBlok, kameraTujuan, penghalang, type Geometri } from './halang';
import type { IndeksAtlas, PaketId } from './paket';

/**
 * Penampil atlas: paket Z-Anatomy yang tampil (mis. rangka + otot) digabung menjadi
 * SATU geometri, supaya ribuan struktur tetap satu draw call di HP. Tiap struktur memegang rentang
 * indeks dan rentang verteks yang bersambung, jadi:
 * - sembunyikan/isolasi = susun ulang buffer indeks dari rentang yang tampil;
 * - sorot = tulis ulang warna verteks rentangnya;
 * - tembus pandang = rentang penghalang dipindah ke mesh kedua yang berbagi verteks;
 * - ketuk = render id struktur ke satu piksel di bawah jari (GPU picking), bukan
 *   raycast ke 450 ribu segitiga.
 */

/** Warna dasar per kategori jaringan; yang tak dikenal abu-abu. */
const WARNA_KAT: Record<string, number> = {
  Bone: 0xe9dcc2,
  Teeth: 0xf6f2e6,
  Cartilage: 0x9fc3d3,
  Ligament: 0xc7ab7c,
  'Articular capsule': 0xb59b78,
  Fat: 0xf0d27a,
  Suture: 0xcfc1a2,
  Muscle: 0xb4554c,
  Tendon: 0xebe4d2,
  Fascia: 0xd8c3a8,
  Bursa: 0x9ec7dc,
  'Tendon sheath': 0xc4dbe4,
  // Kardio: konvensi atlas, arteri merah dan vena biru; a. pulmonalis membawa darah
  // vena (ungu kebiruan), v. pulmonalis darah arteri (merah muda).
  Myocardium: 0xa8473f,
  Valve: 0xead9b6,
  Artery: 0xc8352e,
  Vein: 0x3f5fae,
  'Pulmonary artery': 0x6a62b8,
  'Pulmonary vein': 0xd0606e,
  // Saraf: korteks satu kategori, tetapi diwarnai per lobus; sulkus lebih gelap.
  'Frontal lobe': 0xd9a08c,
  'Parietal lobe': 0xd8bd7e,
  'Temporal lobe': 0x9fb98a,
  'Occipital lobe': 0x93a7cc,
  'Limbic lobe': 0xbd97c4,
  Insula: 0xc98f6d,
  Sulcus: 0xa07f78,
  'Cortex dalam': 0xd8c6ba,
  Nucleus: 0xb0708c,
  'White matter': 0xeee6d6,
  Ventricle: 0x6fb2d6,
  'Choroid plexus': 0xb84a52,
  Dura: 0xcdbfa6,
  Brainstem: 0xd9bfa2,
  Cerebellum: 0xcb9a86,
  'Spinal grey': 0xa98c84,
  'Spinal white': 0xeee6d6,
  Nerve: 0xf0cf52,
  Eye: 0xf1ece4,
  Iris: 0x6b4a32,
  Retina: 0xc9705a,
  Gland: 0xd9a77c,
  'Eye media': 0xb9d6e2,
};

/** Kategori dari nama material GLB ('k:Tendon', mungkin berakhiran '.001'). */
function katMaterial(m: THREE.Material | THREE.Material[]): string | null {
  const nama = (Array.isArray(m) ? m[0] : m)?.name ?? '';
  return nama.startsWith('k:') ? nama.slice(2).replace(/\.\d+$/, '') : null;
}
const WARNA_LAIN = 0xb8b8b8;
const WARNA_SOROT = new THREE.Color(0x2fd3a6);
const WARNA_SALAH = new THREE.Color(0xe0574a);

export interface RentangStruktur {
  i0: number; iN: number; v0: number; vN: number;
  pusat: THREE.Vector3; radius: number;
}

export class AtlasKanvas {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(32, 1, 0.01, 50);
  readonly controls: OrbitControls;
  private pickScene = new THREE.Scene();
  private pickTarget = new THREE.WebGLRenderTarget(1, 1);
  private mesh: THREE.Mesh | null = null;
  private pickMesh: THREE.Mesh | null = null;
  private meshTembus: THREE.Mesh | null = null;
  private tembus: ReadonlySet<number> = new Set();
  private sasaranTembus: number | null = null;
  /** Disusun saat pertama dibutuhkan, dibuang bila paket berganti. */
  private geometriHalang: Geometri | null = null;
  private indeksPenuh = new Uint32Array(0);
  private warnaDasar = new Float32Array(0);
  rentang: RentangStruktur[] = [];
  tampak: Uint8Array = new Uint8Array(0);
  private sorot = new Map<number, THREE.Color>();
  private anim: { dari: THREE.Vector3; ke: THREE.Vector3; jDari: number; jKe: number; t0: number } | null = null;
  private raf = 0;
  private resize: ResizeObserver;

  constructor(private wadah: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    wadah.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.touchAction = 'none';

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 1.6));
    const kunci = new THREE.DirectionalLight(0xffffff, 1.6);
    kunci.position.set(1.5, 2, 3);
    this.camera.add(kunci);
    const isi = new THREE.DirectionalLight(0xffffff, 0.5);
    isi.position.set(-2, -1, 1);
    this.camera.add(isi);
    this.scene.add(this.camera);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.12;
    this.controls.minDistance = 0.08;
    this.controls.maxDistance = 6;
    // Model diputar saat ada sasaran yang dibuka: penghalangnya dihitung lagi dari sudut baru.
    this.controls.addEventListener('end', () => { if (this.sasaranTembus !== null) this.bukaHalangan(this.sasaranTembus); });

    this.resize = new ResizeObserver(() => this.ukur());
    this.resize.observe(wadah);
    this.ukur();
    const loop = () => {
      this.raf = requestAnimationFrame(loop);
      this.langkahAnimasi();
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
    };
    loop();
  }

  private ukur() {
    const w = this.wadah.clientWidth || 1;
    const h = this.wadah.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  async muat(
    sumber: readonly { paket: PaketId; url: string }[], indeks: IndeksAtlas, kemajuan?: (f: number) => void,
  ): Promise<void> {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const masuk = sumber.map(() => ({ dapat: 0, total: 0 }));
    const lapor = () => {
      const total = masuk.reduce((a, x) => a + x.total, 0);
      if (total) kemajuan?.(masuk.reduce((a, x) => a + x.dapat, 0) / total);
    };
    const gltfs = await Promise.all(sumber.map((sb, i) => loader.loadAsync(sb.url, (e) => {
      masuk[i] = { dapat: e.loaded, total: e.total };
      lapor();
    })));
    // Nama dari JSON glTF, bukan Object3D.name: GLTFLoader membuang titik dan
    // mengganti spasi ("Femur.r" jadi "Femurr"), padahal titik itu penanda sisi.
    const perNama = new Map<string, THREE.Object3D>();
    gltfs.forEach((gltf, i) => {
      gltf.scene.updateMatrixWorld(true);
      const simpul = (gltf.parser.json as { nodes?: { name?: string }[] }).nodes ?? [];
      gltf.scene.traverse((o) => {
        const n = gltf.parser.associations.get(o)?.nodes;
        const nama = n !== undefined ? simpul[n]?.name : undefined;
        const kunci = nama && `${sumber[i].paket}/${nama}`;
        if (kunci && !perNama.has(kunci)) perNama.set(kunci, o);
      });
    });

    // Kumpulkan mesh tiap struktur dalam urutan indeks, lalu hitung ukuran buffer.
    const bagian: THREE.Mesh[][] = indeks.struktur.map((s) => {
      const node = perNama.get(`${s.paket}/${s.id}`);
      const hasil: THREE.Mesh[] = [];
      node?.traverse((o) => { if ((o as THREE.Mesh).isMesh) hasil.push(o as THREE.Mesh); });
      return hasil;
    });
    let nV = 0;
    let nI = 0;
    for (const ms of bagian) for (const m of ms) {
      nV += m.geometry.attributes.position.count;
      nI += m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count;
    }
    const pos = new Float32Array(nV * 3);
    const nor = new Float32Array(nV * 3);
    const warna = new Float32Array(nV * 3);
    const sid = new Float32Array(nV);
    const idx = new Uint32Array(nI);
    const v = new THREE.Vector3();
    const nm = new THREE.Matrix3();
    const c = new THREE.Color();
    let ov = 0;
    let oi = 0;
    this.rentang = indeks.struktur.map((s, k) => {
      const v0 = ov;
      const i0 = oi;
      const kotak = new THREE.Box3();
      for (const m of bagian[k]) {
        // Warna per primitif: perut otot merah, tendonnya putih, dalam satu struktur.
        const kat = katMaterial(m.material) ?? s.kat;
        c.setHex(WARNA_KAT[kat] ?? WARNA_KAT[s.kat] ?? WARNA_LAIN, THREE.SRGBColorSpace);
        const g = m.geometry;
        const p = g.attributes.position;
        const n = g.attributes.normal;
        nm.getNormalMatrix(m.matrixWorld);
        for (let j = 0; j < p.count; j++) {
          const o3 = (ov + j) * 3;
          v.fromBufferAttribute(p, j).applyMatrix4(m.matrixWorld);
          pos[o3] = v.x; pos[o3 + 1] = v.y; pos[o3 + 2] = v.z;
          kotak.expandByPoint(v);
          if (n) {
            v.fromBufferAttribute(n, j).applyMatrix3(nm).normalize();
            nor[o3] = v.x; nor[o3 + 1] = v.y; nor[o3 + 2] = v.z;
          }
          warna[o3] = c.r; warna[o3 + 1] = c.g; warna[o3 + 2] = c.b;
          sid[ov + j] = k + 1;
        }
        // Sisi kiri Z-Anatomy adalah cerminan (skala negatif). Three.js biasanya membalik
        // frontFace untuk mesh seperti itu, tetapi di sini transformasinya dipanggang ke
        // verteks, jadi urutan tiap segitiga harus dibalik sendiri; tanpa itu separuh
        // tubuh tampil dari sisi dalamnya dan lebih gelap.
        const cermin = m.matrixWorld.determinant() < 0;
        const nTitik = g.index ? g.index.count : p.count;
        for (let j = 0; j < nTitik; j += 3) {
          for (let q = 0; q < 3; q++) {
            const sumber = j + (cermin && q > 0 ? 3 - q : q);
            idx[oi + j + q] = (g.index ? g.index.getX(sumber) : sumber) + ov;
          }
        }
        oi += nTitik;
        ov += p.count;
      }
      const bola = kotak.isEmpty() ? new THREE.Sphere() : kotak.getBoundingSphere(new THREE.Sphere());
      return { i0, iN: oi - i0, v0, vN: ov - v0, pusat: bola.center, radius: bola.radius };
    });

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(warna, 3));
    geo.setAttribute('sid', new THREE.BufferAttribute(sid, 1));
    geo.setIndex(new THREE.BufferAttribute(idx.slice(), 1));
    geo.computeBoundingSphere();
    this.indeksPenuh = idx;
    this.warnaDasar = warna.slice();
    this.tampak = new Uint8Array(indeks.struktur.length).fill(1);

    this.bersihkanMesh();
    this.mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0 }));
    this.scene.add(this.mesh);
    const geoTembus = new THREE.BufferGeometry();
    for (const n of ['position', 'normal', 'color']) geoTembus.setAttribute(n, geo.getAttribute(n));
    geoTembus.setIndex(new THREE.BufferAttribute(new Uint32Array(0), 1));
    geoTembus.boundingSphere = geo.boundingSphere;
    this.meshTembus = new THREE.Mesh(geoTembus, new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.62, metalness: 0, transparent: true, opacity: 0.16, depthWrite: false,
    }));
    this.meshTembus.visible = false;
    this.scene.add(this.meshTembus);
    this.pickMesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      vertexShader: `attribute float sid; varying vec3 vId;
        void main(){ float i = sid; vId = vec3(mod(i,256.0), mod(floor(i/256.0),256.0), floor(i/65536.0))/255.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: 'varying vec3 vId; void main(){ gl_FragColor = vec4(vId,1.0); }',
    }));
    this.pickScene.add(this.pickMesh);
    this.pasKamera();
  }

  private bersihkanMesh() {
    if (this.mesh) {
      this.scene.remove(this.mesh);
      this.mesh.geometry.dispose();
      (this.mesh.material as THREE.Material).dispose();
    }
    if (this.pickMesh) {
      this.pickScene.remove(this.pickMesh);
      (this.pickMesh.material as THREE.Material).dispose();
    }
    if (this.meshTembus) {
      this.scene.remove(this.meshTembus);
      this.meshTembus.geometry.dispose();
      (this.meshTembus.material as THREE.Material).dispose();
    }
    this.mesh = this.pickMesh = this.meshTembus = null;
    this.sorot.clear();
    this.tembus = new Set();
    this.sasaranTembus = null;
    this.geometriHalang = null;
  }

  /** Bingkai kamera ke semua struktur yang tampil, dari depan. */
  pasKamera(animasi = false) {
    const kotak = new THREE.Box3();
    this.rentang.forEach((r, i) => {
      if (this.tampak[i] && r.vN) kotak.expandByPoint(r.pusat.clone().addScalar(r.radius)).expandByPoint(r.pusat.clone().addScalar(-r.radius));
    });
    if (kotak.isEmpty()) return;
    const bola = kotak.getBoundingSphere(new THREE.Sphere());
    // Sedikit lebih jauh dan bidik agak ke atas: kepala tidak tertutup kolom cari,
    // kaki tidak tertutup kartu nama di bawah.
    const pusat = bola.center.clone().add(new THREE.Vector3(0, bola.radius * 0.05, 0));
    this.arahkan(pusat, bola.radius * 1.18, animasi, new THREE.Vector3(0, 0, 1));
  }

  /** Dekatkan kamera ke satu struktur; `konteks` menyisakan sekitarnya agar letaknya terbaca. */
  fokus(i: number, konteks = false) {
    const r = this.rentang[i];
    if (!r?.vN) return;
    this.arahkan(r.pusat, Math.max(r.radius, konteks ? 0.2 : 0.03), true);
  }

  private arahkan(pusat: THREE.Vector3, radius: number, animasi: boolean, arah?: THREE.Vector3) {
    const jarak = radius / Math.sin(THREE.MathUtils.degToRad(this.camera.fov / 2)) * 1.08;
    const dir = (arah ?? this.camera.position.clone().sub(this.controls.target)).normalize();
    if (!animasi) {
      this.controls.target.copy(pusat);
      this.camera.position.copy(pusat).addScaledVector(dir, jarak);
      return;
    }
    this.anim = {
      dari: this.controls.target.clone(), ke: pusat.clone(),
      jDari: this.camera.position.distanceTo(this.controls.target), jKe: jarak, t0: performance.now(),
    };
  }

  private langkahAnimasi() {
    if (!this.anim) return;
    const t = Math.min(1, (performance.now() - this.anim.t0) / 450);
    const e = 1 - (1 - t) ** 3;
    const dir = this.camera.position.clone().sub(this.controls.target).normalize();
    this.controls.target.lerpVectors(this.anim.dari, this.anim.ke, e);
    const j = this.anim.jDari + (this.anim.jKe - this.anim.jDari) * e;
    this.camera.position.copy(this.controls.target).addScaledVector(dir, j);
    if (t >= 1) this.anim = null;
  }

  setTampak(tampak: Uint8Array) {
    this.tampak = tampak;
    if (this.sasaranTembus !== null) this.bukaHalangan(this.sasaranTembus);
    else this.susunIndeks();
  }

  /**
   * Tembuskan struktur yang menutupi `i` dari arah kamera; null mengembalikan semuanya.
   * Selagi kamera beranimasi, yang dihitung posisi akhirnya, bukan posisi saat ini.
   */
  bukaHalangan(i: number | null) {
    this.sasaranTembus = i;
    if (i === null || !this.mesh) {
      if (!this.tembus.size) return;
      this.tembus = new Set();
    } else {
      const kamera = this.anim
        ? kameraTujuan(this.camera.position, this.controls.target, this.anim.ke, this.anim.jKe)
        : this.camera.position;
      if (!this.geometriHalang) {
        const g: Geometri = { posisi: this.mesh.geometry.attributes.position.array, indeks: this.indeksPenuh, rentang: this.rentang };
        this.geometriHalang = { ...g, blok: buatBlok(g) };
      }
      this.tembus = new Set(penghalang(this.geometriHalang, kamera, i, this.tampak));
    }
    this.susunIndeks();
  }

  /** Bagi segitiga yang tampil ke mesh padat dan mesh tembus pandang. */
  private susunIndeks() {
    if (!this.mesh || !this.meshTembus) return;
    const ambil = (pakai: (i: number) => boolean) => {
      let n = 0;
      this.rentang.forEach((r, i) => { if (this.tampak[i] && pakai(i)) n += r.iN; });
      const sub = new Uint32Array(n);
      let o = 0;
      this.rentang.forEach((r, i) => {
        if (!this.tampak[i] || !pakai(i)) return;
        sub.set(this.indeksPenuh.subarray(r.i0, r.i0 + r.iN), o);
        o += r.iN;
      });
      return new THREE.BufferAttribute(sub, 1);
    };
    this.mesh.geometry.setIndex(ambil((i) => !this.tembus.has(i)));
    this.meshTembus.visible = this.tembus.size > 0;
    this.meshTembus.geometry.setIndex(ambil((i) => this.tembus.has(i)));
  }

  /** Warnai struktur: 'pilih' hijau, 'salah' merah, null kembali ke warna jaringannya. */
  setSorot(i: number, jenis: 'pilih' | 'salah' | null) {
    if (jenis) this.sorot.set(i, jenis === 'pilih' ? WARNA_SOROT : WARNA_SALAH);
    else this.sorot.delete(i);
    this.tulisWarna(i);
  }

  hapusSorot() {
    const lama = [...this.sorot.keys()];
    this.sorot.clear();
    lama.forEach((i) => this.tulisWarna(i));
  }

  private tulisWarna(i: number) {
    const r = this.rentang[i];
    if (!r || !this.mesh) return;
    const attr = this.mesh.geometry.attributes.color as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    const s = this.sorot.get(i);
    if (s) {
      // THREE.Color dari hex sudah dikonversi ke ruang linear kerja, sama dengan warna verteks.
      for (let j = r.v0; j < r.v0 + r.vN; j++) { arr[j * 3] = s.r; arr[j * 3 + 1] = s.g; arr[j * 3 + 2] = s.b; }
    } else {
      arr.set(this.warnaDasar.subarray(r.v0 * 3, (r.v0 + r.vN) * 3), r.v0 * 3);
    }
    attr.addUpdateRange(r.v0 * 3, r.vN * 3);
    attr.needsUpdate = true;
  }

  /** Struktur di bawah titik layar (koordinat klien), atau -1. */
  ambil(clientX: number, clientY: number): number {
    if (!this.pickMesh) return -1;
    const kotak = this.renderer.domElement.getBoundingClientRect();
    const dpr = this.renderer.getPixelRatio();
    const x = Math.floor((clientX - kotak.left) * dpr);
    const y = Math.floor((clientY - kotak.top) * dpr);
    const w = Math.floor(kotak.width * dpr);
    const h = Math.floor(kotak.height * dpr);
    this.camera.setViewOffset(w, h, x, y, 1, 1);
    const bersihLama = this.renderer.getClearColor(new THREE.Color()).getHex();
    const alphaLama = this.renderer.getClearAlpha();
    this.renderer.setRenderTarget(this.pickTarget);
    this.renderer.setClearColor(0x000000, 1);
    this.renderer.clear();
    this.renderer.render(this.pickScene, this.camera);
    const px = new Uint8Array(4);
    this.renderer.readRenderTargetPixels(this.pickTarget, 0, 0, 1, 1, px);
    this.renderer.setRenderTarget(null);
    this.renderer.setClearColor(bersihLama, alphaLama);
    this.camera.clearViewOffset();
    const id = px[0] + px[1] * 256 + px[2] * 65536;
    return id - 1;
  }

  buang() {
    cancelAnimationFrame(this.raf);
    this.resize.disconnect();
    this.controls.dispose();
    this.bersihkanMesh();
    this.pickTarget.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
