# Race Data Exporter

Extensión para Chrome y Brave que descarga tus datos de [GPRO](https://www.gpro.net) (Grand Prix Racing Online), un juego de gestión de equipos de carreras, y los guarda en Excel o JSON.

La hice para mi uso personal: en la web del juego los datos están repartidos en muchas páginas, y así los tengo juntos para analizarlos y preparar cada carrera.

Es un proyecto no oficial, sin relación con GPRO, y de solo lectura: no cambia nada en tu cuenta.

## Cómo funciona

1. Pegas tu propio token de la API de GPRO en los ajustes. El repositorio no incluye ninguno.
2. Eliges qué secciones quieres y, si hace falta, la temporada, la carrera o el grupo.
3. La extensión consulta la API oficial, ordena las respuestas en tablas y te pregunta dónde guardar el archivo.

También muestra un resumen de los datos en un panel lateral.

## Qué puedes descargar

37 secciones, que cubren las 35 rutas de la documentación de la API y los archivos completos del mercado:

- **Mi equipo:** oficina, coche, piloto, director, instalaciones, economía e historiales.
- **Preparar la carrera:** práctica, Q1, Q2, setup y testing.
- **Resultados:** análisis, repetición y resumen de carrera, clasificación y parrilla.
- **Temporada:** calendario, circuitos, neumáticos y estadísticas históricas.
- **Grupo, patrocinadores y mercado** de pilotos y directores.

Puedes filtrar por temporada, carrera y grupo. Cada sección tiene además sus propias opciones: páginas, orden, filtros del mercado o ID concretos. Algunas solo funcionan si eres Supporter.

## El Excel

- La hoja **Índice** resume cada sección y enlaza con sus hojas.
- Los datos sueltos van en una hoja de campo y valor, y cada lista (vueltas, paradas, pilotos…) en su propia tabla con filtros.
- Los números se guardan como números, para poder sumar y ordenar.
- La repetición sale con una fila por vuelta y mánager. GPRO no documenta todos sus campos: los que no se reconocen aparecen como «Dato n».
- Se omiten colores e imágenes, que solo sirven para dibujar la web. El JSON los conserva.

## Instalación

1. Descarga este repositorio.
2. Abre `brave://extensions` o `chrome://extensions` y activa el **modo desarrollador**.
3. Pulsa **Cargar descomprimida** y elige la carpeta que contiene `manifest.json`.
4. Abre el panel, entra en **Ajustes** y pega tu token de la API de GPRO.

Elige las secciones y pulsa **Descargar**. El panel indica cuántas peticiones gastará como máximo y cuántas te quedan. Se detiene sola cuando quedan 2.

## Privacidad

El token se guarda en tu navegador y solo se envía a `www.gpro.net`. No hay servidores propios ni estadísticas de uso. Más detalles en [PRIVACY.md](./PRIVACY.md).

## Desarrollo

No necesita dependencias ni compilación. Con Node 20 o posterior:

```sh
node --test tests/*-test.mjs
```

| Archivo | Función |
| --- | --- |
| `api-catalog.js` | Secciones, rutas y opciones de la API |
| `gpro-api.js` | Peticiones, páginas y límites |
| `export.js` | Convierte las respuestas en tablas y guarda el archivo |
| `xlsx-writer.js` | Genera el `.xlsx` |
| `read-file.js`, `text.js` | Leen los archivos del mercado y limpian el texto |
| `sidepanel.*`, `player-view.js` | Panel y vista de los datos |
| `options.*` | Ajustes |

## Licencia

[MIT](./LICENSE)
