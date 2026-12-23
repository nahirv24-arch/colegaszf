import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { cerrarSesion } from "../servicios/auth";
import { useSesion } from "./sesion";
import { useConfirmar } from "./ui";

/** El aviso «Entorno de prueba» solo aparece si el panel está conectado al proyecto de prueba de Supabase. */
const ES_PRUEBA = String(import.meta.env.VITE_SUPABASE_URL ?? "").includes("xwstxvbcfdizrhezulxl");

/** Recuerda en esta computadora si el menú quedó retraído. */
const CLAVE_MENU = "zf-panel-menu-retraido";
function leerRetraido(): boolean {
  try { return localStorage.getItem(CLAVE_MENU) === "1"; } catch { return false; }
}

const MENU = [
  { a: "/admin", texto: "Dashboard", icono: "M4 13h6V4H4zm0 7h6v-5H4zm10 0h6v-9h-6zm0-16v5h6V4z", fin: true },
  { a: "/admin/desarrollos", texto: "Desarrollos", icono: "M4 21V8l8-5 8 5v13h-6v-6h-4v6z" },
  { a: "/admin/terceros", texto: "Terceros", icono: "M7.5 16.5a4.5 4.5 0 1 1 4.24-6H22v3h-2v2.5h-3V13.5h-5.26a4.5 4.5 0 0 1-4.24 3zm0-2.4a2.1 2.1 0 1 0 0-4.2 2.1 2.1 0 0 0 0 4.2z" },
  { a: "/admin/comercios", texto: "Locales / oficinas", icono: "M3.5 4h17l1.5 5.5c0 1.7-1.3 3-3 3-1.2 0-2.2-.7-2.7-1.6-.5 1-1.5 1.6-2.6 1.6h-.4c-1.1 0-2.1-.6-2.6-1.6-.5.9-1.5 1.6-2.7 1.6-1.7 0-3-1.3-3-3zM4 14.2c.6.2 1.3.3 2 .3V21h4.5v-4.5h3V21H18v-6.5c.7 0 1.4-.1 2-.3V21h1v1H3v-1h1z" },
  { a: "/admin/colegas", texto: "Colegas", icono: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zm7.5 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 20c0-3.3 3.1-6 7-6s7 2.7 7 6zm15.2 0c0-2.2-.9-4.2-2.4-5.6.6-.2 1.1-.3 1.7-.3 3.2 0 5.5 2.4 5.5 5.9z" },
  { a: "/admin/metricas", texto: "Métricas de colegas", icono: "M4 20V10h3v10zm6.5 0V4h3v16zM17 20v-7h3v7z" },
  { a: "/admin/unidades", texto: "Unidades disponibles", icono: "M4 5h16v3H4zm0 5.5h16v3H4zM4 16h16v3H4z" },
  { a: "/admin/multimedia", texto: "Material multimedia", icono: "M4 5h16v14H4zm2 11h12l-4-5-3 4-2-2z" },
  { a: "/admin/configuracion", texto: "Configuración", icono: "M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM10.6 2h2.8l.5 2.6 1.9.8 2.2-1.5 2 2-1.5 2.2.8 1.9 2.6.5v2.8l-2.6.5-.8 1.9 1.5 2.2-2 2-2.2-1.5-1.9.8-.5 2.6h-2.8l-.5-2.6-1.9-.8-2.2 1.5-2-2 1.5-2.2-.8-1.9L2 13.4v-2.8l2.6-.5.8-1.9-1.5-2.2 2-2 2.2 1.5 1.9-.8z" },
] as const;

/** Título de la sección según la dirección. */
function tituloDe(path: string): string {
  if (path === "/admin" || path === "/admin/") return "Resumen general";
  if (path.startsWith("/admin/actividad")) return "Historial de actividad";
  if (path.startsWith("/admin/desarrollos/contactos")) return "Desarrollos · Contactos";
  if (path.startsWith("/admin/desarrollos/nuevo")) return "Nuevo desarrollo";
  if (path.startsWith("/admin/desarrollos/")) return "Desarrollo";
  if (path.startsWith("/admin/terceros/nuevo")) return "Nueva propiedad de terceros";
  if (path.startsWith("/admin/terceros/")) return "Propiedad de terceros";
  if (path.startsWith("/admin/comercios/nuevo")) return "Nuevo local u oficina";
  if (path.startsWith("/admin/comercios/")) return "Local u oficina";
  const m = [...MENU].reverse().find((x) => path === x.a || path.startsWith(`${x.a}/`));
  return m?.texto ?? "Panel";
}

/** Estructura del panel: menú lateral + encabezado + contenido. */
export function Diseno() {
  const { estado } = useSesion();
  const loc = useLocation();
  const navegar = useNavigate();
  const confirmar = useConfirmar();
  const [menuAbierto, setMenuAbierto] = useState(false);
  useEffect(() => { setMenuAbierto(false); }, [loc.pathname]);
  const [retraido, setRetraido] = useState(leerRetraido);
  const cambiarRetraido = () => {
    const nuevo = !retraido;
    setRetraido(nuevo);
    try { localStorage.setItem(CLAVE_MENU, nuevo ? "1" : "0"); } catch { /* sin almacenamiento: vale solo por ahora */ }
  };

  const salir = async () => {
    if (!(await confirmar({ titulo: "Cerrar sesión", mensaje: "¿Querés salir del panel en este navegador?", confirmar: "Cerrar sesión" }))) return;
    await cerrarSesion();
    navegar("/admin/ingresar", { replace: true });
  };

  return (
    <div className={`adm${menuAbierto ? " adm-menu-abierto" : ""}${retraido ? " adm-retraido" : ""}`}>
      <a className="adm-saltar" href="#adm-contenido">Saltar al contenido</a>
      <aside className="adm-lateral" aria-label="Menú del panel">
        <button type="button" className="adm-retraer" onClick={cambiarRetraido} aria-expanded={!retraido}
                aria-label={retraido ? "Abrir el menú" : "Retraer el menú"} title={retraido ? "Abrir el menú" : "Retraer el menú"}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
        </button>
        <div className="adm-marca">
          <img src="/media/general/logo.png" alt="" onError={(e) => { e.currentTarget.style.display = "none"; }} />
          <div><b>ZF Propiedades</b><span>Material para colegas</span></div>
        </div>
        <nav>
          {MENU.map((m) => (
            <NavLink key={m.a} to={m.a} title={retraido ? m.texto : undefined} end={"fin" in m} className={({ isActive }) => (isActive ? "activo" : undefined)}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d={m.icono} /></svg><span className="adm-menu-texto">{m.texto}</span>
            </NavLink>
          ))}
        </nav>
        <div className="adm-cuenta">
          <span className="adm-cuenta-rot">Sesión iniciada</span>
          <span className="adm-cuenta-email">{estado.tipo === "admin" ? estado.email : ""}</span>
          <div className="adm-cuenta-acc">
            <a href="/" target="_blank" rel="noopener">Ver página pública ↗</a>
            <button type="button" onClick={salir}>Cerrar sesión</button>
          </div>
        </div>
      </aside>
      <div className="adm-principal">
        <header className="adm-cabecera">
          <button type="button" className="adm-hamburguesa" aria-label="Abrir menú" aria-expanded={menuAbierto}
                  onClick={() => setMenuAbierto(!menuAbierto)}><span /><span /><span /></button>
          <h1>{tituloDe(loc.pathname)}</h1>
          {ES_PRUEBA ? <span className="adm-entorno" title="Los cambios se guardan en el proyecto de prueba de Supabase">Entorno de prueba</span> : null}
        </header>
        <main id="adm-contenido" className="adm-contenido" tabIndex={-1}>
          <Outlet />
        </main>
      </div>
      {menuAbierto ? <button type="button" className="adm-velo" aria-label="Cerrar menú" onClick={() => setMenuAbierto(false)} /> : null}
    </div>
  );
}
