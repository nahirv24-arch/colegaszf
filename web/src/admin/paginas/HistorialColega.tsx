/**
 * Detalle de lo que hizo un colega (Métricas de colegas → Uso de la página), 02/12/2026.
 * Ordenado para leerlo rápido:
 *   - separado por día y por visita (una visita termina cuando pasan 30 min sin actividad);
 *   - arriba de cada visita, un resumen con los desarrollos / propiedades que miró;
 *   - cada movimiento con color e ícono según el tipo (entrar, abrir, precio, descarga, terceros);
 *   - lo repetido se junta en una línea (volver a abrir lo mismo = «×2»; varios precios seguidos del mismo desarrollo);
 *   - filtros arriba (Todo · Precios · Descargas · Fichas · Terceros / locales).
 * También calcula la «señal de interés» que se muestra al lado del nombre en la tabla.
 */
import { useMemo, useState } from "react";
import { describirEvento, type EventoActividad } from "../servicioColegas";

type Clase = "entrada" | "ficha" | "precio" | "descarga" | "terceros";

const CLASE: Readonly<Record<EventoActividad["tipo"], Clase>> = {
  ingreso: "entrada", ver_categoria: "entrada", ver_ficha: "ficha", ver_precio: "precio",
  descarga: "descarga", descarga_fotos: "descarga", ver_propiedad: "terceros", ver_fotos: "terceros",
};
const ICONO: Readonly<Record<Clase, string>> = { entrada: "→", ficha: "▤", precio: "$", descarga: "↓", terceros: "⌂" };
const ETIQUETA: Readonly<Record<Clase, string>> = {
  entrada: "Entrada", ficha: "Abrió un desarrollo", precio: "Vio un precio", descarga: "Descarga", terceros: "Terceros / locales",
};

const FILTROS = [
  ["todo", "Todo"], ["precio", "Precios"], ["descarga", "Descargas"], ["ficha", "Desarrollos abiertos"], ["terceros", "Terceros / locales"],
] as const;
type Filtro = (typeof FILTROS)[number][0];

const pasaFiltro = (f: Filtro, a: EventoActividad) =>
  f === "todo" ? true
    : f === "terceros" ? a.propiedad_id !== null || a.tipo === "ver_categoria"
      : CLASE[a.tipo] === f;

/** Una visita termina cuando pasan más de 30 minutos sin actividad. */
const CORTE_VISITA = 30 * 60_000;

const nombreDe = (a: EventoActividad) => a.detalle?.nombre || a.desarrollo_id || a.propiedad_id || "";
const hora = (iso: string) => new Date(iso).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const claveDia = (iso: string) => new Date(iso).toLocaleDateString("sv-SE"); // AAAA-MM-DD en hora local

function tituloDia(iso: string): string {
  const d = new Date(iso);
  const hoy = new Date();
  const ayer = new Date(Date.now() - 86_400_000);
  const largo = d.toLocaleDateString("es-AR", {
    weekday: "long", day: "numeric", month: "long", ...(d.getFullYear() !== hoy.getFullYear() ? { year: "numeric" } : {}),
  });
  if (claveDia(iso) === claveDia(hoy.toISOString())) return `Hoy · ${largo}`;
  if (claveDia(iso) === claveDia(ayer.toISOString())) return `Ayer · ${largo}`;
  return largo.charAt(0).toUpperCase() + largo.slice(1);
}

interface Linea { clase: Clase; cuando: string; texto: string; veces: number; clave: string }

/** Junta lo repetido seguido: el mismo movimiento varias veces, o varios precios del mismo desarrollo. */
function lineasDe(eventos: readonly EventoActividad[]): Linea[] {
  const out: (Linea & { tipo: string; objetivo: string; unidades: string[] })[] = [];
  for (const a of eventos) {
    const objetivo = a.desarrollo_id ?? a.propiedad_id ?? a.detalle?.categoria ?? "";
    // Volver a abrir algo que ya abrió en la misma visita no suma una línea: se cuenta en la primera (×2).
    if (a.tipo === "ver_ficha" || a.tipo === "ver_propiedad" || a.tipo === "ver_categoria" || a.tipo === "ingreso") {
      const antes = out.find((l) => l.tipo === a.tipo && l.objetivo === objetivo);
      if (antes) { antes.veces++; continue; }
    }
    const ult = out[out.length - 1];
    if (ult && ult.tipo === a.tipo && ult.objetivo === objetivo) {
      if (a.tipo === "ver_precio") {
        const u = a.detalle?.unidad || "?";
        if (!ult.unidades.includes(u)) ult.unidades.push(u);
        const k = ult.unidades.length;
        ult.texto = k === 1 ? describirEvento(a) : `Vio ${k} precios de ${nombreDe(a)}: ${ult.unidades.join(" / ")}`;
        ult.veces = 1;
        continue;
      }
      if (a.tipo !== "descarga" || ult.texto === describirEvento(a)) { ult.veces++; continue; }
    }
    out.push({ clase: CLASE[a.tipo], cuando: a.creado_en, texto: describirEvento(a), veces: 1, clave: String(a.id),
      tipo: a.tipo, objetivo, unidades: a.tipo === "ver_precio" ? [a.detalle?.unidad || "?"] : [] });
  }
  return out;
}

/** Resumen de una visita: qué miró, con cuántos precios / descargas / fotos. */
function resumenDe(eventos: readonly EventoActividad[]): { nombre: string; clase: Clase; texto: string }[] {
  const m = new Map<string, { nombre: string; precios: number; descargas: number; fotos: number; abrio: boolean; terceros: boolean; orden: number }>();
  for (const [i, a] of eventos.entries()) {
    if (!a.desarrollo_id && !a.propiedad_id) continue;
    const k = a.desarrollo_id ?? `p:${a.propiedad_id}`;
    let r = m.get(k);
    if (!r) { r = { nombre: nombreDe(a), precios: 0, descargas: 0, fotos: 0, abrio: false, terceros: !!a.propiedad_id, orden: i }; m.set(k, r); }
    if (a.tipo === "ver_precio") r.precios++;
    else if (a.tipo === "descarga" || a.tipo === "descarga_fotos") r.descargas++;
    else if (a.tipo === "ver_fotos") r.fotos++;
    else r.abrio = true;
  }
  return [...m.values()]
    .sort((a, b) => (b.precios + 2 * b.descargas) - (a.precios + 2 * a.descargas) || a.orden - b.orden)
    .map((r) => {
      const partes = [
        r.precios ? `${r.precios} ${r.precios === 1 ? "precio" : "precios"}` : "",
        r.descargas ? `${r.descargas} ${r.descargas === 1 ? "descarga" : "descargas"}` : "",
        r.fotos ? "fotos" : "",
      ].filter(Boolean);
      const clase: Clase = r.descargas ? "descarga" : r.precios ? "precio" : r.terceros ? "terceros" : "ficha";
      return { nombre: r.nombre, clase, texto: partes.length ? `${r.nombre} (${partes.join(", ")})` : r.nombre };
    });
}

interface Visita { desde: string; hasta: string; eventos: EventoActividad[] }

function visitasDe(eventos: readonly EventoActividad[]): Visita[] {
  const asc = [...eventos].sort((a, b) => a.creado_en.localeCompare(b.creado_en) || a.id - b.id);
  const vis: Visita[] = [];
  for (const a of asc) {
    const v = vis[vis.length - 1];
    if (v && Date.parse(a.creado_en) - Date.parse(v.hasta) <= CORTE_VISITA && claveDia(a.creado_en) === claveDia(v.desde)) {
      v.eventos.push(a); v.hasta = a.creado_en;
    } else vis.push({ desde: a.creado_en, hasta: a.creado_en, eventos: [a] });
  }
  return vis.reverse(); // la más nueva primero
}

// ---------------------------------------------------------------- señal de interés

/** Días que mira la señal de interés. */
export const DIAS_INTERES = 7;

export interface SenalInteres { nombre: string; precios: number; descargas: number; texto: string }

/**
 * «Señal de interés»: el desarrollo en el que más se metió el colega en los últimos 7 días, si vio al menos
 * 3 precios de ese desarrollo, o descargó material y vio algún precio. Sirve para saber a quién escribirle.
 */
export function senalInteres(eventos: readonly EventoActividad[]): SenalInteres | null {
  const desde = Date.now() - DIAS_INTERES * 86_400_000;
  const m = new Map<string, { nombre: string; precios: number; descargas: number; unidades: Set<string> }>();
  for (const a of eventos) {
    if (!a.desarrollo_id || Date.parse(a.creado_en) < desde) continue;
    let r = m.get(a.desarrollo_id);
    if (!r) { r = { nombre: nombreDe(a), precios: 0, descargas: 0, unidades: new Set() }; m.set(a.desarrollo_id, r); }
    if (a.tipo === "ver_precio") { r.precios++; r.unidades.add(a.detalle?.unidad || "?"); }
    if (a.tipo === "descarga") r.descargas++;
  }
  let mejor: SenalInteres | null = null;
  let puntaje = 0;
  for (const r of m.values()) {
    const p = r.unidades.size + 2 * r.descargas;
    if (r.unidades.size >= 3 || (r.descargas > 0 && r.unidades.size > 0)) {
      if (p > puntaje) {
        puntaje = p;
        const partes = [`${r.unidades.size} ${r.unidades.size === 1 ? "precio" : "precios"}`,
          r.descargas ? `${r.descargas} ${r.descargas === 1 ? "descarga" : "descargas"}` : ""].filter(Boolean);
        mejor = { nombre: r.nombre, precios: r.unidades.size, descargas: r.descargas, texto: `${r.nombre}: ${partes.join(" y ")}` };
      }
    }
  }
  return mejor;
}

// ---------------------------------------------------------------- componente

const MAX_VISITAS = 25;

export function HistorialColega({ eventos }: { readonly eventos: readonly EventoActividad[] }) {
  const [filtro, setFiltro] = useState<Filtro>("todo");
  const [todas, setTodas] = useState(false);
  const visitas = useMemo(() => visitasDe(eventos), [eventos]);
  const cuenta = useMemo(() => Object.fromEntries(FILTROS.map(([f]) => [f, eventos.filter((a) => pasaFiltro(f, a)).length])), [eventos]);
  const senal = useMemo(() => senalInteres(eventos), [eventos]);

  const filtradas = visitas
    .map((v) => ({ ...v, visibles: v.eventos.filter((a) => pasaFiltro(filtro, a)) }))
    .filter((v) => v.visibles.length);
  const mostradas = todas ? filtradas : filtradas.slice(0, MAX_VISITAS);

  let diaAnterior = "";
  return (
    <div className="adm-hc">
      {senal ? (
        <p className="adm-hc-senal"><span aria-hidden="true">🔥</span> <b>Interés alto</b> en los últimos {DIAS_INTERES} días · {senal.texto}</p>
      ) : null}
      <div className="adm-hc-filtros" role="group" aria-label="Qué movimientos ver">
        {FILTROS.map(([f, t]) => (
          <button key={f} type="button" className={filtro === f ? "activo" : undefined} aria-pressed={filtro === f}
                  disabled={f !== "todo" && !cuenta[f]} onClick={() => setFiltro(f)}>
            {f !== "todo" ? <i className={`adm-hc-ico ${f}`} aria-hidden="true">{ICONO[f]}</i> : null}{t} <small>{cuenta[f]}</small>
          </button>
        ))}
      </div>

      {mostradas.map((v, i) => {
        const dia = claveDia(v.desde);
        const nuevoDia = dia !== diaAnterior;
        diaAnterior = dia;
        const resumen = resumenDe(v.eventos);
        const lineas = lineasDe(v.visibles);
        const rango = hora(v.desde) === hora(v.hasta) ? hora(v.desde) : `de ${hora(v.desde)} a ${hora(v.hasta)}`;
        return (
          <div key={v.desde}>
            {nuevoDia ? <h4 className="adm-hc-dia">{tituloDia(v.desde)}</h4> : null}
            <details className="adm-hc-visita" open={i === 0}>
              <summary>
                <span className="adm-hc-rango">Visita {rango}</span>
                <span className="adm-hc-cant">{v.eventos.length} {v.eventos.length === 1 ? "movimiento" : "movimientos"}</span>
                {resumen.length ? (
                  <span className="adm-hc-resumen">
                    {resumen.map((r) => <span key={r.nombre} className={`adm-hc-chip ${r.clase}`}>{r.texto}</span>)}
                  </span>
                ) : <span className="adm-hc-resumen adm-hc-solo">Solo entró a la página</span>}
              </summary>
              <ol>
                {lineas.map((l) => (
                  <li key={l.clave} className={l.clase}>
                    <span className="cuando">{hora(l.cuando)}</span>
                    <i className={`adm-hc-ico ${l.clase}`} title={ETIQUETA[l.clase]} aria-hidden="true">{ICONO[l.clase]}</i>
                    <span className="que">{l.texto}{l.veces > 1 ? <small> ×{l.veces}</small> : null}</span>
                  </li>
                ))}
              </ol>
            </details>
          </div>
        );
      })}
      {!filtradas.length ? <p className="adm-ayuda">No hay movimientos de este tipo en el período.</p> : null}
      {filtradas.length > MAX_VISITAS && !todas ? (
        <button type="button" className="adm-btn adm-hc-mas" onClick={() => setTodas(true)}>
          Ver las {filtradas.length - MAX_VISITAS} visitas anteriores
        </button>
      ) : null}
    </div>
  );
}
