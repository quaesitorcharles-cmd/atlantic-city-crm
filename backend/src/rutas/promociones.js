// Promociones dirigidas por segmento (RF-06, RF-07, CU-07)
const express = require('express');
const { pool, query } = require('../config/db');
const { asincrono, ErrorHttp } = require('../middleware/errores');
const { autorizar } = require('../middleware/auth');
const { validarPromocion } = require('../reglas/validaciones');
const { filtrarDestinatarios, calcularEfectividad, sugerirPromociones, promocionesPorVencer } = require('../reglas/promociones');

const router = express.Router();

// GET /api/promociones -> lista con enviados, usados y efectividad
router.get('/', asincrono(async (req, res) => {
  const filas = await query(
    `SELECT p.*, s.codigo AS segmento,
            COUNT(pc.cliente_id) AS enviados, COUNT(pc.usado_en) AS usados
       FROM promocion p
       JOIN segmento s ON s.id = p.segmento_id
       LEFT JOIN promocion_cliente pc ON pc.promocion_id = p.id
      GROUP BY p.id ORDER BY p.creado_en DESC, p.id DESC`);
  res.json(filas.map(p => ({ ...p, efectividad: calcularEfectividad(p.enviados, p.usados) })));
}));

// GET /api/promociones/sugeridas -> promociones sugeridas según segmento y área preferida (RF-07)
router.get('/sugeridas', autorizar('marketing'), asincrono(async (req, res) => {
  const grupos = await query(
    `SELECT s.codigo AS segmento, s.id AS segmento_id, c.area_preferida AS area,
            COUNT(*) AS clientes, SUM(c.consentimiento_marketing = 1) AS con_consentimiento
       FROM cliente c JOIN segmento s ON s.id = c.segmento_id
      GROUP BY s.id, c.area_preferida`);
  const vigentes = await query(
    `SELECT s.codigo AS segmento, p.area
       FROM promocion p JOIN segmento s ON s.id = p.segmento_id
      WHERE p.estado <> 'finalizada' AND p.fecha_fin >= CURDATE()`);
  const idSegmento = Object.fromEntries(grupos.map(g => [g.segmento, g.segmento_id]));
  res.json(sugerirPromociones(grupos, vigentes).map(s => ({ ...s, segmento_id: idSegmento[s.segmento] })));
}));

// GET /api/promociones/avisos -> promociones que vencen en los próximos 7 días (RF-10)
router.get('/avisos', autorizar('marketing'), asincrono(async (req, res) => {
  const [{ hoy }] = await query("SELECT DATE_FORMAT(CURDATE(), '%Y-%m-%d') AS hoy");
  const vigentes = await query("SELECT id, titulo, estado, fecha_fin FROM promocion WHERE estado <> 'finalizada'");
  res.json(promocionesPorVencer(vigentes, hoy));
}));

// POST /api/promociones -> crea una promoción en borrador
router.post('/', autorizar('marketing'), asincrono(async (req, res) => {
  const errores = validarPromocion(req.body);
  if (errores.length) throw new ErrorHttp(400, 'Datos inválidos', errores);
  const p = req.body;
  const [seg] = await query('SELECT id FROM segmento WHERE id = ?', [p.segmento_id]);
  if (!seg) throw new ErrorHttp(400, 'Datos inválidos', ['El segmento no existe']);
  const r = await query(
    `INSERT INTO promocion (titulo, descripcion, segmento_id, area, descuento, fecha_inicio, fecha_fin, creado_por)
     VALUES (?,?,?,?,?,?,?,?)`,
    [p.titulo.trim(), p.descripcion.trim(), p.segmento_id, p.area || null, Number(p.descuento), p.fecha_inicio, p.fecha_fin, req.usuario.id]);
  res.status(201).json({ id: r.insertId, estado: 'borrador' });
}));

// POST /api/promociones/:id/enviar -> la dirige a los clientes del segmento
// que dieron consentimiento y que aún no la recibieron
router.post('/:id/enviar', autorizar('marketing'), asincrono(async (req, res) => {
  const id = Number(req.params.id);
  const [promo] = await query('SELECT * FROM promocion WHERE id = ?', [id]);
  if (!promo) throw new ErrorHttp(404, 'Promoción no encontrada');
  if (promo.estado === 'finalizada') throw new ErrorHttp(400, 'La promoción ya finalizó');

  const delSegmento = await query(
    'SELECT id, consentimiento_marketing, area_preferida FROM cliente WHERE segmento_id = ?', [promo.segmento_id]);
  const yaEnviados = (await query('SELECT cliente_id FROM promocion_cliente WHERE promocion_id = ?', [id]))
    .map(f => f.cliente_id);
  const destinatarios = filtrarDestinatarios(delSegmento, yaEnviados, promo.area);
  // Si la promoción es de un área, solo cuentan los clientes que prefieren esa área
  const publico = promo.area ? delSegmento.filter(c => c.area_preferida === promo.area) : delSegmento;

  const conexion = await pool.getConnection();
  try {
    await conexion.beginTransaction();
    for (const c of destinatarios) {
      await conexion.query('INSERT INTO promocion_cliente (promocion_id, cliente_id) VALUES (?, ?)', [id, c.id]);
    }
    await conexion.query("UPDATE promocion SET estado = 'enviada' WHERE id = ?", [id]);
    await conexion.commit();
  } catch (err) {
    await conexion.rollback();
    throw err;
  } finally {
    conexion.release();
  }

  res.json({
    enviados: destinatarios.length,
    excluidos_sin_consentimiento: publico.filter(c => !c.consentimiento_marketing).length,
    ya_la_tenian: yaEnviados.length
  });
}));

// POST /api/promociones/:id/uso -> registra que un cliente usó la promoción
router.post('/:id/uso', autorizar('operaciones', 'atencion', 'marketing'), asincrono(async (req, res) => {
  const r = await query(
    'UPDATE promocion_cliente SET usado_en = NOW() WHERE promocion_id = ? AND cliente_id = ? AND usado_en IS NULL',
    [Number(req.params.id), Number(req.body.cliente_id)]);
  if (!r.affectedRows) throw new ErrorHttp(400, 'El cliente no recibió esta promoción o ya la usó');
  res.json({ ok: true });
}));

module.exports = router;
