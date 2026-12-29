# The Brothers · Apaseo el Grande

App interna de la tienda: stock, ventas del día, pedidos de clientes y reabastecer.
Funciona en Android y iPhone como app instalada (PWA). Los datos viven en Firebase
y solo los ven los usuarios de la tienda.

- `docs/` — la app publicada (GitHub Pages).
- `src/` — código fuente. `./build.sh` genera `docs/app.js` y `docs/sw.js`.
- `firestore.rules` — reglas de seguridad de la base de datos.
