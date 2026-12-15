import { Fragment, useState } from "react";
import type { Propiedad } from "../tipos/datos";
import { FotosPropiedad } from "./FotosPropiedad";
import { registrar } from "../servicios/cuenta";
import { antiguedadTexto, dormitoriosDe, filaDePropiedad, metros, precioCompleto } from "../utilidades/comercios";
import { linkSeguro } from "../utilidades/propiedades";

const plural = (t: string) => (/[aeiouáéíóú]$/i.test(t) ? `${t}s` : /[xsh]$/i.test(t) ? t : `${t}es`);

/** Terceros y Locales comerciales / oficinas: una tabla simple con las columnas de la planilla de Tokko. */
export function TablaComercios({ lista }: { readonly lista: readonly Propiedad[] }) {
  const filas = lista.map((p) => ({ id: p.id, p, ...filaDePropiedad(p) }));
  const tipos = [...new Set(filas.map((f) => f.tipo).filter(Boolean))];
  const [filtro, setFiltro] = useState("");
  // Fila con las fotos abiertas (debajo de la fila de la propiedad).
  const [abierta, setAbierta] = useState<string | null>(null);
  const columnas = 7 + (lista[0]?.categoria === "tercero" ? 2 : 0);
  const hayFotos = lista.some((p) => p.fotos?.length);
  const vistas = filtro ? filas.filter((f) => f.tipo === filtro) : filas;
  // Terceros: «Dormitorios» en lugar de «Tipo» (15/12/2026); si hay más de un tipo, siguen los botones para filtrar.
  // Sin «Operación» (02/12/2026). Locales / oficinas: «En renta». Terceros: muestra antigüedad, si ZF tiene la llave y la escritura.
  const conLlave = lista[0]?.categoria === "tercero";

  return (
    <>
      {tipos.length > 1 ? (
        <div className="filtros">
          <span className="et-filtro">Ver</span>
          {["", ...tipos].map((t) => (
            <button key={t || "todos"} type="button" className={t === filtro ? "chip-f activo" : "chip-f"} onClick={() => setFiltro(t)}>
              {t ? plural(t) : "Todos"}
            </button>
          ))}
        </div>
      ) : null}
      <div className="tabla-wrap">
        <table className="disp comercios">
          <thead>
            <tr>
              {conLlave ? null : <th>Tipo</th>}<th>Dirección</th><th>Barrio</th>{conLlave ? <th>Dormitorios</th> : null}
              <th>m² totales</th>{conLlave ? <th>Antigüedad</th> : <th>En renta</th>}<th>Precio</th>{conLlave ? <><th>Llave</th><th>Escritura</th></> : null}
              <th aria-label="Ficha" />
            </tr>
          </thead>
          <tbody>
            {vistas.map((f) => {
              const link = linkSeguro(f.link);
              const nFotos = f.p.fotos?.length ?? 0;
              const abiertaEsta = abierta === f.id;
              return (
                <Fragment key={f.id}>
                <tr id={f.id} className={abiertaEsta ? "con-fotos" : undefined}>
                  {conLlave ? null : <td>{f.tipo || "—"}</td>}
                  <td className="uni">{f.direccion}</td>
                  <td>{f.barrio || "—"}</td>
                  {conLlave ? <td>{dormitoriosDe(f.dormitorios) || "—"}</td> : null}
                  <td className="num">{metros(f.m2_totales)}</td>
                  {conLlave ? <td className="antig">{antiguedadTexto(f.antiguedad)}</td> : <td>{f.renta || "—"}</td>}
                  <td className="num precio">{precioCompleto(f)}</td>
                  {conLlave ? <><td>{f.llave || "—"}</td><td>{f.escritura || "—"}</td></> : null}
                  <td className="ficha">
                    {link ? <a href={link} target="_blank" rel="noopener noreferrer"
                          onClick={() => registrar("ver_propiedad", { propiedad: f.id, detalle: { nombre: f.direccion, categoria: f.p.categoria } })}>Ver ficha <span aria-hidden="true">&#8599;</span></a> : null}
                    {nFotos ? (
                      <button type="button" className="ver-fotos" aria-expanded={abiertaEsta} aria-controls={`fotos-${f.id}`}
                              onClick={() => {
                              if (!abiertaEsta) registrar("ver_fotos", { propiedad: f.id, detalle: { nombre: f.direccion, categoria: f.p.categoria } });
                              setAbierta(abiertaEsta ? null : f.id);
                            }}>
                        {abiertaEsta ? "Ocultar fotos" : `Ver fotos (${nFotos})`}
                      </button>
                    ) : null}
                  </td>
                </tr>
                {abiertaEsta ? (
                  <tr className="fila-fotos" id={`fotos-${f.id}`}>
                    <td colSpan={columnas}><FotosPropiedad p={f.p} /></td>
                  </tr>
                ) : null}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="pie-tabla">{vistas.length} {vistas.length === 1 ? "propiedad" : "propiedades"}. {hayFotos ? "«Ver ficha» abre la ficha completa en una pestaña nueva; «Ver fotos» muestra las fotos para descargar."
        : "«Ver ficha» abre la ficha completa con fotos en una pestaña nueva."}</p>
    </>
  );
}
