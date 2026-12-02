import { lazy, Suspense } from "react";
import { Navigate, Outlet, Route, Routes } from "react-router";
import { BarraNavegacion, BotonArriba } from "../componentes/Navegacion";
import { PaginaCategoria } from "../paginas/PaginaCategoria";
import { PaginaPublica } from "../paginas/PaginaPublica";
import { ProveedorDatos } from "../servicios/contexto";
import { ProveedorCuenta } from "../servicios/cuenta";

/** El panel se carga en archivos aparte: los colegas nunca descargan su código. */
const AdminApp = lazy(() => import("../admin/AdminApp"));
/** El mapa para clientes también va aparte: no pide usuario y no carga el resto de la página. */
const PaginaMapa = lazy(() => import("../paginas/PaginaMapa").then((m) => ({ default: m.PaginaMapa })));

/**
 * Rutas de la aplicación.
 *   /              página pública (la ficha se elige con "#id", compatible con los links viejos)
 *   /index.html    igual que "/"
 *   /terceros      propiedades de terceros   /comercios   locales comerciales / oficinas
 *   /desarrollos   lleva a la grilla del inicio ("/#desarrollos")
 *   /mapa          solo el mapa de los desarrollos, sin usuario (para pasárselo a un cliente)
 *   /admin/*       panel privado (inicio de sesión obligatorio; los permisos los controla Supabase)
 *   cualquier otra → inicio
 * Las páginas públicas comparten los datos: se descargan una sola vez al entrar.
 * Con «Página cerrada» (panel → Configuración), primero piden usuario y contraseña (ProveedorCuenta).
 */
export function Rutas() {
  return (
    <Routes>
      <Route element={<ProveedorCuenta><ProveedorDatos><BarraNavegacion /><Outlet /><BotonArriba /></ProveedorDatos></ProveedorCuenta>}>
        <Route path="/" element={<PaginaPublica />} />
        <Route path="/index.html" element={<PaginaPublica />} />
        <Route path="/terceros" element={<PaginaCategoria key="terceros" clave="terceros" />} />
        <Route path="/comercios" element={<PaginaCategoria key="comercios" clave="comercios" />} />
      </Route>
      <Route path="/desarrollos" element={<Navigate to={{ pathname: "/", hash: "desarrollos" }} replace />} />
      <Route path="/mapa" element={<Suspense fallback={null}><PaginaMapa /></Suspense>} />
      <Route path="/admin/*" element={<Suspense fallback={null}><AdminApp /></Suspense>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
