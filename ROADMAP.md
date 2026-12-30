# Hoja de ruta de Yachay

[Inicio](README.md) · [Historial de versiones](CHANGELOG.md)

Partimos de **v1.1.0** para Windows x64. Las siguientes prioridades son propuestas sin fechas ni números de versión comprometidos. Los cambios publicados se registran en el historial.

## Próxima revisión de mantenimiento

| Prioridad | Trabajo propuesto | Cómo comprobarlo |
| --- | --- | --- |
| Alta | Proteger la importación web ante cambios en las páginas de descarga. | Probar con respuestas locales una ficha modificada, un enlace caducado, una cancelación y una descarga repetida. Comprobar que no quedan archivos parciales ni entradas duplicadas. |
| Alta | Ampliar las pruebas de sincronización de colecciones. | Simular la desconexión de un equipo, eliminar y volver a crear una colección y comprobar qué libros conserva cada equipo al reconectar. |
| Alta | Medir la memoria del lector de manga en sesiones largas. | Comparar recorridos verticales y paginados con el mismo tomo en disco y en NAS. Registrar los picos y el consumo al volver a Inicio. |
| Media | Comprobar los diálogos y menús con teclado y ampliación de pantalla. | Verificar foco, Escape, nombres largos y controles visibles en las variantes claras y oscuras. |

## Siguientes mejoras propuestas

- **Manga**. Recuperar la posición dentro de una imagen vertical y guardar el sentido de lectura por serie. Al reabrir un tomo, comprobar que se vuelve a la misma viñeta incluso después de cambiar el tamaño de la ventana.
- **Biblioteca**. Identificar huecos en la numeración de una serie y permitir corregirlos sin renombrar archivos.
- **Descargas**. Evaluar una cola con reintentos manuales y estado por archivo. Evitar guardar credenciales o direcciones temporales en el historial.
- **Publicación**. Automatizar la comprobación de versiones entre Cargo, Tauri, scripts de distribución, documentación y etiqueta antes de publicar.

## En estudio

- **Novelas ligeras y web**. Evaluar seguimiento por capítulo y volumen para obras importadas, partiendo del lector EPUB existente.
- **Linux**. Inventariar dependencias de Windows, especialmente WebView2, voces y descompresión. Probar primero la apertura de EPUB y PDF y el guardado del progreso.
- **Móvil**. Probar una interfaz táctil con biblioteca local y estudiar cómo compartir el progreso con el escritorio.

## Mantenimiento del historial

1. Al integrar un cambio visible, descríbelo en **Sin publicar** de [CHANGELOG.md](CHANGELOG.md) y actualiza las instrucciones afectadas.
2. Al publicar, mueve esas entradas a la versión correspondiente, revisa la guía y retira de aquí las propuestas terminadas.
3. Comprueba que la etiqueta apunta al commit probado de `main` y que el actualizador lo reconoce. Documenta por separado si se ofrecen binarios.
