// Única función del servidor (Vercel). Todas las pantallas hablan con /api/juego?accion=...
import { createHash } from "node:crypto";
import { redis } from "../lib/almacen.js";
import { cargar, vista, accion, responder, responderNumero, marcarVisto, listaRecepcion, girar } from "../lib/logica.js";

const CLAVE = process.env.ADMIN_KEY || "navidad2026";
const CLAVE_RECEPCION = process.env.RECEPCION_KEY || "bienvenida2026";
const codigoMesa = (n) => createHash("sha256").update(`${CLAVE}:mesa:${n}`).digest("hex").slice(0, 5);
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

export default {
  async fetch(req) {
    try {
      const url = new URL(req.url);
      const q = url.searchParams;
      const que = q.get("accion");
      const mesa = +(q.get("n") || 0);
      const esAdmin = q.get("key") === CLAVE;
      const esRecepcion = esAdmin || q.get("key") === CLAVE_RECEPCION;
      const mesaOk = mesa > 0 && q.get("k") === codigoMesa(mesa);
      const cuerpo = req.method === "POST" ? await req.json().catch(() => ({})) : {};
      const resultado = (r) => (r?.error ? json({ error: r.error }, r.status || 400) : json(r));

      switch (que) {
        case "estado": {
          let rol = q.get("rol");
          if (rol === "admin" && !esAdmin) return json({ error: "Clave de admin incorrecta" }, 403);
          if (rol === "mesa" && !mesaOk) return json({ error: "Enlace de mesa no válido" }, 403);
          if (!["admin", "mesa"].includes(rol)) rol = "proyector";
          if (rol === "mesa" && q.get("ping")) await marcarVisto(mesa);
          // Si nada ha cambiado desde la última vez, respuesta mínima (ahorra base de datos)
          if (q.get("ver") && !q.get("forzar")) {
            const [ver] = await redis([["GET", "oc:ver"]]);
            if (String(Number(ver) || 0) === q.get("ver")) return json({ sinCambios: true, ahora: Date.now() });
          }
          return json(vista(await cargar(), rol, mesa));
        }
        case "responder":
          if (!mesaOk) return json({ error: "Enlace de mesa no válido. Pide el QR a tu padrino." }, 403);
          return resultado(await responder(mesa, cuerpo.op));
        case "precio":
        case "desempate":
          if (!mesaOk) return json({ error: "Enlace de mesa no válido. Pide el QR a tu padrino." }, 403);
          return resultado(await responderNumero(que, mesa, cuerpo.valor));
        case "panel":
          if (!esAdmin) return json({ error: "Clave de admin incorrecta" }, 403);
          return resultado(await accion(cuerpo));
        case "recepcion":
          if (!esRecepcion) return json({ error: "Clave de recepción incorrecta" }, 403);
          return json(await listaRecepcion());
        case "girar":
          if (!esRecepcion) return json({ error: "Clave de recepción incorrecta" }, 403);
          return resultado(await girar(cuerpo.id));
        case "enlaces": {
          if (!esAdmin) return json({ error: "Clave de admin incorrecta" }, 403);
          const { s } = await cargar();
          const enlaces = [];
          for (let n = 1; n <= s.mesas; n++) enlaces.push({ mesa: n, ...(s.mesasInfo[n - 1] || {}), url: `${url.origin}/mesa/${n}?k=${codigoMesa(n)}` });
          return json({ enlaces, recepcion: `${url.origin}/recepcion?key=${encodeURIComponent(CLAVE_RECEPCION)}` });
        }
        default:
          return json({ error: "Acción desconocida" }, 404);
      }
    } catch (e) {
      return json({ error: "Error del servidor: " + (e?.message || e) }, 500);
    }
  },
};
