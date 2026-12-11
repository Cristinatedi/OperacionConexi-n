// Servidor para probar el juego en tu ordenador, sin Vercel:  node local.js  → http://localhost:3000
// Imita a Vercel: sirve /public, /mesa/N y la función /api/juego. Sin base de datos guarda la partida en memoria.
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import funcion from "./api/juego.js";

const RAIZ = join(fileURLToPath(new URL(".", import.meta.url)), "public");
const TIPOS = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".json": "application/json", ".glb": "model/gltf-binary", ".txt": "text/plain; charset=utf-8" };
const PUERTO = Number(process.env.PORT || 3000);

createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  try {
    if (url.pathname.startsWith("/api/juego")) {
      const trozos = []; for await (const t of req) trozos.push(t);
      const r = await funcion.fetch(new Request(url, { method: req.method, headers: req.headers, body: req.method === "POST" ? Buffer.concat(trozos) : undefined }));
      res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(Buffer.from(await r.arrayBuffer())); return;
    }
    let ruta = /^\/mesa\/\d+$/.test(url.pathname) ? "/mesa.html" : url.pathname;
    if (ruta.endsWith("/")) ruta += "index.html";
    let archivo = normalize(join(RAIZ, decodeURIComponent(ruta)));
    if (!archivo.startsWith(RAIZ)) throw new Error("fuera");
    if (!extname(archivo)) archivo += ".html";
    await stat(archivo);
    res.writeHead(200, { "content-type": TIPOS[extname(archivo)] || "application/octet-stream" });
    res.end(await readFile(archivo));
  } catch {
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8" }); res.end("No encontrado");
  }
}).listen(PUERTO, () => console.log(`Operación Conexión en http://localhost:${PUERTO}  (panel: /admin?key=navidad2026)`));
