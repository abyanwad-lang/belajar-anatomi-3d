import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AtlasKanvas } from './atlas';
import { cariStruktur } from './cari';
import { jawab, kandidatKuis, ketukanTepat, lanjut, mulaiRonde, selesai, sudahDijawab, type Ronde } from './kuis';
import { daftarGrupPuncak, daftarKategori, hitungTampak, LAPISAN_AWAL, LAPISAN_KOSONG, ubahSet, type Lapisan } from './lapisan';
import { gabungIndeks, muatIndeks, PAKET, urlModel, type IndeksAtlas, type PaketId, type Struktur } from './paket';
import { namaKategori, namaSisi, teks, type Bahasa } from './teks';
import './belajar.css';

/**
 * Mode Belajar: atlas anatomi 3D dari Z-Anatomy, dengan kuis tunjuk.
 *
 * Modul ini (src/belajar/**, tools/build-z-anatomy.py, tools/pack-z-anatomy.mjs, dan
 * public/assets/anatomi/**) berlisensi CC BY-SA 4.0 karena modelnya. Ia tidak
 * mengimpor apa pun dari aplikasi induk: akses paket, bahasa, dan jalan keluar
 * diberikan lewat props, jadi modul ini bisa diterbitkan apa adanya.
 */
export interface BelajarProps {
  bahasa: Bahasa;
  /** Apakah pemain boleh membuka paket ini (paywall diputuskan aplikasi induk). */
  terbuka: (p: PaketId) => boolean;
  onTerkunci: (p: PaketId) => void;
  onKeluar: () => void;
  /** Tautan ke kode sumber modul ini, kewajiban CC BY-SA. */
  urlSumber?: string;
}

type Status = { tahap: 'memuat'; f: number } | { tahap: 'siap' } | { tahap: 'gagal' };

export function BelajarScreen({ bahasa, terbuka, onTerkunci, onKeluar, urlSumber }: BelajarProps) {
  const t = useCallback((k: Parameters<typeof teks>[1]) => teks(bahasa, k), [bahasa]);
  const wadah = useRef<HTMLDivElement>(null);
  const atlas = useRef<AtlasKanvas | null>(null);
  // Paket yang tampil bersama, urut sesuai PAKET. Otot paling berguna di atas rangka.
  const [aktif, setAktif] = useState<PaketId[]>(['rangka']);
  const kunciAktif = aktif.join(',');
  const [indeks, setIndeks] = useState<IndeksAtlas | null>(null);
  const [status, setStatus] = useState<Status>({ tahap: 'memuat', f: 0 });
  const [percobaan, setPercobaan] = useState(0);
  const [mode, setMode] = useState<'atlas' | 'kuis'>('atlas');
  const [lapisan, setLapisan] = useState<Lapisan>(LAPISAN_AWAL);
  const [dipilih, setDipilih] = useState<number | null>(null);
  /** Struktur yang penutupnya sedang ditembuskan di atlas; null bila dipilih dengan ketukan. */
  const [dibuka, setDibuka] = useState<number | null>(null);
  const [panel, setPanel] = useState<'lapisan' | 'sumber' | null>(null);
  const [ketikan, setKetikan] = useState('');
  const [ronde, setRonde] = useState<Ronde | null>(null);

  useEffect(() => {
    if (!wadah.current) return;
    const a = new AtlasKanvas(wadah.current);
    atlas.current = a;
    return () => { a.buang(); atlas.current = null; };
  }, []);

  useEffect(() => {
    let batal = false;
    setStatus({ tahap: 'memuat', f: 0 });
    setIndeks(null);
    setDipilih(null);
    setRonde(null);
    setLapisan(LAPISAN_AWAL);
    (async () => {
      try {
        const daftar = kunciAktif.split(',') as PaketId[];
        const idx = gabungIndeks(await Promise.all(daftar.map((p) => muatIndeks[p]())));
        await atlas.current?.muat(daftar.map((p) => ({ paket: p, url: urlModel(p) })), idx,
          (f) => { if (!batal) setStatus({ tahap: 'memuat', f }); });
        if (batal) return;
        setIndeks(idx);
        setStatus({ tahap: 'siap' });
      } catch {
        if (!batal) setStatus({ tahap: 'gagal' });
      }
    })();
    return () => { batal = true; };
  }, [kunciAktif, percobaan]);

  const tampak = useMemo(() => (indeks ? hitungTampak(indeks, lapisan) : null), [indeks, lapisan]);
  useEffect(() => { if (tampak) atlas.current?.setTampak(tampak); }, [tampak]);

  // Sorotan atlas: satu struktur terpilih.
  useEffect(() => {
    const a = atlas.current;
    if (!a || mode !== 'atlas') return;
    a.bukaHalangan(dipilih !== null && dibuka === dipilih ? dipilih : null);
    a.hapusSorot();
    if (dipilih !== null) a.setSorot(dipilih, 'pilih');
  }, [dipilih, dibuka, mode, indeks]);

  // Sorotan kuis: sesudah menjawab, jawaban benar hijau dan ketukan yang salah merah.
  // Bila salah atau dilewati, yang menutupi jawabannya dibuat tembus pandang.
  useEffect(() => {
    const a = atlas.current;
    if (!a || mode !== 'kuis') return;
    a.hapusSorot();
    if (!ronde || selesai(ronde) || !sudahDijawab(ronde)) { a.bukaHalangan(null); return; }
    const target = ronde.soal[ronde.ke];
    const diketuk = ronde.jawaban[ronde.ke];
    const tepat = diketuk >= 0 && !!indeks && ketukanTepat(indeks.struktur, target, diketuk);
    if (diketuk >= 0) a.setSorot(diketuk, tepat ? 'pilih' : 'salah');
    a.setSorot(target, 'pilih');
    a.bukaHalangan(tepat ? null : target);
  }, [ronde, mode, indeks]);

  const hasilCari = useMemo(
    () => (indeks && ketikan ? cariStruktur(indeks.struktur, ketikan) : []),
    [indeks, ketikan],
  );

  /**
   * Bawa kamera ke struktur dan tembuskan penutupnya (hasil pencarian, tombol Fokus):
   * thalamus tidak terlihat dari luar. Ketukan biasa tidak perlu, yang diketuk pasti terlihat.
   */
  function datangi(i: number) {
    setDipilih(i);
    setDibuka(i);
    atlas.current?.fokus(i);
    atlas.current?.bukaHalangan(i);
  }

  /** Chip paket menyalakan/mematikan paket itu; paket terakhir yang tampil tidak bisa dimatikan. */
  function pilihPaket(p: PaketId) {
    const info = PAKET.find((x) => x.id === p);
    if (!info?.siap || status.tahap === 'memuat') return;
    if (!terbuka(p)) { onTerkunci(p); return; }
    if (aktif.includes(p)) {
      if (aktif.length > 1) setAktif(aktif.filter((x) => x !== p));
      return;
    }
    setAktif(PAKET.map((x) => x.id).filter((x) => x === p || aktif.includes(x)));
  }

  function mulaiKuis() {
    if (!indeks || !tampak || !atlas.current) return;
    const radius = atlas.current.rentang.map((r) => r.radius);
    setDipilih(null);
    setLapisan((l) => ({ ...l, isolasi: null }));
    setRonde(mulaiRonde(kandidatKuis(indeks.struktur, radius, hitungTampak(indeks, { ...lapisan, isolasi: null }))));
    setMode('kuis');
    atlas.current.pasKamera(true);
  }

  function ketuk(i: number) {
    if (mode === 'atlas') { setDipilih(i < 0 ? null : i); setDibuka(null); return; }
    if (!ronde || selesai(ronde) || sudahDijawab(ronde) || i < 0) return;
    setRonde(jawab(ronde, i, indeks?.struktur));
    // Salah: bawa kamera ke jawaban yang benar, yang mungkin di luar layar.
    if (!indeks || !ketukanTepat(indeks.struktur, ronde.soal[ronde.ke], i)) atlas.current?.fokus(ronde.soal[ronde.ke], true);
  }

  // Ketukan dibedakan dari putar/geser: lepas dekat titik tekan dan cepat.
  const tekan = useRef<{ x: number; y: number; t: number } | null>(null);
  function onPointerDown(e: React.PointerEvent) {
    tekan.current = e.isPrimary ? { x: e.clientX, y: e.clientY, t: performance.now() } : null;
  }
  function onPointerUp(e: React.PointerEvent) {
    const p = tekan.current;
    tekan.current = null;
    if (!p || status.tahap !== 'siap') return;
    if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > 8 || performance.now() - p.t > 450) return;
    ketuk(atlas.current?.ambil(e.clientX, e.clientY) ?? -1);
  }

  const s: Struktur | null = indeks && dipilih !== null ? indeks.struktur[dipilih] : null;
  const nama = (x: Struktur) => x.la || x.en;
  const sisi = (x: Struktur) => namaSisi(bahasa, x.sisi);

  return (
    <div className="bl-root">
      <div ref={wadah} className="bl-kanvas" onPointerDown={onPointerDown} onPointerUp={onPointerUp} data-testid="bl-kanvas" />

      <header className="bl-kepala">
        <button type="button" className="bl-ikon" onClick={onKeluar} aria-label={t('kembali')}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
        </button>
        <h1 className="bl-judul">{t('judul')}</h1>
        <div className="bl-tab" role="tablist">
          <button type="button" role="tab" aria-selected={mode === 'atlas'} onClick={() => { setMode('atlas'); setRonde(null); }}>{t('atlas')}</button>
          <button type="button" role="tab" aria-selected={mode === 'kuis'} disabled={status.tahap !== 'siap'} onClick={mulaiKuis}>{t('kuis')}</button>
        </div>
      </header>

      <nav className="bl-paket" aria-label="Paket">
        {PAKET.map((p) => {
          const kunci = p.siap && !terbuka(p.id);
          return (
            <button key={p.id} type="button" className={`bl-chip${aktif.includes(p.id) ? ' aktif' : ''}`} aria-pressed={aktif.includes(p.id)} disabled={!p.siap}
              onClick={() => pilihPaket(p.id)} data-testid={`bl-paket-${p.id}`}>
              {p.nama[bahasa]}
              {!p.siap && <small>{t('segera')}</small>}
              {kunci && <small className="bl-kunci">{t('premium')}</small>}
            </button>
          );
        })}
      </nav>

      {mode === 'atlas' && status.tahap === 'siap' && (
        <div className="bl-cari">
          <input value={ketikan} onChange={(e) => setKetikan(e.target.value)} placeholder={t('cari')} aria-label={t('cari')} />
          {ketikan.length >= 2 && indeks && (
            <ul className="bl-hasil">
              {hasilCari.length === 0 && <li className="bl-kosong">{t('hasilKosong')}</li>}
              {hasilCari.map((i) => {
                const x = indeks.struktur[i];
                return (
                  <li key={x.id}>
                    <button type="button" onClick={() => {
                      setKetikan('');
                      setLapisan((l) => (tampak?.[i] ? l : LAPISAN_KOSONG));
                      datangi(i);
                    }}>
                      <b>{nama(x)}</b>{sisi(x) && <em> ({sisi(x)})</em>}
                      {x.la && <span>{x.en}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      <div className="bl-sisi">
        <button type="button" className="bl-ikon" onClick={() => setPanel(panel === 'lapisan' ? null : 'lapisan')} aria-label={t('lapisan')} disabled={!indeks}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5" /></svg>
        </button>
        <button type="button" className="bl-ikon" onClick={() => atlas.current?.pasKamera(true)} aria-label="Reset">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v5h5" /></svg>
        </button>
        <button type="button" className="bl-ikon" onClick={() => setPanel(panel === 'sumber' ? null : 'sumber')} aria-label="Lisensi">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.5v.5" /></svg>
        </button>
      </div>

      {panel === 'lapisan' && indeks && (
        <aside className="bl-panel" data-testid="bl-lapisan">
          <h2>{t('jaringan')}</h2>
          {daftarKategori(indeks).map((k) => (
            <label key={k}><input type="checkbox" checked={!lapisan.katMati.has(k)}
              onChange={() => setLapisan((l) => ({ ...l, isolasi: null, katMati: ubahSet(l.katMati, k) }))} />{namaKategori(bahasa, k)}</label>
          ))}
          {indeks.struktur.some((x) => x.lapis) && (
            <>
              <h2>{t('kedalaman')}</h2>
              {(['luar', 'dalam'] as const).map((k) => (
                <label key={k}><input type="checkbox" checked={!lapisan.lapisMati.has(k)}
                  onChange={() => setLapisan((l) => ({ ...l, isolasi: null, lapisMati: ubahSet(l.lapisMati, k) }))} />
                  {t(k === 'luar' ? 'ototLuar' : 'ototDalam')}</label>
              ))}
            </>
          )}
          <h2>{t('regio')}</h2>
          {daftarGrupPuncak(indeks).map((g) => (
            <label key={g}><input type="checkbox" checked={!lapisan.grupMati.has(g)}
              onChange={() => setLapisan((l) => ({ ...l, isolasi: null, grupMati: ubahSet(l.grupMati, g) }))} />
              <span>{indeks.grup[g].la || indeks.grup[g].en}{indeks.grup[g].la && <small>{indeks.grup[g].en}</small>}</span></label>
          ))}
          <button type="button" className="bl-tombol" onClick={() => setLapisan(LAPISAN_KOSONG)}>{t('semua')}</button>
        </aside>
      )}

      {panel === 'sumber' && (
        <aside className="bl-panel bl-sumber">
          <p>{t('sumber')}</p>
          <ul>
            <li><a href="https://www.z-anatomy.com/" target="_blank" rel="noreferrer">Z-Anatomy</a>, The libre 3D atlas of anatomy (G. Kervyn, M. Zielinski, L. Vinent)</li>
            <li><a href="https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html" target="_blank" rel="noreferrer">BodyParts3D</a>, The Database Center for Life Science</li>
            <li><a href="https://brainder.org/brain-for-blender" target="_blank" rel="noreferrer">Brain for Blender</a>, Anderson Winkler (CC BY-SA 3.0)</li>
            <li>Cranial Nerves and Foramina, University of Dundee, CAHID (CC BY 4.0)</li>
            <li><a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA 4.0</a></li>
            {urlSumber && <li><a href={urlSumber} target="_blank" rel="noreferrer">{bahasa === 'id' ? 'Kode dan model atlas ini' : 'Source of this atlas'}</a></li>}
          </ul>
          <button type="button" className="bl-tombol" onClick={() => setPanel(null)}>{t('tutup')}</button>
        </aside>
      )}

      {status.tahap === 'memuat' && (
        <div className="bl-tengah"><div className="bl-muat"><span style={{ width: `${Math.round(status.f * 100)}%` }} /></div><p>{t('memuat')} {Math.round(status.f * 100)}%</p></div>
      )}
      {status.tahap === 'gagal' && (
        <div className="bl-tengah"><p>{t('gagal')}</p><button type="button" className="bl-tombol" onClick={() => setPercobaan((n) => n + 1)}>{t('cobaLagi')}</button></div>
      )}

      {mode === 'atlas' && status.tahap === 'siap' && (
        <section className="bl-kartu" data-testid="bl-kartu">
          {!s && <p className="bl-petunjuk">{t('ketukStruktur')}</p>}
          {s && indeks && dipilih !== null && (
            <>
              <h2 className="bl-nama">{nama(s)}{sisi(s) && <em> ({sisi(s)})</em>}</h2>
              <p className="bl-en">{s.la ? s.en : ''}<span className="bl-kat">{namaKategori(bahasa, s.kat)}</span></p>
              <p className="bl-jejak">{s.grup.map((g) => indeks.grup[g].la || indeks.grup[g].en).join(' › ')}</p>
              <div className="bl-aksi">
                <button type="button" onClick={() => datangi(dipilih)}>{t('fokus')}</button>
                <button type="button" aria-pressed={lapisan.isolasi === dipilih}
                  onClick={() => {
                    const lepas = lapisan.isolasi === dipilih;
                    setLapisan((l) => ({ ...l, isolasi: lepas ? null : dipilih }));
                    if (lepas) atlas.current?.pasKamera(true); else atlas.current?.fokus(dipilih);
                  }}>{t('isolasi')}</button>
                <button type="button" onClick={() => { setLapisan((l) => ({ ...l, isolasi: null, sembunyi: ubahSet(l.sembunyi, dipilih) })); setDipilih(null); }}>{t('sembunyikan')}</button>
              </div>
            </>
          )}
        </section>
      )}

      {mode === 'kuis' && ronde && indeks && (
        <section className="bl-kartu bl-kuis" data-testid="bl-kuis">
          {ronde.soal.length === 0 && <p className="bl-petunjuk">{t('kuisKosong')}</p>}
          {ronde.soal.length > 0 && !selesai(ronde) && (() => {
            const target = indeks.struktur[ronde.soal[ronde.ke]];
            const dijawab = sudahDijawab(ronde);
            const diketuk = ronde.jawaban[ronde.ke];
            const tepat = dijawab && diketuk >= 0 && ketukanTepat(indeks.struktur, ronde.soal[ronde.ke], diketuk);
            return (
              <>
                <p className="bl-skor">{t('soal')} {ronde.ke + 1}/{ronde.soal.length} · {t('skor')} {ronde.benar}</p>
                <h2 className="bl-nama">{t('kuisTunjuk')}: {nama(target)}{sisi(target) && <em> ({sisi(target)})</em>}</h2>
                {tepat && <p className="bl-benar">{t('benar')}</p>}
                {dijawab && diketuk >= 0 && !tepat && (
                  <p className="bl-salah">{t('salah')} {nama(indeks.struktur[diketuk])}{sisi(indeks.struktur[diketuk]) && ` (${sisi(indeks.struktur[diketuk])})`}</p>
                )}
                <div className="bl-aksi">
                  {!dijawab && <button type="button" onClick={() => { setRonde(jawab(ronde, -1)); atlas.current?.fokus(ronde.soal[ronde.ke], true); }}>{t('lewati')}</button>}
                  {dijawab && <button type="button" className="utama" onClick={() => { setRonde(lanjut(ronde)); atlas.current?.pasKamera(true); }}>{t('lanjut')}</button>}
                </div>
              </>
            );
          })()}
          {selesai(ronde) && ronde.soal.length > 0 && (
            <>
              <h2 className="bl-nama">{t('skor')} {ronde.benar}/{ronde.soal.length}</h2>
              <div className="bl-aksi">
                <button type="button" className="utama" onClick={mulaiKuis}>{t('mainLagi')}</button>
                <button type="button" onClick={() => { setMode('atlas'); setRonde(null); }}>{t('selesai')}</button>
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
}

export default BelajarScreen;
