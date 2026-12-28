/* Logik server. Tak tahu tentang Supabase: "db" panggil fungsi SQL tb_*, "stor" simpan fail. */
const STATUS = ['Belum bayar', 'Semak resit', 'Dah bayar', 'Batal'];
const SAIZ = {
  kanak: ['1-2 tahun', '3-4 tahun', '5-6 tahun', '7-8 tahun', '9-10 tahun', '11-12 tahun', '13-14 tahun', '15-16 tahun'],
  dewasa: ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', '4XL', '5XL']
};
const JADUAL_SAIZ = ['seluar', 'kids', 'dewasa', 'muslimah'], UNTUK_ASAL = 'Tahun 1 2027', HAD_SLAID = 15;
const CARTA = ['pendek', 'polo', 'polo-panjang', 'panjang', 'seluar', 'tali', 'tag', 'sukan-pendek', 'sukan-panjang', 'tiada'];
const BELUM = 'Belum tahu', RUMAH = ['Ruby', 'Sapphire', 'Emerald', 'Zircon', BELUM];
const ASAL = { untuk: UNTUK_ASAL, kelas: [], tutup: '', bank: '', akaun: '', nama: '', qr: '', online: false, cadang: true, slaid: [], jadual: ['seluar', 'kids', 'dewasa'], barang: [] };

const tolak = (mesej, kod = 'tolak') => { throw Object.assign(new Error(mesej), { kod }); };
/* Buang aksara kawalan, dan tanda di depan yang Excel boleh baca sebagai formula. */
const bersih = (s, had = 80) => String(s ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/^[\s=+\-@']+/, '').trim().slice(0, had);
const telefon = s => { let t = String(s || '').replace(/\D/g, ''); if (t.startsWith('60')) t = t.slice(1); return /^0\d{8,10}$/.test(t) ? t : ''; };
const duit = v => { if (v === null || v === '' || v === undefined) return null; const n = Math.round(Number(v) * 100) / 100; if (!(n >= 0 && n < 10000)) tolak('Harga tak sah'); return n; };
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const rawak = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const cincang = async s => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const cincangKata = async (kata, garam) => {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(kata), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(garam), iterations: 200000 }, k, 256));
};
/* cari nama murid: ejaan Muhammad dan Nur yang biasa dianggap sama */
const kataNama = s => s.toUpperCase().replace(/['\u2018\u2019`]/g, '').split(/[^\p{L}]+/u).filter(Boolean);
const ejaan = t => /^(M[OU]?HD|MD)$/.test(t) ? 'MUHAMMAD' : /^NOO?R$/.test(t) ? 'NUR' : t.replace(/^M[OU]HAM+([AE]?)/, (_, v) => 'MUHAMM' + (v && 'A'));
const HAD_CADANG = 8;
const tulisItem = x => x.nama + (x.saiz ? ' ' + x.saiz : '') + ' x' + x.n;

export function buatPanggil({ db, stor, garam }) {
  /* ---------- keadaan ---------- */
  async function muat() {
    const m = await db('tb_muat');
    return { t: { ...ASAL, ...m.set.tetapan?.nilai }, kata: m.set.kata?.nilai, guru: m.set.guru?.nilai || null, k: m.kini, hari: m.hari, set: m.set };
  }
  const terbuka = (s, buka = s.k?.buka) => !!(s.k && buka && !(s.t.tutup && s.hari > s.t.tutup));
  const kini = s => s.k || tolak('Borang belum dibuka', 'tutup');
  async function simpan(kunci, nilai) {
    for (let i = 0; i < 5; i++) if (await db('tb_simpan', { p_kunci: kunci, p_nilai: nilai, p_versi: (await muat()).set[kunci]?.versi || 0 })) return;
    tolak('Ramai sedang ubah serentak. Cuba lagi sekejap lagi.', 'sibuk');
  }
  /* ubah(t, s) pulangkan bahagian yang berubah; diulang kalau orang lain simpan dulu */
  async function ubahTetapan(ubah) {
    for (let i = 0; i < 5; i++) {
      const s = await muat(), nilai = { ...s.t, ...ubah(s.t, s) };
      if (await db('tb_simpan', { p_kunci: 'tetapan', p_nilai: nilai, p_versi: s.set.tetapan?.versi || 0 })) return;
    }
    tolak('Ramai sedang ubah serentak. Cuba lagi sekejap lagi.', 'sibuk');
  }
  const senarai = async (pusingan = null, no = null) => (await db('tb_senarai', { p_pusingan: pusingan, p_no: no })).map(o => ({ ...o, jumlah: Number(o.jumlah), barang: o.item.map(tulisItem).join(', ') }));
  const satu = async no => (await senarai(null, String(no)))[0] || tolak('Order tak dijumpai');

  /* had cubaan: [kunci, had]. Dikira dulu, dan ditolak balik kalau cubaan itu betul. */
  async function hadkan(had) {
    for (const [k, n] of had) if (await db('tb_cuba', { p_kunci: k }) > n) tolak('Terlalu banyak cubaan. Cuba lagi dalam 15 minit.');
    return async () => { for (const [k] of had) await db('tb_cuba', { p_kunci: k, p_tambah: -1 }); };
  }

  /* ---------- admin: log masuk ---------- */
  const kataBetul = async (s, kata) => !!s.kata && await cincangKata(String(kata || ''), s.kata.g) === s.kata.c;
  async function setKata(kata) {
    if (kata.length < 8) tolak('Kata laluan baru mesti sekurang-kurangnya 8 aksara');
    if (kata.length > 200) tolak('Kata laluan terlalu panjang');
    const g = rawak();
    await simpan('kata', { g, c: await cincangKata(kata, g) });
  }
  async function bukaSesi() {
    const token = rawak();
    await db('tb_sesi', { p_buat: await cincang(token) });
    let s = await muat();
    if (!s.k) { await mulaPusingan(s, ''); s = await muat(); }
    return { token, ...await data({}, s) };
  }
  async function masuk(q, ip) {
    const betul = await hadkan([['masuk:' + ip, 8], ['masuk', 100]]), s = await muat();
    if (!s.kata) { await betul(); tolak('Kata laluan belum dipilih. Tekan "Kali pertama atau lupa kata laluan" di bawah.'); }
    if (!await kataBetul(s, q.kata)) tolak('Kata laluan salah');
    await betul();
    return bukaSesi();
  }
  /* kali pertama atau lupa: kod sekali guna daripada tb_kod_baru() */
  async function kod(q, ip) {
    const betul = await hadkan([['masuk:' + ip, 8], ['masuk', 100]]), baru = String(q.kata || '');
    if (baru.length < 8) { await betul(); tolak('Kata laluan baru mesti sekurang-kurangnya 8 aksara'); }
    if (!await db('tb_guna_kod', { p_c: await cincang(String(q.kod || '').toUpperCase().replace(/[^0-9A-F]/g, '')) })) tolak('Kod salah atau dah tamat');
    await betul();
    await setKata(baru);
    await db('tb_sesi', { p_kecuali: '' });
    return bukaSesi();
  }
  async function sahkan(t) { if (!t || !await db('tb_sesi', { p_sah: await cincang(String(t).slice(0, 80)) })) tolak('Sesi dah tamat. Log masuk semula.', 'log'); }
  async function keluar(q) { await db('tb_sesi', { p_buang: await cincang(String(q.token)) }); return {}; }
  async function kata(q) {
    const betul = await hadkan([['kata', 20]]);
    if (!await kataBetul(await muat(), q.lama)) tolak('Kata laluan sekarang salah');
    await betul();
    await setKata(String(q.baru || ''));
    await db('tb_sesi', { p_kecuali: await cincang(String(q.token)) });
    return {};
  }

  /* ---------- untuk ibu bapa ---------- */
  /* online: bank, QR dan resit. Kalau tutup, bayaran tunai sahaja dan akaun tak dihantar. */
  const bayar = s => s.t.online ? { online: true, bank: s.t.bank, akaun: s.t.akaun, nama: s.t.nama, qr: s.t.qr && stor.awam(s.t.qr), tunai: !!s.guru } : { online: false };
  async function info() {
    const s = await muat(), t = s.t, asas = { buka: terbuka(s), untuk: t.untuk, tutup: t.tutup };
    if (!asas.buka) return asas;
    return {
      ...asas, nama: s.k.nama, kelas: t.kelas, slaid: t.slaid.length, jadual: t.jadual, saiz: SAIZ, rumah: RUMAH, bayar: bayar(s), cadang: t.cadang,
      /* modal sengaja tidak dihantar */
      barang: t.barang.filter(b => b.buka).map(b => ({ id: b.id, nama: b.nama, harga: b.harga, saiz: b.saiz, carta: b.carta }))
    };
  }
  const galeri = async () => ({ gambar: (await muat()).t.slaid.map(stor.awam) });

  /* cadangan nama anak semasa ibu bapa menaip. Senarai penuh tak pernah dihantar: mesti ada 3 huruf, dan kalau terlalu ramai yang sepadan, tiada nama dihantar. */
  async function cariNama(q, ip) {
    const s = await muat(), taip = kataNama(bersih(q.nama)).filter(t => !/^(BT|BTE|BINTE)$/.test(t)), kosong = { nama: [], ramai: false, ada: false };
    if (!terbuka(s) || !s.t.cadang || taip.join('').length < 3) return kosong;
    await hadkan([['cari:' + ip, 300]]);
    const { murid } = await db('tb_murid_ubah'), padan = (t, n) => n.startsWith(t) || ejaan(n).startsWith(ejaan(t));
    const jumpa = murid.map(m => m.nama).filter(nama => {
      const k = kataNama(nama), b = k.findIndex((x, i) => i && /^(BIN|BINTI|BT|BTE)$/.test(x)), anak = b < 0 ? k : k.slice(0, b);
      return anak.some(n => padan(taip[0], n)) && taip.every(t => k.some(n => padan(t, n)));
    });
    return jumpa.length > HAD_CADANG ? { nama: [], ramai: true, ada: true } : { nama: jumpa, ramai: false, ada: murid.length > 0 };
  }
  async function hantar(q, ip) {
    await hadkan([['hantar:' + ip, 60]]);
    const s = await muat(), t = s.t;
    const anak = bersih(q.anak), kelas = bersih(q.kelas, 40), penjaga = bersih(q.penjaga), tel = telefon(q.tel);
    if (!anak || !kelas || !penjaga) tolak('Isi nama anak, kelas dan nama penjaga');
    if (!tel) tolak('No. telefon tak lengkap. Contoh: 0123456789');
    if (!Array.isArray(q.item) || !q.item.length || q.item.length > 30) tolak('Pilih sekurang-kurangnya satu barang');
    if (!terbuka(s)) tolak('Borang order dah ditutup', 'tutup');
    /* harga diambil dari tetapan, bukan dari laman web */
    const item = q.item.map(x => {
      const b = t.barang.find(b => b.id === x?.id && b.buka && b.harga > 0), n = Number(x?.n);
      if (!b) tolak('Ada barang yang dah tak dijual. Buka semula borang.');
      if (Number(x.harga) !== b.harga) tolak('Harga ' + b.nama + ' dah berubah. Buka semula borang.');
      if (b.saiz.length && !b.saiz.some(z => SAIZ[z].includes(x.saiz))) tolak('Pilih saiz untuk ' + b.nama);
      if (!(Number.isInteger(n) && n >= 1 && n <= 20)) tolak('Kuantiti ' + b.nama + ' tak sah');
      /* name tag: nama yang hendak dicetak disimpan pada ruang saiz */
      const cetak = b.carta === 'tag' ? bersih(String(x.saiz || '').replace(/[,\s]+/g, ' '), 30) : '';
      if (b.carta === 'tag' && !cetak) tolak('Isi nama untuk disulam pada ' + b.nama);
      const rumah = b.carta.startsWith('sukan-') ? String(x.rumah || '') : '';
      if (b.carta.startsWith('sukan-') && !RUMAH.includes(rumah)) tolak('Pilih rumah sukan untuk ' + b.nama);
      return { id: b.id, nama: b.nama, saiz: (rumah + ' ' + (b.saiz.length ? x.saiz : cetak)).trim(), n, harga: b.harga };
    });
    const fail = q.resit ? semakFail(q.resit) : null;
    const h = await db('tb_hantar', { p: { id: bersih(q.id, 60), anak, kelas, penjaga, tel, item } });
    if (!h) tolak('Borang order dah ditutup', 'tutup');
    const hasil = { ...h, jumlah: Number(h.jumlah) };
    /* Order dah selamat. Kalau resit gagal, ibu bapa boleh hantar semula tanpa order dua kali. */
    if (fail && !hasil.resit) {
      try { await simpanResit(s, h.no, fail); hasil.resit = true; hasil.status = STATUS[1]; }
      catch (x) { console.error(x); hasil.resitGagal = true; }
    }
    return hasil;
  }
  async function cariIbuBapa(q, ip) {
    const no = bersih(q.no, 10).toUpperCase(), tel = telefon(q.tel), betul = await hadkan([['semak:' + ip, 40], ['semak:' + no, 30]]);
    const [o] = await senarai(null, no);
    if (!o || !tel || telefon(o.tel) !== tel) tolak('Nombor order dan telefon tak sepadan');
    await betul();
    return { no, anak: o.anak, barang: o.barang, status: o.status, resit: !!o.resit, jumlah: o.jumlah };
  }
  const semak = async (q, ip) => ({ ...await cariIbuBapa(q, ip), bayar: bayar(await muat()) });
  async function resit(q, ip) {
    const o = await cariIbuBapa(q, ip);
    if (o.status === STATUS[2] || o.status === STATUS[3]) tolak('Order ini berstatus "' + o.status + '", jadi resit tak perlu dihantar');
    await hadkan([['resit:' + o.no, 15]]);
    await simpanResit(await muat(), o.no, semakFail(q.resit));
    return semak(q, ip);
  }

  function semakFail(f) {
    const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' }[f?.jenis];
    if (!ext || !f.data) tolak('Resit mesti gambar atau PDF');
    if (f.data.length > 7e6) tolak('Fail resit terlalu besar. Had 5 MB.');
    let isi;
    try { isi = Uint8Array.from(atob(f.data), c => c.charCodeAt(0)); } catch { tolak('Fail tak dapat dibaca'); }
    const mula = String.fromCharCode(...isi.slice(0, 5));
    if (!{ jpg: mula.startsWith('\xff\xd8'), png: mula.startsWith('\x89PNG'), webp: mula.startsWith('RIFF'), pdf: mula === '%PDF-' }[ext]) tolak('Fail ini bukan gambar atau PDF yang betul');
    return { jenis: f.jenis, isi, ext };
  }
  async function simpanResit(s, no, f) {
    const laluan = `${kini(s).id}/${no}-${crypto.randomUUID()}.${f.ext}`;
    await stor.simpan('resit', laluan, f.isi, f.jenis);
    if (!await db('tb_status', { p_no: no, p_lama: [STATUS[0], STATUS[1]], p_status: STATUS[1], p_resit: laluan })) await stor.buang('resit', laluan);
  }

  /* ---------- untuk guru: masuk guna PIN, tanda bayaran tunai sahaja ---------- */
  function namaGuru(s) {
    const n = bersih(s, 40);
    if (n.length < 2) tolak('Isi nama cikgu');
    if (/^admin$/i.test(n)) tolak('Isi nama cikgu, bukan "Admin"');
    return n;
  }
  async function guruMasuk(q, ip) {
    const g = (await muat()).guru;
    if (!g) tolak('Halaman guru belum dibuka oleh admin');
    const nama = namaGuru(q.nama), betul = await hadkan([['pin:' + ip, 15], ['pin', 40]]);
    if (String(q.pin || '') !== g.pin) tolak('PIN salah');
    await betul();
    return { guru: g.token, cikgu: nama, ...await guruData() };
  }
  async function sahkanGuru(t) { const g = (await muat()).guru; if (!g || String(t || '') !== g.token) tolak('Isi PIN untuk masuk', 'pin'); }
  /* telefon, nama penjaga, resit, modal dan untung sengaja tidak dihantar */
  const orderGuru = o => ({ no: o.no, anak: o.anak, kelas: o.kelas, barang: o.barang, jumlah: o.jumlah, status: o.status, cara: o.cara, oleh: o.oleh, dibayar: o.dibayar });
  const guruData = async () => ({ nama: kini(await muat()).nama, order: (await senarai()).filter(o => o.status !== STATUS[3]).map(orderGuru) });
  async function guruTanda(q) {
    const nama = namaGuru(q.nama), no = String(q.no);
    for (let i = 0; i < 3; i++) {
      const o = await satu(no);
      if (q.bayar) {
        if (o.status === STATUS[2]) tolak('Dah ditanda bayar oleh ' + (o.oleh || 'admin'));
        if (o.status !== STATUS[0]) tolak(o.status === STATUS[1] ? 'Parents dah hantar resit. Admin yang akan semak.' : 'Order ini dah dibatalkan');
        if (await db('tb_status', { p_no: no, p_lama: [STATUS[0]], p_status: STATUS[2], p_cara: 'Tunai', p_oleh: nama })) break;
      } else {
        if (o.status !== STATUS[2]) break;
        if (o.cara !== 'Tunai' || o.oleh !== nama) tolak('Ditanda oleh ' + (o.oleh || 'admin') + '. Hanya dia atau admin boleh batalkan.');
        if (await db('tb_status', { p_no: no, p_lama: [STATUS[2]], p_status: o.resit ? STATUS[1] : STATUS[0] })) break;
      }
    }
    return orderGuru(await satu(no));
  }

  /* ---------- untuk admin ---------- */
  function laporan(order, barang) {
    const item = p => order.filter(p).flatMap(o => o.item);
    return { semua: kira(item(o => o.status !== STATUS[3]), barang), bayar: kira(item(o => o.status === STATUS[2]), barang) };
  }
  async function data(q, s) {
    s = s || await muat();
    const order = await senarai(), lama = await db('tb_lama');
    return {
      kini: { ...kini(s), terbuka: terbuka(s) }, sejarah: lama.map(({ id, nama, bil }) => ({ id, nama, bil })),
      tetapan: { ...s.t, qr: s.t.qr && stor.awam(s.t.qr) }, laporan: laporan(order, s.t.barang),
      order: order.map(({ item, ...o }) => ({ ...o, resit: !!o.resit })).reverse(), guru: s.guru?.pin || '', saiz: SAIZ
    };
  }
  /* semua yang fail Excel perlukan. Pusingan lama guna harga dan modal masa itu. */
  async function eksport(q) {
    const s = await muat(), lama = q.id ? (await db('tb_lama')).find(x => x.id === Number(q.id)) || tolak('Order lama tak dijumpai') : null;
    const order = await senarai(lama?.id);
    return { nama: lama?.nama || kini(s).nama, order: order.map(o => ({ ...o, resit: !!o.resit })), laporan: laporan(order, lama?.barang || s.t.barang) };
  }

  /* Kuantiti ikut saiz, dan jualan, modal, untung. Barang tanpa modal tidak dikira dalam untung. */
  function kira(item, barang) {
    const saizSemua = [...SAIZ.kanak, ...SAIZ.dewasa, ''], susun = [...saizSemua, ...RUMAH.flatMap(r => saizSemua.map(z => (r + ' ' + z).trim()))], p = {}, bulat = n => Math.round(n * 100) / 100;
    item.forEach(x => {
      const b = barang.find(b => b.id === x.id), ada = b && b.modal !== null, g = p[x.id] ??= { id: x.id, nama: b ? b.nama : x.nama, n: 0, jualan: 0, modal: ada ? 0 : null, seunit: b ? b.modal : null, s: {} };
      g.n += x.n; g.jualan = bulat(g.jualan + x.n * x.harga); g.s[x.saiz] = (g.s[x.saiz] || 0) + x.n;
      if (ada) g.modal = bulat(g.modal + x.n * b.modal);
    });
    const ke = id => { const i = barang.findIndex(b => b.id === id); return i < 0 ? 99 : i; };
    const senarai = Object.values(p).sort((a, b) => ke(a.id) - ke(b.id)).map(({ s, ...g }) => ({
      ...g, untung: g.modal === null ? null : bulat(g.jualan - g.modal), saiz: Object.keys(s).sort((a, b) => susun.indexOf(a) - susun.indexOf(b)).map(z => [z, s[z]])
    }));
    const ada = senarai.filter(g => g.modal !== null), tambah = (a, k) => bulat(a.reduce((n, g) => n + g[k], 0));
    return { senarai, n: tambah(senarai, 'n'), jualan: tambah(senarai, 'jualan'), modal: tambah(ada, 'modal'), untung: tambah(ada, 'untung'), tiadaModal: senarai.filter(g => g.modal === null).map(g => g.nama) };
  }

  async function status(q) {
    if (!STATUS.includes(q.status)) tolak('Status tak sah');
    if (!await db('tb_status', { p_no: String(q.no), p_lama: STATUS, p_status: q.status, p_cara: q.cara === 'Tunai' ? 'Tunai' : 'Online', p_oleh: 'Admin' })) tolak('Order tak dijumpai');
    return data();
  }
  /* hanya order berstatus Batal boleh dipadam, dan ia tak boleh dikembalikan */
  async function padam(q) {
    if (!Array.isArray(q.no) || !q.no.length || q.no.length > 500) tolak('Pilih order untuk dipadam');
    const h = await db('tb_padam', { p_no: q.no.map(String) });
    if (!h.bil) tolak('Hanya order yang dah dibatalkan boleh dipadam');
    for (const l of h.resit) await stor.buang('resit', l).catch(x => console.error(x));
    return data();
  }
  /* order yang dihantar dengan rumah 'Belum tahu': admin tetapkan rumahnya kemudian */
  async function rumah(q) {
    if (q.rumah === BELUM || !RUMAH.includes(q.rumah)) tolak('Pilih rumah sukan');
    await satu(q.no);
    await db('tb_rumah', { p_no: String(q.no), p_belum: BELUM, p_rumah: q.rumah });
    return data();
  }
  async function borang(q) {
    const s = await muat();
    kini(s);
    if (q.buka) {
      if (!s.t.barang.some(b => b.buka && b.harga > 0)) tolak('Belum ada barang yang berharga. Isi harga dulu.');
      if (!terbuka(s, true)) tolak('Tarikh tutup dah lepas. Ubah tarikh tutup dulu.');
    }
    await db('tb_buka', { p_buka: !!q.buka });
    return data();
  }
  async function barang(q) {
    if (!Array.isArray(q.barang) || !q.barang.length || q.barang.length > 30) tolak('Senarai barang tak sah');
    const guna = {};
    const senarai = q.barang.map((b, i) => {
      const nama = bersih(b.nama, 50).replace(/, /g, ' '), harga = duit(b.harga), id = /^[a-z0-9-]{1,40}$/.test(b.id || '') ? b.id : 'b-' + rawak().slice(0, 8);
      if (!nama) tolak('Isi nama untuk barang ke-' + (i + 1));
      if (guna[id]) tolak('Barang berulang'); guna[id] = 1;
      return { id, nama, harga, modal: duit(b.modal), saiz: ['kanak', 'dewasa'].filter(s => (b.saiz || []).includes(s)), carta: CARTA.includes(b.carta) ? b.carta : 'tiada', buka: !!b.buka };
    });
    await ubahTetapan(() => ({ barang: senarai }));
    return data();
  }
  /* suis on/off: bayaran online, cadangan nama anak, satu barang dalam borang, atau satu jadual saiz di page depan */
  async function onoff(q) {
    await ubahTetapan((t, s) => {
      if (q.jenis === 'online' || q.jenis === 'cadang') return { [q.jenis]: !!q.buka };
      if (q.jenis === 'jadual') {
        if (!JADUAL_SAIZ.includes(q.id)) tolak('Jadual saiz tak dijumpai');
        return { jadual: JADUAL_SAIZ.filter(j => j === q.id ? !!q.buka : t.jadual.includes(j)) };
      }
      if (!t.barang.some(b => b.id === q.id)) tolak('Barang tak dijumpai');
      const barang = t.barang.map(b => b.id === q.id ? { ...b, buka: !!q.buka } : b);
      if (!q.buka && terbuka(s) && !barang.some(b => b.buka && b.harga > 0)) tolak('Ini barang terakhir yang dijual. Tutup borang dulu.');
      return { barang };
    });
    return { ok: true };
  }
  /* admin tetapkan atau tukar PIN. Token bertukar sekali, jadi semua guru kena isi PIN baru. */
  async function guru(q) {
    if (q.tutup) { await simpan('guru', false); return data(); }
    const pin = String(q.pin || '');
    if (!/^\d{6}$/.test(pin)) tolak('PIN mesti 6 nombor');
    if (/^(\d)\1+$/.test(pin) || '01234567890 09876543210'.includes(pin)) tolak('PIN ini terlalu mudah diteka. Pilih nombor lain.');
    await simpan('guru', { pin, token: rawak() });
    return data();
  }
  async function tetapan(q) {
    const tutup = String(q.tutup || '');
    if (tutup && !/^\d{4}-\d\d-\d\d$/.test(tutup)) tolak('Tarikh tutup tak sah');
    const kelas = [...new Set(String(q.kelas || '').split(/[,\n]/).map(s => bersih(s, 40)).filter(Boolean))].slice(0, 40);
    await ubahTetapan(() => ({ untuk: bersih(q.untuk, 40) || UNTUK_ASAL, kelas, tutup, bank: bersih(q.bank, 40), akaun: bersih(q.akaun, 40), nama: bersih(q.nama, 60) }));
    return data();
  }
  /* senarai nama murid semasa. Hanya cariNama yang hantar beberapa nama kepada ibu bapa. */
  async function murid(q) {
    const nama = q.tambah === undefined ? [] : Array.isArray(q.tambah) ? [...new Set(q.tambah.map(s => bersih(s, 100).replace(/\s+/g, ' ').toUpperCase()).filter(Boolean))] : tolak('Senarai nama tak sah');
    if (nama.length > 1000) tolak('Had 1000 nama sekali tambah');
    if (q.tambah && !nama.length) tolak('Isi nama murid dulu');
    /* padan: id murid yang admin pilih untuk satu order, atau 0 kalau murid itu tiada dalam senarai */
    if (q.no !== undefined && !(Number.isInteger(q.padan) && q.padan >= 0)) tolak('Pilih nama murid');
    return db('tb_murid_ubah', { p_tambah: nama, p_buang: Number.isInteger(q.buang) ? q.buang : null, p_no: q.no === undefined ? null : String(q.no), p_padan: q.no === undefined ? null : q.padan });
  }
  async function simpanGambar(fail, folder) {
    const f = semakFail(fail);
    if (f.ext === 'pdf') tolak('Pilih gambar, bukan PDF');
    const laluan = `${folder}/${crypto.randomUUID()}.${f.ext}`;
    await stor.simpan('umum', laluan, f.isi, f.jenis);
    return laluan;
  }
  const buangGambar = laluan => laluan && stor.buang('umum', laluan).catch(x => console.error(x));
  async function qr(q) {
    const lama = (await muat()).t.qr, baru = q.fail ? await simpanGambar(q.fail, 'qr') : '';
    await ubahTetapan(() => ({ qr: baru }));
    await buangGambar(lama);
    return data();
  }
  /* gambar slider di page depan */
  async function slaid(q) {
    const penuh = t => t.slaid.length >= HAD_SLAID && tolak('Had ' + HAD_SLAID + ' gambar. Buang satu gambar dulu.'), t = (await muat()).t;
    if (q.fail) {
      penuh(t);
      const id = await simpanGambar(q.fail, 'depan');
      await ubahTetapan(t => (penuh(t), { slaid: [...t.slaid, id] }));
    } else {
      if (!t.slaid.includes(q.id)) tolak('Gambar tak dijumpai');
      await ubahTetapan(t => ({ slaid: t.slaid.filter(x => x !== q.id) }));
      await buangGambar(q.id);
    }
    return data();
  }
  /* pautan resit sah 10 minit sahaja */
  async function gambar(q) {
    const o = await satu(q.no);
    if (!o.resit) tolak('Tiada resit untuk order ini');
    return { gambar: !o.resit.endsWith('.pdf'), url: await stor.pautan('resit', o.resit, 600) };
  }
  async function mulaPusingan(s, nama) {
    const tahun = /20\d\d/.test(s.t.untuk) ? '' : ' ' + s.hari.slice(0, 4);
    await db('tb_baru', { p_nama: bersih(nama, 60) || 'Order ' + s.t.untuk + tahun, p_barang: s.t.barang });
  }
  async function baru(q) { await mulaPusingan(await muat(), q.nama); return data(); }

  /* ---------- satu pintu masuk. Masuk dan keluar sebagai teks JSON. ---------- */
  const AWAM = { info, galeri, cariNama, hantar, semak, resit, masuk, kod, guruMasuk }, GURU = { guruData, guruTanda };
  const ADMIN = { data, eksport, status, padam, rumah, borang, barang, onoff, guru, tetapan, murid, qr, slaid, baru, kata, gambar, keluar };
  return async function panggil(teks, alamat) {
    try {
      if (String(teks || '').length > 9e6) tolak('Fail terlalu besar');
      const q = JSON.parse(teks), ip = (await cincang(garam + '|' + alamat)).slice(0, 24);
      let d;
      if (Object.hasOwn(AWAM, q.a)) d = await AWAM[q.a](q, ip);
      else if (Object.hasOwn(GURU, q.a)) { await sahkanGuru(q.guru); d = await GURU[q.a](q); }
      else if (Object.hasOwn(ADMIN, q.a)) { await sahkan(q.token); d = await ADMIN[q.a](q); }
      else tolak('Permintaan tak dikenali');
      return JSON.stringify({ ok: true, d });
    } catch (x) {
      if (!x.kod || typeof x.kod !== 'string') { console.error(x?.stack || x); return JSON.stringify({ ok: false, kod: 'sistem', ralat: 'Sistem tak dapat proses sekarang. Cuba lagi sekejap lagi.' }); }
      return JSON.stringify({ ok: false, kod: x.kod, ralat: x.message });
    }
  };
}
