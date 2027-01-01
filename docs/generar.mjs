const descriptions = `Catálogo e importación
library Listar libros por actividad con tiempo y número de marcas.
import_books Elegir archivos o carpeta, informar del progreso e importar.
details Recuperar las fichas ligeras desde summaries.
load_cover Leer la portada incluida en la ficha de un libro.
catalog Guardar los datos de la ficha en JSON.
update Escribir posición, total y favorito.
forget Retirar la copia local y el registro del libro.
shelves Listar colecciones manuales.
create_shelf Crear una colección por nombre.
delete_shelf Eliminar la colección y retirar sus asociaciones.
compare_books Comparar libros candidatos a duplicados.
batch_catalog Aplicar cambios de ficha en lote.
%
Lectura y cuaderno
book_range Consultar longitud y versión o pedir un intervalo de bytes.
read_book Obtener el archivo completo del libro.
epub_spot Consultar o guardar la posición relativa del capítulo.
reading_time Registrar tiempo de lectura por libro.
activity Consultar actividad para estadísticas.
marks Recuperar las marcas de un libro.
mark Guardar o retirar una marca identificada por uid.
highlight Buscar un fragmento destacado para Inicio.
notebook Listar las marcas de todos los libros.
export_notes Escribir el contenido de las notas en un archivo.
export_obsidian Exportar notas por libro a una carpeta elegida.
%
Perfiles y almacenamiento
preferences Consultar el perfil, los directorios y los ajustes.
folder_setting Configurar ubicaciones del perfil.
choose_profile Transferir el control al perfil elegido o crear uno.
backup Guardar una copia de la base activa.
offline Consultar y gestionar copias sin conexión.
audit_library Revisar rutas y huellas de la biblioteca.
relink Seleccionar otra ruta para una ficha existente.
maintain Revisar carpetas y sincronizar el avance básico.
sync_profile Intercambiar los cambios del perfil ampliado.
%
Catálogos y descargas
web_catalog Solicitar el contenido de una fuente web.
web_import Resolver un recurso y procesar la descarga.
web_cancel Solicitar la interrupción de la transferencia.
web_discard Descartar los datos parciales de una URL.
web_browser Abrir una dirección admitida en el navegador.
download_storage Consultar o modificar el destino y los temporales.
open_library Buscar por ISBN o datos bibliográficos.
open_cover Pedir una portada por identificador.
%
Multimedia y modelos
manga_folder Preparar un tomo desde una carpeta de imágenes.
manga_read Consultar un tomo o extraer una de sus páginas.
add_audio Seleccionar archivos de audio para la biblioteca.
audio_list Consultar los audiolibros registrados.
audio_save Guardar el progreso y duración de audio.
audio_remove Retirar el registro del audiolibro.
speech Controlar la lectura con voces del sistema.
index_scan Consultar, buscar o mantener el índice local.
index_store Escribir fragmentos y vectores de un libro.
model_file Leer un recurso del modelo instalado.
local_ai Solicitar o cancelar una respuesta local.
ai_modules Consultar o instalar los recursos opcionales.
%
Ventana y mantenimiento
fullscreen Activar o salir de la pantalla completa.
window_action Ejecutar una acción de ventana.
square_frame Consultar si la ventana requiere esquinas rectas.
performance_sample Obtener una muestra de rendimiento.
check_updates Consultar etiquetas estables de GitHub.
open_version Abrir el enlace de la versión seleccionada.`;
const entities = `books Identidad, ruta, título, formato, avance y favorito.
details Ficha completa como JSON, incluida la portada.
summaries Ficha ligera derivada de details para cargar la biblioteca.
marks Anotaciones y marcas por libro e identificador.
reading Segundos acumulados por libro.
activity Tiempo y última actividad por libro y día.
positions Marca temporal de cambios de posición.
epub_spots Fracción de lectura por capítulo y estado remoto.
shelves Nombres de las colecciones manuales.
fingerprints Huella de contenido por libro y estado del archivo.
scan_cache Huellas conocidas al explorar rutas.
ignored Rutas retiradas para evitar incorporaciones automáticas.
audiobooks Archivos de audio, duración y avance.
audio_hash Huellas de los audiolibros para sincronizar.
sync_state Estado del último intercambio por ámbito.
options Opciones en preferencias.sqlite, separadas por perfil y clave.`;
// Desde la raíz del proyecto, ejecutar node docs/generar.mjs [--pdf].
import fs from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";
import assert from "node:assert/strict";
process.chdir(fileURLToPath(new URL("../", import.meta.url)));
const read = (f) => fs.readFileSync(f, "utf8").replaceAll("\r\n", "\n");
const write = (f, s) => fs.writeFileSync("docs/" + f, s);
const ver = JSON.parse(read("src-tauri/tauri.conf.json")).version;
const git = "https://github.com/GianSSource/yachay-reader/blob/v" + ver + "/";
const src = "src-tauri/src/";
const rust = fs
  .readdirSync(src)
  .filter((x) => x.endsWith(".rs"))
  .map((f) => [f, read(src + f)]);
const main = read(src + "main.rs");
const cmds = main
  .match(/generate_handler!\[([\s\S]*?)\]/)[1]
  .split(",")
  .map((x) => x.trim().split("::").pop())
  .filter(Boolean);
const schema = new Map();
for (const [file, code] of rust) {
  for (const m of code.matchAll(
    /CREATE TABLE IF NOT EXISTS (\w+)\(([^;"]+)\)(?=;|")/gi,
  )) {
    const fields = m[2]
      .replace(/,\s*PRIMARY KEY\((.*?)\)$/i, "")
      .split(",")
      .map((x) => x.trim().split(/\s/)[0]);
    schema.set(m[1], {
      file,
      fields: fields.join(", "),
      line: code.slice(0, m.index).split("\n").length,
    });
  }
}
const split = (x) => [x.slice(0, x.indexOf(" ")), x.slice(x.indexOf(" ") + 1)];
const groups = descriptions.split("\n%\n").map((chunk) => {
  const [name, ...lines] = chunk.split("\n");
  const rows = lines.map((l) => {
    const [cmd, desc] = split(l);
    const re = new RegExp("\\bfn " + cmd + "\\s*\\(");
    const matches = rust.filter(([, s]) => re.test(s));
    assert.equal(matches.length, 1, cmd);
    const [file, s] = matches[0],
      ix = s.search(re),
      line = s.slice(0, ix).split("\n").length;
    const sig =
      (/async\s+$/.test(s.slice(0, ix)) ? "async " : "") +
      s
        .slice(ix, s.indexOf("{", ix))
        .trim()
        .replace(/\s+/g, " ")
        .replace("( ", "(")
        .replace(", )", ")");
    return { cmd, desc, file, line, sig };
  });
  return { name, rows };
});
assert.deepEqual(
  groups.flatMap((g) => g.rows.map((r) => r.cmd)).sort(),
  cmds.sort(),
  "Cambió el registro de comandos",
);
const tables = entities.split("\n").map((l) => {
  const [cmd, desc] = split(l);
  return { cmd, desc, ...schema.get(cmd) };
});
assert.deepEqual(
  tables.map((t) => t.cmd).sort(),
  [...schema.keys()].sort(),
  "Cambió el esquema",
);
const md = read("docs/ARQUITECTURA.md");
assert(md.includes("**v" + ver + "**"));
const sections = md
  .split(/^<a id="tema-\d+"><\/a>$/m)
  .slice(1)
  .map((part) => {
    const [head, intro, chart, a, b, note, refs] = part.trim().split("\n\n");
    const [group, q] = intro.replaceAll("**", "").split(" · ");
    const nodes = [
      ...chart.matchAll(/^  ([A-F])\["(.*?)<br\/>(.*?)"\]$/gm),
    ].map((m) => m.slice(1));
    const edges = [...chart.matchAll(/^  ([A-F]) --> ([A-F])$/gm)].map((m) =>
      m.slice(1),
    );
    assert(nodes.length === 6 && edges.length >= 3, head);
    const files = [...refs.matchAll(/\[(.+?)\]\(\.\.\/([^)]+)\)/g)].map(
      ([, name, file]) => ({ name, file }),
    );
    assert(files.length && files.every((f) => fs.existsSync(f.file)), refs);
    return {
      title: head.split(" · ")[1],
      group,
      q,
      nodes,
      edges,
      a,
      b,
      note: note.slice(2),
      files,
    };
  });
const ref = (r) => "../" + src + r.file + "#L" + r.line;
let reference =
  "# Yachay v" +
  ver +
  " · Referencia técnica\n\n[Atlas](ARQUITECTURA.md) · [Flujos técnicos](FLUJOS.md) · [Guía](../GUIA.md)\n\n";
reference +=
  "El registro de Tauri en [main.rs](../src-tauri/src/main.rs) expone **" +
  cmds.length +
  " comandos**. Las firmas son de Rust. Tauri inyecta State, AppHandle y ventanas. Los parámetros de la interfaz pueden usar camelCase. El protocolo folioaudio se registra aparte.\n\n";
for (const g of groups) {
  reference += "## " + g.name + "\n\n";
  for (const r of g.rows)
    reference +=
      "### [" +
      r.cmd +
      "](" +
      ref(r) +
      ")\n\n" +
      r.desc +
      " [" +
      r.file +
      " · línea " +
      r.line +
      "](" +
      ref(r) +
      ")\n\n    " +
      r.sig +
      "\n\n";
}
reference +=
  "## Tablas SQLite\n\nLas tablas de sincronización pueden crearse al activar la función. options pertenece a preferencias.sqlite. Las demás pertenecen a la base del perfil.\n\n| Tabla | Campos | Uso |\n|---|---|---|\n";
for (const t of tables)
  reference +=
    "| [" + t.cmd + "](" + ref(t) + ") | " + t.fields + " | " + t.desc + " |\n";
reference +=
  "\nLa vista light_details produce la representación ligera. Los disparadores cache_detail, remember, unignore y progress mantienen información derivada al insertar, eliminar o actualizar. Consulta la inicialización en [main.rs](../src-tauri/src/main.rs).\n";
write("REFERENCIA.md", reference);

const esc = (s) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const num = (n) => String(n).padStart(2, "0");
const logo = fs.readFileSync("public/yachay.png").toString("base64");
function diagram(s, i) {
  const point = (c) => {
    const k = "ABCDEF".indexOf(c);
    return [126 + 310 * (k % 3), 70 + 171 * Math.floor(k / 3)];
  };
  const paths = s.edges
    .map(([a, b]) => {
      const [x, y] = point(a),
        [u, v] = point(b),
        dx = Math.sign(u - x),
        dy = Math.sign(v - y);
      const d =
        dx && dy
          ? "M" +
            (x + 58 * dx) +
            " " +
            (y + 49 * dy) +
            " L" +
            (u - 58 * dx) +
            " " +
            (v - 54 * dy)
          : "M" +
            (x + 122 * dx) +
            " " +
            (y + 49 * dy) +
            " L" +
            (u - 129 * dx) +
            " " +
            (v - 55 * dy);
      return (
        '<path fill="none" stroke="#925134" stroke-width="2.5" d="' +
        d +
        '" marker-end="url(#arrow' +
        i +
        ')"/>'
      );
    })
    .join("");
  const boxes = s.nodes
    .map(([id, t, d], k) => {
      const [x, y] = point(id);
      return (
        '<g transform="translate(' +
        x +
        " " +
        y +
        ')"><rect x="-122" y="-49" width="244" height="98" rx="16" fill="' +
        (k ? "#f3ece1" : "#39251d") +
        '" stroke="' +
        (k ? "#d9cabb" : "#39251d") +
        '"/><text text-anchor="middle" y="-4" font-size="18" font-weight="650" fill="' +
        (k ? "#32211b" : "#fff7e8") +
        '">' +
        esc(t) +
        '</text><text text-anchor="middle" y="21" font-size="15" fill="' +
        (k ? "#644b3d" : "#eed4b5") +
        '">' +
        esc(d) +
        "</text></g>"
      );
    })
    .join("");
  const alt = s.edges
    .map(
      ([a, b]) =>
        s.nodes.find((n) => n[0] === a)[1] +
        " → " +
        s.nodes.find((n) => n[0] === b)[1],
    )
    .join(". ");
  return (
    '<figure><svg role="img" aria-label="' +
    esc(alt) +
    '" viewBox="0 0 872 312"><defs><marker id="arrow' +
    i +
    '" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0 0L6 3L0 6Z" fill="#925134"/></marker></defs>' +
    paths +
    boxes +
    "</svg></figure>"
  );
}
const cards = sections.map((s, i) => ({
  ...s,
  body:
    '<p class="question">' +
    esc(s.q) +
    "</p>" +
    diagram(s, i) +
    "<p>" +
    esc(s.a) +
    "</p><p>" +
    esc(s.b) +
    "</p><aside>" +
    esc(s.note) +
    '</aside><div class="sources"><b>En el código</b>' +
    s.files
      .map((f) => '<a href="' + git + f.file + '">' + esc(f.name) + "</a>")
      .join("") +
    "</div>",
}));
function table(rows, db = false) {
  return (
    "<table><tbody>" +
    rows
      .map(
        (r) =>
          '<tr><td><a href="' +
          git +
          src +
          r.file +
          "#L" +
          r.line +
          '">' +
          r.cmd +
          "</a><small>" +
          r.file +
          " · " +
          r.line +
          "</small></td><td>" +
          esc(r.desc) +
          (db ? "<small>" + esc(r.fields) + "</small>" : "") +
          "</td></tr>",
      )
      .join("") +
    "</tbody></table>"
  );
}
for (const g of groups)
  cards.push({
    group: "Comandos de Tauri",
    title: g.name,
    body:
      '<p class="question">Pulsa el nombre para ver la implementación de Rust en GitHub.</p>' +
      table(g.rows),
  });
for (const [i, title] of ["Libros y lectura", "Perfiles y archivos"].entries())
  cards.push({
    group: "Diccionario SQLite",
    title,
    body:
      '<p class="question">' +
      (i
        ? "options está en preferencias.sqlite. Las otras tablas pertenecen al perfil."
        : "Las claves book_id se refieren a books.id. Los campos aparecen en el orden de creación.") +
      "</p>" +
      table(tables.slice(i * 8, i * 8 + 8), true),
  });
cards.push({
  group: "Consulta rápida",
  title: "Glosario",
  body:
    "<dl>" +
    [
      [
        "Perfil",
        "Biblioteca y ajustes de un lector. No requiere una cuenta de Internet.",
      ],
      [
        "Ficha",
        "Información que Yachay guarda sobre una obra, incluida su ruta.",
      ],
      [
        "NAS",
        "Almacenamiento accesible a través de la red. Puede contener libros, índices o la carpeta de intercambio.",
      ],
      [
        "Caché",
        "Datos derivados que agilizan el acceso. Una descarga terminada puede ser tu único original.",
      ],
      [
        "SQLite",
        "Motor que guarda las tablas del catálogo en una base de datos local.",
      ],
      [
        "WebView2",
        "Componente de Windows que muestra la interfaz y ejecuta su código.",
      ],
      [
        "Svelte y TypeScript",
        "Herramientas con las que se construyen las pantallas y las interacciones.",
      ],
      [
        "Rust y Tauri",
        "Rust implementa las tareas nativas. Tauri organiza la ventana y la comunicación con la interfaz.",
      ],
      [
        "IPC e invoke",
        "Comunicación entre procesos. La interfaz pide a Rust que ejecute un comando registrado.",
      ],
      [
        "OCR",
        "Reconocimiento de texto en imágenes, útil en páginas escaneadas.",
      ],
      [
        "OPDS",
        "Formato de catálogo para explorar fuentes de publicaciones digitales.",
      ],
      [
        "Huella",
        "Identificador calculado a partir de los bytes de un archivo para reconocer su contenido.",
      ],
    ]
      .map(([k, v]) => "<dt>" + k + "</dt><dd>" + v + "</dd>")
      .join("") +
    "</dl>",
});
cards.push({
  group: "Consulta rápida",
  title: "Cómo recorrer el proyecto",
  body:
    '<p class="question">Un ejercicio para aprender a seguir una acción de principio a fin.</p><h3>1 · Marca un favorito en una biblioteca de prueba</h3><p>Busca la acción en Bookshelf.svelte. Sigue save hasta el comando update. En main.rs inspecciona la sentencia que cambia fav. Comprueba que abrir Inicio con la tarjeta Favoritos refleja el cambio y que se conserva al reiniciar.</p><h3>2 · Identifica qué deberías modificar</h3><p>Para cambiar el diseño del inicio, empieza en Home.svelte y homeLayout.ts. Para cambiar opciones de lectura, consulta ReadingSetup.svelte y App.svelte. Para añadir un campo persistente revisa el esquema, la restauración, las consultas, la sincronización y las pruebas.</p><h3>3 · Verifica en capas</h3><p>En la raíz del proyecto ejecuta npm.cmd run check, npm.cmd run build y node smoke.mjs, en ese orden. Para las pruebas nativas usa cargo test --locked --manifest-path src-tauri/Cargo.toml. Edge simula los comandos en smoke.mjs. Comprueba también el ejecutable real con una biblioteca de prueba.</p><aside>Este atlas documenta la v' +
    ver +
    '. El gestor global para desactivar módulos sigue siendo una propuesta. Los enlaces al código requieren Internet.</aside><div class="sources">' +
    [
      "GUIA.md",
      "docs/FLUJOS.md",
      "docs/REFERENCIA.md",
      "docs/MANTENIMIENTO.md",
      "ROADMAP.md",
    ]
      .map(
        (x) =>
          '<a href="' +
          git.replace("v" + ver + "/", "main/") +
          x +
          '">' +
          x +
          "</a>",
      )
      .join("") +
    "</div>",
});
const links = cards.map(
  (s, i) =>
    '<a href="#p' +
    (i + 1) +
    '"><strong>' +
    num(i + 1) +
    "</strong>" +
    esc(s.title) +
    "</a>",
);
const nav = links
  .map(
    (a, i) =>
      (cards[i].group !== cards[i - 1]?.group
        ? "<h4>" + cards[i].group + "</h4>"
        : "") + a,
  )
  .join("");
const book = cards
  .map(
    (s, i) =>
      '<article id="p' +
      (i + 1) +
      '"><header><span>' +
      esc(s.group) +
      "</span><b>" +
      num(i + 1) +
      " / " +
      cards.length +
      "</b></header><h2>" +
      esc(s.title) +
      "</h2>" +
      s.body +
      '<footer><a href="#inicio">Yachay · Volver al índice</a><span>v' +
      ver +
      "</span></footer></article>",
  )
  .join("");

const css = `
*{box-sizing:border-box}html{font:16px/1.56 "Segoe UI",sans-serif;color:#32251c;background:#ebe5dc;scroll-padding-top:20px}body{margin:0}a{color:#834422;text-decoration:none}a:hover{text-decoration:underline}nav{position:fixed;inset:0 auto 0 0;overflow:auto;width:300px;background:#291b16;color:#faf4ea;padding:24px 16px;scrollbar-width:thin}nav a{display:flex;gap:12px;color:#fff7eb;padding:6px 9px;font-size:14px;border-radius:8px}nav a:hover,nav a.current{background:#533b2c}strong{color:#d59e71;font:13px/1.7 Consolas,monospace}nav .logo{font:26px Georgia;align-items:center}img{border-radius:10px;width:42px}h4,header,footer{font:600 12px/1.4 "Segoe UI",sans-serif;text-transform:uppercase;letter-spacing:1.4px}h4{color:#e6ba92;margin:21px 9px 6px}input{background:#443128;width:100%;border:1px solid #79604e;color:white;border-radius:9px;padding:12px;margin:18px 0 0;font-size:15px}input::placeholder{color:#decabe}
main{margin-left:300px;padding:26px}article{max-width:910px;margin:0 auto 24px;background:#fffcf6;border:1px solid #e2d8cb;border-radius:20px;padding:42px 52px;box-shadow:0 4px 14px #492d2207}header,footer{display:flex;justify-content:space-between;align-items:center;color:#844929;border-bottom:1px solid #e1d4c4;padding-bottom:15px}footer{font-size:10px;border:0;border-top:1px solid #e1d4c4;padding:16px 0 0;margin-top:32px}
h1,h2{font:normal 42px/1.09 Georgia,serif;letter-spacing:-1.5px;margin:28px 0 12px}h1{font-size:56px}h3{font-size:18px;color:#713e24;margin:24px 0 0}p{margin:16px 0}.question{font:italic 21px/1.35 Georgia;color:#735542;margin-top:8px}figure{margin:12px 0;overflow-x:auto}svg{display:block;width:100%;min-width:600px}aside{background:#f3ebdb;padding:15px 20px;border-left:4px solid #a96940;border-radius:3px 12px 12px 3px;margin:20px 0}.sources{display:flex;align-items:center;flex-wrap:wrap;gap:7px;font-size:13px}.sources b{margin-right:6px}.sources a{padding:4px 8px;background:#f4ece3;border-radius:8px}table{width:100%;border-collapse:collapse;font-size:15px}td{border-bottom:1px solid #e0d9ce;padding:10px 6px;vertical-align:top}td:first-child{width:32%;font:600 14px Consolas,monospace}small{display:block;color:#705d50;font:13px/1.4 Consolas,monospace;margin-top:4px;overflow-wrap:anywhere}dl{display:grid;grid-template-columns:1fr 3fr;gap:16px}dt{font-weight:bold}dd{margin:0}#inicio section{display:grid;grid-template-columns:1fr 1fr;gap:0 22px;margin-top:24px}#inicio section a{display:flex;gap:12px;border-top:1px solid #dfd3c5;padding:7px 0;font-size:14px;color:inherit}#inicio strong{color:#90522f}#vacio{color:#f2c49c;margin:16px 8px}[hidden]{display:none!important}
@media screen and (max-width:950px){nav{position:static;width:100%;padding:12px 20px}nav #list{max-height:200px;overflow:auto}nav:not(:focus-within) #list{display:none}main{margin:0;padding:10px}article{padding:20px}h1,h2{font-size:34px}#inicio section{grid-template-columns:1fr}td:first-child{overflow-wrap:anywhere;max-width:125px}}
@page{size:A4;margin:0}
@media print{html{print-color-adjust:exact;background:white;font-size:15px;line-height:1.5}nav{display:none}main{padding:0;margin:0}article{display:flex;flex-direction:column;width:210mm;height:297mm;border:0;box-shadow:none;border-radius:0;break-after:page;padding:15mm 16mm 13mm;margin:0}article:last-child{break-after:auto}article>*{flex-shrink:0}h2{font-size:38px}h1{font-size:52px}p{margin:10px 0}aside{margin:15px 0}footer{margin-top:auto}figure{overflow:visible}#inicio section a{font-size:13px;padding:6px 0}td{padding:9px 3px;font-size:14px}td:first-child{font-size:13px}.sources{font-size:12px}.question{font-size:20px}dl{gap:14px}}
`;
const js = `
const list=[...document.querySelectorAll('#list a')], q=document.querySelector('input');
const norm=x=>x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const text=list.map(a=>norm(document.querySelector(a.hash).textContent));
q.oninput=()=>{const words=norm(q.value).trim().split(/\s+/);list.forEach((a,i)=>a.hidden=!words.every(w=>text[i].includes(w)));
document.querySelectorAll('#list h4').forEach(h=>{let n=h.nextElementSibling;while(n?.hidden && n.tagName==='A')n=n.nextElementSibling;h.hidden=n?.tagName!=='A'});
document.getElementById('vacio').hidden=list.some(a=>!a.hidden)};
q.onkeydown=e=>{if(e.key==='Enter')list.find(a=>!a.hidden)?.click();if(e.key==='Escape'){q.value='';q.oninput();q.blur()}};
function mark(){for(const a of list)a.classList.toggle('current',a.hash===location.hash)}
addEventListener('hashchange',mark);mark();
`;
const html =
  '<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Yachay · Atlas del sistema</title><style>' +
  css +
  '</style><body><nav aria-label="Capítulos"><a class="logo" href="#inicio"><img alt="" src="data:image/png;base64,' +
  logo +
  '">Yachay</a><input type="search" aria-label="Buscar en el atlas" placeholder="Buscar en el atlas…"><div id="list">' +
  nav +
  '</div><div id="vacio" hidden>Sin coincidencias</div></nav><main><article id="inicio"><header><span>Yachay · Windows</span><b>v' +
  ver +
  '</b></header><h1>Atlas del sistema</h1><p class="question">Del primer libro al código que lo hace posible.</p><p>Para empezar, sigue 01–04. Para proteger tu biblioteca, lee 11–16. Para entender el código, sigue 17–22 y consulta los anexos. Las flechas indican la dirección de cada relación.</p><section>' +
  links.join("") +
  "</section><aside>Este documento funciona sin conexión. Los enlaces al código abren la versión correspondiente en GitHub.</aside><footer>Yachay · Guía de consulta<span>Índice</span></footer></article>" +
  book +
  "</main><script>" +
  js +
  "</script></body></html>";
write("atlas.html", html);
console.log({
  version: ver,
  diagramas: sections.length,
  comandos: cmds.length,
  tablas: tables.length,
  paginas: cards.length + 1,
});
if (process.argv.includes("--pdf")) {
  const { chromium } = await import("playwright-core");
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  try {
    const page = await browser.newPage();
    await page.goto(pathToFileURL(path.resolve("docs/atlas.html")).href);
    await page.emulateMedia({ media: "print" });
    const overflow = await page.evaluate(() =>
      [...document.querySelectorAll("article")]
        .filter(
          (el) =>
            el.scrollHeight > el.clientHeight + 1 ||
            el.scrollWidth > el.clientWidth + 1 ||
            el.lastElementChild.getBoundingClientRect().bottom >
              el.getBoundingClientRect().bottom - 32,
        )
        .map((e) => e.id),
    );
    assert.deepEqual(overflow, [], "Contenido fuera del área de impresión");
    assert(
      await page.evaluate(() =>
        [...document.querySelectorAll("svg text")].every(
          (t) => t.getComputedTextLength() <= 235,
        ),
      ),
      "Etiqueta demasiado larga",
    );
    await page.pdf({
      path: "docs/Yachay.pdf",
      printBackground: true,
      preferCSSPageSize: true,
      outline: true,
      tagged: true,
    });
    await page.emulateMedia({ media: "screen" });
    await page.fill("input", "epub_spot");
    await page.press("input", "Enter");
    await page.waitForFunction(() => location.hash.startsWith("#p"), null, {
      timeout: 3000,
    });
    await page.press("input", "Escape");
    assert.equal(await page.locator("#list a:visible").count(), cards.length);
    await page.setViewportSize({ width: 390, height: 740 });
    assert(
      await page.evaluate(() => document.body.scrollWidth <= innerWidth),
      "Desbordamiento móvil",
    );
    console.log("PDF, búsqueda y vista móvil verificados");
  } finally {
    await browser.close();
  }
}
