import { useState, type FormEvent } from "react";
import { aplicarCuenta, leerFactor, leerPrecio, textoCuenta, type CuentaLista, type OperacionLista } from "../../utilidades/cuentaLista";
import { mensajeError } from "../servicio";
import { guardarCuentaLista } from "../servicioCuentaLista";
import { Modal, useAvisos } from "../ui";

const OPCIONES: readonly (readonly [OperacionLista, string])[] = [
  ["dividir", "Dividir por…"], ["multiplicar", "Multiplicar por…"],
  ["ninguna", "Ninguna: el precio se carga tal cual"], ["nota", "Otra cuenta (la explico en la nota)"],
];
const conNumero = (op: OperacionLista) => op === "dividir" || op === "multiplicar";

/** Hace la cuenta: se escribe el precio de la lista y muestra el que hay que cargar. */
export function CalculadoraLista({ cuenta, onUsar }: { readonly cuenta: CuentaLista; readonly onUsar?: (precio: string) => void }) {
  const avisar = useAvisos();
  const [precio, setPrecio] = useState("");
  const resultado = aplicarCuenta(cuenta, precio);
  if (!conNumero(cuenta.op)) return null;
  const usar = async () => {
    if (!resultado) return;
    if (onUsar) { onUsar(resultado); return; }
    try { await navigator.clipboard.writeText(resultado); avisar("ok", `Copiado: ${resultado}`); }
    catch { avisar("error", "No se pudo copiar. Seleccioná el precio y copialo a mano."); }
  };
  return (
    <div className="adm-cl-calc">
      <label className="adm-campo"><span>Precio que dice la lista</span>
        <input type="text" inputMode="decimal" placeholder="Ej.: 78.474" value={precio} onChange={(e) => setPrecio(e.target.value)}
               onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void usar(); } }} /></label>
      <div className="adm-cl-res" aria-live="polite"><span>Precio para cargar</span>
        <b>{resultado ?? (precio.trim() && leerPrecio(precio) === null ? "No entiendo ese precio" : "—")}</b></div>
      <button type="button" className="adm-btn chico" disabled={!resultado} onClick={() => void usar()}>{onUsar ? "Poner en Precio" : "Copiar"}</button>
    </div>
  );
}

/** Recuadro arriba de las unidades: qué cuenta hay que hacer con la lista de este desarrollo. */
export function CuentaDeLista({ desarrolloId, nombre, cuenta, onGuardada }: {
  readonly desarrolloId: string; readonly nombre: string; readonly cuenta: CuentaLista | null; readonly onGuardada: () => void;
}) {
  const [editando, setEditando] = useState(false);
  const hayCuenta = !!cuenta && cuenta.op !== "ninguna";
  return (
    <section className={hayCuenta ? "adm-cl adm-cl-ojo" : "adm-cl"} aria-label="Cuenta de la lista de precios">
      <div className="adm-cl-cab">
        <div>
          <span className="adm-cl-rot">Cuenta de la lista · los colegas no la ven</span>
          {cuenta ? <b className="adm-cl-que">{textoCuenta(cuenta)}</b>
            : <span className="adm-ayuda">¿Hay que hacer alguna cuenta con los precios de este desarrollo antes de cargarlos? Anotala acá.</span>}
          {cuenta?.nota ? <p className="adm-cl-nota">{cuenta.nota}</p> : null}
        </div>
        <button type="button" className="adm-btn chico" onClick={() => setEditando(true)}>{cuenta ? "Cambiar" : "Anotar la cuenta"}</button>
      </div>
      {cuenta ? <CalculadoraLista key={`${desarrolloId}-${cuenta.op}-${cuenta.numero}`} cuenta={cuenta} /> : null}
      <Modal titulo={`Cuenta de la lista · ${nombre}`} abierta={editando} onCerrar={() => setEditando(false)} ancho={560}>
        <EditorCuenta desarrolloId={desarrolloId} cuenta={cuenta} onCerrar={() => setEditando(false)}
                      onGuardada={() => { setEditando(false); onGuardada(); }} />
      </Modal>
    </section>
  );
}

function EditorCuenta({ desarrolloId, cuenta, onCerrar, onGuardada }: {
  readonly desarrolloId: string; readonly cuenta: CuentaLista | null; readonly onCerrar: () => void; readonly onGuardada: () => void;
}) {
  const avisar = useAvisos();
  const [op, setOp] = useState<OperacionLista>(cuenta?.op ?? "dividir");
  const [numero, setNumero] = useState(cuenta?.numero ?? "");
  const [nota, setNota] = useState(cuenta?.nota ?? "");
  const [guardando, setGuardando] = useState(false);
  const nueva: CuentaLista = { op, numero: conNumero(op) ? numero.trim() : "", nota: nota.trim() };
  const ejemplo = aplicarCuenta(nueva, "100.000");
  const numeroMal = conNumero(op) && !!numero.trim() && leerFactor(numero) === null;
  const lista = conNumero(op) ? leerFactor(numero) !== null : op === "ninguna" || !!nota.trim();

  const guardar = async (c: CuentaLista | null, ok: string) => {
    setGuardando(true);
    try { await guardarCuentaLista(desarrolloId, c); avisar("ok", ok); onGuardada(); }
    catch (e) { avisar("error", mensajeError(e)); setGuardando(false); }
  };

  return (
    <form className="adm-form" onSubmit={(e: FormEvent) => { e.preventDefault(); if (lista) void guardar(nueva, "Cuenta guardada."); }}>
      <div className="adm-dos">
        <label className="adm-campo"><span>¿Qué hay que hacer con el precio?</span>
          <select value={op} onChange={(e) => setOp(e.target.value as OperacionLista)}>
            {OPCIONES.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
        {conNumero(op) ? (
          <label className="adm-campo"><span>Número</span>
            <input type="text" inputMode="decimal" placeholder="Ej.: 0,6" value={numero} aria-invalid={numeroMal} onChange={(e) => setNumero(e.target.value)} />
            {numeroMal ? <small>Escribí solo el número, por ejemplo 0,6.</small> : null}</label>
        ) : null}
      </div>
      {ejemplo ? <p className="adm-cl-ej">Si la lista dice <b>USD 100.000</b>, vas a cargar <b>{ejemplo}</b>. ¿Es así?</p> : null}
      <label className="adm-campo"><span>Nota {op === "nota" ? "" : "(opcional)"}</span>
        <textarea rows={3} value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Ej.: la lista trae solo el 60% de entrega. Las cocheras no llevan cuenta." /></label>
      <div className="adm-acciones">
        {cuenta ? <button type="button" className="adm-btn texto-peligro" disabled={guardando} onClick={() => void guardar(null, "Cuenta borrada.")}>Borrar</button> : null}
        <button type="button" className="adm-btn" disabled={guardando} onClick={onCerrar}>Cancelar</button>
        <button type="submit" className="adm-btn primario" disabled={guardando || !lista}>{guardando ? "Guardando…" : "Guardar"}</button>
      </div>
    </form>
  );
}
