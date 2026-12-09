/**
 * Registro de colegas con acceso a la página. Solo administración (RLS con es_admin()).
 * No se publica ni aparece en la página de colegas.
 */
import { obtenerSupabase } from "../servicios/supabase";
import { ErrorPanel, mensajeError } from "./servicio";

const sb = () => obtenerSupabase();

function revisar<T>(r: { data: T; error: unknown }): T {
  if (r.error) throw new ErrorPanel(mensajeError(r.error));
  return r.data;
}

export interface DatosColega {
  nombre_apellido: string;
  telefono: string;
  inmobiliaria: string;
  notas: string;
}

export interface Colega extends DatosColega {
  id: string;
  creado_en: string;
  /** Usuario para entrar a la página (null = todavía sin acceso). */
  usuario: string | null;
  acceso_activo: boolean;
  /** true = todavía no cambió la contraseña que le diste. */
  clave_provisoria: boolean;
  ultimo_ingreso: string | null;
  /** Se registró desde la página y espera tu aprobación. */
  pendiente: boolean;
  origen: "panel" | "registro";
  /** Es de ZF Propiedades: en la página ve todos los precios a la vista (02/12/2026). */
  de_zf: boolean;
}

export const COLEGA_VACIO: DatosColega = { nombre_apellido: "", telefono: "", inmobiliaria: "", notas: "" };

export async function listarColegas(): Promise<Colega[]> {
  return revisar(await sb().from("colegas").select("id,nombre_apellido,telefono,inmobiliaria,notas,creado_en,usuario,acceso_activo,clave_provisoria,ultimo_ingreso,pendiente,origen,de_zf")
    .order("nombre_apellido")) as Colega[];
}

/** Problemas de un colega (vacío = bien). */
export function erroresColega(c: DatosColega): Partial<Record<keyof DatosColega, string>> {
  const e: Partial<Record<keyof DatosColega, string>> = {};
  if (!c.nombre_apellido.trim()) e.nombre_apellido = "El nombre y apellido es obligatorio.";
  else if (c.nombre_apellido.trim().length > 120) e.nombre_apellido = "Máximo 120 caracteres.";
  if (c.telefono.trim().length > 40) e.telefono = "Máximo 40 caracteres.";
  else if (c.telefono.trim() && !/^[\d\s()+\-.]+$/.test(c.telefono.trim())) e.telefono = "Solo números, espacios, +, - o paréntesis.";
  if (c.inmobiliaria.trim().length > 120) e.inmobiliaria = "Máximo 120 caracteres.";
  if (c.notas.trim().length > 2000) e.notas = "Máximo 2000 caracteres.";
  return e;
}

const limpio = (c: DatosColega): DatosColega => ({
  nombre_apellido: c.nombre_apellido.trim(), telefono: c.telefono.trim(),
  inmobiliaria: c.inmobiliaria.trim(), notas: c.notas.trim(),
});

export interface CambiosColegas {
  nuevos: DatosColega[];
  editados: { id: string; datos: DatosColega }[];
  quitados: string[];
}

export async function guardarColegas(c: CambiosColegas): Promise<void> {
  for (const d of [...c.nuevos, ...c.editados.map((x) => x.datos)]) {
    if (Object.keys(erroresColega(d)).length) throw new ErrorPanel("Hay datos para revisar (marcados en rojo).");
  }
  if (c.nuevos.length) revisar(await sb().from("colegas").insert(c.nuevos.map(limpio)));
  for (const { id, datos } of c.editados) {
    revisar(await sb().from("colegas").update(limpio(datos)).eq("id", id).select("id").single());
  }
  if (c.quitados.length) revisar(await sb().from("colegas").delete().in("id", c.quitados));
}

/**
 * Link de WhatsApp solo cuando el número es claro: "+54 9 351 …" (13 dígitos con 549) o el celular de 10 dígitos
 * sin 0 ni 15 ("351 637 8970"). Con otros formatos (0351 15…) devuelve null para no abrir un número equivocado.
 */
export function linkWhatsapp(tel: string): string | null {
  const d = tel.replace(/\D/g, "");
  if (/^549\d{10}$/.test(d)) return `https://wa.me/${d}`;
  if (/^[1-9]\d{9}$/.test(d)) return `https://wa.me/549${d}`;
  return null;
}

// ---------------------------------------------------------------- accesos a la página

export const USUARIO_VALIDO = /^[a-z0-9][a-z0-9._-]{2,39}$/;

/** Usuario sugerido a partir del nombre: «Juan Pérez» → «juan.perez» (sin repetir uno que ya existe). */
export function sugerirUsuario(nombre: string, ocupados: ReadonlySet<string>): string {
  let base = nombre.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, ".").replace(/^\.+|\.+$/g, "").slice(0, 36).replace(/\.+$/, "");
  if (!base) base = "colega";
  if (base.length < 3) base = `${base}.zf`;
  if (!ocupados.has(base)) return base;
  for (let i = 2; ; i++) if (!ocupados.has(`${base}${i}`)) return `${base}${i}`;
}

/** Contraseña fácil de dictar o copiar: 3 grupos de 4 (sin letras que se confunden, como l/1 u o/0). */
export function generarClave(): string {
  const letras = "abcdefghjkmnpqrstuvwxyz23456789";
  const n = new Uint32Array(12);
  crypto.getRandomValues(n);
  const c = [...n].map((x) => letras[x % letras.length]).join("");
  return `${c.slice(0, 4)}-${c.slice(4, 8)}-${c.slice(8)}`;
}

export async function crearAcceso(colega: string, usuario: string, clave: string): Promise<void> {
  revisar(await sb().rpc("crear_acceso_colega", { p_colega: colega, p_usuario: usuario.trim().toLowerCase(), p_clave: clave }));
}

export async function resetearClave(colega: string, clave: string): Promise<void> {
  revisar(await sb().rpc("resetear_clave_colega", { p_colega: colega, p_clave: clave }));
}

export async function aprobarColega(colega: string): Promise<void> {
  revisar(await sb().rpc("aprobar_colega", { p_colega: colega }));
}

export async function pausarAcceso(colega: string, activo: boolean): Promise<void> {
  revisar(await sb().rpc("pausar_acceso_colega", { p_colega: colega, p_activo: activo }));
}

/** Marca o desmarca a alguien como «de ZF» (ve todos los precios). Efecto inmediato. */
export async function cambiarDeZF(colega: string, deZF: boolean): Promise<void> {
  revisar(await sb().from("colegas").update({ de_zf: deZF }).eq("id", colega).select("id").single());
}

/** Dirección de la página para mandarle al colega (desde esta computadora, la publicada). */
export function direccionPagina(): string {
  const h = window.location.hostname;
  return h === "localhost" || h === "127.0.0.1" ? "https://colegaszf.pages.dev" : window.location.origin;
}

/** Mensaje listo para copiar o mandar por WhatsApp. */
export function mensajeAcceso(nombre: string, usuario: string, clave: string, nuevo: boolean): string {
  const pila = nombre.trim().split(/\s+/)[0] ?? "";
  return [
    `Hola${pila ? ` ${pila}` : ""}! ${nuevo ? "Te paso tu acceso" : "Te paso tu nueva contraseña"} para el material de ZF Propiedades para colegas:`,
    "",
    direccionPagina(),
    `Usuario: ${usuario}`,
    `Contraseña: ${clave}`,
    "",
    "La primera vez que entres te va a pedir que elijas una contraseña propia.",
  ].join("\n");
}

// ---------------------------------------------------------------- «Página cerrada»

/** true = sin usuario y contraseña no se ve nada de la página. */
export async function leerPaginaCerrada(): Promise<boolean> {
  const r = revisar(await sb().from("configuracion").select("valor").eq("clave", "pagina_cerrada").maybeSingle()) as { valor: unknown } | null;
  return r?.valor === true;
}

export async function guardarPaginaCerrada(cerrada: boolean): Promise<void> {
  revisar(await sb().from("configuracion").update({ valor: cerrada }).eq("clave", "pagina_cerrada").select("clave").single());
}

// ---------------------------------------------------------------- métricas

export type TipoActividad =
  | "ingreso" | "ver_ficha" | "ver_precio" | "descarga" | "ver_propiedad" | "ver_fotos" | "descarga_fotos" | "ver_categoria";

export interface EventoActividad {
  id: number;
  colega_id: string | null;
  colega_nombre: string;
  tipo: TipoActividad;
  desarrollo_id: string | null;
  propiedad_id: string | null;
  detalle: { nombre?: string; unidad?: string; clase?: string; archivo?: string; categoria?: string } | null;
  creado_en: string;
}

/** Lo que hicieron los colegas desde `desde` (null = todo). Se lee de a 1000 (límite de Supabase por consulta). */
export async function leerActividadColegas(desde: string | null): Promise<EventoActividad[]> {
  const todos: EventoActividad[] = [];
  for (let pag = 0; pag < 50; pag++) {
    let q = sb().from("actividad").select("id,colega_id,colega_nombre,tipo,desarrollo_id,propiedad_id,detalle,creado_en")
      .order("id", { ascending: false }).range(pag * 1000, pag * 1000 + 999);
    if (desde) q = q.gte("creado_en", desde);
    const filas = revisar(await q) as EventoActividad[];
    todos.push(...filas);
    if (filas.length < 1000) break;
  }
  return todos;
}

const CLASES: Record<string, string> = {
  brochure: "el brochure", plano: "un plano", zip: "un ZIP", imagen: "una imagen", archivo: "un archivo",
};

/** Texto simple de un evento, para el detalle de cada colega. */
export function describirEvento(a: EventoActividad): string {
  const nombre = a.detalle?.nombre || a.desarrollo_id || a.propiedad_id || "";
  switch (a.tipo) {
    case "ingreso": return "Entró a la página";
    case "ver_ficha": return `Abrió ${nombre}`;
    case "ver_precio": return `Vio el precio de la unidad ${a.detalle?.unidad || "?"} · ${nombre}`;
    case "descarga": return `Descargó ${CLASES[a.detalle?.clase ?? ""] ?? "material"} de ${nombre}${a.detalle?.archivo ? ` (${a.detalle.archivo})` : ""}`;
    case "ver_propiedad": return `Abrió la ficha de ${nombre}`;
    case "ver_fotos": return `Miró las fotos de ${nombre}`;
    case "descarga_fotos": return `Descargó fotos de ${nombre}`;
    case "ver_categoria": return a.detalle?.categoria === "comercios" ? "Entró a Locales / oficinas" : "Entró a Terceros";
  }
}

// ---------------------------------------------------------------- contactos con desarrollos (02/12/2026)

/** Qué colega tiene contacto con qué desarrollo (para pedirle listas de precios, etc.). Privado. */
export interface ContactoDesarrollo {
  id: string;
  /** Quién de ZF tiene el contacto. Puede faltar si hay link de la lista. */
  colega_id: string | null;
  /** Link a la lista de precios actualizada (o ""). */
  link: string;
  /** Uno de nuestros desarrollos, o null si es «otro». */
  desarrollo_id: string | null;
  /** Nombre de otro desarrollo / desarrollista que no está en la página. */
  otro: string;
  /** Con quién habla el colega allá. */
  contacto: string;
  notas: string;
  /** Orden dentro del desarrollo (0 = a quién pedirle primero). */
  orden: number;
  /** Última vez que le pedimos la lista («AAAA-MM-DD»). */
  ultimo_pedido: string | null;
  creado_en: string;
}

export async function listarContactos(): Promise<ContactoDesarrollo[]> {
  return revisar(await sb().from("contactos_desarrollo").select("id,colega_id,link,desarrollo_id,otro,contacto,notas,orden,ultimo_pedido,creado_en")
    .order("orden").order("creado_en")) as ContactoDesarrollo[];
}

/** Un desarrollo de la tabla de contactos: nuestro (desarrollo_id) u «otro» (nombre). */
export interface ClaveContactos { desarrollo_id: string | null; otro: string }

/**
 * Guarda de una vez los contactos de un desarrollo: las personas de ZF en orden y el link de la lista.
 * `filas` son las que ya existen para ese desarrollo: se borran las personas que se quitaron y se agregan las nuevas.
 * El link va en una fila propia, sin persona.
 */
export async function guardarContactosDesarrollo(clave: ClaveContactos, personas: readonly string[], link: string,
                                                 filas: readonly ContactoDesarrollo[]): Promise<void> {
  const desarrollo_id = clave.desarrollo_id || null;
  const otro = desarrollo_id ? "" : clave.otro.trim();
  const url = link.trim();
  if (!desarrollo_id && !otro) throw new ErrorPanel("Escribí el nombre del desarrollo.");
  if (url && !/^https?:\/\/\S+$/i.test(url)) throw new ErrorPanel("El link tiene que empezar con http:// o https:// (copialo entero desde el navegador).");
  if (url.length > 1000) throw new ErrorPanel("El link es demasiado largo.");
  const tabla = () => sb().from("contactos_desarrollo");
  const conPersona = filas.filter((f) => f.colega_id);
  const soloLink = filas.filter((f) => !f.colega_id);
  // Personas: borrar las quitadas, actualizar orden de las que siguen, agregar las nuevas.
  const quitar = conPersona.filter((f) => !personas.includes(f.colega_id!)).map((f) => f.id);
  // Si una persona aparecía dos veces, queda una sola.
  const usadas = new Set<string>();
  for (const f of conPersona) { if (personas.includes(f.colega_id!) && usadas.has(f.colega_id!)) quitar.push(f.id); usadas.add(f.colega_id!); }
  if (quitar.length) revisar(await tabla().delete().in("id", quitar));
  for (const [orden, colega_id] of personas.entries()) {
    const ya = conPersona.find((f) => f.colega_id === colega_id && !quitar.includes(f.id));
    if (ya) revisar(await tabla().update({ orden, otro, link: "" }).eq("id", ya.id).select("id").single());
    else revisar(await tabla().insert({ colega_id, desarrollo_id, otro, orden }).select("id").single());
  }
  // Link: una sola fila sin persona.
  const [primera, ...sobran] = soloLink;
  if (url) {
    if (primera) revisar(await tabla().update({ link: url, otro, orden: 0 }).eq("id", primera.id).select("id").single());
    else revisar(await tabla().insert({ colega_id: null, link: url, desarrollo_id, otro }).select("id").single());
  }
  const borrarLinks = [...(url ? sobran : soloLink)].map((f) => f.id);
  if (borrarLinks.length) revisar(await tabla().delete().in("id", borrarLinks));
}

export async function borrarContacto(id: string): Promise<void> {
  revisar(await sb().from("contactos_desarrollo").delete().eq("id", id));
}

export async function marcarPedido(id: string, fecha: string): Promise<void> {
  revisar(await sb().from("contactos_desarrollo").update({ ultimo_pedido: fecha }).eq("id", id).select("id").single());
}

// ---------------------------------------------------------------- «Ya actualicé» en Contactos (03/12/2026)

/**
 * Qué desarrollos de Contactos ya se actualizaron en esta ronda: clave de la fila («d:<id>» u «o:<nombre>») → fecha
 * («AAAA-MM-DD»). Se guarda en configuracion.contactos_actualizados (privada). Quedan marcados hasta «Desmarcar todos».
 */
export type Actualizados = Record<string, string>;
const CLAVE_ACTUALIZADOS = "contactos_actualizados";

export async function leerActualizados(): Promise<Actualizados> {
  const r = revisar(await sb().from("configuracion").select("valor").eq("clave", CLAVE_ACTUALIZADOS).maybeSingle()) as { valor: unknown } | null;
  const v = r?.valor;
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Actualizados) : {};
}

async function escribirActualizados(valor: Actualizados): Promise<void> {
  const r = await sb().from("configuracion").update({ valor }).eq("clave", CLAVE_ACTUALIZADOS).select("clave");
  if (!r.error && (r.data ?? []).length) return;
  revisar(await sb().from("configuracion").insert({ clave: CLAVE_ACTUALIZADOS, valor, publica: false }).select("clave").single());
}

/** Marca (con la fecha) o desmarca un desarrollo. Lee lo último guardado antes, para no pisar otra marca. */
export async function marcarActualizado(clave: string, fecha: string | null): Promise<Actualizados> {
  const a = { ...(await leerActualizados()) };
  if (fecha) a[clave] = fecha; else delete a[clave];
  await escribirActualizados(a);
  return a;
}

/**
 * «Última vez» que se actualizó cada desarrollo en rondas anteriores (03/12/2026): al «Desmarcar todos», las fechas de
 * las marcas pasan acá para que la columna no quede vacía. configuracion.contactos_ultima (privada).
 */
const CLAVE_ULTIMA = "contactos_ultima";

export async function leerUltimas(): Promise<Actualizados> {
  const r = revisar(await sb().from("configuracion").select("valor").eq("clave", CLAVE_ULTIMA).maybeSingle()) as { valor: unknown } | null;
  const v = r?.valor;
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Actualizados) : {};
}

/** «Desmarcar todos»: guarda las fechas en «Última vez» y empieza una ronda nueva. */
export async function desmarcarActualizados(): Promise<void> {
  const [marcas, ultimas] = await Promise.all([leerActualizados(), leerUltimas()]);
  const valor: Actualizados = { ...ultimas };
  for (const [k, fecha] of Object.entries(marcas)) if (!valor[k] || fecha > valor[k]!) valor[k] = fecha;
  const r = await sb().from("configuracion").update({ valor }).eq("clave", CLAVE_ULTIMA).select("clave");
  if (r.error || !(r.data ?? []).length) {
    revisar(await sb().from("configuracion").insert({ clave: CLAVE_ULTIMA, valor, publica: false }).select("clave").single());
  }
  await escribirActualizados({});
}

/**
 * Orden de las filas de Contactos (09/12/2026), elegido arrastrando: lista de claves («d:<id>» u «o:<nombre>»).
 * configuracion.contactos_orden (privada). Lo que no está en la lista va al final, en el orden de siempre.
 */
const CLAVE_ORDEN = "contactos_orden";

export async function leerOrdenContactos(): Promise<string[]> {
  const r = revisar(await sb().from("configuracion").select("valor").eq("clave", CLAVE_ORDEN).maybeSingle()) as { valor: unknown } | null;
  const v = r?.valor;
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
}

export async function guardarOrdenContactos(claves: readonly string[]): Promise<void> {
  const valor = [...claves];
  const r = await sb().from("configuracion").update({ valor }).eq("clave", CLAVE_ORDEN).select("clave");
  if (!r.error && (r.data ?? []).length) return;
  revisar(await sb().from("configuracion").insert({ clave: CLAVE_ORDEN, valor, publica: false }).select("clave").single());
}

// ---------------------------------------------------------------- métricas: con o sin las cuentas de ZF (02/12/2026)

export type GrupoColegas = "afuera" | "zf" | "todos";
export const GRUPOS_COLEGAS: readonly (readonly [GrupoColegas, string])[] = [
  ["afuera", "Colegas de afuera (sin los de ZF)"], ["zf", "Solo los de ZF"], ["todos", "Todos"],
];
const CLAVE_GRUPO = "zf-metricas-grupo";

/** Qué colegas se miden en las métricas. Por defecto, los de afuera. Se recuerda en esta computadora. */
export function leerGrupoGuardado(): GrupoColegas {
  try {
    const v = localStorage.getItem(CLAVE_GRUPO);
    if (v === "afuera" || v === "zf" || v === "todos") return v;
  } catch { /* sin almacenamiento */ }
  return "afuera";
}
export function guardarGrupo(g: GrupoColegas): void {
  try { localStorage.setItem(CLAVE_GRUPO, g); } catch { /* sin almacenamiento */ }
}

/**
 * Devuelve si un registro (por el colega que tiene anotado) entra en el grupo elegido.
 * Lo que no tiene colega (p. ej. una visita que vino por Instagram) cuenta como «de afuera».
 */
export function filtroGrupo(grupo: GrupoColegas, colegas: readonly { id: string; de_zf?: boolean }[]) {
  const zf = new Set(colegas.filter((c) => c.de_zf).map((c) => c.id));
  return {
    cantidadZF: zf.size,
    pasa: (id: string | null | undefined): boolean =>
      grupo === "todos" ? true : grupo === "zf" ? !!id && zf.has(id) : !id || !zf.has(id),
  };
}
