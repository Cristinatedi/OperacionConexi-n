// Utilidades compartidas por proyector, móvil y panel de control.
const $ = (s, r = document) => r.querySelector(s);

// Crea elementos de forma segura (todo el texto va como texto, nunca como HTML).
function h(tag, attrs, ...hijos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === false || v == null) continue;
    if (k === "class") e.className = v;
    else if (k === "style") e.style.cssText = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const c of hijos.flat(Infinity)) {
    if (c == null || c === false) continue;
    e.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return e;
}
const pintar = (el, ...hijos) => { el.replaceChildren(...hijos.flat(Infinity).filter((x) => x != null && x !== false)); };
// Icono de acuarela de GenerAcción para cada categoría
const CAT_ICONO = { "Historia": 1, "Dato curioso": 14, "Cálculo": 16, "Palabra antigua": 7, "Risa": 19 };
const iconoCat = (cat) => `/img/i/${CAT_ICONO[cat] || 18}.webp`;
const catChip = (cat) => h("span", { class: "cat" }, h("img", { src: iconoCat(cat), alt: "" }), cat);
const LETRAS = ["A", "B", "C", "D"];

// Reloj sincronizado con el servidor
let desfase = 0;
const ahora = () => Date.now() + desfase;
const restante = (v) => Math.max(0, (v.hasta - ahora()) / 1000);

// API: todas las pantallas hablan con una única función del servidor
const api = (accion, params = {}) => `/api/juego?${new URLSearchParams({ accion, ...params })}`;
async function enviarApi(accion, params, cuerpo) {
  const r = await fetch(api(accion, params), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(cuerpo || {}) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || "No se pudo hacer");
  return d;
}

// "Tiempo real" por consulta frecuente: cada pantalla pregunta al servidor cada segundo y pico.
// Si no ha cambiado nada, el servidor responde con una línea (ahorra base de datos).
let refrescar = () => {};
function conectar(params, alEstado, alRed, cada = 1200) {
  let ver = null, ultimoCompleto = 0, enCurso = false, fallos = 0;
  const pedir = async (forzar) => {
    if (enCurso) return;
    enCurso = true;
    try {
      const completo = forzar || Date.now() - ultimoCompleto > 8000; // cada 8 s, estado completo (y "sigo aquí" del capitán)
      const extra = { ...params, ...(ver != null && !completo ? { ver } : {}), ...(completo ? { forzar: 1, ping: 1 } : {}) };
      const r = await fetch(api("estado", extra), { cache: "no-store" });
      if (!r.ok) throw new Error(r.status);
      const v = await r.json();
      desfase = v.ahora - Date.now();
      fallos = 0; alRed && alRed(true);
      if (v.sinCambios) return;
      ver = v.ver; ultimoCompleto = Date.now();
      alEstado(v);
    } catch { if (++fallos > 1) alRed && alRed(false); }
    finally { enCurso = false; }
  };
  refrescar = () => pedir(true);
  setInterval(() => { if (document.visibilityState !== "hidden" || params.rol === "proyector") pedir(false); }, cada);
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && pedir(true));
  pedir(true);
}

// Fase "viva": si el tiempo ya ha pasado, se muestra como cerrada aunque el servidor no lo haya dicho aún
const faseViva = (fase, abierta, hasta) => (fase === abierta && ahora() > hasta ? "cerrada" : fase);
const euros = (n) => Number(n).toLocaleString("es-ES", { minimumFractionDigits: Number.isInteger(+n) ? 0 : 2, maximumFractionDigits: 2 }) + " €";

function aviso(texto, ms = 2600) {
  const t = h("div", { class: "toast" }, texto);
  document.body.append(t);
  setTimeout(() => t.remove(), ms);
}


// ---------- Mesas con nombre de icono ----------
const ICONOS = ["Calendario 1994", "Mapa", "Manos", "Apretón de manos", "Símbolo mujer", "Superheroína", "Bocadillo", "Ovillo", "Casa", "Furgoneta", "Sala", "Corazón", "Huella", "Bombilla", "Cerebro y corazón", "Bloques", "CININ", "Infinito", "Tiovivo", "Caballo", "Birrete", "Microscopio", "Red", "Escudo", "Sello", "Paleta", "Corro", "Reciclaje", "Tierra", "Planeta"];
const icono = (n) => `/img/i/${n}.webp`;
const infoMesa = (v, m) => (v && v.mesasInfo && v.mesasInfo[m - 1]) || { nombre: String(m), icono: 18 };
const nombreMesa = (v, m) => infoMesa(v, m).nombre; // las mesas se llaman por su valor: Unión, Cuidado…
const iconoMesa = (v, m) => icono(infoMesa(v, m).icono);
const sinAcentos = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
