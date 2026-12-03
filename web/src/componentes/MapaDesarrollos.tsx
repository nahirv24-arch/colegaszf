/**
 * Mapa del inicio con un pin por desarrollo (27/11/2026). Se carga aparte (React.lazy) para que
 * el inicio no pese más: Leaflet + mapa de OpenStreetMap.
 * Junto al mapa, la lista de desarrollos: al tocar uno, el mapa va a su pin y abre su ficha.
 * También se usa en /mapa (PaginaMapa, 02/12/2026): el mapa solo, para pasárselo a un cliente.
 */
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "maplibre-gl/dist/maplibre-gl.css";
import { setWorkerUrl } from "maplibre-gl";
import "@maplibre/maplibre-gl-leaflet";
// MapLibre busca su «worker» al lado de su propio archivo; con Vite queda en otro lado, así que se lo indicamos.
import urlWorkerMapa from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";

setWorkerUrl(urlWorkerMapa);
import { useEffect, useRef, useState } from "react";
import { copiarTexto, linkMapa, whatsappMapa } from "../utilidades/compartirMapa";

export interface PuntoMapa {
  readonly id: string;
  readonly nombre: string;
  readonly direccion: string;
  readonly posesion: string;
  /** Dirección de la foto de portada (null si no tiene). */
  readonly foto: string | null;
  readonly lat: number;
  readonly lng: number;
}

const PIN = (activo: boolean) => L.divIcon({
  className: activo ? "pin-zf activo" : "pin-zf",
  html: '<svg viewBox="0 0 28 40" aria-hidden="true"><path d="M14 1C7 1 1.5 6.4 1.5 13.3 1.5 22.6 14 39 14 39s12.5-16.4 12.5-25.7C26.5 6.4 21 1 14 1z"/><circle cx="14" cy="13.5" r="4.6"/></svg>',
  iconSize: [28, 40],
  iconAnchor: [14, 39],
  popupAnchor: [0, -36],
});

/** Arma la ficha del pin con elementos (nunca con HTML armado a partir de textos cargados). */
function ficha(p: PuntoMapa, conMaterial: boolean): HTMLElement {
  const el = (tag: string, clase: string, texto?: string) => {
    const n = document.createElement(tag);
    n.className = clase;
    if (texto !== undefined) n.textContent = texto;
    return n;
  };
  const caja = el("div", "pin-ficha");
  if (p.foto) {
    const img = document.createElement("img");
    img.src = p.foto; img.alt = ""; img.className = "pf-foto";
    caja.append(img);
  }
  caja.append(el("div", "pf-nom", p.nombre));
  caja.append(el("div", "pf-pos", `Posesión: ${p.posesion || "a confirmar"}`));
  if (p.direccion) caja.append(el("div", "pf-dir", p.direccion));
  const acciones = el("div", "pf-acc");
  if (conMaterial) {
    const ver = el("a", "pf-ver", "Ver material →") as HTMLAnchorElement;
    ver.href = `#${p.id}`;
    acciones.append(ver);
  }
  const ir = el("a", "pf-ir", "Cómo llegar") as HTMLAnchorElement;
  ir.href = `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`;
  ir.target = "_blank"; ir.rel = "noopener noreferrer";
  acciones.append(ir);
  caja.append(acciones);
  // Solo para colegas (no en /mapa): mandarle a un cliente el mapa con este desarrollo marcado.
  if (conMaterial) {
    const cli = el("div", "pf-cli");
    cli.append(el("span", "", "Mandarle a tu cliente"));
    const wa = el("a", "pf-wa", "Por WhatsApp") as HTMLAnchorElement;
    wa.href = whatsappMapa(p.id, p.nombre); wa.target = "_blank"; wa.rel = "noopener noreferrer";
    const cp = el("button", "pf-copiar", "Copiar link") as HTMLButtonElement;
    cp.type = "button";
    cp.addEventListener("click", async () => {
      cp.textContent = (await copiarTexto(linkMapa(p.id))) ? "¡Copiado!" : "No se pudo copiar";
      window.setTimeout(() => { cp.textContent = "Copiar link"; }, 2500);
    });
    cli.append(wa, el("i", "", "·"), cp);
    caja.append(cli);
  }
  return caja;
}

/** Círculo con la cantidad de desarrollos que quedan muy juntos a ese zoom (03/12/2026). */
const GRUPO = (n: number) => L.divIcon({ className: "pin-grupo", html: `<span>${n}</span>`, iconSize: [40, 40], iconAnchor: [20, 20] });
/** Distancia (en píxeles de pantalla) por debajo de la cual dos pines se juntan en un círculo. */
const JUNTOS = 38;

function hayWebGL(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch { return false; }
}

const limites = (puntos: readonly PuntoMapa[]) => L.latLngBounds(puntos.map((p) => [p.lat, p.lng] as [number, number]));

/** conMaterial = false en el mapa para clientes (/mapa): la ficha del pin no tiene «Ver material» ni «Para tu cliente».
 * inicial = id del desarrollo que se abre de entrada (/mapa?d=<id>). */
export default function MapaDesarrollos({ puntos, conMaterial = true, inicial }: {
  readonly puntos: readonly PuntoMapa[]; readonly conMaterial?: boolean; readonly inicial?: string | null;
}) {
  const caja = useRef<HTMLDivElement>(null);
  const mapa = useRef<L.Map | null>(null);
  const marcas = useRef(new Map<string, L.Marker>());
  /** Pin que no se junta con otros (el que tiene la ficha abierta o al que se está yendo). */
  const fijo = useRef<string | null>(null);
  const reagrupar = useRef<() => void>(() => {});
  const [activo, setActivo] = useState<string | null>(null);
  const [aviso, setAviso] = useState(true);

  useEffect(() => {
    const nodo = caja.current;
    if (!nodo || !puntos.length) return;
    const tactil = window.matchMedia("(pointer: coarse)").matches;
    const m = L.map(nodo, {
      scrollWheelZoom: false, // la rueda del mouse sigue bajando la página hasta que se toca el mapa…
      dragging: !tactil,      // …y en el celular un dedo sigue moviendo la página
      zoomSnap: 0.5,
    });
    mapa.current = m;
    // Fondo gris claro y limpio (03/12/2026): estilo «Positron» de OpenFreeMap (gratis, sin clave), dibujado con
    // MapLibre. Si el navegador no puede (sin WebGL), queda el mapa de OpenStreetMap de antes.
    const osm = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';
    if (hayWebGL()) {
      L.maplibreGL({ style: "https://tiles.openfreemap.org/styles/positron", attributionControl: false }).addTo(m);
      m.attributionControl.addAttribution(`<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> ${osm}`);
    } else {
      nodo.classList.add("sin-gl");
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: osm }).addTo(m);
    }
    m.attributionControl.setPrefix(false);

    const activar = () => {
      m.scrollWheelZoom.enable();
      m.dragging.enable();
      setAviso(false);
    };
    m.on("click", activar);
    const dosDedos = (ev: TouchEvent) => { if (ev.touches.length > 1) activar(); };
    nodo.addEventListener("touchstart", dosDedos, { passive: true });

    for (const p of puntos) {
      const mk = L.marker([p.lat, p.lng], { icon: PIN(false), alt: p.nombre, riseOnHover: true })
        .bindPopup(() => ficha(p, conMaterial), {
          maxWidth: 260, minWidth: 220, autoPanPadding: [24, 24], className: "pin-popup",
        });
      // Con mouse, el nombre aparece al pasar por encima del pin.
      if (!tactil) mk.bindTooltip(p.nombre, { direction: "top", offset: [0, -38], className: "pin-nombre" });
      mk.on("popupopen", () => { mk.setIcon(PIN(true)); mk.setZIndexOffset(1000); mk.closeTooltip(); fijo.current = p.id; setActivo(p.id); activar(); });
      mk.on("popupclose", () => {
        mk.setIcon(PIN(false)); mk.setZIndexOffset(0); setActivo((a) => (a === p.id ? null : a));
        if (fijo.current === p.id) { fijo.current = null; reagrupar.current(); }
      });
      marcas.current.set(p.id, mk);
    }

    // Pines muy juntos (por ejemplo, los de Nueva Córdoba con el mapa lejos) se muestran como un círculo con
    // la cantidad. Al tocarlo, el mapa se acerca hasta que se separan.
    const grupos = L.layerGroup().addTo(m);
    const agrupar = () => {
      grupos.clearLayers();
      // Se van uniendo los dos grupos más cercanos hasta que ninguno quede encimado con otro.
      type Grupo = { ps: PuntoMapa[]; x: number; y: number };
      const lista: Grupo[] = puntos.map((p) => { const xy = m.latLngToLayerPoint([p.lat, p.lng]); return { ps: [p], x: xy.x, y: xy.y }; });
      const unible = (g: Grupo) => !g.ps.some((p) => p.id === fijo.current);
      if (m.getZoom() < 18) {
        for (;;) {
          let mejor: [number, number, number] | null = null;
          for (let i = 0; i < lista.length; i++) for (let j = i + 1; j < lista.length; j++) {
            const gi = lista[i]!, gj = lista[j]!;
            if (!unible(gi) || !unible(gj)) continue;
            const d = Math.hypot(gi.x - gj.x, gi.y - gj.y);
            if (d < (gi.ps.length > 1 || gj.ps.length > 1 ? JUNTOS + 8 : JUNTOS) && (!mejor || d < mejor[2])) mejor = [i, j, d];
          }
          if (!mejor) break;
          const gi = lista[mejor[0]]!, gj = lista[mejor[1]]!;
          const n = gi.ps.length + gj.ps.length;
          lista[mejor[0]] = { ps: [...gi.ps, ...gj.ps], x: (gi.x * gi.ps.length + gj.x * gj.ps.length) / n, y: (gi.y * gi.ps.length + gj.y * gj.ps.length) / n };
          lista.splice(mejor[1], 1);
        }
      }
      for (const g of lista) {
        if (g.ps.length === 1) { const mk = marcas.current.get(g.ps[0]!.id)!; if (!m.hasLayer(mk)) mk.addTo(m); continue; }
        for (const p of g.ps) { const x = marcas.current.get(p.id)!; if (m.hasLayer(x)) x.remove(); }
        const lim = L.latLngBounds(g.ps.map((p) => [p.lat, p.lng] as [number, number]));
        const c = m.layerPointToLatLng([g.x, g.y]);
        const mk = L.marker(c, { icon: GRUPO(g.ps.length), keyboard: true, alt: `${g.ps.length} desarrollos` })
          .on("click", () => { activar(); m.flyToBounds(lim, { padding: [80, 80], maxZoom: 17, duration: 0.6 }); });
        if (!tactil) mk.bindTooltip(g.ps.map((p) => p.nombre).join(" · "), { direction: "top", offset: [0, -22], className: "pin-nombre" });
        grupos.addLayer(mk);
      }
    };
    reagrupar.current = agrupar;
    m.on("zoomend", agrupar);
    const elegido = inicial ? puntos.find((p) => p.id === inicial) : undefined;
    if (elegido) {
      // Link de un desarrollo: el mapa abre en su pin, con la ficha abierta (los demás siguen a la vista).
      fijo.current = elegido.id;
      m.setView([elegido.lat, elegido.lng], 15);
      agrupar();
      marcas.current.get(elegido.id)?.openPopup();
    } else { m.fitBounds(limites(puntos), { padding: [36, 36], maxZoom: 16 }); agrupar(); }
    const obs = new ResizeObserver(() => m.invalidateSize());
    obs.observe(nodo);
    const lista = marcas.current;
    return () => {
      obs.disconnect();
      nodo.removeEventListener("touchstart", dosDedos);
      m.remove();
      mapa.current = null;
      fijo.current = null;
      reagrupar.current = () => {};
      lista.clear();
    };
  }, [puntos, conMaterial, inicial]);

  // La lista acompaña al pin elegido (en el celular es una tira que se desliza)
  const lista = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (!activo || !lista.current) return;
    const b = lista.current.querySelector<HTMLElement>("button.activo");
    const ul = lista.current;
    if (!b) return;
    const horizontal = ul.scrollWidth > ul.clientWidth + 1;
    if (horizontal) ul.scrollTo({ left: b.offsetLeft - 16, behavior: "smooth" });
    else ul.scrollTo({ top: b.offsetTop - ul.clientHeight / 2 + b.offsetHeight / 2, behavior: "smooth" });
  }, [activo]);

  const ir = (p: PuntoMapa) => {
    const m = mapa.current;
    const mk = marcas.current.get(p.id);
    if (!m || !mk) return;
    m.closePopup();
    fijo.current = p.id; // que su pin no quede dentro de un círculo
    reagrupar.current();
    m.flyTo([p.lat, p.lng], Math.max(m.getZoom(), 16), { duration: 0.6 });
    m.once("moveend", () => mk.openPopup());
  };

  const verTodos = () => {
    const m = mapa.current;
    if (!m) return;
    m.closePopup();
    m.flyToBounds(limites(puntos), { padding: [36, 36], maxZoom: 16, duration: 0.6 });
  };

  return (
    <div className="mapa-zf">
      <div className="mapa-lienzo">
        <div ref={caja} className="mapa-caja" role="region" aria-label="Mapa con la ubicación de los desarrollos" />
        {aviso ? <div className="mapa-aviso" aria-hidden="true">Tocá un pin para ver el desarrollo</div> : null}
      </div>
      <div className="mapa-lista">
        <ul ref={lista}>
          {puntos.map((p) => (
            <li key={p.id}>
              <button type="button" className={activo === p.id ? "activo" : undefined} aria-pressed={activo === p.id} onClick={() => ir(p)}>
                {p.foto ? <img className="ml-foto" src={p.foto} alt="" loading="lazy" /> : <span className="ml-foto vacia" aria-hidden="true" />}
                <span className="ml-txt">
                  <span className="ml-nom">{p.nombre}</span>
                  {p.direccion ? <span className="ml-dir">{p.direccion}</span> : null}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <button type="button" className="mapa-todos" onClick={verTodos}>Ver todos en el mapa</button>
      </div>
    </div>
  );
}
