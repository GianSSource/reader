# Yachay · Diagramas técnicos de la v1.2.5

[Volver al atlas](ARQUITECTURA.md) · [Comandos y tablas](REFERENCIA.md) · [Operación y pruebas](MANTENIMIENTO.md)

Los siguientes diagramas detallan acciones concretas. Las líneas continuas de las secuencias indican solicitudes, las discontinuas representan respuestas o notificaciones. Los nombres de los estados describen el comportamiento observable y pueden abarcar varias variables internas.

## 1. Despliegue de escritorio

```mermaid
flowchart TB
 subgraph PC["Windows x64"]
   subgraph Host["Yachay.exe · Tauri"]
    rust["Comandos Rust"]
    db[("SQLite del perfil")]
    rust --> db
   end
   subgraph WV["WebView2"]
    ui["Svelte · App y pantallas"]
    wk["Trabajadores de PDF y modelos"]
    ls[("localStorage y sessionStorage")]
    ui --> wk
    ui --> ls
   end
   ui -->|invoke| rust
   rust -.->|Respuesta, canal o evento| ui
   rust --> local["Originales y copias locales"]
   rust --> models["Recursos opcionales"]
 end
 rust -->|Si se configuró| nas["NAS · libros, índices e intercambio"]
 rust -->|Peticiones específicas| web["Catálogos, metadatos y versiones"]
```

La ventana se crea desde [main.rs](../src-tauri/src/main.rs) con la configuración de [Tauri](../src-tauri/tauri.conf.json). Las peticiones web del gráfico son ejemplos de servicios nativos. Para audio, el protocolo interno folioaudio proporciona el contenido al reproductor. El NAS puede ser solo la ubicación de los originales.

## 2. Navegación y regreso a la biblioteca

```mermaid
stateDiagram-v2
 [*] --> Biblioteca
 Biblioteca --> Ficha: Inspeccionar
 Ficha --> Biblioteca: Cerrar ficha
 Ficha --> Abriendo: Leer
 Biblioteca --> Abriendo: Abrir directamente
 Abriendo --> Documento: EPUB o PDF
 Abriendo --> Manga: Formato de cómic
 Abriendo --> Fallo: Error de acceso o formato
 Fallo --> Abriendo: Reintentar
 Fallo --> Biblioteca: Volver
 Documento --> Biblioteca: Guardar y volver
 Manga --> Biblioteca: Cerrar tomo
```

Biblioteca representa aquí la pantalla de origen, que también puede ser Inicio o Cuaderno. [Bookshelf](../src/Bookshelf.svelte) ofrece snapshot y restore. [App](../src/App.svelte) conserva el estado de retorno, selecciona el lector y gestiona los errores. Los audiolibros usan otra pantalla.

## 3. Importación con cancelación y progreso

```mermaid
sequenceDiagram
 actor P as Persona
 participant I as Biblioteca
 participant R as organize.rs
 participant W as Selector de Windows
 participant D as SQLite
 P->>I: Pulsa + y elige carpeta
 I->>R: import_books(folder, progress)
 R->>W: Elegir carpeta
 alt Cancelación
  W-->>R: Sin selección
  R-->>I: None
 else Selección
  W-->>R: Ruta
  R->>D: Consultar rutas registradas
  loop Exploración fuera de la interfaz
   R-->>I: Canal de progreso
  end
  R->>D: Iniciar transacción
  loop Altas aceptadas
   R->>D: insert_book
   R-->>I: Progreso de guardado
  end
  R->>D: Confirmar
  R-->>I: Informe de la importación
  I-->>P: Biblioteca actualizada
 end
```

El progreso se emite por intervalos. Cancelar el selector es un resultado válido. La lectura de carpetas y la escritura en la base son fases distintas. Ver [organize.rs](../src-tauri/src/organize.rs) y [ImportButton](../src/ImportButton.svelte).

## 4. Transporte de un documento por rangos

```mermaid
sequenceDiagram
 participant L as Lector
 participant R as nas.rs
 participant D as SQLite
 participant F as Archivo
 L->>R: book_range(id, version nula, 0, 0)
 R->>D: Resolver ruta y formato
 R->>F: Abrir copia u original y leer metadatos
 R-->>L: Longitud y versión
 alt PDF pequeño
  L->>R: read_book(id)
  R-->>L: Archivo completo
 else PDF grande o EPUB
  loop Por cada rango necesario que falta
   L->>R: book_range(id, versión, inicio, fin)
   R->>F: Abrir fuente y comprobar versión
   alt Coincide
    F-->>R: Bytes solicitados
    R-->>L: Bloque
   else Cambió el documento
    R-->>L: Error que indica volver a abrir
   end
  end
 end
```

Ver [pdfRuntime.ts](../src/pdfRuntime.ts), [epubArchive.ts](../src/epubArchive.ts) y [nas.rs](../src-tauri/src/nas.rs). Un bloque de PDF tiene 256 KiB. El EPUB aplica límites independientes a las entradas descomprimidas.

## 5. Modelo relacional

```mermaid
erDiagram
 books ||--o| details : describe
 details ||--o| summaries : resume
 books ||--o{ marks : contiene
 books ||--o| reading : acumula
 books ||--o{ activity : registra
 books ||--o| positions : fecha
 books ||--o| fingerprints : identifica
 books ||--o| epub_spots : aproxima
 audiobooks ||--o| audio_hash : identifica
 books {
  INTEGER id PK
  TEXT path UK
  TEXT kind
  INTEGER pos
  INTEGER total
  INTEGER fav
 }
 details {
  INTEGER book_id PK, FK
  TEXT data
 }
 marks {
  INTEGER book_id PK, FK
  TEXT uid PK
  TEXT body
 }
 activity {
  INTEGER book_id PK, FK
  TEXT day PK
  INTEGER seconds
 }
 audiobooks {
  INTEGER id PK
  TEXT path UK
  REAL position
 }
```

Una barra doble indica un registro principal. El círculo admite cero y la pata de cuervo admite muchos. PK es clave primaria, FK es clave foránea y UK indica unicidad. El diagrama selecciona columnas y muestra relaciones declaradas, no todos los campos.

Las tablas shelves, scan_cache, ignored y sync_state no tienen claves foráneas hacia books. options pertenece a otra base. Las colecciones se asocian mediante datos JSON. Al borrar un libro se eliminan las filas dependientes por cascada y el disparador remember guarda la ruta en ignored. Consulta las [16 tablas](REFERENCIA.md#tablas-sqlite).

## 6. Ciclo de vida de una descarga

```mermaid
stateDiagram-v2
 [*] --> EnCola
 EnCola --> Retenida: Pausa individual
 Retenida --> EnCola: Reanudar
 EnCola --> Activa: Cola habilitada y turno disponible
 Activa --> Espera: Error temporal con intentos restantes
 Espera --> EnCola: Vence el plazo
 Activa --> Finalizada: Añadido o duplicado
 Activa --> Error: Fallo definitivo
 EnCola --> Cancelada: Cancelar
 Activa --> Cancelada: Cancelar
 Error --> EnCola: Reintento manual disponible
 Finalizada --> [*]
 Cancelada --> [*]
```

[downloads.svelte.ts](../src/downloads.svelte.ts) mantiene la cola, las pausas y el historial. La pausa global afecta al inicio de la siguiente tarea. Las esperas automáticas son de 2 y 8 segundos cuando el fallo admite reintentos. [resume.rs](../src-tauri/src/resume.rs) interviene en la recuperación de archivos parciales. La persistencia de la cola y la reanudación de bytes resuelven problemas diferentes.

## 7. Sincronización y refresco

```mermaid
sequenceDiagram
 participant U as workspace.ts
 participant M as exchange.rs
 participant S as sync.ts y sync.rs
 participant N as Carpeta privada
 U->>M: maintain
 opt Hay carpetas supervisadas
  M->>M: Revisar rutas
 end
 opt Existe destino de sincronización
  M->>N: Intercambiar avance básico
 end
 M-->>U: Informe e indicador de cambio
 opt Modo ampliado y revisión básica sin error de sincronización
  U->>S: synchronize
  S->>N: Leer y combinar cambios de perfil
  S->>N: Publicar estado del dispositivo
  S-->>U: Cambios y preferencias recibidas
 end
 opt Hay cambios recibidos o detectados
  U-->>U: Emitir folio-refresh
 end
```

Los equipos pueden tener rutas locales diferentes. Un identificador numérico de SQLite es local al perfil. Las huellas ayudan a relacionar los archivos. Las preferencias admitidas están delimitadas en [sync.ts](../src/sync.ts). Las distribuciones de Inicio y la barra quedan en el equipo.

## 8. Alcance de una copia y de una restauración

```mermaid
flowchart LR
 A["Base activa"] -->|backup| B["Instantánea .sqlite"]
 B -->|choose_profile · restore| C{"¿Base válida?"}
 C -->|Sí| D["Copiar tablas admitidas"]
 D --> E["Perfil nuevo"]
 E --> F["Reinicio y comprobación"]
 C -->|No| G["Rechazar restauración"]
 H["Originales conservados aparte"] -.->|Rutas disponibles| F
```

El comando backup genera una instantánea. Al restaurar, [profiles.rs](../src-tauri/src/profiles.rs) selecciona siete tablas y sus columnas en lugar de adoptar la base externa como base activa. Comprueba especialmente los audiolibros, sus posiciones, la configuración y las copias locales por separado.

## 9. Cambio de tema sin destello

```mermaid
sequenceDiagram
 actor P as Persona
 participant A as App.svelte
 participant M as uiMotion.ts
 participant V as WebView2
 P->>A: Seleccionar paleta
 alt Sin animación o movimiento reducido
  A->>A: Guardar y aplicar tema
 else Efecto disponible
  A->>M: animateTheme
  M->>V: startViewTransition
  V->>A: Ejecutar cambio de paleta
  A->>A: setTheme y tick
  V->>V: Mantener el fondo nuevo debajo del anterior
  V->>V: Terminar el fundido o barrido sin recuperar la opacidad
  V-->>M: Transición finalizada
  M->>M: Limpiar variables temporales
 end
```

El fondo final lo establece [identity.css](../src/identity.css). Para evitar una regresión, compara el color calculado de main y la muestra del selector, y observa que la opacidad de la captura saliente no vuelva a subir. La prueba está en [smoke.mjs](../smoke.mjs).
