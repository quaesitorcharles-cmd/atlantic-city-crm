// Recalcula el segmento y el área preferida de los clientes (RF-05, RF-10).
// Se ejecuta automáticamente una vez al día, a pedido y al registrar cada visita.
const { pool } = require('../config/db');
const { calcularSegmento, elegirAreaPreferida, DIAS_VENTANA } = require('../reglas/segmentacion');

// Visitas y gasto por cliente y por área en los últimos 90 días.
// Si se indica clienteId, solo trae ese cliente.
async function leerActividad(conexion, clienteId = null) {
  const [filas] = await conexion.query(
    `SELECT c.id, v.area, COUNT(v.id) AS visitas, COALESCE(SUM(v.monto), 0) AS gasto
       FROM cliente c
       LEFT JOIN visita v ON v.cliente_id = c.id AND v.fecha >= (NOW() - INTERVAL ? DAY)
      ${clienteId ? 'WHERE c.id = ?' : ''}
      GROUP BY c.id, v.area`, clienteId ? [DIAS_VENTANA, clienteId] : [DIAS_VENTANA]);

  // Agrupa por cliente: { id: { visitas, gasto, porArea: { casino: {visitas, gasto}, ... } } }
  const porCliente = new Map();
  for (const f of filas) {
    const c = porCliente.get(f.id) || { visitas: 0, gasto: 0, porArea: {} };
    if (f.area) {
      c.visitas += Number(f.visitas);
      c.gasto += Number(f.gasto);
      c.porArea[f.area] = { visitas: Number(f.visitas), gasto: Number(f.gasto) };
    }
    porCliente.set(f.id, c);
  }
  return porCliente;
}

function clasificar(actividad) {
  return {
    segmento: calcularSegmento(actividad),
    area: elegirAreaPreferida(actividad.porArea)
  };
}

async function recalcularSegmentos() {
  const conexion = await pool.getConnection();
  try {
    const [segmentos] = await conexion.query('SELECT id, codigo FROM segmento');
    const idPorCodigo = Object.fromEntries(segmentos.map(s => [s.codigo, s.id]));
    const actividad = await leerActividad(conexion);

    // Todo en una transacción: o se actualizan todos o ninguno
    await conexion.beginTransaction();
    const conteo = {};
    for (const [id, datos] of actividad) {
      const { segmento, area } = clasificar(datos);
      conteo[segmento] = (conteo[segmento] || 0) + 1;
      await conexion.query('UPDATE cliente SET segmento_id = ?, area_preferida = ? WHERE id = ?',
        [idPorCodigo[segmento], area, id]);
    }
    await conexion.commit();
    return { clientes: actividad.size, porSegmento: conteo, fecha: new Date().toISOString() };
  } catch (err) {
    await conexion.rollback();
    throw err;
  } finally {
    conexion.release();
  }
}

// Recalcula solo un cliente (se usa al registrar una visita, para que el perfil se actualice al instante)
async function recalcularCliente(clienteId) {
  const actividad = await leerActividad(pool, clienteId);
  const { segmento, area } = clasificar(actividad.get(clienteId) || { visitas: 0, gasto: 0, porArea: {} });
  await pool.query(
    'UPDATE cliente SET segmento_id = (SELECT id FROM segmento WHERE codigo = ?), area_preferida = ? WHERE id = ?',
    [segmento, area, clienteId]);
  return segmento;
}

// Pasa a "finalizada" toda promoción cuya fecha de fin ya pasó (RF-10, tarea diaria)
async function finalizarVencidas() {
  const [r] = await pool.query("UPDATE promocion SET estado = 'finalizada' WHERE estado <> 'finalizada' AND fecha_fin < CURDATE()");
  return r.affectedRows;
}

module.exports = { recalcularSegmentos, recalcularCliente, finalizarVencidas };
