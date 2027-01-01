# Hoja de ruta de Yachay

[Inicio](README.md) · [Historial de versiones](CHANGELOG.md)

Partimos de **v1.2.4** para Windows x64. Las siguientes prioridades son propuestas sin fechas ni números de versión comprometidos. Los cambios publicados se registran en el historial.

## Rendimiento de lectura · 1.2.2

Uso de Yachay y sus seis procesos WebView2 en Windows. Cada celda compara **1.2.1 → 1.2.2**. CPU como porcentaje de un núcleo. Memoria en MiB.

| Escenario | Privada media | Pico privado | Residente media | CPU (%) | Cambio (ms) |
| --- | ---: | ---: | ---: | ---: | ---: |
| EPUB · lectura | 239,2 → 225,9 | 280,2 → 272,2 | 462,2 → 449,9 | 7,61 → 5,42 | 16,4 → 15,8 |
| EPUB · reposo | 217,2 → 203,0 | 220,8 → 204,7 | 447,3 → 434,0 | 0,65 → 0,12 | — |
| EPUB · minimizada | 209,6 → 196,9 | 213,2 → 201,8 | 333,8 → 330,8 | 1,87 → 1,09 | — |
| PDF · lectura | 405,5 → 411,7 | 461,4 → 448,2 | 687,5 → 694,0 | 21,31 → 20,03 | 13,6 → 13,4 |
| PDF · reposo | 331,4 → 343,3 | 372,7 → 399,9 | 621,2 → 633,0 | 0,39 → 0,98 | — |
| PDF · minimizada | 265,0 → 271,0 | 270,0 → 276,9 | 413,8 → 423,7 | 0,94 → 0,58 | — |

Por versión se midieron una ejecución EPUB y dos PDF con documentos sintéticos locales, 32 cambios por ejecución, 12 segundos de reposo y 20 segundos minimizada. La medición EPUB precedió al último ajuste exclusivo de caché PDF. En PDF se promediaron las dos ejecuciones salvo el pico, que muestra el mayor valor muestreado. Cambio indica la media de las medianas del tiempo hasta reemplazar el elemento visible, sin esperar al final de la animación. La memoria residente incluye páginas compartidas que pueden contarse varias veces.

En EPUB bajaron la memoria y la CPU. En el PDF escaneado bajaron la CPU durante la navegación y el pico de memoria en esa fase. La memoria media subió en las tres fases y la CPU aumentó durante la pausa con el lector visible. La próxima prueba debería comparar retenciones más cortas con pausas largas y otros PDF. Son mediciones breves en un solo equipo. Las diferencias pequeñas pueden variar entre ejecuciones.

[Ver las muestras](docs/lectura-1.2.2.csv) · [Repetir la comparación](GUIA.md#comparar-lectura-reposo-y-ventana-minimizada)

## Intelligence · 1.2.0

El lector incorpora consultas locales por libro, resúmenes, explicación de fragmentos, pasajes navegables, tarjetas y mapas por coaparición. La siguiente revisión debería medir la cobertura de los resúmenes de capítulos largos, la precisión de las referencias y los tiempos de carga del modelo desde NAS frente al disco local.

## Reader Optimization · 1.1.9

El lector abrió un EPUB sintético de 16 MiB en el NAS. El índice y el primer capítulo requirieron 263 333 bytes de datos en tres bloques. La catalogación realizó otra lectura equivalente. Al abrir el segundo capítulo se pidió un bloque adicional de 128 KiB. Son bytes solicitados por la interfaz, sin incluir tráfico de protocolo o cachés del sistema operativo.

### Prueba de PDF escaneado en Windows

Se usó un PDF sintético de 200 páginas en escala de grises, con 300 órdenes de navegación en diez minutos por versión. [Repetir la prueba](GUIA.md#prueba-prolongada-de-pdf-escaneado).

| Métrica | 1.1.8 | 1.1.9 |
| --- | ---: | ---: |
| Memoria privada media | 451,2 MiB | 434,7 MiB |
| Pico de memoria privada muestreado | 554,6 MiB | 474,8 MiB |
| CPU media, porcentaje de un núcleo | 14,26 % | 7,69 % |
| CPU máxima por intervalo | 32,16 % | 17,25 % |
| Cambios detectados en 1450 ms | 290 de 300 | 300 de 300 |
| Mediana del reemplazo de lienzo | 13 ms | 7 ms |
| Percentil 95 del reemplazo | 132 ms | 13 ms |

Cada columna corresponde a una ejecución completa. En 1.1.8 coincidieron otras pruebas y en 1.1.9 la repetición final se hizo de forma aislada. La comparación es orientativa. Los registros de CPU y memoria suman Yachay y sus procesos WebView2 cada cinco segundos aproximadamente. Los tiempos incluyen solo cambios detectados. En una ejecución anterior de 1.1.9 la ventana se cerró tras unos siete minutos sin un fallo registrado por Windows. La causa sigue sin confirmar.

Queda pendiente repetir la comparación en condiciones idénticas durante varias horas con escaneos reales, incluidos documentos en color y NAS con latencia variable.

## Rendimiento de 1.1.8

La lectura por bloques de PDF se comparte entre el lector, la catalogación y la indexación. El módulo de diagnóstico usa las API locales de Windows y ajusta los presupuestos de caché. La prueba `node performance.test.mjs` simula 510 mediciones, ocultación y recuperación ante errores. La prueba `node smoke.mjs` comprueba que se pueda abrir un PDF sin transferir todos sus bloques.

En una prueba de Windows con el mismo PDF local sintético de 200 páginas y 90 órdenes de avance en tres minutos, el monitor externo registró 301,1 MiB de memoria privada media en 1.1.7 y 290,3 MiB durante el desarrollo de 1.1.8. El pico pasó de 330,8 a 335,8 MiB y la CPU de 3,36 % a 4,39 % de un núcleo. Se midió una vez por versión, con otras pruebas concurrentes, antes del último ajuste de minimización. El resultado depende del equipo y del documento.

Con un EPUB sintético de 12 000 referencias a un capítulo de 700 párrafos, se minimizó la ventana durante el recuento. En unos 25 segundos, el tiempo de CPU conjunto pasó de 6,91 segundos en 1.1.7 a 0,50 en 1.1.8. Windows avisa ahora de la minimización incluso cuando WebView2 sigue declarando visible el documento.

La lectura parcial del contenedor ZIP se incorporó en la versión 1.1.9.

## Revisión de arquitectura de 1.1.7

El módulo de intercambio comparte el cálculo incremental de SHA-256 con las copias sin conexión. El módulo NAS conserva la validación de tamaño y fecha, el archivo temporal y la actualización de SQLite. La copia se publica después de sincronizar el temporal. El cambio de nombre y la confirmación de SQLite siguen siendo operaciones separadas.

Al copiar un archivo sintético local de 128 MiB, el pico del proceso Rust en Windows pasó de 137,3 MiB a 9,6 MiB en dos ejecuciones aisladas, una por implementación. La prueba comprueba las huellas de origen y destino. Para repetir la medición actual usa `cargo test --manifest-path src-tauri/Cargo.toml memory_pin -- --ignored --nocapture`. En 1.1.7 la apertura de EPUB y PDF entregaba el archivo completo a WebView2 y queda fuera de esta medición.

Manga separa los fallos de escritura del progreso de los fallos de carga de páginas. La caché paginada descarta imágenes secundarias cuando supera cuatro páginas o 32 MiB estimados. Las páginas visibles se conservan aunque superen ese presupuesto.

## Próxima revisión de mantenimiento

| Prioridad | Trabajo propuesto | Cómo comprobarlo |
| --- | --- | --- |
| Alta | Proteger la importación web ante cambios en las páginas de descarga. | Probar con respuestas locales una ficha modificada, un enlace caducado, una cancelación y una descarga repetida. Comprobar que no quedan archivos parciales ni entradas duplicadas. |
| Alta | Ampliar las pruebas de sincronización de colecciones. | Simular la desconexión de un equipo, eliminar y volver a crear una colección y comprobar qué libros conserva cada equipo al reconectar. |
| Alta | Medir la memoria del lector de manga en sesiones largas. | Comparar recorridos verticales y paginados con el mismo tomo en disco y en NAS. Registrar los picos y el consumo al volver a Inicio. |
| Media | Comprobar los diálogos y menús con teclado y ampliación de pantalla. | Verificar foco, Escape, nombres largos y controles visibles en las variantes claras y oscuras. |

## Siguientes mejoras propuestas

- **Manga**. Guardar el sentido de lectura por serie y estudiar la sincronización de la posición interna de la tira entre equipos. La recuperación local está disponible desde 1.1.1.
- **Biblioteca**. Identificar huecos en la numeración de una serie y permitir corregirlos sin renombrar archivos.
- **Descargas**. Ampliar las pruebas con desconexiones durante la escritura en NAS, cuotas de red y catálogos OPDS con enlaces temporales.
- **Publicación**. Automatizar la comprobación de versiones entre Cargo, Tauri, scripts de distribución, documentación y etiqueta antes de publicar.

## En estudio

- **Novelas ligeras y web**. Evaluar seguimiento por capítulo y volumen para obras importadas, partiendo del lector EPUB existente.
- **Linux**. Inventariar dependencias de Windows, especialmente WebView2, voces y descompresión. Probar primero la apertura de EPUB y PDF y el guardado del progreso.
- **Móvil**. Probar una interfaz táctil con biblioteca local y estudiar cómo compartir el progreso con el escritorio.

## Mantenimiento del historial

1. Al integrar un cambio visible, descríbelo en **Sin publicar** de [CHANGELOG.md](CHANGELOG.md) y actualiza las instrucciones afectadas.
2. Al publicar, mueve esas entradas a la versión correspondiente, revisa la guía y retira de aquí las propuestas terminadas.
3. Comprueba que la etiqueta apunta al commit probado de `main` y que el actualizador lo reconoce. Documenta por separado si se ofrecen binarios.
