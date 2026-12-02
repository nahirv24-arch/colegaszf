/**
 * Panel → Colegas → «Contactos con desarrollos» (02/12/2026): quién del equipo de ZF tiene contacto con qué
 * desarrollo (o desarrollista), agrupado por desarrollo, con un botón para pedirle la lista de
 * precios nueva por WhatsApp. Privado: solo la administración.
 */
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { listarDesarrollos, mensajeError } from "../servicio";
import {
  borrarContacto, guardarContacto, linkWhatsapp, listarColegas, listarContactos, marcarPedido,
  type Colega, type ContactoDesarrollo, type DatosContacto,
} from "../servicioColegas";
import { fechaCorta, hoyISO } from "../servicioSeguimiento";
import { Cargando, ErrorCaja, Modal, useAvisos, useCarga, useConfirmar } from "../ui";
import { PestanasColegas } from "./Colegas";

const OTRO = "__otro__";
const sinAcentos = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

/** «drive.google.com» de un link (para mostrarlo corto). */
const sitioDe = (link: string) => { try { return new URL(link).hostname.replace(/^www\./, ""); } catch { return link; } };

interface Grupo { clave: string; nombre: string; nuestro: boolean; filas: ContactoDesarrollo[] }

export function ContactosDesarrollos() {
  const carga = useCarga(async () => {
    const [contactos, colegas, desarrollos] = await Promise.all([listarContactos(), listarColegas(), listarDesarrollos()]);
    return { contactos, colegas, desarrollos: desarrollos.filter((d) => !d.eliminado_en) };
  }, []);
  const avisar = useAvisos();
  const confirmar = useConfirmar();
  const [params, setParams] = useSearchParams();
  const soloColega = params.get("colega") ?? "";
  const [buscar, setBuscar] = useState("");
  const [editando, setEditando] = useState<DatosContacto | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const datos = carga.datos;
  const colegas = useMemo(() => new Map((datos?.colegas ?? []).map((c) => [c.id, c])), [datos]);
  const nombresDes = useMemo(() => new Map((datos?.desarrollos ?? []).map((d) => [d.id, d.nombre])), [datos]);
  // Para elegir: solo el equipo de ZF (los marcados «Es de ZF» en Colegas).
  const equipo = useMemo(() => (datos?.colegas ?? []).filter((c) => c.de_zf), [datos]);

  const grupos = useMemo<Grupo[]>(() => {
    if (!datos) return [];
    const q = sinAcentos(buscar.trim());
    const mapa = new Map<string, Grupo>();
    for (const c of datos.contactos) {
      if (soloColega && c.colega_id !== soloColega) continue;
      const nuestro = !!c.desarrollo_id && nombresDes.has(c.desarrollo_id);
      const nombre = nuestro ? nombresDes.get(c.desarrollo_id!)! : (c.otro || "Desarrollo quitado");
      const col = c.colega_id ? colegas.get(c.colega_id) : undefined;
      if (q && !sinAcentos(`${nombre} ${col?.nombre_apellido ?? ""} ${col?.inmobiliaria ?? ""} ${c.contacto} ${c.notas} ${c.link ? "link lista" : ""}`).includes(q)) continue;
      const clave = nuestro ? `d:${c.desarrollo_id}` : `o:${sinAcentos(nombre)}`;
      const g = mapa.get(clave) ?? { clave, nombre, nuestro, filas: [] };
      g.filas.push(c);
      mapa.set(clave, g);
    }
    // Primero nuestros desarrollos (en el orden de la página), después los otros por nombre.
    const orden = new Map((datos.desarrollos).map((d, i) => [`d:${d.id}`, i]));
    return [...mapa.values()].sort((a, b) =>
      (a.nuestro === b.nuestro ? 0 : a.nuestro ? -1 : 1) || ((orden.get(a.clave) ?? 0) - (orden.get(b.clave) ?? 0)) || a.nombre.localeCompare(b.nombre, "es"));
  }, [datos, buscar, soloColega, colegas, nombresDes]);

  const sinContacto = useMemo(() => {
    if (!datos || soloColega || buscar.trim()) return [];
    const con = new Set(datos.contactos.map((c) => c.desarrollo_id).filter(Boolean));
    return datos.desarrollos.filter((d) => !con.has(d.id));
  }, [datos, soloColega, buscar]);

  if (carga.cargando && !datos) return <Cargando />;
  if (carga.error || !datos) return <ErrorCaja texto={carga.error ?? "No se pudo cargar."} reintentar={carga.recargar} />;

  const nuevo = (desarrollo_id: string | null = null): DatosContacto => ({
    colega_id: soloColega, link: "", desarrollo_id, otro: "", contacto: "", notas: "", ultimo_pedido: null,
  });

  const pedir = async (c: ContactoDesarrollo, nombreDes: string, wa: string) => {
    const col = c.colega_id ? colegas.get(c.colega_id) : undefined;
    const nombre = (col?.nombre_apellido ?? "").split(/\s+/)[0] ?? "";
    const texto = `Hola${nombre ? ` ${nombre}` : ""}! ¿Me podrás conseguir la lista de precios actualizada de ${nombreDes}${c.contacto ? ` (con ${c.contacto})` : ""}? ¡Gracias!`;
    window.open(`${wa}?text=${encodeURIComponent(texto)}`, "_blank", "noopener");
    try { await marcarPedido(c.id, hoyISO()); avisar("ok", "Se abrió WhatsApp con el mensaje listo. Quedó anotado que se lo pediste hoy."); carga.recargar(); }
    catch (e) { avisar("error", mensajeError(e)); }
  };

  const abrirLista = async (c: ContactoDesarrollo) => {
    window.open(c.link, "_blank", "noopener");
    try { await marcarPedido(c.id, hoyISO()); carga.recargar(); }
    catch (e) { avisar("error", mensajeError(e)); }
  };

  const quitar = async (c: ContactoDesarrollo, nombreDes: string) => {
    const col = c.colega_id ? colegas.get(c.colega_id) : undefined;
    const ok = await confirmar({ titulo: "Quitar contacto", confirmar: "Quitar", peligro: true,
      mensaje: col
        ? <>Se borra que <b>{col.nombre_apellido}</b> tiene contacto con <b>{nombreDes}</b>{c.link ? " (y el link de la lista)" : ""}. No se puede recuperar.</>
        : <>Se borra el link de la lista de <b>{nombreDes}</b>. No se puede recuperar.</> });
    if (!ok) return;
    setOcupado(true);
    try { await borrarContacto(c.id); avisar("ok", "Contacto quitado."); carga.recargar(); }
    catch (e) { avisar("error", mensajeError(e)); }
    finally { setOcupado(false); }
  };

  const colegaFiltro = soloColega ? colegas.get(soloColega) : null;
  const total = datos.contactos.length;

  return (
    <div className="adm-pagina">
      <PestanasColegas />
      <p className="adm-intro">Anotá quién del <b>equipo de ZF</b> tiene contacto con qué desarrollo (o desarrollista), para saber a quién pedirle,
        por ejemplo, la <b>lista de precios nueva</b>. «Pedir lista» abre WhatsApp con el mensaje listo y anota la fecha.
        Si tenés el <b>link de la lista actualizada</b>, pegalo en el contacto: aparece «Abrir lista».
        <b> Es privado:</b> solo se ve en este panel.</p>

      <div className="adm-barra adm-com-barra">
        <div className="adm-com-acc">
          <label className="adm-buscar"><span className="adm-sr">Buscar</span>
            <input type="search" placeholder="Buscar por desarrollo, persona o contacto…" value={buscar} onChange={(e) => setBuscar(e.target.value)} /></label>
          {colegaFiltro ? (
            <span className="adm-chip gris adm-ct-filtro">Solo {colegaFiltro.nombre_apellido}
              <button type="button" aria-label="Ver todos" onClick={() => setParams({})}>×</button></span>
          ) : <span className="adm-ayuda">{total} {total === 1 ? "contacto anotado" : "contactos anotados"}</span>}
        </div>
        <div className="adm-com-acc">
          <button type="button" className="adm-btn primario" onClick={() => setEditando(nuevo())}>+ Agregar contacto o link</button>
        </div>
      </div>

      {!grupos.length ? (
        <div className="adm-vacio-caja adm-ayuda">
          {total ? "Nada coincide con la búsqueda." : <>Todavía no anotaste contactos. Tocá «+ Agregar contacto o link»: elegís el desarrollo y quién de ZF tiene el contacto, o pegás el link de la lista.</>}
        </div>
      ) : grupos.map((g) => (
        <section key={g.clave} className="adm-tarjeta adm-ct-grupo">
          <div className="adm-ct-cab">
            <h3>{g.nombre} {!g.nuestro ? <span className="adm-chip gris">No está en la página</span> : null}</h3>
            <span className="adm-ayuda">{g.filas.length} {g.filas.length === 1 ? "anotado" : "anotados"}</span>
          </div>
          <div className="adm-tabla-caja">
            <table className="adm-tabla adm-ct-tabla">
              <thead><tr><th>De ZF</th><th>Su contacto allá</th><th>Notas</th><th>Última vez</th><th aria-label="Acciones" /></tr></thead>
              <tbody>
                {g.filas.map((c) => {
                  const col: Colega | undefined = c.colega_id ? colegas.get(c.colega_id) : undefined;
                  const wa = col ? linkWhatsapp(col.telefono) : null;
                  return (
                    <tr key={c.id}>
                      <td>{col ? <><b className="adm-sg-fuerte">{col.nombre_apellido}</b>{col.inmobiliaria ? <small className="adm-ct-sub">{col.inmobiliaria}</small> : null}</>
                        : c.link ? <span className="adm-chip">Link de la lista</span> : <span className="adm-ayuda">—</span>}
                        {c.link ? <small className="adm-ct-sub adm-ct-link" title={c.link}>{sitioDe(c.link)}</small> : null}</td>
                      <td>{c.contacto || <span className="adm-ayuda">—</span>}</td>
                      <td className="adm-ct-notas">{c.notas || <span className="adm-ayuda">—</span>}</td>
                      <td className="adm-nowrap">{fechaCorta(c.ultimo_pedido)}</td>
                      <td className="der adm-nowrap">
                        {c.link ? <><button type="button" className="adm-btn chico primario" onClick={() => void abrirLista(c)}
                                            title="Abre la lista y anota la fecha de hoy">Abrir lista ↗</button>{" "}</> : null}
                        {wa ? <button type="button" className={`adm-btn chico${c.link ? "" : " primario"}`} onClick={() => void pedir(c, g.nombre, wa)}>Pedir lista ↗</button>
                          : col && !c.link ? <span className="adm-ayuda" title="Cargale el teléfono en la pestaña «Colegas»">Sin teléfono</span> : null}{" "}
                        <button type="button" className="adm-btn chico" onClick={() => setEditando({ ...c })}>Editar</button>{" "}
                        <button type="button" className="adm-btn chico texto-peligro" onClick={() => void quitar(c, g.nombre)} disabled={ocupado}>Quitar</button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="adm-acciones izq">
            <button type="button" className="adm-btn chico" onClick={() => setEditando(g.nuestro ? nuevo(g.clave.slice(2)) : { ...nuevo(), otro: g.nombre })}>
              + Otro contacto o link acá</button>
          </div>
        </section>
      ))}

      {sinContacto.length ? (
        <section className="adm-tarjeta">
          <h3 className="adm-ct-sin-tit">Desarrollos sin ningún contacto anotado</h3>
          <div className="adm-ct-sin">
            {sinContacto.map((d) => (
              <button key={d.id} type="button" className="adm-btn chico" onClick={() => setEditando(nuevo(d.id))}>+ {d.nombre}</button>
            ))}
          </div>
        </section>
      ) : null}

      <FormContacto fila={editando} colegas={equipo} todos={datos.colegas} desarrollos={datos.desarrollos}
                    onCerrar={() => setEditando(null)} onGuardado={() => { setEditando(null); carga.recargar(); }} />
    </div>
  );
}

function FormContacto({ fila, colegas: equipo, todos, desarrollos, onCerrar, onGuardado }: {
  readonly fila: DatosContacto | null; readonly colegas: readonly Colega[]; readonly todos: readonly Colega[];
  readonly desarrollos: readonly { id: string; nombre: string }[];
  readonly onCerrar: () => void; readonly onGuardado: () => void;
}) {
  const avisar = useAvisos();
  const [f, setF] = useState<DatosContacto | null>(fila);
  const [eleccion, setEleccion] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [antes, setAntes] = useState<DatosContacto | null>(null);
  if (fila !== antes) {
    setAntes(fila);
    setF(fila);
    setEleccion(fila ? (fila.desarrollo_id ?? (fila.otro ? OTRO : "")) : "");
  }
  if (!f) return <Modal titulo="Contacto" abierta={false} onCerrar={onCerrar}>{null}</Modal>;
  const poner = (k: keyof DatosContacto, v: string | null) => setF({ ...f, [k]: v });

  const guardar = async () => {
    setGuardando(true);
    try {
      await guardarContacto({ ...f, desarrollo_id: eleccion && eleccion !== OTRO ? eleccion : null, otro: eleccion === OTRO ? f.otro : "" });
      avisar("ok", "Contacto guardado.");
      onGuardado();
    } catch (e) { avisar("error", mensajeError(e)); }
    finally { setGuardando(false); }
  };

  return (
    <Modal titulo={f.id ? "Editar contacto" : "Agregar contacto"} abierta onCerrar={onCerrar} ancho={560}>
      <div className="adm-ct-form">
        <label className="adm-campo"><span>Quién de ZF {f.link.trim() ? <small>(opcional: ya hay link)</small> : null}</span>
          <select value={f.colega_id ?? ""} onChange={(e) => poner("colega_id", e.target.value || null)}>
            <option value="">{f.link.trim() ? "Nadie (solo el link)" : "Elegí…"}</option>
            {[...equipo, ...todos.filter((c) => c.id === f.colega_id && !equipo.some((x) => x.id === c.id))]
              .map((c) => <option key={c.id} value={c.id}>{c.nombre_apellido}</option>)}
          </select>
          <small>Aparecen los marcados «Es de ZF» en la pestaña Colegas.</small></label>
        <label className="adm-campo"><span>Tiene contacto con</span>
          <select value={eleccion} onChange={(e) => setEleccion(e.target.value)}>
            <option value="">Elegí…</option>
            {desarrollos.map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}
            <option value={OTRO}>Otro (no está en la página)…</option>
          </select></label>
        {eleccion === OTRO ? (
          <label className="adm-campo"><span>¿Cuál?</span>
            <input type="text" value={f.otro} maxLength={120} onChange={(e) => poner("otro", e.target.value)} placeholder="Nombre del desarrollo o del desarrollista" /></label>
        ) : null}
        <label className="adm-campo"><span>Link de la lista actualizada <small>(opcional)</small></span>
          <input type="url" value={f.link} maxLength={1000} onChange={(e) => poner("link", e.target.value)} placeholder="https://…" />
          <small>Si el desarrollo tiene un link con la lista al día (Drive, web, etc.), pegalo acá. Con link, «Quién de ZF» es opcional.</small></label>
        <label className="adm-campo"><span>Su contacto allá <small>(opcional)</small></span>
          <input type="text" value={f.contacto} maxLength={200} onChange={(e) => poner("contacto", e.target.value)} placeholder="Ej.: Laura, del área comercial" /></label>
        <label className="adm-campo"><span>Notas <small>(opcional)</small></span>
          <textarea rows={3} value={f.notas} maxLength={1000} onChange={(e) => poner("notas", e.target.value)} placeholder="Ej.: le pasan la lista los primeros días del mes" /></label>
        <label className="adm-campo"><span>Última vez que se pidió o se miró la lista <small>(opcional)</small></span>
          <input type="date" value={f.ultimo_pedido ?? ""} onChange={(e) => poner("ultimo_pedido", e.target.value || null)} /></label>
      </div>
      <div className="adm-acciones">
        <button type="button" className="adm-btn" onClick={onCerrar} disabled={guardando}>Cancelar</button>
        <button type="button" className="adm-btn primario" onClick={() => void guardar()} disabled={guardando}>{guardando ? "Guardando…" : "Guardar"}</button>
      </div>
    </Modal>
  );
}
