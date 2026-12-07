// Segmentos de clientes (RF-05)
const express = require('express');
const { query } = require('../config/db');
const { asincrono } = require('../middleware/errores');
const { autorizar } = require('../middleware/auth');
const { recalcularSegmentos } = require('../servicios/segmentar');

const router = express.Router();

// GET /api/segmentos -> segmentos con la cantidad de clientes de cada uno
router.get('/', asincrono(async (req, res) => {
  const filas = await query(
    `SELECT s.id, s.codigo, s.nombre, s.descripcion, COUNT(c.id) AS clientes,
            SUM(c.consentimiento_marketing = 1) AS con_consentimiento
       FROM segmento s LEFT JOIN cliente c ON c.segmento_id = s.id
      GROUP BY s.id ORDER BY s.id`);
  // Detalle por área preferida, para saber a cuántos llegaría una promoción de un área
  const detalle = await query(
    `SELECT segmento_id, area_preferida AS area, COUNT(*) AS clientes,
            SUM(consentimiento_marketing = 1) AS con_consentimiento
       FROM cliente WHERE area_preferida IS NOT NULL GROUP BY segmento_id, area_preferida`);
  res.json(filas.map(f => ({
    ...f,
    con_consentimiento: Number(f.con_consentimiento || 0),
    por_area: Object.fromEntries(detalle.filter(d => d.segmento_id === f.id)
      .map(d => [d.area, { clientes: d.clientes, con_consentimiento: Number(d.con_consentimiento) }]))
  })));
}));

// POST /api/segmentos/recalcular -> recálculo manual (además del automático diario)
router.post('/recalcular', autorizar('marketing'), asincrono(async (req, res) => {
  res.json(await recalcularSegmentos());
}));

module.exports = router;
