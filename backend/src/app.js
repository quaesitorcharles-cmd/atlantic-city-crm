// Configuración de la aplicación Express (sin iniciar el servidor,
// así las pruebas de integración pueden usarla directamente)
const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const { autenticar } = require('./middleware/auth');
const { manejarErrores } = require('./middleware/errores');

const app = express();
app.use(cors());
app.use(express.json({ limit: '100kb' }));

// Rutas públicas
app.get('/api/salud', (req, res) => res.json({ estado: 'ok' }));
app.use('/api/auth', require('./rutas/auth'));

// Rutas protegidas: requieren sesión
app.use('/api/clientes', autenticar, require('./rutas/clientes'));
app.use('/api/segmentos', autenticar, require('./rutas/segmentos'));
app.use('/api/promociones', autenticar, require('./rutas/promociones'));
app.use('/api/incidencias', autenticar, require('./rutas/incidencias'));
app.use('/api/reportes', autenticar, require('./rutas/reportes'));
app.use('/api/usuarios', autenticar, require('./rutas/usuarios'));

app.use('/api', (req, res) => res.status(404).json({ error: 'Ruta no encontrada' }));

// Sirve el frontend compilado (React) si existe
const carpetaFront = path.join(__dirname, '..', '..', 'frontend', 'dist');
if (fs.existsSync(carpetaFront)) {
  app.use(express.static(carpetaFront));
  app.get('*', (req, res) => res.sendFile(path.join(carpetaFront, 'index.html')));
}

app.use(manejarErrores);

module.exports = app;
