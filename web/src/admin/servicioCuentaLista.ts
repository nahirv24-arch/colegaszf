/** «Cuenta de la lista» por desarrollo. configuracion.cuentas_lista (privada, solo administración); la crea el panel. */
import { obtenerSupabase } from "../servicios/supabase";
import type { CuentaLista } from "../utilidades/cuentaLista";
import { ErrorPanel, mensajeError } from "./servicio";

export type CuentasLista = Record<string, CuentaLista>;
const CLAVE = "cuentas_lista";
const tabla = () => obtenerSupabase().from("configuracion");

export async function leerCuentasLista(): Promise<CuentasLista> {
  const r = await tabla().select("valor").eq("clave", CLAVE).maybeSingle();
  if (r.error) throw new ErrorPanel(mensajeError(r.error));
  const v = (r.data as { valor: unknown } | null)?.valor;
  return v && typeof v === "object" && !Array.isArray(v) ? (v as CuentasLista) : {};
}

/** Guarda (o borra, con null) la cuenta de un desarrollo. Lee lo último antes, para no pisar las de los demás. */
export async function guardarCuentaLista(desarrolloId: string, cuenta: CuentaLista | null): Promise<void> {
  const valor = { ...(await leerCuentasLista()) };
  if (cuenta) valor[desarrolloId] = cuenta; else delete valor[desarrolloId];
  const r = await tabla().update({ valor }).eq("clave", CLAVE).select("clave");
  if (r.error) throw new ErrorPanel(mensajeError(r.error));
  if ((r.data ?? []).length) return;
  const n = await tabla().insert({ clave: CLAVE, valor, publica: false }).select("clave").single();
  if (n.error) throw new ErrorPanel(mensajeError(n.error));
}
