// Conexión a MySQL mediante un pool (reutiliza conexiones y mejora el rendimiento)
const mysql = require('mysql2/promise');
require('dotenv').config();

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'atlantic_city',
  waitForConnections: true,
  connectionLimit: 10,
  dateStrings: true,       // las fechas llegan como texto 'YYYY-MM-DD HH:MM:SS'
  decimalNumbers: true     // DECIMAL llega como número
});

// Hora de Lima en cada conexión: NOW(), CURDATE() y las fechas por defecto no dependen
// de la zona horaria del servidor MySQL (observación de la revisión externa: un MySQL en UTC
// guardaba las visitas y quejas con 5 horas de diferencia). Perú no usa horario de verano.
const ZONA_HORARIA = process.env.DB_ZONA_HORARIA || '-05:00';
pool.pool.on('connection', conexion => conexion.query('SET time_zone = ?', [ZONA_HORARIA]));

// Atajo: ejecuta una consulta parametrizada (evita inyección SQL) y devuelve las filas
async function query(sql, params = []) {
  const [filas] = await pool.execute(sql, params);
  return filas;
}

module.exports = { pool, query, ZONA_HORARIA };
