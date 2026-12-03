/**
 * Link del mapa para clientes (/mapa) y los mensajes para mandarlo (03/12/2026).
 * Con id, el mapa abre centrado en ese desarrollo y con su ficha abierta (/mapa?d=<id>).
 */
export function linkMapa(id?: string): string {
  return `${window.location.origin}/mapa${id ? `?d=${encodeURIComponent(id)}` : ""}`;
}

export function mensajeMapa(id?: string, nombre?: string): string {
  return id && nombre
    ? `Te paso la ubicación de ${nombre}, un desarrollo de ZF Propiedades: ${linkMapa(id)}`
    : `Te paso el mapa con las ubicaciones de los desarrollos de ZF Propiedades en Córdoba: ${linkMapa()}`;
}

/** WhatsApp con el mensaje ya escrito; el colega elige a quién mandárselo. */
export function whatsappMapa(id?: string, nombre?: string): string {
  return `https://wa.me/?text=${encodeURIComponent(mensajeMapa(id, nombre))}`;
}

/** Copia el texto; si el navegador no deja usar el portapapeles, prueba a la antigua. */
export async function copiarTexto(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    try {
      const t = document.createElement("textarea");
      t.value = texto; t.setAttribute("readonly", ""); t.style.position = "fixed"; t.style.opacity = "0";
      document.body.append(t); t.select();
      const ok = document.execCommand("copy");
      t.remove();
      return ok;
    } catch { return false; }
  }
}
