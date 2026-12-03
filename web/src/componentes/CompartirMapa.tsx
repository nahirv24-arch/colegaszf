import { useEffect, useState } from "react";
import { copiarTexto, linkMapa, whatsappMapa } from "../utilidades/compartirMapa";

/**
 * Para que el colega le pase el mapa a un cliente (03/12/2026).
 * Sin id: el mapa con todos los desarrollos (recuadro de «Ubicaciones» en el inicio).
 * Con id: el mapa centrado en ese desarrollo (ficha del desarrollo).
 */
export function CompartirMapa({ id, nombre }: { readonly id?: string; readonly nombre?: string }) {
  const [copiado, setCopiado] = useState<"" | "ok" | "error">("");
  useEffect(() => {
    if (!copiado) return;
    const t = window.setTimeout(() => setCopiado(""), 2500);
    return () => window.clearTimeout(t);
  }, [copiado]);

  const copiar = async () => setCopiado((await copiarTexto(linkMapa(id))) ? "ok" : "error");
  const uno = !!(id && nombre);

  return (
    <div className={uno ? "compartir-mapa uno" : "compartir-mapa"}>
      <div className="cm-txt">
        <b>{uno ? "Mandale la ubicación a tu cliente" : "¿Querés mostrarle el mapa a un cliente?"}</b>
        <span>{uno ? "Le llega el mapa con este desarrollo marcado. No ve precios ni material."
                   : "Pasale este link: ve solo el mapa con los desarrollos, sin precios ni material."}</span>
      </div>
      <div className="cm-acc">
        <a className="cm-btn wa" href={whatsappMapa(id, nombre)} target="_blank" rel="noopener noreferrer">Mandar por WhatsApp</a>
        <button type="button" className="cm-btn" onClick={() => void copiar()} aria-live="polite">
          {copiado === "ok" ? "¡Link copiado!" : copiado === "error" ? "No se pudo copiar" : "Copiar link"}
        </button>
      </div>
    </div>
  );
}
