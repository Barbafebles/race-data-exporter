# 🏎️ GPRO Race Engineer v6

Extensión de Chrome (Manifest V3): tu ingeniero de carrera para GPRO en un
panel lateral. Descarga los datos de tu equipo desde la API oficial y los
muestra de forma que se entienden sin ser desarrollador.

Sucesora del exportador en Python `GPRO_Exportar_Mac_v7.py` (volcaba a Excel).

## ✨ Qué hace

- Descarga las 33 secciones de la API (coche, piloto, práctica Q1, quali Q2,
  análisis de carrera, testing, meteo, economía, rivales, oficina…).
- **Vista jugador (predeterminada)**:
  - 📊 **Resumen con tarjetas** arriba del todo: dinero, coche (P/M/A),
    próxima carrera y piloto, de un vistazo.
  - 📰 **Titulares por sección**: cada bloque muestra su resumen en una línea
    sin necesidad de desplegarlo.
  - 🏎️ **Coche**: piezas ordenadas por desgaste (la peor primero) con barras
    de color y aviso de la pieza más desgastada.
  - 🌦️ **Meteo** como tabla por intervalos (Q1…Q4) en vez del objeto en bruto.
  - ⛽ **Stints** como tabla con combustible usado y desgaste de neumáticos
    **calculados de tus datos** (inicial − final), sin inventar nada.
  - ⏱️ Tiempos de vuelta en formato `m:ss.mmm` en vez de segundos sueltos.
- **Vista técnica**: JSON completo de cada respuesta, con ruta, nº de campos
  y botón para copiar el JSON. Las dos vistas usan las mismas respuestas.
- Indica las peticiones restantes (`apiRequestsRemaining`) y se detiene sola
  ante un 401/403/429 o si quedan 2 o menos.
- Exporta al formato elegido en Ajustes: JSON o Excel (.xlsx con hojas
  `Información`, `Estado`, una por sección y `Datos estrategia`).

## 🚀 Instalación / actualización

1. Clona este repositorio o descomprime su ZIP.
2. En `chrome://extensions`, activa el **modo desarrollador** y pulsa
   **"Cargar descomprimida"** seleccionando la carpeta que contiene `manifest.json`.
   (Si vienes de otra versión, elimina la anterior primero.)
3. En **Ajustes**: elige vista (jugador/técnica), pega tu token, el formato
   de exportación y los parámetros históricos si los necesitas.
4. Pulsa **"Actualizar datos"**.

## 🔒 Privacidad

El token se guarda solo en `chrome.storage.local` de tu navegador y viaja
únicamente en la cabecera `Authorization: Bearer` hacia la API configurada.
No está incluido en el código, pero sí sale de tu máquina al autenticarse ante la API. La URL base es configurable: utiliza solamente el destino oficial de GPRO. La extensión es de solo
lectura: no compra, no cambia setups, no escribe en tu cuenta.

## 🗺️ Roadmap

- [x] Réplica del exportador v7 en el navegador
- [x] Vista jugador / vista técnica con tests
- [ ] **Motor de estrategia**: recomendar paradas, compuesto y setup a partir
      de tus stints y la práctica (los cálculos descriptivos ya están)
- [ ] Comparativa automática con rivales del grupo

## 🛠️ Estructura

| Archivo | Qué es |
| ------- | ------ |
| `manifest.json` | Manifiesto MV3: permisos, panel lateral, ajustes |
| `gpro-api.js` | Cliente API: secciones, rutas, reintentos, límites |
| `player-view.js` | Vista jugador: tarjetas, titulares, tablas y formato |
| `background.js` | Abre el panel lateral al pulsar el icono |
| `sidepanel.html` / `sidepanel.js` | Panel: resumen, bloques, estado y exportación |
| `options.html` / `options.js` | Ajustes: token, vista, formato, URL e históricos |
| `tests/view-test.mjs` | Tests de la vista (`node tests/view-test.mjs`) |
| `vendor/` | SheetJS en local para generar el Excel |

## 📄 Licencia

El README anterior indicaba MIT, pero no hay un archivo LICENSE en el árbol revisado. La formalización de la licencia queda pendiente de decisión de la autora.

## Estado y verificación

Proyecto privado en desarrollo. Auditoría del 11 de octubre de 2026: `node tests/view-test.mjs` pasó los nueve grupos de comprobaciones de la vista en Node 24. La autora confirma que la extensión funciona con la API de GPRO. La auditoría no repitió esas llamadas reales ni validó exportación Excel, instalación en Chrome o todas las secciones. Algunas rutas son candidatas y su disponibilidad depende de la API y de la cuenta.

El token se almacena en `chrome.storage.local`, sin cifrado adicional implementado por la extensión. No compartir tokens, capturas de ajustes ni exportaciones con datos privados. La validación estricta del destino antes de enviar `Authorization` queda pendiente de revisión técnica. Las pruebas usan un DOM simulado y no reemplazan una prueba de navegador. SheetJS está incluida en `vendor/`; su versión y licencia deben documentarse antes de distribuir la extensión.
