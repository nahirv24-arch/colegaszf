/**
 * «Cuenta de la lista» (23/12/2026): algunos constructores no pasan el precio al 100% y hay que dividirlo o
 * multiplicarlo antes de cargarlo. Es un dato del panel: no se publica ni lo ven los colegas.
 */
export type OperacionLista = "dividir" | "multiplicar" | "ninguna" | "nota";

export interface CuentaLista {
  readonly op: OperacionLista;
  /** Número tal cual se escribió («0,6»). Vacío si no hay que dividir ni multiplicar. */
  readonly numero: string;
  readonly nota: string;
}

/** «0,6», «0.6», «1,05» o «60%» → número. null si no se entiende o no es mayor que cero. */
export function leerFactor(texto: string): number | null {
  const t = texto.trim().replace(/\s+/g, "");
  const m = /^(\d*[.,]?\d+)(%?)$/.exec(t);
  if (!m) return null;
  const n = Number(m[1]!.replace(",", ".")) / (m[2] ? 100 : 1);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Precio como viene en la lista: «USD 78.474», «78474», «$ 1.234.567,50», «78,474.00». null si no se entiende. */
export function leerPrecio(texto: string): number | null {
  let t = texto.replace(/u\$[sd]|us[d$]|ars|[$\s]/gi, "");
  if (!/^\d[\d.,]*$/.test(t)) return null;
  // El último separador con 1 o 2 cifras detrás son los centavos; los demás separan miles.
  const m = /[.,](\d{1,2})$/.exec(t);
  const centavos = m ? m[1]! : "";
  if (m) t = t.slice(0, m.index);
  if (!/^\d+$/.test(t) && !/^\d{1,3}([.,]\d{3})+$/.test(t)) return null;
  const n = Number(`${t.replace(/[.,]/g, "")}.${centavos || "0"}`);
  return Number.isFinite(n) && n > 0 ? n : null;
}

const enPesos = (texto: string): boolean => /\$|ars/i.test(texto) && !/u\$|us/i.test(texto);

/** Resultado redondeado y con el mismo formato que usan las tablas («USD 130.790»). null si falta algo. */
export function aplicarCuenta(cuenta: CuentaLista, precioLista: string): string | null {
  const precio = leerPrecio(precioLista);
  const factor = leerFactor(cuenta.numero);
  if (precio === null || factor === null) return null;
  if (cuenta.op !== "dividir" && cuenta.op !== "multiplicar") return null;
  // Se corrige el error de coma flotante antes de redondear.
  const r = Math.round(Number((cuenta.op === "dividir" ? precio / factor : precio * factor).toFixed(6)));
  return `${enPesos(precioLista) ? "$" : "USD"} ${String(r).replace(/\B(?=(\d{3})+$)/g, ".")}`;
}

/** «Dividir por 0,6», para mostrar. */
export function textoCuenta(c: CuentaLista): string {
  const n = c.numero.trim().replace(".", ",");
  if (c.op === "dividir") return `Dividir por ${n}`;
  if (c.op === "multiplicar") return `Multiplicar por ${n}`;
  return c.op === "ninguna" ? "Sin cuenta: el precio se carga tal cual" : "Cuenta especial";
}
