// Gestión de clientes: perfil único, detección de duplicados, perfil 360° y visitas
// (RF-01, RF-02, RF-03, RF-04)
const express = require('express');
const { query } = require('../config/db');
const { asincrono, ErrorHttp } = require('../middleware/errores');
const { autorizar } = require('../middleware/auth');
const { validarCliente, validarVisita } = require('../reglas/validaciones');
const { normalizarDocumento, normalizarCorreo, esPosibleDuplicado } = require('../reglas/duplicados');
const { resumirActividad } = require('../reglas/segmentacion');
const { armarSugerencia } = require('../reglas/promociones');
const { recalcularCliente } = require('../servicios/segmentar');

const router = express.Router();

// Quién puede registrar o editar clientes
const PUEDE_EDITAR = ['operaciones', 'atencion', 'marketing'];

// GET /api/clientes?buscar=texto&segmento=VIP&area=casino
router.get('/', asincrono(async (req, res) => {
  const filtros = [];
  const params = [];
  if (req.query.buscar) {
    filtros.push('(c.nombres LIKE ? OR c.apellidos LIKE ? OR c.numero_documento LIKE ? OR c.correo LIKE ?)');
    const t = `%${req.query.buscar}%`;
    params.push(t, t, t, t);
  }
  if (req.query.segmento) {
    filtros.push('s.codigo = ?');
    params.push(req.query.segmento);
  }
  if (req.query.area) {
    filtros.push('c.area_preferida = ?');
    params.push(req.query.area);
  }
  const where = filtros.length ? `WHERE ${filtros.join(' AND ')}` : '';
  const filas = await query(
    `SELECT c.id, c.tipo_documento, c.numero_documento, c.nombres, c.apellidos, c.correo, c.telefono,
            c.consentimiento_marketing, c.area_preferida, s.codigo AS segmento
       FROM cliente c LEFT JOIN segmento s ON s.id = c.segmento_id
       ${where}
      ORDER BY c.apellidos, c.nombres
      LIMIT 200`, params);
  res.json(filas);
}));

// GET /api/clientes/:id  -> perfil 360°: datos, actividad, visitas, promociones e incidencias
router.get('/:id', asincrono(async (req, res) => {
  const id = Number(req.params.id);
  const [cliente] = await query(
    `SELECT c.*, s.codigo AS segmento, s.nombre AS segmento_nombre
       FROM cliente c LEFT JOIN segmento s ON s.id = c.segmento_id WHERE c.id = ?`, [id]);
  if (!cliente) throw new ErrorHttp(404, 'Cliente no encontrado');

  const visitas = await query(
    'SELECT id, fecha, area, monto FROM visita WHERE cliente_id = ? ORDER BY fecha DESC', [id]);
  const promociones = await query(
    `SELECT p.id, p.titulo, p.descuento, pc.enviado_en, pc.usado_en
       FROM promocion_cliente pc JOIN promocion p ON p.id = pc.promocion_id
      WHERE pc.cliente_id = ? ORDER BY pc.enviado_en DESC`, [id]);
  const incidencias = await query(
    `SELECT i.id, i.tipo, i.descripcion, i.estado, i.creada_en, u.nombre AS responsable
       FROM incidencia i JOIN usuario u ON u.id = i.responsable_id
      WHERE i.cliente_id = ? ORDER BY i.creada_en DESC`, [id]);

  // Promoción sugerida para este cliente (RF-07): solo si acepta recibir promociones
  const sugerencia = cliente.consentimiento_marketing ? armarSugerencia(cliente.segmento, cliente.area_preferida) : null;

  res.json({ ...cliente, actividad: resumirActividad(visitas), visitas, promociones, incidencias, sugerencia });
}));

// Busca registros iguales (documento o correo) y parecidos (nombre + fecha de nacimiento)
async function buscarDuplicados(datos, excluirId = 0) {
  const iguales = await query(
    `SELECT id, nombres, apellidos, numero_documento, correo FROM cliente
      WHERE id <> ? AND ((tipo_documento = ? AND numero_documento = ?) OR (correo IS NOT NULL AND correo = ?))`,
    [excluirId, datos.tipo_documento, datos.numero_documento, datos.correo]);
  const mismaFecha = datos.fecha_nacimiento
    ? await query('SELECT id, nombres, apellidos, fecha_nacimiento, numero_documento FROM cliente WHERE id <> ? AND fecha_nacimiento = ?',
      [excluirId, datos.fecha_nacimiento])
    : [];
  const parecidos = mismaFecha.filter(c => esPosibleDuplicado(c, datos));
  return { iguales, parecidos };
}

function limpiarCliente(body) {
  return {
    tipo_documento: body.tipo_documento,
    numero_documento: normalizarDocumento(body.numero_documento),
    nombres: String(body.nombres || '').trim(),
    apellidos: String(body.apellidos || '').trim(),
    correo: normalizarCorreo(body.correo),
    telefono: body.telefono ? String(body.telefono).replace(/\s/g, '') : null,
    fecha_nacimiento: body.fecha_nacimiento || null,
    consentimiento_datos: body.consentimiento_datos ? 1 : 0,
    consentimiento_marketing: body.consentimiento_marketing ? 1 : 0
  };
}

// POST /api/clientes  -> registra un cliente una sola vez (RF-01, RF-02)
// Si hay un posible duplicado (mismo nombre y fecha de nacimiento), responde 409
// y solo lo registra si se envía confirmar_duplicado = true.
router.post('/', autorizar(...PUEDE_EDITAR), asincrono(async (req, res) => {
  const errores = validarCliente(req.body);
  if (errores.length) throw new ErrorHttp(400, 'Datos inválidos', errores);

  const datos = limpiarCliente(req.body);
  const { iguales, parecidos } = await buscarDuplicados(datos);
  if (iguales.length) {
    throw new ErrorHttp(409, 'El cliente ya está registrado (mismo documento o correo)', { existentes: iguales });
  }
  if (parecidos.length && !req.body.confirmar_duplicado) {
    throw new ErrorHttp(409, 'Posible duplicado: ya existe un cliente con el mismo nombre y fecha de nacimiento', { parecidos });
  }

  const r = await query(
    `INSERT INTO cliente (tipo_documento, numero_documento, nombres, apellidos, correo, telefono,
                          fecha_nacimiento, consentimiento_datos, consentimiento_marketing, segmento_id, creado_por)
     VALUES (?,?,?,?,?,?,?,?,?,(SELECT id FROM segmento WHERE codigo = 'INACTIVO'),?)`,
    [datos.tipo_documento, datos.numero_documento, datos.nombres, datos.apellidos, datos.correo, datos.telefono,
      datos.fecha_nacimiento, datos.consentimiento_datos, datos.consentimiento_marketing, req.usuario.id]);
  res.status(201).json({ id: r.insertId, ...datos });
}));

// PUT /api/clientes/:id  -> actualiza datos del cliente
router.put('/:id', autorizar(...PUEDE_EDITAR), asincrono(async (req, res) => {
  const id = Number(req.params.id);
  const errores = validarCliente(req.body);
  if (errores.length) throw new ErrorHttp(400, 'Datos inválidos', errores);
  const datos = limpiarCliente(req.body);
  const { iguales } = await buscarDuplicados(datos, id);
  if (iguales.length) throw new ErrorHttp(409, 'Otro cliente ya usa ese documento o correo', { existentes: iguales });

  const r = await query(
    `UPDATE cliente SET tipo_documento=?, numero_documento=?, nombres=?, apellidos=?, correo=?, telefono=?,
            fecha_nacimiento=?, consentimiento_datos=?, consentimiento_marketing=? WHERE id=?`,
    [datos.tipo_documento, datos.numero_documento, datos.nombres, datos.apellidos, datos.correo, datos.telefono,
      datos.fecha_nacimiento, datos.consentimiento_datos, datos.consentimiento_marketing, id]);
  if (!r.affectedRows) throw new ErrorHttp(404, 'Cliente no encontrado');
  res.json({ id, ...datos });
}));

// POST /api/clientes/:id/visitas  -> registra una visita o consumo (RF-03)
router.post('/:id/visitas', autorizar('operaciones', 'atencion'), asincrono(async (req, res) => {
  const id = Number(req.params.id);
  const errores = validarVisita(req.body);
  if (errores.length) throw new ErrorHttp(400, 'Datos inválidos', errores);
  const [cliente] = await query('SELECT id FROM cliente WHERE id = ?', [id]);
  if (!cliente) throw new ErrorHttp(404, 'Cliente no encontrado');

  // Si no se indica fecha, se usa la hora del servidor de base de datos (NOW())
  const r = await query(
    'INSERT INTO visita (cliente_id, fecha, area, monto, registrado_por) VALUES (?, COALESCE(?, NOW()), ?, ?, ?)',
    [id, req.body.fecha || null, req.body.area, Number(req.body.monto), req.usuario.id]);
  const [visita] = await query('SELECT id, cliente_id, fecha, area, monto FROM visita WHERE id = ?', [r.insertId]);
  const segmento = await recalcularCliente(id);
  res.status(201).json({ ...visita, segmento });
}));

module.exports = router;
