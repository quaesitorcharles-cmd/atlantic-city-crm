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

// Atajo: ejecuta una consulta parametrizada (evita inyección SQL) y devuelve las filas
async function query(sql, params = []) {
  const [filas] = await pool.execute(sql, params);
  return filas;
}

module.exports = { pool, query };
