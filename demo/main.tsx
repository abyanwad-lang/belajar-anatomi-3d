import { createRoot } from 'react-dom/client';
import { BelajarScreen } from '../src/belajar/BelajarScreen';

// Demo mandiri: semua paket terbuka, tanpa akun.
const bahasa = navigator.language.startsWith('id') ? 'id' : 'en';
createRoot(document.getElementById('root')!).render(
  <BelajarScreen bahasa={bahasa} terbuka={() => true} onTerkunci={() => {}} onKeluar={() => history.back()} />,
);
