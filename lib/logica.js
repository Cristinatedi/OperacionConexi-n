// Lógica del evento: estado, vistas para cada pantalla y acciones del panel.
import { redis, deHash, conBaseDeDatos } from "./almacen.js";
import { PREGUNTAS, deRonda } from "./preguntas.js";
import { MESAS_DEFECTO, PRODUCTOS_DEFECTO, DESEMPATE } from "./datos.js";

const LETRAS = ["A", "B", "C", "D"];
const K = (s) => "oc:" + s;
const pregunta = (n) => PREGUNTAS.find((p) => p.n === n);
const ahora = () => Date.now();
const GRACIA = 1500; // ms extra para respuestas que salen justo al acabar el tiempo

// ---------- Estado inicial ----------
const mesaDefecto = (i) => {
  const [nombre, icono] = MESAS_DEFECTO[i] || [`Mesa ${i + 1}`, (i % 30) + 1];
  return { nombre, icono, capitan: "", padrino: "" };
};
const pjInicial = () => ({ i: 0, fase: "espera", abierta: 0, hasta: 0, segundos: 30, regla: "cercano", productos: structuredClone(PRODUCTOS_DEFECTO), ganadores: {} });
const sorteoInicial = () => ({ premios: 10, excluirPreguntas: true, excluirPrecio: false, sacados: [], giro: 0 });

function estadoInicial(prev = {}) {
  const s = {
    pantalla: prev.pantalla || "bienvenida", // bienvenida | pausa | precio | preguntas | sorteo
    mesas: prev.mesas || 11,
    mesasInfo: prev.mesasInfo || [],
    segundos: prev.segundos || 20,
    ronda: 1, pos: 0, fase: "espera", qn: null, abierta: 0, hasta: 0, reveladas: [], extra: {},
    des: null, // desempate de las 5 preguntas
    pj: prev.pj || pjInicial(),
    sorteo: prev.sorteo || sorteoInicial(),
  };
  ajustarMesas(s);
  return s;
}
function ajustarMesas(s) {
  s.mesasInfo ??= [];
  while (s.mesasInfo.length < s.mesas) s.mesasInfo.push(mesaDefecto(s.mesasInfo.length));
}

// ---------- Utilidades ----------
export const sinAcentos = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const nombreCorto = (n) => { const p = String(n).trim().split(/\s+/); return p.length > 1 ? `${p[0]} ${p[1][0]}.` : p[0]; };
const faseViva = (fase, abiertaNombre, hasta) => (fase === abiertaNombre && ahora() > hasta ? "cerrada" : fase);
const leerResp = (h, numerico) => {
  const o = {};
  for (const [m, val] of Object.entries(h || {})) {
    const [x, ms] = String(val).split("|");
    o[m] = numerico ? { valor: Number(x), ms: Number(ms) } : { op: x, ms: Number(ms) };
  }
  return o;
};
const azar = (n) => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; };

// ---------- Carga del estado completo ----------
export async function cargar() {
  const [est, per, lleg, vis, ver] = await redis([["GET", K("estado")], ["GET", K("personas")], ["HGETALL", K("llegadas")], ["HGETALL", K("vistos")], ["GET", K("ver")]]);
  const s = est ? JSON.parse(est) : estadoInicial();
  s.pj ??= pjInicial(); s.sorteo ??= sorteoInicial(); s.extra ??= {}; s.reveladas ??= [];
  ajustarMesas(s);
  const qns = [...new Set([s.qn, ...s.reveladas].filter(Boolean))];
  const pjIs = [s.pj.i];
  const extra = await redis([
    ...qns.map((n) => ["HGETALL", K("resp:" + n)]),
    ...pjIs.map((i) => ["HGETALL", K("pj:" + i)]),
    ["HGETALL", K("des")],
  ]);
  const resp = {};
  qns.forEach((n, j) => (resp[n] = leerResp(deHash(extra[j]))));
  const pjResp = leerResp(deHash(extra[qns.length]), true);
  const desResp = leerResp(deHash(extra[qns.length + 1]), true);
  return { s, personas: per ? JSON.parse(per) : [], llegadas: deHash(lleg), vistos: deHash(vis), ver: Number(ver) || 0, resp, pjResp, desResp };
}
const guardar = (s, extra = []) => [["SET", K("estado"), JSON.stringify(s)], ...extra, ["INCR", K("ver")]];

// ---------- Cálculos ----------
function ranking(ctx) {
  const { s, resp } = ctx;
  const filas = [];
  for (let m = 1; m <= s.mesas; m++) {
    let puntos = s.extra[m] || 0, aciertos = 0, ms = 0;
    for (const qn of s.reveladas) {
      const r = resp[qn]?.[m];
      if (r && r.op === pregunta(qn)?.ok) { puntos++; aciertos++; ms += r.ms; }
    }
    filas.push({ mesa: m, puntos, aciertos, ms });
  }
  filas.sort((a, b) => b.puntos - a.puntos || a.ms - b.ms || a.mesa - b.mesa);
  let puesto = 0, ant = null;
  filas.forEach((f, i) => { if (!ant || f.puntos !== ant.puntos) puesto = i + 1; f.puesto = puesto; ant = f; });
  return filas;
}
const lideres = (rk) => (rk.length ? rk.filter((f) => f.puntos === rk[0].puntos).map((f) => f.mesa) : []);

// Mesa más cercana a la cifra correcta (opción "sin pasarse" para el Precio Justo)
function masCercana(respuestas, correcta, sinPasarse) {
  let lista = Object.entries(respuestas).map(([m, r]) => ({ mesa: +m, valor: r.valor, ms: r.ms, dif: Math.abs(r.valor - correcta), pasada: r.valor > correcta }));
  lista.sort((a, b) => a.dif - b.dif || a.ms - b.ms);
  let candidatas = sinPasarse ? lista.filter((x) => !x.pasada) : lista;
  if (!candidatas.length) candidatas = lista; // si todas se pasan, gana la más cercana igualmente
  return { orden: lista, ganadora: candidatas[0]?.mesa ?? null };
}

function ganadoraPreguntas(ctx, rk) {
  const { s } = ctx;
  if (s.des?.ganadora) return s.des.ganadora;
  const todas = deRonda(s.ronda).every((q) => s.reveladas.includes(q.n));
  const l = lideres(rk);
  return todas && l.length === 1 && rk[0].puntos > 0 ? l[0] : null;
}

function bolsaSorteo(ctx, rk) {
  const { s, personas, llegadas } = ctx;
  const excluidas = new Set();
  const gp = ganadoraPreguntas(ctx, rk);
  if (s.sorteo.excluirPreguntas && gp) excluidas.add(gp);
  if (s.sorteo.excluirPrecio) Object.values(s.pj.ganadores).forEach((m) => excluidas.add(+m));
  const yaSacados = new Set(s.sorteo.sacados.map((x) => x.id));
  const hanLlegado = personas.some((p) => llegadas[p.id]);
  const bolsa = personas.filter((p) => (!hanLlegado || llegadas[p.id]) && !excluidas.has(p.mesa) && !yaSacados.has(p.id));
  return { bolsa, excluidas: [...excluidas], soloLlegados: hanLlegado };
}

function resumenLlegadas(ctx) {
  const { s, personas, llegadas } = ctx;
  const porMesa = Array.from({ length: s.mesas }, () => ({ llegados: 0, total: 0 }));
  for (const p of personas) {
    const f = porMesa[p.mesa - 1];
    if (!f) continue;
    f.total++;
    if (llegadas[p.id]) f.llegados++;
  }
  const ultimas = personas.filter((p) => llegadas[p.id]).map((p) => ({ ...p, ts: +llegadas[p.id] }))
    .sort((a, b) => b.ts - a.ts).slice(0, 6).map((p) => ({ nombre: nombreCorto(p.nombre), mesa: p.mesa, ts: p.ts }));
  return { total: personas.length, llegados: personas.filter((p) => llegadas[p.id]).length, porMesa, ultimas };
}

// ---------- Lo que ve cada pantalla ----------
export function vista(ctx, rol, mesa) {
  const { s, resp, pjResp, desResp, vistos } = ctx;
  const t = ahora();
  const v = {
    ver: ctx.ver, ahora: t, conBaseDeDatos, pantalla: s.pantalla, mesas: s.mesas, segundos: s.segundos,
    mesasInfo: s.mesasInfo.slice(0, s.mesas).map((m) => ({ nombre: m.nombre, icono: m.icono })),
    conectadas: Object.entries(vistos).filter(([, ts]) => t - Number(ts) < 25000).map(([m]) => +m).sort((a, b) => a - b),
  };

  // --- 5 preguntas ---
  const fase = faseViva(s.fase, "pregunta", s.hasta);
  const p = s.qn ? pregunta(s.qn) : null;
  const enJuego = p && ["pregunta", "cerrada", "revelada"].includes(fase);
  const revelada = fase === "revelada";
  const respQ = (s.qn && resp[s.qn]) || {};
  const ronda = deRonda(s.ronda);
  const sig = ronda[s.pos];
  Object.assign(v, {
    fase, ronda: s.ronda, pos: s.pos, total: ronda.length, hasta: s.hasta,
    siguiente: sig ? { pos: s.pos, cat: sig.cat } : null,
    pregunta: enJuego ? { n: p.n, cat: p.cat, q: p.q, ops: p.ops, ...(revelada ? { ok: p.ok, exp: p.exp } : {}) } : null,
    respondieron: enJuego ? Object.keys(respQ).map(Number).sort((a, b) => a - b) : [],
  });
  if (revelada) {
    v.respuestas = Object.fromEntries(Object.entries(respQ).map(([m, r]) => [m, r.op]));
    v.reparto = Object.fromEntries(LETRAS.map((l) => [l, Object.values(respQ).filter((r) => r.op === l).length]));
  }
  const rk = ranking(ctx);
  v.lideres = lideres(rk);
  v.ganadoraPreguntas = ganadoraPreguntas(ctx, rk);
  if (s.des) {
    const d = s.des, faseD = faseViva(d.fase, "abierta", d.hasta), q = DESEMPATE[d.idx];
    v.des = {
      fase: faseD, mesas: d.mesas, hasta: d.hasta, segundos: d.segundos,
      pregunta: { q: q.q, min: q.min, max: q.max, paso: q.paso, unidad: q.unidad, ...(faseD === "revelada" ? { respuesta: q.respuesta, exp: q.exp } : {}) },
      respondieron: Object.keys(desResp).map(Number),
    };
    if (faseD === "revelada") Object.assign(v.des, { respuestas: Object.fromEntries(Object.entries(desResp).map(([m, r]) => [m, r.valor])), ganadora: d.ganadora });
    if (rol === "mesa") v.des.mia = desResp[mesa]?.valor ?? null;
  }

  // --- Precio Justo ---
  const pj = s.pj, prod = pj.productos[pj.i], faseP = faseViva(pj.fase, "abierta", pj.hasta);
  const verPrecio = faseP === "revelada";
  v.pj = {
    i: pj.i, total: pj.productos.length, fase: faseP, hasta: pj.hasta, segundos: pj.segundos, regla: pj.regla,
    producto: prod ? { nombre: prod.nombre, desc: prod.desc, imagen: prod.imagen, modelo: prod.modelo, min: prod.min, max: prod.max, paso: prod.paso, ...(verPrecio ? { precio: prod.precio } : {}) } : null,
    respondieron: Object.keys(pjResp).map(Number),
    ganadores: pj.ganadores,
    resumen: pj.productos.map((x, i) => ({ nombre: x.nombre, imagen: x.imagen, ganadora: pj.ganadores[i] ?? null, ...(pj.ganadores[i] != null ? { precio: x.precio } : {}) })),
  };
  if (verPrecio) {
    const c = masCercana(pjResp, prod.precio, pj.regla === "sinPasarse");
    Object.assign(v.pj, { respuestas: Object.fromEntries(Object.entries(pjResp).map(([m, r]) => [m, r.valor])), orden: c.orden, ganadora: pj.ganadores[pj.i] ?? c.ganadora });
  }
  if (rol === "mesa") v.pj.mia = pjResp[mesa]?.valor ?? null;

  // --- Sorteo ---
  const bs = bolsaSorteo(ctx, rk);
  v.sorteo = {
    premios: s.sorteo.premios, giro: s.sorteo.giro,
    sacados: s.sorteo.sacados.map((x) => ({ nombre: x.nombre, mesa: x.mesa })),
    quedan: Math.max(0, s.sorteo.premios - s.sorteo.sacados.length), bolsa: bs.bolsa.length, excluidas: bs.excluidas,
  };
  if (rol !== "mesa") v.sorteo.muestra = bs.bolsa.slice(0, 60).map((p) => p.nombre);

  if (rol === "mesa") {
    v.mesa = mesa;
    v.mia = respQ[mesa]?.op || null;
    v.yo = rk.find((f) => f.mesa === mesa) || null;
    if (fase === "ranking") v.ranking = rk;
  } else {
    v.ranking = rk;
    v.llegadas = resumenLlegadas(ctx);
  }
  if (rol === "admin") {
    Object.assign(v, {
      mesasInfo: s.mesasInfo.slice(0, s.mesas),
      personas: ctx.personas.map((x) => ({ ...x, llegada: ctx.llegadas[x.id] ? +ctx.llegadas[x.id] : null })),
      preguntaAdmin: p ? { n: p.n, cat: p.cat, q: p.q, ops: p.ops, ok: p.ok, exp: p.exp } : null,
      respuestasAdmin: respQ,
      rondaPreguntas: ronda.map((q) => ({ n: q.n, cat: q.cat, q: q.q, ok: q.ok, ops: q.ops, revelada: s.reveladas.includes(q.n) })),
      extra: s.extra,
      rondas: [...new Set(PREGUNTAS.map((q) => q.ronda))],
      productos: pj.productos,
      pjRespAdmin: pjResp,
      desempates: DESEMPATE.map((d) => ({ q: d.q, respuesta: d.respuesta, unidad: d.unidad })),
      desAdmin: s.des ? { ...s.des, respuestas: desResp } : null,
      excluirPreguntas: s.sorteo.excluirPreguntas, excluirPrecio: s.sorteo.excluirPrecio,
      sorteoSacados: s.sorteo.sacados,
    });
  }
  return v;
}

// ---------- Respuestas de los capitanes ----------
export async function responder(mesa, op) {
  const [est] = await redis([["GET", K("estado")]]);
  const s = est ? JSON.parse(est) : estadoInicial();
  if (!LETRAS.includes(op)) return { error: "Respuesta no válida", status: 400 };
  if (mesa < 1 || mesa > s.mesas) return { error: "Esta mesa no está en la partida", status: 400 };
  if (s.fase !== "pregunta" || ahora() > s.hasta + GRACIA) return { error: "¡Tiempo! La pregunta ya está cerrada.", status: 409 };
  const [nuevo] = await redis([["HSETNX", K("resp:" + s.qn), mesa, `${op}|${ahora() - s.abierta}`]]);
  if (nuevo) await redis([["INCR", K("ver")]]);
  return { ok: true, op };
}

export async function responderNumero(tipo, mesa, valor) {
  const [est] = await redis([["GET", K("estado")]]);
  const s = est ? JSON.parse(est) : estadoInicial();
  valor = Number(valor);
  if (!Number.isFinite(valor)) return { error: "Cifra no válida", status: 400 };
  if (tipo === "precio") {
    const pj = s.pj || pjInicial(), prod = pj.productos[pj.i];
    if (pj.fase !== "abierta" || ahora() > pj.hasta + GRACIA) return { error: "¡Tiempo! Ya no se aceptan precios.", status: 409 };
    if (!prod || valor < prod.min || valor > prod.max) return { error: "Precio fuera de la barra", status: 400 };
    const [nuevo] = await redis([["HSETNX", K("pj:" + pj.i), mesa, `${valor}|${ahora() - pj.abierta}`]]);
    if (nuevo) await redis([["INCR", K("ver")]]);
    return { ok: true, valor };
  }
  const d = s.des;
  if (!d || d.fase !== "abierta" || ahora() > d.hasta + GRACIA) return { error: "El desempate no está abierto", status: 409 };
  if (!d.mesas.includes(mesa)) return { error: "Tu mesa no está en este desempate", status: 403 };
  const [nuevo] = await redis([["HSETNX", K("des"), mesa, `${valor}|${ahora() - d.abierta}`]]);
  if (nuevo) await redis([["INCR", K("ver")]]);
  return { ok: true, valor };
}

export async function marcarVisto(mesa) {
  await redis([["HSET", K("vistos"), mesa, ahora()]]);
}

// ---------- Ruleta de bienvenida ----------
export async function listaRecepcion() {
  const ctx = await cargar();
  return {
    personas: ctx.personas.map((p) => ({ id: p.id, nombre: p.nombre, llegado: !!ctx.llegadas[p.id] })),
    mesasInfo: ctx.s.mesasInfo.slice(0, ctx.s.mesas).map((m) => ({ nombre: m.nombre, icono: m.icono })),
  };
}
export async function girar(id) {
  const [est, per] = await redis([["GET", K("estado")], ["GET", K("personas")]]);
  const s = est ? JSON.parse(est) : estadoInicial();
  ajustarMesas(s);
  const p = (per ? JSON.parse(per) : []).find((x) => x.id === +id);
  if (!p) return { error: "No encuentro a esa persona en el listado", status: 404 };
  const [nuevo] = await redis([["HSETNX", K("llegadas"), p.id, ahora()]]);
  if (nuevo) await redis([["INCR", K("ver")]]);
  const m = s.mesasInfo[p.mesa - 1] || mesaDefecto(p.mesa - 1);
  return { ok: true, repetida: !nuevo, nombre: p.nombre, mesa: p.mesa, info: { nombre: m.nombre, icono: m.icono, capitan: m.capitan, padrino: m.padrino } };
}

// Convierte lo pegado desde Excel (Nombre <tab> Mesa [<tab> capitán/padrino]) en la lista de personas
function leerListado(texto, mesasInfo) {
  const personas = [], errores = [], roles = [];
  const lineas = String(texto || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  lineas.forEach((l, i) => {
    const sep = l.includes("\t") ? "\t" : l.includes(";") ? ";" : ",";
    const [nombre = "", mesaTxt = "", rol = ""] = l.split(sep).map((c) => c.trim());
    const m0 = sinAcentos(mesaTxt).replace(/^mesa\s*/, "");
    if (i === 0 && (sinAcentos(mesaTxt) === "mesa" || sinAcentos(nombre) === "nombre")) return;
    if (!nombre || !m0) { errores.push(`Línea ${i + 1}: falta el nombre o la mesa`); return; }
    const m = /^\d+$/.test(m0) ? +m0 : mesasInfo.findIndex((x) => sinAcentos(x.nombre) === m0) + 1;
    if (!(m >= 1 && m <= mesasInfo.length)) { errores.push(`Línea ${i + 1}: no encuentro la mesa «${mesaTxt}»`); return; }
    personas.push({ id: personas.length + 1, nombre: nombre.slice(0, 80), mesa: m });
    if (/capit/i.test(rol)) roles.push([m, "capitan", nombre]);
    if (/padrin|madrin/i.test(rol)) roles.push([m, "padrino", nombre]);
  });
  personas.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  return { personas, errores, roles };
}
function listadoEjemplo(nMesas) {
  const nombres = ["Ana", "Luis", "Carmen", "José", "Lucía", "Antonio", "María", "Javier", "Elena", "Manuel", "Rocío", "Pablo", "Inés", "Francisco", "Marta", "David", "Pilar", "Sergio", "Laura", "Rafael", "Cristina", "Juan", "Isabel", "Miguel", "Teresa", "Alberto", "Nuria", "Fernando", "Sara", "Andrés"];
  const apellidos = ["García", "Martínez", "López", "Sánchez", "Moreno", "Jiménez", "Ruiz", "Navarro", "Romero", "Torres", "Molina", "Ortega", "Delgado", "Castro", "Ortiz", "Rubio", "Marín", "Serrano", "Blanco", "Medina"];
  const lineas = ["Nombre\tMesa\tRol"];
  for (let i = 0; i < nMesas * 8; i++) {
    const m = (i % nMesas) + 1;
    const rol = i < nMesas ? "capitán" : i < nMesas * 2 ? "padrino" : "";
    const a1 = (i + Math.floor(i / 30) * 3) % 20; let a2 = (i * 7 + 5) % 20; if (a2 === a1) a2 = (a2 + 1) % 20;
    lineas.push(`${nombres[i % 30]} ${apellidos[a1]} ${apellidos[a2]}\t${m}\t${rol}`);
  }
  return lineas.join("\n");
}

// ---------- Acciones del panel ----------
export async function accion(a) {
  const ctx = await cargar();
  const s = ctx.s;
  const ronda = deRonda(s.ronda);
  const cmds = []; // comandos extra de Redis
  let datos = {};
  const t = ahora();
  switch (a.tipo) {
    // ---- Pantalla del proyector ----
    case "pantalla":
      if (!["bienvenida", "pausa", "precio", "preguntas", "sorteo"].includes(a.pantalla)) return { error: "Pantalla no válida" };
      s.pantalla = a.pantalla;
      break;

    // ---- 5 preguntas ----
    case "abrir": {
      const p = ronda[s.pos];
      if (!p) return { error: "No hay pregunta seleccionada" };
      s.qn = p.n; s.reveladas = s.reveladas.filter((n) => n !== p.n);
      s.abierta = t; s.hasta = t + s.segundos * 1000; s.fase = "pregunta";
      cmds.push(["DEL", K("resp:" + p.n)]);
      break;
    }
    case "masTiempo":
      if (!["pregunta", "cerrada"].includes(faseViva(s.fase, "pregunta", s.hasta))) return { error: "No hay pregunta abierta" };
      s.hasta = Math.max(s.hasta, t) + 10000; s.fase = "pregunta";
      break;
    case "cerrar":
      if (s.fase === "pregunta") s.hasta = Math.min(s.hasta, t);
      break;
    case "revelar":
      if (!s.qn) return { error: "No hay pregunta en juego" };
      s.hasta = Math.min(s.hasta, t); s.fase = "revelada";
      if (!s.reveladas.includes(s.qn)) s.reveladas.push(s.qn);
      break;
    case "siguiente":
      if (s.pos < ronda.length - 1) { s.pos++; s.fase = "espera"; } else s.fase = "ranking";
      break;
    case "elegir":
      if (!(a.pos >= 0 && a.pos < ronda.length)) return { error: "Pregunta no válida" };
      s.pos = a.pos; s.fase = "espera";
      break;
    case "ronda":
      if (!deRonda(+a.ronda).length) return { error: "Ronda no válida" };
      s.ronda = +a.ronda; s.pos = 0; s.fase = "espera"; s.qn = null;
      break;
    case "ranking": s.fase = "ranking"; break;
    case "portada": s.fase = "espera"; break;
    case "puntos": {
      const m = +a.mesa;
      if (!(m >= 1 && m <= s.mesas)) return { error: "Mesa no válida" };
      s.extra[m] = (s.extra[m] || 0) + (+a.delta || 0);
      break;
    }
    case "manual": {
      const m = +a.mesa;
      if (!s.qn) return { error: "No hay pregunta en juego" };
      if (!(m >= 1 && m <= s.mesas)) return { error: "Mesa no válida" };
      if (a.op === null) cmds.push(["HDEL", K("resp:" + s.qn), m]);
      else if (LETRAS.includes(a.op)) cmds.push(["HSET", K("resp:" + s.qn), m, `${a.op}|${s.segundos * 1000}`]);
      else return { error: "Letra no válida" };
      break;
    }
    case "config": {
      const mesas = Math.round(+a.mesas), seg = Math.round(+a.segundos);
      if (mesas >= 1 && mesas <= 30) s.mesas = mesas;
      if (seg >= 5 && seg <= 120) s.segundos = seg;
      ajustarMesas(s);
      break;
    }
    case "reiniciar": {
      const nuevo = estadoInicial(s);
      Object.assign(nuevo, { pj: s.pj, sorteo: s.sorteo });
      cmds.push(["DEL", ...PREGUNTAS.map((q) => K("resp:" + q.n)), K("des")]);
      Object.keys(s).forEach((k) => delete s[k]); Object.assign(s, nuevo);
      break;
    }

    // ---- Desempate ----
    case "desAbrir": {
      const rk = ranking(ctx), l = lideres(rk);
      const mesas = Array.isArray(a.mesas) && a.mesas.length >= 2 ? a.mesas.map(Number) : l;
      if (mesas.length < 2) return { error: "No hay empate en cabeza" };
      const idx = +a.idx || 0;
      if (!DESEMPATE[idx]) return { error: "Pregunta de desempate no válida" };
      s.des = { fase: "abierta", mesas, idx, abierta: t, hasta: t + 30000, segundos: 30, ganadora: null };
      s.fase = "ranking";
      cmds.push(["DEL", K("des")]);
      break;
    }
    case "desCerrar":
      if (s.des?.fase === "abierta") s.des.hasta = Math.min(s.des.hasta, t);
      break;
    case "desRevelar": {
      if (!s.des) return { error: "No hay desempate" };
      s.des.hasta = Math.min(s.des.hasta, t); s.des.fase = "revelada";
      s.des.ganadora = masCercana(ctx.desResp, DESEMPATE[s.des.idx].respuesta, false).ganadora;
      break;
    }
    case "desManual": {
      if (!s.des) return { error: "No hay desempate" };
      if (!s.des.mesas.includes(+a.mesa) || !Number.isFinite(+a.valor)) return { error: "Mesa o cifra no válida" };
      cmds.push(["HSET", K("des"), +a.mesa, `${+a.valor}|${s.des.segundos * 1000}`]);
      break;
    }
    case "desCancelar":
      s.des = null; cmds.push(["DEL", K("des")]);
      break;

    // ---- Precio Justo ----
    case "pjElegir":
      if (!(a.i >= 0 && a.i < s.pj.productos.length)) return { error: "Producto no válido" };
      s.pj.i = +a.i; s.pj.fase = "espera";
      break;
    case "pjAbrir":
      s.pj.fase = "abierta"; s.pj.abierta = t; s.pj.hasta = t + s.pj.segundos * 1000;
      delete s.pj.ganadores[s.pj.i];
      cmds.push(["DEL", K("pj:" + s.pj.i)]);
      break;
    case "pjMasTiempo":
      s.pj.hasta = Math.max(s.pj.hasta, t) + 10000; s.pj.fase = "abierta";
      break;
    case "pjCerrar":
      if (s.pj.fase === "abierta") s.pj.hasta = Math.min(s.pj.hasta, t);
      break;
    case "pjRevelar": {
      const prod = s.pj.productos[s.pj.i];
      s.pj.hasta = Math.min(s.pj.hasta, t); s.pj.fase = "revelada";
      const c = masCercana(ctx.pjResp, prod.precio, s.pj.regla === "sinPasarse");
      if (c.ganadora) s.pj.ganadores[s.pj.i] = c.ganadora;
      break;
    }
    case "pjSiguiente":
      if (s.pj.i < s.pj.productos.length - 1) { s.pj.i++; s.pj.fase = "espera"; } else s.pj.fase = "resumen";
      break;
    case "pjResumen": s.pj.fase = "resumen"; break;
    case "pjPortada": s.pj.fase = "espera"; break;
    case "pjManual": {
      const m = +a.mesa, prod = s.pj.productos[s.pj.i];
      if (!(m >= 1 && m <= s.mesas)) return { error: "Mesa no válida" };
      if (a.valor === null) cmds.push(["HDEL", K("pj:" + s.pj.i), m]);
      else if (Number.isFinite(+a.valor) && +a.valor >= prod.min && +a.valor <= prod.max) cmds.push(["HSET", K("pj:" + s.pj.i), m, `${+a.valor}|${s.pj.segundos * 1000}`]);
      else return { error: "Precio fuera de la barra" };
      break;
    }
    case "pjConfig":
      if (["cercano", "sinPasarse"].includes(a.regla)) s.pj.regla = a.regla;
      if (+a.segundos >= 10 && +a.segundos <= 120) s.pj.segundos = Math.round(+a.segundos);
      break;
    case "pjProducto": {
      const x = s.pj.productos[+a.i];
      if (!x) return { error: "Producto no válido" };
      for (const k of ["nombre", "desc", "imagen", "modelo", "enlace", "nota"]) if (typeof a[k] === "string") x[k] = a[k].trim().slice(0, 300);
      for (const k of ["precio", "min", "max", "paso"]) if (a[k] !== undefined && Number.isFinite(+a[k])) x[k] = +a[k];
      if (x.min >= x.max) x.max = x.min + 1;
      break;
    }
    case "pjReiniciar":
      cmds.push(["DEL", ...s.pj.productos.map((_, i) => K("pj:" + i))]);
      s.pj = { ...pjInicial(), productos: s.pj.productos, regla: s.pj.regla, segundos: s.pj.segundos };
      break;

    // ---- Sorteo ----
    case "sortConfig":
      if (typeof a.excluirPreguntas === "boolean") s.sorteo.excluirPreguntas = a.excluirPreguntas;
      if (typeof a.excluirPrecio === "boolean") s.sorteo.excluirPrecio = a.excluirPrecio;
      if (+a.premios >= 1 && +a.premios <= 50) s.sorteo.premios = Math.round(+a.premios);
      break;
    case "sortSacar": {
      if (s.sorteo.sacados.length >= s.sorteo.premios) return { error: "Ya se han sorteado todos los premios" };
      const { bolsa } = bolsaSorteo(ctx, ranking(ctx));
      if (!bolsa.length) return { error: "No queda nadie en la bolsa del sorteo" };
      const p = bolsa[azar(bolsa.length)];
      s.sorteo.sacados.push({ id: p.id, nombre: p.nombre, mesa: p.mesa, ts: t });
      s.sorteo.giro = t;
      datos = { nombre: p.nombre };
      break;
    }
    case "sortDeshacer": s.sorteo.sacados.pop(); s.sorteo.giro = 0; break;
    case "sortReiniciar": s.sorteo.sacados = []; s.sorteo.giro = 0; break;

    // ---- Bienvenida / sitting ----
    case "mesaInfo": {
      const i = +a.mesa - 1, m = s.mesasInfo[i];
      if (!m || i >= s.mesas) return { error: "Mesa no válida" };
      if (typeof a.nombre === "string" && a.nombre.trim()) m.nombre = a.nombre.trim().slice(0, 30);
      if (+a.icono >= 1 && +a.icono <= 30) m.icono = +a.icono;
      if (typeof a.capitan === "string") m.capitan = a.capitan.trim().slice(0, 60);
      if (typeof a.padrino === "string") m.padrino = a.padrino.trim().slice(0, 60);
      break;
    }
    case "importar":
    case "ejemplo": {
      const texto = a.tipo === "ejemplo" ? listadoEjemplo(s.mesas) : a.texto;
      const r = leerListado(texto, s.mesasInfo.slice(0, s.mesas));
      if (!r.personas.length) return { error: r.errores[0] || "No he encontrado ninguna persona en lo pegado" };
      for (const [m, campo, nombre] of r.roles) s.mesasInfo[m - 1][campo] = nombre;
      cmds.push(["SET", K("personas"), JSON.stringify(r.personas)], ["DEL", K("llegadas")]);
      s.sorteo.sacados = [];
      datos = { importadas: r.personas.length, errores: r.errores };
      break;
    }
    case "llegada": {
      if (!ctx.personas.some((x) => x.id === +a.id)) return { error: "Persona no encontrada" };
      cmds.push(a.valor ? ["HSET", K("llegadas"), +a.id, t] : ["HDEL", K("llegadas"), +a.id]);
      break;
    }
    case "moverPersona": {
      const p = ctx.personas.find((x) => x.id === +a.id);
      if (!p || !(+a.mesa >= 1 && +a.mesa <= s.mesas)) return { error: "Persona o mesa no válida" };
      p.mesa = +a.mesa;
      cmds.push(["SET", K("personas"), JSON.stringify(ctx.personas)]);
      break;
    }
    case "reiniciarLlegadas":
      cmds.push(["DEL", K("llegadas")]);
      break;
    case "reiniciarTodo":
      cmds.push(["DEL", K("llegadas"), K("vistos"), K("des"), ...PREGUNTAS.map((q) => K("resp:" + q.n)), ...s.pj.productos.map((_, i) => K("pj:" + i))]);
      { const nuevo = estadoInicial({ mesas: s.mesas, mesasInfo: s.mesasInfo, segundos: s.segundos }); nuevo.pj.productos = s.pj.productos; Object.keys(s).forEach((k) => delete s[k]); Object.assign(s, nuevo); }
      break;
    default:
      return { error: "Acción desconocida" };
  }
  await redis(guardar(s, cmds));
  return { ok: true, ...datos };
}
