# Tempahan Baju, SK Sungai Penchala

Borang tempahan baju sekolah untuk ibu bapa, dengan halaman admin dan halaman guru.

- Borang: https://lubokmaju.github.io/tempahan/
- Admin: https://lubokmaju.github.io/tempahan/?admin=1
- Guru: https://lubokmaju.github.io/tempahan/?guru=1

Repo ini simpan kod dan gambar baju sahaja. Order, nama murid, telefon, resit, harga dan kata laluan disimpan dalam Supabase, bukan di sini.

| Fail | Guna |
| --- | --- |
| `index.html` | Halaman yang dihidang. Jangan ubah terus, ia dihasilkan oleh `node bina.cjs` |
| `sumber/` | Kod halaman dan gambar |
| `pelayan/skema.sql`, `pelayan/stor.sql` | Jadual, fungsi dan simpanan fail Supabase |
| `pelayan/index.ts`, `pelayan/logik.js` | Edge Function `panggil` (verify_jwt: false, semakan log masuk dibuat dalam `logik.js`) |
| `pdf/` | pdf.js (Mozilla, Apache-2.0), dimuat hanya bila admin muat naik senarai murid dalam PDF |
| `ujian/` | `npm i && npm run uji` (perlukan Playwright). Semua data ujian rekaan |

## Kali pertama atau lupa kata laluan admin

1. Supabase > projek `tempahan-baju` > SQL Editor, jalankan `select tb_kod_baru();`
2. Buka halaman admin, tekan "Kali pertama atau lupa kata laluan", isi kod itu dan pilih kata laluan baru. Kod sah 48 jam dan sekali guna.
