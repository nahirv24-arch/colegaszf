/**
 * Ordenar agarrando los puntitos (⠿) y arrastrando (15/12/2026): reemplaza las flechitas en todo el panel.
 * Anda con mouse y con el dedo, sin librerías. Con teclado: flechas sobre los puntitos enfocados.
 * Cada elemento que se puede mover lleva `data-orden={id}` y el contenedor, `ref={o.contenedor}`.
 */
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as EventoPuntero, type ReactNode } from "react";

export interface Arrastre { mover: (x: number, y: number) => void; soltar: () => void }

/** Cerca del borde de arriba o de abajo, la pantalla (o la lista con barra propia) se desplaza sola. */
const BORDE = 70;
/** Alto de la franja fija del título del panel, que tapa el borde de arriba. */
const TITULO = 70;
function desplazar(desde: HTMLElement | null, y: number, ms: number): boolean {
  for (let el = desde; el; el = el.parentElement) {
    const pagina = el === document.documentElement || el === document.body;
    if (!pagina && (el.scrollHeight <= el.clientHeight + 1 || !/auto|scroll/.test(getComputedStyle(el).overflowY))) continue;
    const s = pagina ? (document.scrollingElement ?? document.documentElement) : el;
    const r = pagina ? { top: TITULO, bottom: innerHeight } : el.getBoundingClientRect();
    const arriba = Math.max(0, r.top), abajo = Math.min(innerHeight, r.bottom);
    const paso = y < arriba + BORDE ? -(arriba + BORDE - y) : y > abajo - BORDE ? y - (abajo - BORDE) : 0;
    if (paso) {
      const antes = s.scrollTop;
      // «instant»: la página tiene desplazamiento suave y, cuadro a cuadro, casi no avanzaría.
      s.scrollBy({ top: Math.max(-1.1, Math.min(1.1, paso / 60)) * ms, behavior: "instant" });
      if (s.scrollTop !== antes) return true;
    }
    if (pagina) return false;
  }
  return false;
}

/**
 * Mientras se arrastra, escucha en toda la ventana. Así no se pierde al soltar aunque la fila cambie de lugar en la
 * pantalla (si no, el navegador a veces «suelta» la fila y queda trabada).
 */
export function useArrastre(activo: boolean, manejo: { readonly current: Arrastre }, contenedor: { readonly current: HTMLElement | null }) {
  useEffect(() => {
    if (!activo) return;
    let x = 0, y = 0, hubo = false, cuadro = 0;
    const mv = (e: PointerEvent) => { x = e.clientX; y = e.clientY; hubo = true; manejo.current.mover(x, y); };
    const up = () => manejo.current.soltar();
    let antes = performance.now();
    const ciclo = () => {
      const ahora = performance.now();
      const ms = Math.min(100, ahora - antes); // la velocidad depende del tiempo, no de los cuadros
      antes = ahora;
      if (hubo && desplazar(contenedor.current, y, ms)) manejo.current.mover(x, y);
      cuadro = requestAnimationFrame(ciclo);
    };
    cuadro = requestAnimationFrame(ciclo);
    window.addEventListener("pointermove", mv);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      cancelAnimationFrame(cuadro);
      window.removeEventListener("pointermove", mv);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, [activo, manejo, contenedor]);
}

const iguales = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

interface Opciones {
  /** Orden actual. */
  readonly ids: readonly string[];
  /** Se llama al soltar, solo si el orden cambió. Si devuelve false (no se pudo guardar), vuelve al orden anterior. */
  readonly alSoltar: (ids: string[]) => void | Promise<boolean | void>;
  /** Miniaturas en varias columnas (si no, es una lista o una tabla). */
  readonly grilla?: boolean;
  readonly bloqueado?: boolean;
}

export interface Ordenador {
  /** Orden para mostrar (cambia mientras se arrastra). */
  readonly orden: readonly string[];
  /** El que se está moviendo. */
  readonly moviendo: string | null;
  readonly contenedor: (el: HTMLElement | null) => void;
  /** Los puntitos. */
  readonly asa: (id: string, nombre: string) => ReactNode;
  /** Opcional: con el mouse se puede agarrar también desde cualquier parte del elemento. */
  readonly area: (id: string) => {
    onPointerDown: (e: EventoPuntero<HTMLElement>) => void; onDragStart: (e: { preventDefault: () => void }) => void;
  };
}

export function useOrdenar({ ids, alSoltar, grilla = false, bloqueado = false }: Opciones): Ordenador {
  const caja = useRef<HTMLElement | null>(null);
  const contenedor = useCallback((el: HTMLElement | null) => { caja.current = el; }, []);
  const [vivo, setVivo] = useState<readonly string[] | null>(null);
  const [moviendo, setMoviendo] = useState<string | null>(null);
  /** Apretado pero todavía sin mover (agarrado desde el elemento, no desde los puntitos). */
  const [previo, setPrevio] = useState<{ id: string; x: number; y: number } | null>(null);
  const ultimo = useRef<readonly string[]>(ids);

  // Si la lista cambia (se guardó, se agregó o se quitó algo), manda la lista.
  const clave = JSON.stringify(ids);
  const [claveAntes, setClaveAntes] = useState(clave);
  if (clave !== claveAntes) { setClaveAntes(clave); setVivo(null); setMoviendo(null); setPrevio(null); }
  const orden = clave === claveAntes ? (vivo ?? ids) : ids;

  const poner = (n: readonly string[]) => { if (!iguales(n, ultimo.current)) { ultimo.current = n; setVivo(n); } };
  const guardar = (n: readonly string[]) => {
    if (iguales(n, ids)) { setVivo(null); return; }
    void Promise.resolve(alSoltar([...n])).then((ok) => { if (ok === false) setVivo(null); });
  };
  const empezar = (id: string) => { ultimo.current = orden; setMoviendo(id); };

  const mover = (x: number, y: number) => {
    let id = moviendo;
    if (!id && previo) {
      if (Math.hypot(x - previo.x, y - previo.y) < 6) return;
      id = previo.id;
      empezar(id);
    }
    if (!id || !caja.current) return;
    const otros = [...caja.current.querySelectorAll<HTMLElement>("[data-orden]")].filter((el) => el.dataset.orden !== id);
    // Va justo antes del primero que queda después del puntero (en las miniaturas: de izquierda a derecha, renglón por renglón).
    const sig = otros.find((el) => {
      const r = el.getBoundingClientRect();
      return grilla ? y < r.top || (y <= r.bottom && x < r.left + r.width / 2) : y < r.top + r.height / 2;
    })?.dataset.orden;
    const base = ultimo.current.filter((c) => c !== id);
    const i = sig === undefined ? base.length : base.indexOf(sig);
    poner([...base.slice(0, i), id, ...base.slice(i)]);
  };
  const soltar = () => {
    setPrevio(null);
    if (!moviendo) return;
    setMoviendo(null);
    if (previo) {
      // Se arrastró desde la imagen: que el «clic» al soltar no la abra.
      const frenar = (e: MouseEvent) => { e.preventDefault(); e.stopPropagation(); };
      window.addEventListener("click", frenar, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", frenar, { capture: true }), 0);
    }
    guardar(ultimo.current);
  };
  const manejo = useRef<Arrastre>({ mover, soltar });
  manejo.current = { mover, soltar };
  useArrastre(!!moviendo || !!previo, manejo, caja);

  const conTecla = (e: KeyboardEvent, id: string) => {
    const d = e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : 0;
    if (!d || bloqueado) return;
    e.preventDefault();
    const i = orden.indexOf(id), j = i + d;
    if (j < 0 || j >= orden.length) return;
    const n = [...orden];
    [n[i], n[j]] = [n[j]!, n[i]!];
    ultimo.current = n;
    setVivo(n);
    guardar(n);
  };

  return {
    orden, moviendo, contenedor,
    asa: (id, nombre) => (
      <button type="button" className={moviendo === id ? "adm-asa agarrada" : "adm-asa"} aria-disabled={bloqueado || undefined}
              title="Agarrá los puntitos y arrastrá para cambiarlo de lugar" aria-label={`Mover ${nombre} (con teclado: flechas)`}
              onPointerDown={(e) => {
                if (e.button !== 0 || bloqueado) return;
                e.preventDefault(); e.stopPropagation();
                empezar(id);
              }}
              onKeyDown={(e) => conTecla(e, id)}>⠿</button>
    ),
    area: (id) => ({
      onPointerDown: (e) => {
        if (e.button !== 0 || bloqueado || e.pointerType === "touch") return;
        if ((e.target as HTMLElement).closest("button:not(.adm-mini-img), label, input, select, a")) return;
        setPrevio({ id, x: e.clientX, y: e.clientY });
      },
      onDragStart: (e) => e.preventDefault(),
    }),
  };
}

/** Lo mismo como componente, para usarlo dentro de una sección o de una lista de secciones. */
export function Ordenable({ children, ...opciones }: Opciones & { readonly children: (o: Ordenador) => ReactNode }) {
  return <>{children(useOrdenar(opciones))}</>;
}
