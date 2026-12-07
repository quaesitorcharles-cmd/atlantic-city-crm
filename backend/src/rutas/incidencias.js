// Atención al cliente: quejas y solicitudes, siempre con un responsable (RF-11, OE6)
const express = require('express');
const { query } = require('../config/db');
const { asincrono, ErrorHttp } = require('../middleware/errores');
const { autorizar } = require('../middleware/auth');

const router = express.Router();
const ESTADOS = ['abierta', 'en_proceso', 'cerrada'];

// GET /api/incidencias?estado=abierta
router.get('/', asincrono(async (req, res) => {
  const params = [];
  let where = '';
  if (req.query.estado) {
    where = 'WHERE i.estado = ?';
    params.push(req.query.estado);
  }
  const filas = await query(
    `SELECT i.*, CONCAT(c.nombres, ' ', c.apellidos) AS cliente, u.nombre AS responsable
       FROM incidencia i
       JOIN cliente c ON c.id = i.cliente_id
       JOIN usuario u ON u.id = i.responsable_id
       ${where} ORDER BY i.creada_en DESC, i.id DESC`, params);
  res.json(filas);
}));

// POST /api/incidencias
router.post('/', autorizar('atencion'), asincrono(async (req, res) => {
  const { cliente_id, tipo, descripcion, responsable_id } = req.body;
  const errores = [];
  if (!['queja', 'solicitud'].includes(tipo)) errores.push('Tipo inválido');
  if (!String(descripcion || '').trim()) errores.push('La descripción es obligatoria');
  if (!cliente_id) errores.push('Debe indicar el cliente');
  if (!responsable_id) errores.push('Debe asignar un responsable');
  if (errores.length) throw new ErrorHttp(400, 'Datos inválidos', errores);

  const r = await query(
    'INSERT INTO incidencia (cliente_id, tipo, descripcion, responsable_id) VALUES (?,?,?,?)',
    [cliente_id, tipo, descripcion.trim(), responsable_id]);
  res.status(201).json({ id: r.insertId, estado: 'abierta' });
}));

// PATCH /api/incidencias/:id -> cambia estado y/o responsable
router.patch('/:id', autorizar('atencion'), asincrono(async (req, res) => {
  const id = Number(req.params.id);
  const { estado, responsable_id } = req.body;
  if (estado && !ESTADOS.includes(estado)) throw new ErrorHttp(400, 'Estado inválido');
  const r = await query(
    `UPDATE incidencia
        SET estado = COALESCE(?, estado),
            responsable_id = COALESCE(?, responsable_id),
            cerrada_en = CASE WHEN ? = 'cerrada' THEN NOW() ELSE NULL END
      WHERE id = ?`,
    [estado || null, responsable_id || null, estado || null, id]);
  if (!r.affectedRows) throw new ErrorHttp(404, 'Incidencia no encontrada');
  const [inc] = await query('SELECT * FROM incidencia WHERE id = ?', [id]);
  res.json(inc);
}));

module.exports = router;
