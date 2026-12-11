// Dónde se guarda la partida.
// - En Vercel con Upstash Redis conectado (variables KV_REST_API_URL/TOKEN o UPSTASH_REDIS_REST_URL/TOKEN): base de datos real.
// - Sin base de datos: memoria del servidor (vale para probar en un ordenador; en Vercel puede reiniciarse sola).
const URL_BD = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || "";
const TOKEN_BD = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || "";
export const conBaseDeDatos = Boolean(URL_BD && TOKEN_BD);

// Ejecuta varios comandos de Redis de una vez y devuelve sus resultados en orden.
export async function redis(comandos) {
  if (!comandos.length) return [];
  if (conBaseDeDatos) {
    const r = await fetch(`${URL_BD.replace(/\/$/, "")}/pipeline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${TOKEN_BD}`, "content-type": "application/json" },
      body: JSON.stringify(comandos.map((c) => c.map(String))),
    });
    if (!r.ok) throw new Error(`Base de datos no disponible (${r.status})`);
    const d = await r.json();
    return d.map((x) => { if (x.error) throw new Error(x.error); return x.result; });
  }
  return comandos.map(memoria);
}

const M = (globalThis.__operacionConexion ??= new Map());
function memoria([cmd, k, ...a]) {
  const hash = () => (M.get(k) && typeof M.get(k) === "object" ? M.get(k) : {});
  switch (String(cmd).toUpperCase()) {
    case "GET": return M.has(k) && typeof M.get(k) === "string" ? M.get(k) : null;
    case "SET": M.set(k, String(a[0])); return "OK";
    case "INCR": { const v = (parseInt(M.get(k), 10) || 0) + 1; M.set(k, String(v)); return v; }
    case "DEL": { let n = 0; for (const x of [k, ...a]) if (M.delete(x)) n++; return n; }
    case "HSETNX": { const h = hash(); if (a[0] in h) return 0; h[a[0]] = String(a[1]); M.set(k, h); return 1; }
    case "HSET": { const h = hash(); for (let i = 0; i < a.length; i += 2) h[a[i]] = String(a[i + 1]); M.set(k, h); return a.length / 2; }
    case "HDEL": { const h = hash(); let n = 0; for (const f of a) if (f in h) { delete h[f]; n++; } M.set(k, h); return n; }
    case "HGETALL": return Object.entries(hash()).flat();
    default: throw new Error("Comando no soportado: " + cmd);
  }
}

export const deHash = (lista) => { const o = {}; for (let i = 0; i < (lista || []).length; i += 2) o[lista[i]] = lista[i + 1]; return o; };
