/* Server tiruan: skema sebenar dalam Postgres (PGlite), logik sebenar, simpanan fail dalam ingatan. Semua data rekaan. */
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
import http from 'http';
import { createRequire } from 'module';
import { buatPanggil } from '../pelayan/logik.js';
const D = new URL('..', import.meta.url).pathname, bina = createRequire(import.meta.url)('../bina.cjs');
export const BARANG = [
  ['pj-kanak', 'Baju PJ kanak-kanak lengan pendek', 28, 10, ['kanak'], 'polo'], ['pj-dewasa', 'Baju PJ dewasa lengan pendek', 30, 11, ['dewasa'], 'polo'],
  ['pj-dewasa-panjang', 'Baju PJ dewasa lengan panjang', 30, null, ['dewasa'], 'polo-panjang'], ['rumah-pendek', 'Baju sukan lengan pendek', 30, 12, ['kanak', 'dewasa'], 'sukan-pendek'],
  ['seluar-pj', 'Seluar PJ', 30, 13, ['kanak'], 'seluar'], ['tali-leher', 'Tali leher', 12, 4, [], 'tali'], ['tanda-nama', 'Name tag (set 3 keping)', 8, 1.5, [], 'tag']
].map(([id, nama, harga, modal, saiz, carta]) => ({ id, nama, harga, modal, saiz, carta, buka: true }));
export async function mula() {
  const pg = new PGlite();
  await pg.exec('create role anon; create role authenticated; create role service_role bypassrls; grant usage on schema public to anon, authenticated, service_role; alter default privileges in schema public grant all on tables to anon, authenticated, service_role; alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;');
  await pg.exec(fs.readFileSync(D + 'pelayan/skema.sql', 'utf8'));
  const pemilik = async (q, a) => { await pg.exec('reset role'); const r = (await pg.query(q, a)).rows; await pg.exec('set role service_role'); return r; };
  await pemilik('insert into tb_tetapan (kunci, nilai) values ($1, $2)', ['tetapan', { barang: BARANG }]);
  const fail = new Map(), k = { asas: '', gagalStor: false };
  const db = async (nama, p = {}) => { const a = Object.keys(p); return (await pg.query(`select public.${nama}(${a.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as h`, Object.values(p))).rows[0].h; };
  const stor = {
    simpan: async (b, l, isi, jenis) => { if (k.gagalStor) throw Error('stor penuh'); fail.set(b + '/' + l, { isi, jenis }); }, buang: async (b, l) => { fail.delete(b + '/' + l); },
    pautan: async (b, l) => k.asas + '/stor/' + b + '/' + l, awam: l => k.asas + '/stor/umum/' + l
  };
  const panggil = buatPanggil({ db, stor, garam: 'uji' });
  const kod = async () => (await pemilik('select tb_kod_baru() k'))[0].k;
  const hidang = () => new Promise(ok => {
    const sv = http.createServer(async (q, r) => {
      const u = new URL(q.url, 'http://x');
      if (u.pathname.startsWith('/stor/')) { const f = fail.get(u.pathname.slice(6)); if (!f) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', f.jenis); return r.end(Buffer.from(f.isi)); }
      if (q.method === 'POST') { let b = ''; for await (const c of q) b += c; r.setHeader('content-type', 'application/json'); return r.end(await panggil(b, '10.0.0.1')); }
      if (u.pathname.startsWith('/tempahan/pdf/')) { r.setHeader('content-type', 'text/javascript'); return r.end(fs.readFileSync(D + u.pathname.slice(10))); }
      r.setHeader('content-type', 'text/html'); r.end(bina(k.asas + '/fn'));
    }).listen(0, () => { k.asas = 'http://localhost:' + sv.address().port; ok(k.asas + '/tempahan/'); });
  });
  return { pg, pemilik, panggil, fail, k, kod, hidang };
}
