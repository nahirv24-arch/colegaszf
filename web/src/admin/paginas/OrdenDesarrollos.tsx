import { useEffect, useState } from "react";
import { guardarOrdenDesarrollos, type ResumenDesarrollo } from "../servicio";
import { useOrdenar } from "../ordenar";
import { Modal, useAvisos } from "../ui";

/**
 * Ventana «Ordenar la página»: el orden en que los colegas ven los desarrollos en el inicio.
 * Se acomodan arrastrando. Tiene efecto enseguida, sin publicar.
 */
export function OrdenDesarrollos({ abierta, desarrollos, onCerrar, onGuardado }: {
  readonly abierta: boolean; readonly desarrollos: readonly ResumenDesarrollo[];
  readonly onCerrar: () => void; readonly onGuardado: () => void;
}) {
  const avisar = useAvisos();
  const [lista, setLista] = useState<ResumenDesarrollo[]>([]);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (abierta) setLista(desarrollos.filter((d) => !d.eliminado_en).sort((a, b) => (a.posicion - b.posicion) || a.id.localeCompare(b.id)));
  }, [abierta, desarrollos]);

  const o = useOrdenar({ ids: lista.map((d) => d.id), bloqueado: guardando,
    alSoltar: (ids) => setLista((l) => ids.map((id) => l.find((d) => d.id === id)!)) });

  const original = desarrollos.filter((d) => !d.eliminado_en).sort((a, b) => (a.posicion - b.posicion) || a.id.localeCompare(b.id));
  const cambio = lista.some((d, i) => original[i]?.id !== d.id);

  async function guardar() {
    setGuardando(true);
    try {
      await guardarOrdenDesarrollos(lista.map((d) => d.id), new Map(desarrollos.map((d) => [d.id, d.posicion])));
      avisar("ok", "Listo: la página ya muestra los desarrollos en este orden.");
      onGuardado(); onCerrar();
    } catch (e) {
      avisar("error", e instanceof Error ? e.message : String(e));
    } finally { setGuardando(false); }
  }

  return (
    <Modal titulo="Ordenar la página" abierta={abierta} onCerrar={onCerrar} ancho={620}>
      <p className="adm-dialogo-texto">Agarrá los puntitos y arrastrá cada desarrollo para elegir en qué orden aparecen en el inicio.
        El primero de la lista es el primero de la página. El cambio se ve <b>enseguida</b>, sin publicar.</p>
      <ol className="adm-orden" ref={o.contenedor}>
        {o.orden.map((id) => lista.find((d) => d.id === id)!).map((d, i) => {
          const seVe = d.estado === "publicado" && d.visible;
          return (
            <li key={d.id} data-orden={d.id} className={o.moviendo === d.id ? "adm-moviendo" : undefined} {...o.area(d.id)}>
              {o.asa(d.id, d.nombre)}
              <span className="num">{i + 1}</span>
              <span className="nom">{d.nombre}{!seVe ? <span className="adm-chip gris">{d.estado !== "publicado" ? "Borrador" : "Oculto"} · no se ve</span> : null}</span>
            </li>
          );
        })}
      </ol>
      <div className="adm-acciones">
        <button type="button" className="adm-btn" onClick={onCerrar}>Cancelar</button>
        <button type="button" className="adm-btn primario" disabled={!cambio || guardando} onClick={guardar}>
          {guardando ? "Guardando…" : "Guardar orden"}</button>
      </div>
    </Modal>
  );
}
