# Finanzas Web (sin Python ni localhost)

Aplicación web estática lista para publicar en GitHub Pages o Vercel y abrir desde computadora o celular.

## Archivos
- `index.html`: interfaz con **Bootstrap 5** (grillas y componentes responsivos), **Chart.js** y **SheetJS**.
- `styles.css`: ajustes visuales complementarios.
- `app.js`: registro de movimientos/presupuestos en `localStorage` y generación/importación de `finanzas.xlsx` (hojas `YYYY-MM` y `Presupuestos`).

## Flujo con Excel
- El archivo Excel se usa **solo como registro/exportación** (y respaldo importable), sin editarlo directamente desde el navegador.
