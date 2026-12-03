import { lazy, Suspense, useEffect, useState } from "react";
import type { PuntoMapa } from "../componentes/MapaDesarrollos";
import { obtenerSupabase, supabaseConfigurado } from "../servicios/supabase";
import { urlPublicaMedia } from "../servicios/urlSupabase";

const MapaDesarrollos = lazy(() => import("../componentes/MapaDesarrollos"));

interface RespuestaMapa {
  readonly logo: string;
  readonly puntos: readonly {
    readonly id: string; readonly nombre: string; readonly direccion: string; readonly posesion: string;
    readonly portada: string; readonly lat: number | string; readonly lng: number | string;
  }[];
}

type Estado =
  | { readonly tipo: "cargando" }
  | { readonly tipo: "error" }
  | { readonly tipo: "listo"; readonly logo: string; readonly puntos: readonly PuntoMapa[] };

/**
 * /mapa (02/12/2026): el mapa de los desarrollos solo, para pasárselo a un cliente.
 * No pide usuario ni contraseña y no tiene menú ni links al resto de la página.
 * Los datos salen de mapa_publico(), que solo devuelve nombre, dirección, posesión, portada y ubicación.
 */
export function PaginaMapa() {
  const [estado, setEstado] = useState<Estado>({ tipo: "cargando" });
  // /mapa?d=<id>: link de un desarrollo (botón «Para tu cliente»), abre con su pin elegido.
  const [inicial] = useState(() => new URLSearchParams(window.location.search).get("d"));

  useEffect(() => {
    document.title = "Ubicaciones de nuestros desarrollos · ZF Propiedades";
    const robots = document.createElement("meta");
    robots.name = "robots"; robots.content = "noindex";
    document.head.append(robots);
    let vivo = true;
    (async () => {
      try {
        if (!supabaseConfigurado) throw new Error("sin Supabase");
        const { data, error } = await obtenerSupabase().rpc("mapa_publico");
        if (error) throw error;
        const r = data as RespuestaMapa;
        const puntos = (Array.isArray(r.puntos) ? r.puntos : []).flatMap((p) => {
          const lat = Number(p.lat), lng = Number(p.lng);
          return Number.isFinite(lat) && Number.isFinite(lng)
            ? [{ id: p.id, nombre: p.nombre, direccion: p.direccion, posesion: p.posesion,
                 foto: p.portada ? urlPublicaMedia(p.portada) : null, lat, lng }] : [];
        });
        if (vivo) setEstado({ tipo: "listo", logo: r.logo ? urlPublicaMedia(r.logo) : "", puntos });
      } catch {
        if (vivo) setEstado({ tipo: "error" });
      }
    })();
    return () => { vivo = false; robots.remove(); };
  }, []);

  const logo = estado.tipo === "listo" ? estado.logo : "";
  return (
    <div className="pag-mapa">
      <header className="pm-barra">
        <div className="col amplia gut pm-in">
          {logo ? <img src={logo} alt="ZF Propiedades" /> : <b>ZF Propiedades</b>}
        </div>
      </header>
      <main className="col amplia gut pm-cuerpo">
        <div className="cabecera ancha">
          <div className="rot">Ubicaciones</div>
          <h1>Nuestros desarrollos en Córdoba</h1>
          <p>Tocá un pin para ver la foto, la fecha de posesión y cómo llegar.</p>
        </div>
        {estado.tipo === "cargando" ? <div className="mapa-zf cargando" aria-hidden="true" /> : null}
        {estado.tipo === "error" ? (
          <div className="vacio">
            <div className="sub">No pudimos cargar el mapa</div>
            Probá de nuevo en unos minutos.
          </div>
        ) : null}
        {estado.tipo === "listo" && !estado.puntos.length ? (
          <div className="vacio"><div className="sub">Todavía no hay ubicaciones cargadas</div></div>
        ) : null}
        {estado.tipo === "listo" && estado.puntos.length ? (
          <Suspense fallback={<div className="mapa-zf cargando" aria-hidden="true" />}>
            <MapaDesarrollos puntos={estado.puntos} conMaterial={false} inicial={inicial} />
          </Suspense>
        ) : null}
      </main>
      <footer className="pm-pie col amplia gut">ZF Propiedades · Zavalía &amp; Fuster · Corredores Públicos Inmobiliarios</footer>
    </div>
  );
}
