# Pruebas con el sistema en ejecución

Estas pruebas necesitan el sistema funcionando (`cd backend && npm run db:init && npm start`).

| Script | Qué prueba | Cómo se ejecuta |
|---|---|---|
| `funcionales.py` | 26 flujos en el navegador (PF-01 a PF-26), con los 5 roles y vista de celular | `pip install playwright openpyxl` · `playwright install chromium` · `python funcionales.py` |
| `accesibilidad.py` | NF-08: WCAG 2.2 AA con axe-core en 9 pantallas | `npm install` · `python accesibilidad.py` |
| `teclado.py` | NF-09: uso solo con teclado | `python teclado.py` |
| `no_funcionales.js` | NF-01 a NF-07: carga con 50 usuarios, contraseñas, inyección SQL, restricciones, token, privacidad | `DB_PASSWORD=<clave de MySQL> node no_funcionales.js` |

`funcionales.py` crea datos (clientes, promociones, un usuario): ejecútelo con la base recién inicializada.
Los resultados y capturas se guardan en `resultados/`.
