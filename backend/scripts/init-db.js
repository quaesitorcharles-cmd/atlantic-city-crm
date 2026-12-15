// Crea la base de datos (schema.sql), carga los datos de prueba (seed.sql)
// y calcula los segmentos. Uso: npm run db:init
// Usa el nombre de base indicado en DB_NAME (.env).
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

async function inicializar(nombreBase = process.env.DB_NAME || 'atlantic_city') {
  const leer = archivo => fs.readFileSync(path.join(__dirname, '..', '..', 'database', archivo), 'utf8')
    .replace(/atlantic_city/g, nombreBase);

  const conexion = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    multipleStatements: true
  });
  try {
    // Los datos de prueba usan NOW() y CURDATE(): se cargan en hora de Lima
    await conexion.query('SET time_zone = ?', [process.env.DB_ZONA_HORARIA || '-05:00']);
    await conexion.query(leer('schema.sql'));
    await conexion.query(leer('seed.sql'));
  } finally {
    await conexion.end();
  }

  // Segmentación inicial
  process.env.DB_NAME = nombreBase;
  const { recalcularSegmentos } = require('../src/servicios/segmentar');
  return recalcularSegmentos();
}

if (require.main === module) {
  inicializar()
    .then(r => {
      console.log(`Base "${process.env.DB_NAME}" lista. Segmentos:`, r.porSegmento);
      process.exit(0);
    })
    .catch(err => {
      console.error('No se pudo inicializar la base de datos:', err.message);
      process.exit(1);
    });
}

module.exports = { inicializar };
