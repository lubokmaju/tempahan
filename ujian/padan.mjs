/* Padanan nama yang parents taip dengan senarai murid. Semua nama rekaan. */
import assert from 'assert'; import fs from 'fs';
const h = fs.readFileSync(new URL('../sumber/index.html', import.meta.url), 'utf8'), a = h.indexOf('const BINS='), z = h.indexOf('/* {ikut: Map', a);
export const { pecahNama, padanNama } = new Function(h.slice(a, z) + ';return{pecahNama,padanNama}')();
export const sedia = nama => nama.map((n, i) => ({ id: i + 1, nama: n, p: pecahNama(n) }));
const M = sedia(["MUHAMMAD FAIZ ADHA BIN MOHAMAD KASSIM", "MUHAMMAD FAIZ BIN MOHD ROSLI", "SITI SARAH BINTI A'ZIM", "NUR SARAH ALYAA BINTI HARITH", "HARITH DANIAL BIN OSMAN", "MUHAMMAD SA'AD AL FATEH BIN YUNUS", "ZIKRY LEE", "NOR ALIYA BINTI MOHD ROSLI"]);
const siapa = n => { const r = padanNama(n, M); return r.id || r.calon; };
for (const m of M) assert.equal(siapa(m.nama), m.id, m.nama);
for (const [n, id] of [['Muhd Faiz Adha', 1], ['faiz bin rosli', 2], ['MOHAMAD FAIZ BIN MD. ROSLI', 2], ["Siti Sarah bt Azim", 3], ['Sarah Alyaa', 4], ['Harith', 5], ['harith danial osman', 5], ['Harith Daniel', 5], ['M. Saad AlFateh b. Yunus', 6], ['Zikry', 7], ['Nur Aliya', 8]]) assert.equal(siapa(n), id, n);
/* tak pasti: biar admin pilih, jangan teka */
for (const [n, calon] of [['Muhammad Faiz', [1, 2]], ['Sarah', [3, 4]], ['Muhammad', []], ['Samad', []], ['Haritt', [5]], ['Faiz bin Osman', [1, 2]], ['', []], ['Zikry Lee bin Tan', [7]]]) assert.deepEqual(siapa(n), calon, n);
console.log('padanan nama lulus');
