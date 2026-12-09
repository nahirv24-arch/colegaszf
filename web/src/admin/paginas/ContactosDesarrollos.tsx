/**
 * Panel → Desarrollos → «Contactos» (02/12/2026): una fila por desarrollo con quiénes del equipo de ZF tienen
 * contacto allá (en orden: a quién pedirle primero) y, si lo hay, el link de la lista de precios actualizada.
 * Tocar a una persona abre WhatsApp para pedirle la lista. Privado: solo la administración.
 * 03/12/2026: casilla «Ya actualicé» por desarrollo (con la fecha) y «Desmarcar todos» para empezar otra ronda.
 * «Última vez» = lo más reciente entre la marca, rondas anteriores y los pedidos por WhatsApp / «Abrir lista».
 * El nombre lleva a las unidades del desarrollo, y «Pendiente de actualización» se prende acá (antes en Resumen general).
 */
import { useEffect, useMemo, useRef, useState, type PointerEvent as EventoPuntero } from "react";
import { Link, useSearchParams } from "react-router";
import { cambiarDesactualizado, cambiarDesactualizadoVarios, leerPendientesActualizacion, listarDesarrollos, mensajeError } from "../servicio";
import {
  desmarcarActualizados, guardarContactosDesarrollo, guardarOrdenContactos, leerActualizados, leerOrdenContactos, leerUltimas,
  linkWhatsapp, listarColegas, listarContactos,
  marcarActualizado, marcarPedido, type Actualizados, type ClaveContactos, type Colega, type ContactoDesarrollo,
} from "../servicioColegas";
import { hoyISO } from "../servicioSeguimiento";
import { Cargando, ErrorCaja, Modal, useAvisos, useCarga, useConfirmar } from "../ui";
import { PestanasDesarrollos } from "./ListaDesarrollos";

const sinAcentos = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
/** «28/11/26». */
const fechaDia = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "2-digit" });
/** «drive.google.com» de un link (para mostrarlo corto). */
const sitioDe = (link: string) => { try { return new URL(link).hostname.replace(/^www\./, ""); } catch { return link; } };

interface Fila {
  clave: string; nombre: string; nuestro: boolean; id: ClaveContactos;
  filas: ContactoDesarrollo[]; personas: ContactoDesarrollo[]; link: ContactoDesarrollo | null; ultima: string | null;
}

const MOSTRAR = [["todos", "Todos"], ["falta", "Falta actualizar"], ["pendiente", "Pendientes de actualización"]] as const;
type Mostrar = (typeof MOSTRAR)[number][0];

/**
 * Arrastre con mouse o dedo (09/12/2026): mientras se arrastra, escucha en toda la ventana. Así no se pierde al
 * soltar aunque la fila cambie de lugar en la pantalla (si no, el navegador a veces «suelta» la fila y queda trabada).
 */
interface Arrastre { mover: (y: number) => void; soltar: () => void }
function useArrastre(activo: boolean, manejo: { readonly current: Arrastre }) {
  useEffect(() => {
    if (!activo) return;
    const mv = (e: PointerEvent) => manejo.current.mover(e.clientY);
    const up = () => manejo.current.soltar();
    window.addEventListener("pointermove", mv);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      window.removeEventListener("pointermove", mv);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, [activo, manejo]);
}

export function ContactosDesarrollos() {
  const carga = useCarga(async () => {
    const [contactos, colegas, desarrollos, actualizados, ultimas, pendientes, orden] = await Promise.all([
      listarContactos(), listarColegas(), listarDesarrollos(), leerActualizados(), leerUltimas(), leerPendientesActualizacion(),
      leerOrdenContactos()]);
    return { contactos, colegas, desarrollos: desarrollos.filter((d) => !d.eliminado_en), actualizados, ultimas, pendientes, orden };
  }, []);
  // 09/12/2026: el orden de las filas se cambia agarrando el ⠿ y deslizando; se guarda al soltar.
  const [ordenVivo, setOrdenVivo] = useState<string[] | null>(null);
  const [moviendo, setMoviendo] = useState<string | null>(null);
  const cuerpo = useRef<HTMLTableSectionElement>(null);
  const ordenAlEmpezar = useRef<string[]>([]);
  const manejoFilas = useRef<Arrastre>({ mover: () => {}, soltar: () => {} });
  useArrastre(!!moviendo, manejoFilas);
  const avisar = useAvisos();
  const confirmar = useConfirmar();
  // Lo marcado se muestra al instante; si falla al guardar, vuelve atrás.
  const [act, setAct] = useState<Actualizados | null>(null);
  const [ult, setUlt] = useState<Actualizados | null>(null);
  const [pend, setPend] = useState<ReadonlySet<string> | null>(null);
  const [cambiando, setCambiando] = useState<string | null>(null);
  const [params, setParams] = useSearchParams();
  const soloColega = params.get("colega") ?? "";
  const [buscar, setBuscar] = useState("");
  const [mostrar, setMostrar] = useState<Mostrar>("todos");
  const [editando, setEditando] = useState<Fila | null>(null);

  const datos = carga.datos;
  const actualizados = act ?? datos?.actualizados ?? {};
  const ultimas = ult ?? datos?.ultimas ?? {};
  const pendientes = pend ?? datos?.pendientes ?? new Set<string>();
  /** Lo más reciente: la marca de esta ronda, rondas anteriores o un pedido por WhatsApp / «Abrir lista». */
  const ultimaVez = (f: Fila) => [actualizados[f.clave], ultimas[f.clave], f.ultima].filter((x): x is string => !!x).sort().at(-1) ?? null;
  const colegas = useMemo(() => new Map((datos?.colegas ?? []).map((c) => [c.id, c])), [datos]);
  const equipo = useMemo(() => (datos?.colegas ?? []).filter((c) => c.de_zf), [datos]);

  /** Todas las filas: nuestros desarrollos (en el orden de la página) y después los «otros». */
  const todas = useMemo<Fila[]>(() => {
    if (!datos) return [];
    const nuestros = new Set(datos.desarrollos.map((d) => d.id));
    const porClave = new Map<string, ContactoDesarrollo[]>();
    const nombresOtros = new Map<string, string>();
    for (const c of datos.contactos) {
      const nuestro = !!c.desarrollo_id && nuestros.has(c.desarrollo_id);
      const clave = nuestro ? `d:${c.desarrollo_id}` : `o:${sinAcentos(c.otro || "Desarrollo quitado")}`;
      if (!nuestro) nombresOtros.set(clave, c.otro || "Desarrollo quitado");
      porClave.set(clave, [...(porClave.get(clave) ?? []), c]);
    }
    const armar = (clave: string, nombre: string, nuestro: boolean, id: ClaveContactos): Fila => {
      const filas = porClave.get(clave) ?? [];
      const personas = filas.filter((f) => f.colega_id).sort((a, b) => a.orden - b.orden || a.creado_en.localeCompare(b.creado_en));
      const link = filas.find((f) => !f.colega_id && f.link) ?? filas.find((f) => f.link) ?? null;
      const ultima = filas.map((f) => f.ultimo_pedido).filter(Boolean).sort().at(-1) ?? null;
      return { clave, nombre, nuestro, id, filas, personas, link, ultima };
    };
    const filas = [
      ...datos.desarrollos.map((d) => armar(`d:${d.id}`, d.nombre, true, { desarrollo_id: d.id, otro: "" })),
      ...[...nombresOtros].sort((a, b) => a[1].localeCompare(b[1], "es"))
        .map(([clave, nombre]) => {
          const primera = porClave.get(clave)?.[0];
          return armar(clave, nombre, false, { desarrollo_id: primera?.desarrollo_id ?? null, otro: primera?.otro ?? nombre });
        }),
    ];
    // Orden elegido a mano; lo que no figura (por ejemplo un desarrollo nuevo) va al final, en el orden de siempre.
    const orden = ordenVivo ?? datos.orden;
    const pos = new Map(orden.map((c, i) => [c, i]));
    return filas.map((f, i) => ({ f, k: pos.get(f.clave) ?? orden.length + i })).sort((a, b) => a.k - b.k).map((x) => x.f);
  }, [datos, ordenVivo]);

  const visibles = useMemo(() => {
    const q = sinAcentos(buscar.trim());
    return todas.filter((f) => {
      if (mostrar === "falta" && actualizados[f.clave]) return false;
      if (mostrar === "pendiente" && !(f.nuestro && f.id.desarrollo_id && pendientes.has(f.id.desarrollo_id))) return false;
      if (soloColega && !f.personas.some((p) => p.colega_id === soloColega)) return false;
      if (!q) return true;
      const nombres = f.personas.map((p) => colegas.get(p.colega_id!)?.nombre_apellido ?? "").join(" ");
      return sinAcentos(`${f.nombre} ${nombres}`).includes(q);
    });
  }, [todas, buscar, mostrar, soloColega, colegas, actualizados, pendientes]);

  if (carga.cargando && !datos) return <><PestanasDesarrollos /><Cargando /></>;
  if (carga.error || !datos) return <><PestanasDesarrollos /><ErrorCaja texto={carga.error ?? "No se pudo cargar."} reintentar={carga.recargar} /></>;

  const marcar = async (fila: ContactoDesarrollo, aviso: string) => {
    try { await marcarPedido(fila.id, hoyISO()); if (aviso) avisar("ok", aviso); carga.recargar(); }
    catch (e) { avisar("error", mensajeError(e)); }
  };
  const pedir = (p: ContactoDesarrollo, col: Colega, wa: string, nombreDes: string) => {
    const nombre = col.nombre_apellido.split(/\s+/)[0] ?? "";
    const texto = `Hola${nombre ? ` ${nombre}` : ""}! ¿Me podrás conseguir la lista de precios actualizada de ${nombreDes}${p.contacto ? ` (con ${p.contacto})` : ""}? ¡Gracias!`;
    window.open(`${wa}?text=${encodeURIComponent(texto)}`, "_blank", "noopener");
    void marcar(p, "Se abrió WhatsApp con el mensaje listo. Quedó anotada la fecha de hoy.");
  };
  const abrirLista = (l: ContactoDesarrollo) => {
    window.open(l.link, "_blank", "noopener");
    void marcar(l, "");
  };

  const tildar = async (f: Fila, si: boolean) => {
    const antes = actualizados;
    const nuevo = { ...antes };
    if (si) nuevo[f.clave] = hoyISO(); else delete nuevo[f.clave];
    setAct(nuevo);
    try { setAct(await marcarActualizado(f.clave, si ? hoyISO() : null)); }
    catch (e) { setAct(antes); avisar("error", mensajeError(e)); return; }
    // Al marcarlo «Listo», deja de figurar «Pendiente de actualización» en la página.
    const id = f.id.desarrollo_id;
    if (si && f.nuestro && id && pendientes.has(id)) {
      try {
        await cambiarDesactualizado(id, false);
        setPend((p) => { const n = new Set(p ?? pendientes); n.delete(id); return n; });
        avisar("ok", `«${f.nombre}» listo: ya no figura «Pendiente de actualización» en la página.`);
      } catch (e) { avisar("error", mensajeError(e)); }
    }
  };
  const marcarTodosPendientes = async () => {
    const ids = todas.filter((f) => f.nuestro && f.id.desarrollo_id).map((f) => f.id.desarrollo_id!).filter((id) => !pendientes.has(id));
    if (!ids.length) return;
    const ok = await confirmar({ titulo: "Marcar todos pendientes", confirmar: "Marcar todos pendientes",
      mensaje: <>Los <b>{ids.length}</b> desarrollos que faltan pasan a «Pendiente de actualización» en la página de colegas <b>enseguida</b>
        (foto apenas borrosa y aviso en la ficha). No se borra nada. Cada uno se quita al marcarlo «Listo» o tocando su casilla.</> });
    if (!ok) return;
    try {
      await cambiarDesactualizadoVarios(ids, true);
      setPend(new Set([...pendientes, ...ids]));
      avisar("ok", `${ids.length} desarrollos marcados «Pendiente de actualización».`);
    } catch (e) { avisar("error", mensajeError(e)); }
  };
  const desmarcarTodos = async () => {
    const ok = await confirmar({ titulo: "Desmarcar todos", confirmar: "Desmarcar todos",
      mensaje: <>Se quitan todas las marcas de «Ya actualicé» para empezar una ronda nueva. No se borra ningún contacto ni link.</> });
    if (!ok) return;
    try { await desmarcarActualizados(); setAct({}); setUlt(await leerUltimas()); avisar("ok", "Listo: todos desmarcados. Las fechas quedan en «Última vez»."); }
    catch (e) { avisar("error", mensajeError(e)); }
  };
  const cuantosAct = todas.filter((f) => actualizados[f.clave]).length;
  const alternarPendiente = async (f: Fila) => {
    const id = f.id.desarrollo_id;
    if (!id) return;
    const nuevo = !pendientes.has(id);
    setCambiando(id);
    try {
      await cambiarDesactualizado(id, nuevo);
      const n = new Set(pendientes); if (nuevo) n.add(id); else n.delete(id);
      setPend(n);
      avisar("ok", nuevo ? `«${f.nombre}» figura «Pendiente de actualización» en la página.` : `«${f.nombre}» figura al día en la página.`);
    } catch (e) { avisar("error", mensajeError(e)); }
    finally { setCambiando(null); }
  };

  // ---- Cambiar de lugar los desarrollos: agarrar el ⠿ y deslizar (mouse o dedo); con teclado, flechas.
  const claves = () => todas.map((f) => f.clave);
  const mismoOrden = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((c, k) => c === b[k]);
  const guardarOrden = async (orden: string[]) => {
    try { await guardarOrdenContactos(orden); }
    catch (e) { avisar("error", mensajeError(e)); setOrdenVivo(null); }
  };
  const empezarMover = (e: EventoPuntero<HTMLButtonElement>, clave: string) => {
    if (e.button !== 0) return;
    e.preventDefault();
    ordenAlEmpezar.current = claves();
    setOrdenVivo(claves());
    setMoviendo(clave);
  };
  const moverFila = (y: number) => {
    const clave = moviendo;
    if (!clave || !cuerpo.current) return;
    const otros = [...cuerpo.current.querySelectorAll<HTMLTableRowElement>("tr[data-clave]")].filter((t) => t.dataset.clave !== clave);
    // La fila va justo antes de la primera fila visible cuyo medio queda por debajo del puntero.
    const sig = otros.find((t) => { const r = t.getBoundingClientRect(); return y < r.top + r.height / 2; })?.dataset.clave;
    const ultima = otros.at(-1)?.dataset.clave;
    setOrdenVivo((o) => {
      const base = (o ?? claves()).filter((c) => c !== clave);
      const i = sig ? base.indexOf(sig) : ultima ? base.indexOf(ultima) + 1 : base.length;
      const n = [...base.slice(0, i), clave, ...base.slice(i)];
      return o && mismoOrden(n, o) ? o : n;
    });
  };
  const soltarFila = () => {
    if (!moviendo) return;
    setMoviendo(null);
    if (ordenVivo && !mismoOrden(ordenVivo, ordenAlEmpezar.current)) void guardarOrden(ordenVivo);
  };
  manejoFilas.current = { mover: moverFila, soltar: soltarFila };
  const moverConTecla = (clave: string, d: -1 | 1) => {
    const i = visibles.findIndex((f) => f.clave === clave);
    const vecina = visibles[i + d]?.clave;
    if (!vecina) return;
    const base = claves().filter((c) => c !== clave);
    const j = base.indexOf(vecina) + (d === 1 ? 1 : 0);
    const n = [...base.slice(0, j), clave, ...base.slice(j)];
    setOrdenVivo(n);
    void guardarOrden(n);
  };

  const colegaFiltro = soloColega ? colegas.get(soloColega) : null;
  const conContacto = todas.filter((f) => f.personas.length || f.link).length;
  const nuevoOtro = (): Fila => ({ clave: "nuevo", nombre: "", nuestro: false, id: { desarrollo_id: null, otro: "" },
    filas: [], personas: [], link: null, ultima: null });

  return (
    <div className="adm-pagina">
      <PestanasDesarrollos />
      <p className="adm-intro">Quiénes del <b>equipo de ZF</b> tienen contacto en cada desarrollo, en orden (a quién pedirle primero).
        Tocá un nombre para pedirle la lista por WhatsApp, o «Abrir lista» si tenés el link. <b>Es privado.</b></p>

      <div className="adm-barra adm-com-barra">
        <div className="adm-com-acc">
          <label className="adm-buscar"><span className="adm-sr">Buscar</span>
            <input type="search" placeholder="Buscar desarrollo o persona…" value={buscar} onChange={(e) => setBuscar(e.target.value)} /></label>
          <div className="adm-filtros adm-ctd-filtros" role="tablist" aria-label="Mostrar">
            {MOSTRAR.map(([k, t]) => (
              <button key={k} type="button" role="tab" aria-selected={mostrar === k} className={mostrar === k ? "activo" : undefined}
                      onClick={() => setMostrar(k)}>{t}</button>
            ))}
          </div>
          {colegaFiltro ? (
            <span className="adm-chip gris adm-ct-filtro">Solo {colegaFiltro.nombre_apellido}
              <button type="button" aria-label="Ver todos" onClick={() => setParams({})}>×</button></span>
          ) : <span className="adm-ayuda">{conContacto} de {todas.length} con contacto</span>}
        </div>
        <div className="adm-com-acc">
          <span className="adm-ayuda"><b className="adm-ctd-cuenta">{cuantosAct} de {todas.length}</b> actualizados</span>
          {cuantosAct ? <button type="button" className="adm-btn" onClick={() => void desmarcarTodos()}
                                title="Para empezar una ronda nueva">Desmarcar todos</button> : null}
          {todas.some((f) => f.nuestro && f.id.desarrollo_id && !pendientes.has(f.id.desarrollo_id))
            ? <button type="button" className="adm-btn" onClick={() => void marcarTodosPendientes()}
                      title="Todos figuran «Pendiente de actualización» en la página">Marcar todos pendientes</button> : null}
          <button type="button" className="adm-btn" onClick={() => setEditando(nuevoOtro())}
                  title="Un desarrollo o desarrollista que no está en la página">+ Otro desarrollo</button>
        </div>
      </div>

      <div className="adm-tabla-caja">
        <table className="adm-tabla adm-ctd">
          <colgroup><col className="adm-ctd-cg" /><col className="adm-ctd-c0" /><col className="adm-ctd-c1" /><col /><col className="adm-ctd-c3" /><col className="adm-ctd-c4" /><col className="adm-ctd-c6" /><col className="adm-ctd-c5" /></colgroup>
          <thead><tr><th aria-label="Mover" /><th title="Marcá los que ya actualizaste">Listo</th><th>Desarrollo</th><th>Quiénes tienen contacto <small>(en orden)</small></th><th>Lista</th><th>Última vez</th><th title="Los colegas ven la foto apenas borrosa con «Pendiente de actualización»">En la página</th><th aria-label="Acciones" /></tr></thead>
          <tbody ref={cuerpo} className={moviendo ? "moviendo" : undefined}>
            {visibles.map((f) => (
              <tr key={f.clave} data-clave={f.clave}
                  className={[f.personas.length || f.link ? "" : "adm-ctd-vacia", actualizados[f.clave] ? "adm-ctd-hecho" : "",
                    moviendo === f.clave ? "adm-ctd-arrastrando" : ""].join(" ").trim() || undefined}>
                <td className="adm-ctd-mover">
                  <button type="button" className="adm-ctd-agarrar" title="Agarrá y deslizá para cambiarlo de lugar"
                          aria-label={`Mover ${f.nombre} (flechas arriba o abajo)`}
                          onPointerDown={(e) => empezarMover(e, f.clave)}
                          onKeyDown={(e) => {
                            if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); moverConTecla(f.clave, e.key === "ArrowUp" ? -1 : 1); }
                          }}>⠿</button>
                </td>
                <td className="adm-ctd-check">
                  <input type="checkbox" checked={!!actualizados[f.clave]} onChange={(e) => void tildar(f, e.target.checked)}
                         aria-label={`Ya actualicé ${f.nombre}`} title={actualizados[f.clave] ? `Actualizado el ${fechaDia(actualizados[f.clave]!)}` : "Marcar como actualizado"} />
                </td>
                <td className="adm-ctd-des">{f.nuestro && f.id.desarrollo_id
                    ? <Link to={`/admin/desarrollos/${f.id.desarrollo_id}/unidades`} className="adm-ctd-nombre" title={`Ir a las unidades de ${f.nombre}`}>{f.nombre}</Link>
                    : f.nombre}{!f.nuestro ? <small className="adm-ctd-otro">no está en la página</small> : null}
                  {actualizados[f.clave] ? <small className="adm-ctd-act">✓ Actualizado {fechaDia(actualizados[f.clave]!)}</small> : null}</td>
                <td>
                  {f.personas.length ? (
                    <span className="adm-ctd-personas">
                      {f.personas.map((p, i) => {
                        const col = colegas.get(p.colega_id!);
                        const wa = col ? linkWhatsapp(col.telefono) : null;
                        const cuerpo = <><span className="adm-ctd-n">{i + 1}</span>{col?.nombre_apellido ?? "Colega quitado"}</>;
                        return col && wa
                          ? <button key={p.id} type="button" className="adm-ctd-persona" onClick={() => pedir(p, col, wa, f.nombre)}
                                    title={`Pedirle la lista a ${col.nombre_apellido} por WhatsApp`}>{cuerpo}<span aria-hidden="true">↗</span></button>
                          : <span key={p.id} className="adm-ctd-persona sin" title="Sin teléfono: cargalo en Colegas">{cuerpo}</span>;
                      })}
                    </span>
                  ) : <span className="adm-ayuda">—</span>}
                </td>
                <td className="adm-nowrap">{f.link
                  ? <button type="button" className="adm-btn chico" onClick={() => abrirLista(f.link!)} title={`Abrir ${sitioDe(f.link.link)}`}>Abrir lista ↗</button>
                  : <span className="adm-ayuda">—</span>}</td>
                <td className="adm-nowrap">{ultimaVez(f) ? fechaDia(ultimaVez(f)!) : <span className="adm-ayuda">—</span>}</td>
                <td>{f.nuestro && f.id.desarrollo_id ? (() => {
                  const si = pendientes.has(f.id.desarrollo_id!);
                  return (
                    <button type="button" className={si ? "adm-pend-act activo" : "adm-pend-act"} aria-pressed={si}
                            aria-label={`${f.nombre}: pendiente de actualización`} disabled={cambiando === f.id.desarrollo_id}
                            title={si ? "Tocá para marcarlo al día" : "Los colegas ven la foto apenas borrosa con «Pendiente de actualización»"}
                            onClick={() => void alternarPendiente(f)}>
                      <span className="caja" aria-hidden="true">{si ? "✓" : ""}</span> Pendiente
                    </button>
                  );
                })() : <span className="adm-ayuda">—</span>}</td>
                <td className="der"><button type="button" className={f.personas.length || f.link ? "adm-btn chico" : "adm-ctd-agregar"} onClick={() => setEditando(f)}>
                  {f.personas.length || f.link ? "Editar" : "+ Agregar"}</button></td>
              </tr>
            ))}
            {!visibles.length ? <tr><td colSpan={8} className="adm-vacio">Nada coincide.</td></tr> : null}
          </tbody>
        </table>
      </div>

      <EditorContactos fila={editando} equipo={equipo} colegas={colegas}
                       onCerrar={() => setEditando(null)} onGuardado={() => { setEditando(null); carga.recargar(); }} />
    </div>
  );
}

function EditorContactos({ fila, equipo, colegas, onCerrar, onGuardado }: {
  readonly fila: Fila | null; readonly equipo: readonly Colega[]; readonly colegas: ReadonlyMap<string, Colega>;
  readonly onCerrar: () => void; readonly onGuardado: () => void;
}) {
  const avisar = useAvisos();
  const [personas, setPersonas] = useState<string[]>([]);
  const [link, setLink] = useState("");
  const [nombre, setNombre] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [arrastrando, setArrastrando] = useState<string | null>(null);
  const lista = useRef<HTMLOListElement>(null);
  const manejo = useRef<Arrastre>({ mover: () => {}, soltar: () => {} });
  useArrastre(!!arrastrando, manejo);
  const [antes, setAntes] = useState<Fila | null>(null);
  if (fila !== antes) {
    setAntes(fila);
    setPersonas([...new Set((fila?.personas ?? []).map((p) => p.colega_id!))]);
    setLink(fila?.link?.link ?? "");
    setNombre(fila?.nuestro ? "" : (fila?.id.otro ?? ""));
  }
  if (!fila) return <Modal titulo="Contactos" abierta={false} onCerrar={onCerrar}>{null}</Modal>;

  // Teclado (accesibilidad): con la fila enfocada, flechas arriba / abajo la mueven.
  const mover = (i: number, d: -1 | 1) => setPersonas((ps) => {
    const n = [...ps]; const j = i + d;
    if (j < 0 || j >= n.length) return ps;
    [n[i], n[j]] = [n[j]!, n[i]!];
    return n;
  });
  // 09/12/2026: se ordena agarrando la fila y deslizándola (mouse o dedo), sin flechitas.
  const soltar = () => setArrastrando(null);
  const arrastrar = (y: number) => {
    const id = arrastrando, ol = lista.current;
    if (!id || !ol) return;
    const filas = [...ol.children] as HTMLElement[];
    setPersonas((ps) => {
      const otros = ps.filter((x) => x !== id);
      // destino = cuántas de las otras filas quedaron por encima del puntero
      let destino = 0;
      ps.forEach((x, k) => {
        if (x === id) return;
        const r = filas[k]?.getBoundingClientRect();
        if (r && y > r.top + r.height / 2) destino++;
      });
      const n = [...otros.slice(0, destino), id, ...otros.slice(destino)];
      return n.every((x, k) => x === ps[k]) ? ps : n;
    });
  };
  manejo.current = { mover: arrastrar, soltar };
  const disponibles = equipo.filter((c) => !personas.includes(c.id));

  const guardar = async () => {
    setGuardando(true);
    try {
      if (fila.clave === "nuevo" && !personas.length && !link.trim()) throw new Error("Elegí al menos una persona o pegá el link de la lista.");
      const clave = fila.nuestro ? fila.id : { desarrollo_id: fila.id.desarrollo_id, otro: nombre };
      await guardarContactosDesarrollo(clave, personas, link, fila.filas);
      avisar("ok", "Guardado.");
      onGuardado();
    } catch (e) { avisar("error", mensajeError(e)); }
    finally { setGuardando(false); }
  };

  return (
    <Modal titulo={fila.clave === "nuevo" ? "Otro desarrollo" : `Contactos · ${fila.nombre}`} abierta onCerrar={onCerrar} ancho={520}>
      <div className="adm-ct-form">
        {!fila.nuestro ? (
          <label className="adm-campo"><span>Desarrollo o desarrollista</span>
            <input type="text" value={nombre} maxLength={120} onChange={(e) => setNombre(e.target.value)} placeholder="No está en la página" /></label>
        ) : null}

        <div className="adm-campo"><span>Quiénes tienen contacto <small>(el 1 es a quién pedirle primero; para cambiar el orden, agarrá un nombre y deslizalo)</small></span>
          {personas.length ? (
            <ol className={arrastrando ? "adm-ctd-orden moviendo" : "adm-ctd-orden"} ref={lista}>
              {personas.map((id, i) => (
                <li key={id} tabIndex={0}
                  className={arrastrando === id ? "arrastrando" : undefined}
                  title="Agarrá y deslizá para cambiar el orden"
                  aria-label={`${i + 1}. ${colegas.get(id)?.nombre_apellido ?? "Colega quitado"}. Para moverlo, flechas arriba o abajo.`}
                  onPointerDown={(e) => {
                    if (e.button !== 0 || (e.target as HTMLElement).closest("button")) return;
                    e.preventDefault();
                    setArrastrando(id);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); mover(i, e.key === "ArrowUp" ? -1 : 1); }
                  }}>
                  <span className="adm-ctd-agarre" aria-hidden="true">⠿</span>
                  <span className="adm-ctd-n">{i + 1}</span>
                  <span className="adm-ctd-nom">{colegas.get(id)?.nombre_apellido ?? "Colega quitado"}</span>
                  <button type="button" className="adm-btn chico texto-peligro" onClick={() => setPersonas((ps) => ps.filter((x) => x !== id))} aria-label="Quitar">✕</button>
                </li>
              ))}
            </ol>
          ) : <small>Todavía nadie.</small>}
          {disponibles.length ? (
            <div className="adm-ctd-sumar">
              {disponibles.map((c) => (
                <button key={c.id} type="button" className="adm-btn chico" onClick={() => setPersonas((ps) => [...ps, c.id])}>+ {c.nombre_apellido}</button>
              ))}
            </div>
          ) : !equipo.length ? <small>Para elegir personas, marcá «Es de ZF» en Colegas.</small> : null}
        </div>

        <label className="adm-campo"><span>Link de la lista actualizada <small>(opcional)</small></span>
          <input type="url" value={link} maxLength={1000} onChange={(e) => setLink(e.target.value)} placeholder="https://…" /></label>
        {fila.filas.length && !personas.length && !link.trim()
          ? <p className="adm-ayuda">Sin personas ni link, este desarrollo queda sin contactos.</p> : null}
      </div>
      <div className="adm-acciones">
        <button type="button" className="adm-btn" onClick={onCerrar} disabled={guardando}>Cancelar</button>
        <button type="button" className="adm-btn primario" onClick={() => void guardar()} disabled={guardando}>{guardando ? "Guardando…" : "Guardar"}</button>
      </div>
    </Modal>
  );
}
