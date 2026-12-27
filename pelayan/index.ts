// Edge Function "panggil": satu-satunya jalan ke data. Semakan log masuk dibuat dalam logik.js.
import { buatPanggil } from "./logik.js";

const URL_ = Deno.env.get("SUPABASE_URL")!;
const RAHSIA: string = (() => {
  try { const k = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}"); return k.default || Object.values(k)[0] || ""; } catch { return ""; }
})() || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const KEPALA = { apikey: RAHSIA, Authorization: "Bearer " + RAHSIA };

async function minta(laluan: string, isi: BodyInit | null, kepala: Record<string, string> = {}, method = "POST") {
  const r = await fetch(URL_ + laluan, { method, headers: { ...KEPALA, ...kepala }, body: isi });
  if (!r.ok) throw new Error(method + " " + laluan.split("/").slice(0, 6).join("/") + " " + r.status + " " + (await r.text()).slice(0, 300));
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
const J = { "Content-Type": "application/json" };

const panggil = buatPanggil({
  garam: RAHSIA,
  db: (nama: string, p = {}) => minta("/rest/v1/rpc/" + nama, JSON.stringify(p), J),
  stor: {
    simpan: (b: string, l: string, isi: Uint8Array, jenis: string) => minta(`/storage/v1/object/${b}/${l}`, isi, { "Content-Type": jenis, "Cache-Control": "max-age=31536000" }),
    buang: (b: string, l: string) => minta(`/storage/v1/object/${b}`, JSON.stringify({ prefixes: [l] }), J, "DELETE"),
    pautan: async (b: string, l: string, saat: number) => URL_ + "/storage/v1" + (await minta(`/storage/v1/object/sign/${b}/${l}`, JSON.stringify({ expiresIn: saat }), J)).signedURL,
    awam: (l: string) => `${URL_}/storage/v1/object/public/umum/${l}`,
  },
});

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return new Response(null, { status: req.method === "OPTIONS" ? 204 : 405, headers: CORS });
  if (Number(req.headers.get("content-length") || 0) > 9.5e6) return new Response(JSON.stringify({ ok: false, kod: "tolak", ralat: "Fail terlalu besar" }), { headers: { ...CORS, ...J } });
  const alamat = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim();
  return new Response(await panggil(await req.text(), alamat), { headers: { ...CORS, ...J, "Cache-Control": "no-store" } });
});
