import { cpSync, createReadStream, existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

const RAIZ = fileURLToPath(new URL(".", import.meta.url));

/**
 * Las carpetas `media/` y `datos/` viven en la raíz del repositorio (fase 2) y NO se copian
 * dentro del código fuente. Este complemento:
 *   - en desarrollo (`npm run dev`) las sirve tal cual desde la raíz;
 *   - al compilar (`npm run build`) las copia a `dist/` para publicar.
 * Así hay una sola copia de cada imagen en el repositorio.
 */
const CARPETAS_PUBLICAS = ["media", "datos"] as const;
const TIPOS: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".json": "application/json; charset=utf-8",
};

function contenidoRaiz(): Plugin {
  return {
    name: "zf-contenido-raiz",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const ruta = decodeURIComponent((req.url ?? "").split("?")[0] ?? "");
        const carpeta = CARPETAS_PUBLICAS.find((c) => ruta.startsWith(`/${c}/`));
        if (!carpeta) return next();
        const archivo = normalize(join(RAIZ, ruta));
        const base = resolve(RAIZ, carpeta) + sep;
        const tipo = TIPOS[extname(archivo).toLowerCase()];
        if (!archivo.startsWith(base) || !tipo || !existsSync(archivo) || !statSync(archivo).isFile()) {
          res.statusCode = 404;
          res.end("No encontrado");
          return;
        }
        res.setHeader("Content-Type", tipo);
        createReadStream(archivo).pipe(res);
      });
    },
    // Si la página lee de Supabase, no tiene sentido pedir por adelantado el JSON local.
    transformIndexHtml(html) {
      return process.env.VITE_FUENTE_DATOS === "supabase"
        ? html.replace(/<link rel="preload"[^>]*desarrollos\.json[^>]*>\s*/, "")
        : html;
    },
    closeBundle() {
      for (const c of CARPETAS_PUBLICAS) {
        // Con Supabase, los datos viejos (con precios) NO se publican: con «Página cerrada» quedarían a la vista.
        if (c === "datos" && process.env.VITE_FUENTE_DATOS === "supabase") continue;
        cpSync(resolve(RAIZ, c), resolve(RAIZ, "dist", c), { recursive: true });
      }
      mapaParaClientes();
    },
  };
}

/**
 * /mapa (link para clientes, 03/12/2026): WhatsApp y las redes leen el título y la descripción del HTML sin
 * ejecutar la página. Para que la vista previa del link sea neutra (sin «ZF Propiedades»), se publica una copia
 * de index.html como dist/mapa.html con otro título, descripción e imagen. Cloudflare Pages la sirve en /mapa
 * (también con ?d=<id>); la aplicación es la misma.
 */
const MAPA_TITULO = "Ubicaciones de desarrollos en Córdoba";
const MAPA_DESCRIPCION = "Mapa con la ubicación de cada desarrollo. Tocá un pin para ver la foto, la fecha de posesión y cómo llegar.";

function mapaParaClientes() {
  const origen = resolve(RAIZ, "dist", "index.html");
  if (!existsSync(origen)) return;
  const html = readFileSync(origen, "utf8");
  const meta = [
    `<title>${MAPA_TITULO}</title>`,
    `<meta name="description" content="${MAPA_DESCRIPCION}">`,
    `<meta name="robots" content="noindex">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:title" content="${MAPA_TITULO}">`,
    `<meta property="og:description" content="${MAPA_DESCRIPCION}">`,
    `<meta property="og:image" content="https://colegaszf.pages.dev/mapa-vista.jpg">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta name="twitter:card" content="summary_large_image">`,
  ].join("\n");
  const salida = html
    .replace(/<title>[^<]*<\/title>/, "")
    .replace(/<meta name="description"[^>]*>/, "")
    .replace(/<link rel="icon"[^>]*>/, '<link rel="icon" href="data:,">')
    .replace("</head>", `${meta}\n</head>`);
  writeFileSync(resolve(RAIZ, "dist", "mapa.html"), salida);
}

export default defineConfig({
  root: resolve(RAIZ, "web"),
  // .env.local vive en la raíz del proyecto. Vite solo pasa a la página las variables VITE_*
  // (la URL y la clave pública); las secretas nunca llegan al navegador.
  envDir: RAIZ,
  base: "/",
  publicDir: resolve(RAIZ, "web", "public"),
  plugins: [react(), contenidoRaiz()],
  // MapLibre sin pre-empaquetar en desarrollo: así el puente con Leaflet usa la misma copia y encuentra su «worker»
  // (en la versión publicada no hace falta: ahí hay una sola copia).
  optimizeDeps: { exclude: ["maplibre-gl"] },
  build: {
    outDir: resolve(RAIZ, "dist"),
    emptyOutDir: true,
    target: "es2020",
    sourcemap: false,
  },
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
});
