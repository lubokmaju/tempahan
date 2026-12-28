import assert from 'assert';
import { mula, BARANG } from './pelayan.mjs';
const S = await mula(), p = async (q, ip = '1.1.1.1') => JSON.parse(await S.panggil(JSON.stringify(q), ip));
const ok = async (q, ip) => { const r = await p(q, ip); assert(r.ok, JSON.stringify(q).slice(0, 150) + ' -> ' + r.ralat); return r.d; };
const no = async (q, re, ip) => { const r = await p(q, ip); assert(!r.ok && re.test(r.ralat), 'patut ditolak ' + re + ' dapat ' + JSON.stringify(r).slice(0, 200)); return r; };
let n = 0; const uji = async (t, f) => { await f(); n++; console.log('ok  ' + t); };
const luput = kunci => S.pemilik("update tb_cubaan set tamat = now() - interval '1 second' where kunci like $1", [kunci + '%']);
let tk; const A = q => ok({ ...q, token: tk });
const pesan = (x = {}) => ({ a: 'hantar', id: Math.random() + '', anak: 'Aina', kelas: '1 Mawar', penjaga: 'Puan Siti', tel: '012-345 6789', item: [{ id: 'pj-kanak', saiz: '7-8 tahun', n: 2, harga: 28 }, { id: 'seluar-pj', saiz: '7-8 tahun', n: 1, harga: 30 }], ...x });
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPj/HwADBwIAMCbHYQAAAABJRU5ErkJggg==', 'base64').toString('base64'), R = { jenis: 'image/png', data: PNG };

await uji('orang luar (anon, authenticated) tak boleh baca jadual atau panggil fungsi', async () => {
  const jadual = (await S.pemilik("select tablename from pg_tables where schemaname='public'")).map(x => x.tablename), fungsi = (await S.pemilik("select oid::regprocedure::text f from pg_proc where pronamespace='public'::regnamespace")).map(x => x.f);
  assert.equal(jadual.length, 7); assert.equal(fungsi.length, 15);
  for (const r of ['anon', 'authenticated']) { for (const j of jadual) assert.deepEqual((await S.pemilik('select has_table_privilege($1,$2,$3) a', [r, 'public.' + j, 'select,insert,update,delete']))[0].a, false, j); for (const f of fungsi) assert.equal((await S.pemilik('select has_function_privilege($1,$2,$3) a', [r, f, 'execute']))[0].a, false, r + ' ' + f); }
  assert.equal((await S.pemilik("select count(*)::int n from pg_class where relnamespace='public'::regnamespace and relkind='r' and not relrowsecurity"))[0].n, 0);
  assert.equal((await S.pemilik("select has_function_privilege('service_role','tb_kod_baru()','execute') a"))[0].a, false);
});
await uji('sebelum dipasang: borang tertutup, log masuk ditolak', async () => { assert.equal((await ok({ a: 'info' })).buka, false); await no({ a: 'masuk', kata: 'apa-apa' }, /belum dipilih/); await no(pesan(), /ditutup/); });
let kata = 'rahsia-uji-1', kodLama;
await uji('kod sekali guna: pilih kata laluan sendiri, kod tak boleh diguna dua kali, kod tamat ditolak', async () => {
  kodLama = await S.kod(); assert.match(kodLama, /^[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/);
  await no({ a: 'kod', kod: kodLama, kata: 'pendek' }, /8 aksara/); await no({ a: 'kod', kod: 'AAAA-BBBB-CCCC', kata }, /Kod salah/);
  const d = await ok({ a: 'kod', kod: ' ' + kodLama.toLowerCase(), kata }); tk = d.token; assert.equal(d.kini.nama, 'Order Tahun 1 2027'); assert.equal(d.order.length, 0);
  await no({ a: 'kod', kod: kodLama, kata }, /Kod salah/); const k2 = await S.kod(); await S.pemilik("update tb_tetapan set nilai = nilai || '{\"tamat\":\"2020-01-01\"}' where kunci='kod'"); await no({ a: 'kod', kod: k2, kata }, /tamat/);
  await no({ a: 'masuk', kata: 'x' }, /salah/); assert.equal((await ok({ a: 'masuk', kata })).kini.nama, 'Order Tahun 1 2027');
});
await uji('kata laluan, token dan kod tak disimpan sebagai teks biasa', async () => { const s = JSON.stringify([await S.pemilik('select * from tb_tetapan'), await S.pemilik('select * from tb_sesi')]); assert(!s.includes(kata) && !s.includes(tk) && !s.includes(kodLama.replaceAll('-', ''))); });
await uji('semua tindakan admin perlukan token', async () => {
  for (const a of ['data', 'eksport', 'status', 'padam', 'rumah', 'borang', 'barang', 'onoff', 'guru', 'tetapan', 'murid', 'qr', 'slaid', 'baru', 'kata', 'gambar', 'keluar']) for (const token of [undefined, '', 'x', null, {}]) assert.equal((await no({ a, token }, /Log masuk/)).kod, 'log');
  for (const a of ['constructor', '__proto__', 'toString', undefined]) await no({ a }, /tak dikenali/);
});
await uji('borang dibuka; modal tidak bocor kepada ibu bapa', async () => { await A({ a: 'borang', buka: true }); await A({ a: 'tetapan', untuk: 'Tahun 1 2027', kelas: '1 Mawar, 1 Melur\n1 Mawar', bank: 'Bank', akaun: '0011', nama: 'N' }); const i = await ok({ a: 'info' }); assert(i.buka); assert(!/modal|untung/.test(JSON.stringify(i))); assert.deepEqual(i.kelas, ['1 Mawar', '1 Melur']); assert.deepEqual(i.barang.map(b => b.harga), BARANG.map(b => b.harga)); assert.equal(i.bayar.akaun, '0011'); });
await uji('order disimpan: telefon kekal 0, jumlah betul, waktu Malaysia', async () => { const o = await ok(pesan()); assert.deepEqual([o.no, o.jumlah, o.status], ['B001', 86, 'Belum bayar']); const d = (await A({ a: 'data' })).order[0]; assert.equal(d.tel, '0123456789'); assert.equal(d.barang, 'Baju PJ kanak-kanak lengan pendek 7-8 tahun x2, Seluar PJ 7-8 tahun x1'); const kl = new Date(Date.now() + 8 * 36e5).toISOString(); assert(Math.abs(new Date(d.tarikh + 'Z') - new Date(kl)) < 12e4); });
await uji('hantar dua kali serentak dengan id sama = satu order sahaja', async () => { const q = pesan({ id: 'sama', tel: '60198887777' }), a = await Promise.all([ok(q), ok(q), ok(q)]); assert.equal(new Set(a.map(x => x.no)).size, 1); assert.equal((await A({ a: 'data' })).order.length, 2); assert.equal((await A({ a: 'data' })).order[0].tel, '0198887777'); });
await uji('data salah ditolak', async () => {
  const it = x => pesan({ item: [{ id: 'pj-kanak', saiz: '7-8 tahun', n: 1, harga: 28, ...x }] });
  for (const [q, re] of [[pesan({ anak: '' }), /Isi nama/], [pesan({ tel: '123' }), /telefon/], [pesan({ item: [] }), /sekurang/], [pesan({ item: [null] }), /tak dijual/], [it({ saiz: 'XL' }), /saiz/i], [it({ n: -3 }), /Kuantiti/], [it({ n: 1.5 }), /Kuantiti/], [it({ n: 21 }), /Kuantiti/], [it({ harga: 1 }), /Harga/], [it({ id: 'x' }), /tak dijual/], [pesan({ item: [{ id: 'tanda-nama', saiz: ' ', n: 1, harga: 8 }] }), /disulam/], [pesan({ item: [{ id: 'rumah-pendek', saiz: 'L', n: 1, harga: 30, rumah: 'Topaz' }] }), /rumah/], [pesan({ resit: { jenis: 'image/png', data: btoa('bukan gambar') } }), /bukan gambar/], [pesan({ resit: { jenis: 'text/html', data: 'x' } }), /gambar atau PDF/]]) await no(q, re);
  assert.equal((await A({ a: 'data' })).order.length, 2);
});
await uji('teks formula dibuang, dan teks SQL disimpan sebagai teks', async () => { await ok(pesan({ anak: '=IMPORTXML("x")', penjaga: "+-@=Ali'); drop table tb_order;--" })); const o = (await A({ a: 'data' })).order[0]; assert.equal(o.anak, 'IMPORTXML("x")'); assert.equal(o.penjaga, "Ali'); drop table tb_order;--"); });
await uji('resit bersama order, resit kemudian, dan semakan telefon', async () => {
  const h = await ok(pesan({ anak: 'Danish', resit: R })); assert.deepEqual([h.status, h.resit], ['Semak resit', true]); const g = await A({ a: 'gambar', no: h.no }); assert(g.gambar && g.url.includes('/resit/')); assert(!/resit\/\d/.test(JSON.stringify(await A({ a: 'data' }))));
  await no({ a: 'semak', no: 'B001', tel: '0111111111' }, /tak sepadan/); await no({ a: 'semak', no: 'B999', tel: '0123456789' }, /tak sepadan/); const s = await ok({ a: 'semak', no: 'b001', tel: '0123456789' }); assert.equal(s.status, 'Belum bayar'); assert(!/penjaga|Puan/.test(JSON.stringify(s)));
  assert.equal((await ok({ a: 'resit', no: 'B001', tel: '0123456789', resit: { jenis: 'application/pdf', data: btoa('%PDF-1.4 x') } })).status, 'Semak resit'); assert.equal((await A({ a: 'gambar', no: 'B001' })).gambar, false); await no({ a: 'gambar', token: tk, no: 'B002' }, /Tiada resit/);
});
await uji('resit gagal disimpan: order tetap selamat, cuba semula tak buat order baru', async () => { const e = console.error; console.error = () => { }; S.k.gagalStor = true; const q = pesan({ anak: 'Mei', resit: R }), h = await ok(q); S.k.gagalStor = false; console.error = e; assert(h.resitGagal); const h2 = await ok(q); assert.deepEqual([h2.no, h2.resit], [h.no, true]); });
await uji('untung: modal kosong tidak dikira, batal dikeluarkan, sen tepat', async () => {
  await A({ a: 'status', no: 'B001', status: 'Dah bayar' }); for (const x of ['B002', 'B003', 'B004', 'B005']) await A({ a: 'status', no: x, status: 'Batal' });
  let L = (await A({ a: 'data' })).laporan; assert.deepEqual([L.bayar.jualan, L.bayar.modal, L.bayar.untung], [86, 33, 53]); assert.deepEqual(L.semua, L.bayar);
  const h = await ok(pesan({ item: [{ id: 'pj-dewasa-panjang', saiz: 'L', n: 1, harga: 30 }, { id: 'tanda-nama', saiz: 'ALI', n: 3, harga: 8 }] })); L = (await A({ a: 'data' })).laporan; assert.deepEqual([L.semua.jualan, L.semua.modal, L.semua.untung, L.semua.tiadaModal], [140, 37.5, 72.5, ['Baju PJ dewasa lengan panjang']]); await no({ a: 'resit', no: 'B001', tel: '0123456789', resit: R }, /tak perlu/); await A({ a: 'status', no: h.no, status: 'Batal' });
});
await uji('rumah Belum tahu: diterima, dan admin boleh tetapkan kemudian', async () => { const m = (rumah, saiz) => ({ id: 'rumah-pendek', saiz, n: 1, harga: 30, rumah }), h = await ok(pesan({ item: [m('Belum tahu', '7-8 tahun'), m('Ruby', 'L')] })); await no({ a: 'rumah', token: tk, no: h.no, rumah: 'Belum tahu' }, /Pilih rumah/); await no({ a: 'rumah', token: tk, no: 'B999', rumah: 'Ruby' }, /tak dijumpai/); const d = await A({ a: 'rumah', no: h.no, rumah: 'Emerald' }); assert.deepEqual(d.laporan.semua.senarai.find(g => g.id === 'rumah-pendek').saiz, [['Ruby L', 1], ['Emerald 7-8 tahun', 1]]); assert.match(d.order[0].barang, /Emerald 7-8 tahun/); });
await uji('gambar depan dan QR: had 15, susunan, buang, fail lama dibuang', async () => {
  const PDF = { jenis: 'application/pdf', data: btoa('%PDF-') }; await no({ a: 'slaid', token: tk, fail: PDF }, /bukan PDF/); let d; for (let i = 0; i < 15; i++) d = await A({ a: 'slaid', fail: R }); await no({ a: 'slaid', token: tk, fail: R }, /Had 15/); assert.equal((await ok({ a: 'galeri' })).gambar.length, 15); const id = d.tetapan.slaid[3]; d = await A({ a: 'slaid', id }); assert(!d.tetapan.slaid.includes(id)); assert.equal([...S.fail.keys()].filter(k => k.startsWith('umum/depan')).length, 14);
  await no({ a: 'qr', token: tk, fail: PDF }, /bukan PDF/); await A({ a: 'qr', fail: R }); d = await A({ a: 'qr', fail: R }); assert((await ok({ a: 'info' })).bayar.qr.endsWith('.png')); assert.equal([...S.fail.keys()].filter(k => k.startsWith('umum/qr')).length, 1); await A({ a: 'qr' }); assert.equal((await ok({ a: 'info' })).bayar.qr, '');
});
await uji('suis on/off serentak tak saling padam', async () => {
  const s = (jenis, id, buka) => A({ a: 'onoff', jenis, id, buka }), i = () => ok({ a: 'info' }); await Promise.all([s('jadual', 'muslimah', true), s('jadual', 'seluar', false), s('barang', 'tali-leher', false)]); assert.deepEqual((await i()).jadual, ['kids', 'dewasa', 'muslimah']); assert(!(await i()).barang.some(b => b.id === 'tali-leher')); await no(pesan({ item: [{ id: 'tali-leher', n: 1, harga: 12 }] }), /tak dijual/);
  await no({ a: 'onoff', token: tk, jenis: 'jadual', id: 'x' }, /tak dijumpai/); const semua = (await i()).barang.map(b => b.id); for (const id of semua.slice(1)) await s('barang', id, false); await no({ a: 'onoff', token: tk, jenis: 'barang', id: semua[0], buka: false }, /barang terakhir/); await A({ a: 'barang', barang: BARANG });
});
await uji('padam: hanya order batal, resit dan barang ikut dibuang, nombor tak diguna semula', async () => {
  const a = await ok(pesan({ anak: 'Nak Padam', resit: R })), b = await ok(pesan({ anak: 'Kekal' })), fl = () => [...S.fail.keys()].filter(k => k.startsWith('resit/')).length, bil = fl(), item = async () => (await S.pemilik('select count(*)::int n from tb_item'))[0].n, i0 = await item();
  await no({ a: 'padam', token: tk, no: [a.no] }, /dah dibatalkan/); for (const x of [undefined, [], 'B001', {}]) await no({ a: 'padam', token: tk, no: x }, /Pilih order/);
  await A({ a: 'status', no: a.no, status: 'Batal' }); const d = await A({ a: 'padam', no: [a.no, b.no] }); assert(!d.order.some(o => o.no === a.no) && d.order.some(o => o.no === b.no)); assert.equal(fl(), bil - 1); assert((await item()) < i0); await no({ a: 'padam', token: tk, no: [a.no] }, /dah dibatalkan/);
  const c = await ok(pesan({ anak: 'Seterusnya' })); assert(+c.no.slice(1) > +b.no.slice(1)); for (const x of [b, c]) await A({ a: 'status', no: x.no, status: 'Batal' }); await A({ a: 'padam', no: [b.no, c.no] });
});
await uji('murid: tambah pukal, langkau yang sama, buang seorang, tak bocor kepada parents', async () => {
  let d = await A({ a: 'murid' }); assert.deepEqual(d, { baru: 0, murid: [] }); d = await A({ a: 'murid', tambah: ['Citra  binti X', ' =ali bin Y', 'ALI BIN Y', '', "SA'ID AT-T"] }); assert.equal(d.baru, 3); assert.deepEqual(d.murid.map(m => m.nama), ['ALI BIN Y', 'CITRA BINTI X', "SA'ID AT-T"]);
  d = await A({ a: 'murid', tambah: ['Ali bin Y', 'Dina'] }); assert.equal(d.baru, 1); assert.equal(d.murid.length, 4); d = await A({ a: 'murid', buang: d.murid[0].id }); assert.deepEqual([d.baru, d.murid.length], [0, 3]); assert(!d.murid.some(m => m.nama === 'ALI BIN Y'));
  for (const tambah of [[], ['', ' ']]) await no({ a: 'murid', token: tk, tambah }, /Isi nama/); await no({ a: 'murid', token: tk, tambah: 'x' }, /tak sah/); await no({ a: 'murid', token: tk, tambah: Array.from({ length: 1001 }, (_, i) => 'M' + i) }, /1000/); assert(!JSON.stringify([await ok({ a: 'info' }), await A({ a: 'data' })]).includes('CITRA'));
});
let gt; await uji('guru: PIN, senarai tanpa telefon/resit/modal, tanda dan batal tunai', async () => {
  await no({ a: 'guruMasuk', nama: 'Cikgu Aina', pin: '271845' }, /belum dibuka/); for (const pin of ['12345', 'abcdef', null]) await no({ a: 'guru', token: tk, pin }, /6 nombor/); for (const pin of ['111111', '123456']) await no({ a: 'guru', token: tk, pin }, /mudah/); await A({ a: 'guru', pin: '271845' });
  await no({ a: 'guruMasuk', nama: 'Cikgu Aina', pin: '271846' }, /PIN salah/); await no({ a: 'guruMasuk', nama: 'admin', pin: '271845' }, /bukan/); for (const a of ['guruData', 'guruTanda']) for (const guru of [undefined, '', 'x', tk]) assert.equal((await no({ a, guru }, /Isi PIN/)).kod, 'pin');
  const h = await ok(pesan({ anak: 'Murid Tunai' })), d = await ok({ a: 'guruMasuk', nama: ' =Cikgu Aina ', pin: '271845' }); gt = d.guru; assert.equal(d.cikgu, 'Cikgu Aina'); assert(d.order.every(o => Object.keys(o).sort().join() === 'anak,barang,cara,dibayar,jumlah,kelas,no,oleh,status')); assert(!d.order.some(o => o.status === 'Batal'));
  const G = (bayar, nama = 'Cikgu Aina') => ({ a: 'guruTanda', guru: gt, nama, no: h.no, bayar }), o = await ok(G(true)); assert.deepEqual([o.status, o.cara, o.oleh], ['Dah bayar', 'Tunai', 'Cikgu Aina']); await no(G(true, 'Cikgu Badrul'), /oleh Cikgu Aina/); await no(G(false, 'Cikgu Badrul'), /Hanya dia/); assert.equal((await ok(G(false))).dibayar, '');
  await A({ a: 'status', no: h.no, status: 'Dah bayar' }); await no(G(false), /oleh Admin/); await A({ a: 'status', no: h.no, status: 'Semak resit' }); await no(G(true), /Admin yang/); await A({ a: 'status', no: h.no, status: 'Belum bayar' });
  await A({ a: 'guru', pin: '804172' }); await no({ a: 'guruData', guru: gt }, /Isi PIN/); for (let i = 0; i < 20; i++) await p({ a: 'guruMasuk', nama: 'Cikgu X', pin: '000001' }, '9.9.9.9'); await no({ a: 'guruMasuk', nama: 'Cikgu X', pin: '804172' }, /banyak cubaan/, '9.9.9.9'); await ok({ a: 'guruMasuk', nama: 'Cikgu Aina', pin: '804172' }); await A({ a: 'guru', tutup: true }); assert.equal((await ok({ a: 'info' })).bayar.tunai, false);
});
await uji('harga ditukar tidak ubah order lama; tarikh tutup', async () => { const t = structuredClone(BARANG); t[0].harga = 40; const L = (await A({ a: 'barang', barang: t })).laporan.semua.senarai.find(g => g.id === 'pj-kanak'); assert.equal(L.jualan / L.n, 28); await no(pesan(), /Harga/); await A({ a: 'barang', barang: BARANG }); await A({ a: 'tetapan', untuk: 'Tahun 1 2027', tutup: '2020-01-01' }); assert.equal((await ok({ a: 'info' })).buka, false); await no(pesan(), /ditutup/); await A({ a: 'tetapan', untuk: 'Tahun 1 2027' }); });
await uji('order kali baru: nombor mula semula, yang lama kekal dengan modal masa itu', async () => {
  const dulu = await A({ a: 'eksport' }), d = await A({ a: 'baru', nama: '' }); assert.deepEqual([d.order.length, d.kini.nama, d.kini.buka, d.sejarah[0].nama, d.sejarah[0].bil], [0, 'Order Tahun 1 2027 (2)', false, 'Order Tahun 1 2027', dulu.order.length]);
  await A({ a: 'barang', barang: BARANG.map(b => ({ ...b, modal: 20 })) }); assert.deepEqual(await A({ a: 'eksport', id: d.sejarah[0].id }), dulu); await no({ a: 'eksport', token: tk, id: 999 }, /tak dijumpai/); await A({ a: 'borang', buka: true }); await luput('hantar'); assert.equal((await ok(pesan())).no, 'B001'); await A({ a: 'baru', nama: 'Tahun 1 2028' });
});
await uji('1005 order: nombor unik dan tak terpotong, had satu alamat 60 order', async () => {
  await A({ a: 'borang', buka: true }); await luput('hantar'); let tolak = 0; for (let i = 0; i < 62; i++) tolak += !(await p(pesan(), '5.5.5.5')).ok; assert.equal(tolak, 2);
  const s = new Set; for (let i = 0; i < 945; i += 45) (await Promise.all(Array.from({ length: 45 }, (_, j) => ok(pesan(), '6.6.' + i + '.' + j)))).forEach(x => s.add(x.no)); assert.equal(s.size, 945); assert(s.has('B1005'));
});
await uji('tukar kata laluan batalkan peranti lain; 8 cubaan salah dikunci untuk alamat itu sahaja; kod baru untuk yang lupa', async () => {
  await luput('masuk'); const lain = (await ok({ a: 'masuk', kata }, '2.2.2.2')).token; await no({ a: 'kata', token: tk, lama: 'x', baru: '12345678' }, /salah/); await no({ a: 'kata', token: tk, lama: kata, baru: '123' }, /8 aksara/); await A({ a: 'kata', lama: kata, baru: 'rahsia-baru' }); await A({ a: 'data' }); await no({ a: 'data', token: lain }, /Log masuk/); await no({ a: 'masuk', kata }, /salah/, '2.2.2.2');
  for (let i = 0; i < 8; i++) await no({ a: 'masuk', kata: 'x' }, /salah/, '3.3.3.3'); await no({ a: 'masuk', kata: 'rahsia-baru' }, /banyak cubaan/, '3.3.3.3'); await ok({ a: 'masuk', kata: 'rahsia-baru' }, '4.4.4.4');
  const t2 = (await ok({ a: 'kod', kod: await S.kod(), kata: 'lupa-dan-baru' }, '4.4.4.4')).token; await no({ a: 'data', token: tk }, /Log masuk/); tk = t2; await A({ a: 'keluar' }); await no({ a: 'data', token: tk }, /Log masuk/);
});
await uji('JSON rosak tak pecah dan tak dedah ralat dalaman', async () => { const e = console.error; console.error = () => { }; for (const t of ['{', undefined, 'null', '[]']) { const r = JSON.parse(await S.panggil(t, '')); assert.equal(r.ok, false); assert(!/JSON|undefined|null/.test(r.ralat)); } console.error = e; });
console.log(`\n${n} ujian lulus`); process.exit(0);
