// Reportes y dashboard gerencial (RF-08, RF-09)
const express = require('express');
const ExcelJS = require('exceljs');
const { query } = require('../config/db');
const { asincrono, ErrorHttp } = require('../middleware/errores');
const { autorizar } = require('../middleware/auth');
const { calcularEfectividad } = require('../reglas/promociones');
const { resolverRango, ordenarPorExito } = require('../reglas/reportes');

const router = express.Router();
const PUEDEN_VER = ['gerencia', 'marketing', 'atencion'];

function rangoDe(req) {
  const rango = resolverRango(req.query.desde, req.query.hasta);
  if (rango.errores.length) throw new ErrorHttp(400, 'Rango de fechas inválido', rango.errores);
  return rango;
}

// Condición SQL "columna dentro del rango" (incluye todo el día final)
const enRango = (columna = 'fecha') => `${columna} >= ? AND ${columna} < DATE_ADD(?, INTERVAL 1 DAY)`;

async function efectividadPromociones() {
  const filas = await query(
    `SELECT p.id, p.titulo, s.codigo AS segmento, p.area, p.estado, p.fecha_inicio, p.fecha_fin,
            COUNT(pc.cliente_id) AS enviados, COUNT(pc.usado_en) AS usados
       FROM promocion p JOIN segmento s ON s.id = p.segmento_id
       LEFT JOIN promocion_cliente pc ON pc.promocion_id = p.id
      GROUP BY p.id`);
  return ordenarPorExito(filas.map(p => ({ ...p, efectividad: calcularEfectividad(p.enviados, p.usados) })));
}

// Clientes con más visitas en el rango (y su consumo)
async function clientesMasActivos({ desde, hasta }, limite = 10) {
  return query(
    `SELECT c.id, CONCAT(c.apellidos, ', ', c.nombres) AS cliente, s.codigo AS segmento,
            COUNT(v.id) AS visitas, SUM(v.monto) AS gasto
       FROM visita v JOIN cliente c ON c.id = v.cliente_id
       LEFT JOIN segmento s ON s.id = c.segmento_id
      WHERE ${enRango('v.fecha')}
      GROUP BY c.id ORDER BY visitas DESC, gasto DESC
      LIMIT ${Number(limite)}`, [desde, hasta]);
}

// GET /api/reportes/resumen?desde=AAAA-MM-DD&hasta=AAAA-MM-DD -> indicadores del dashboard
// Sin fechas, usa los últimos 30 días.
router.get('/resumen', autorizar(...PUEDEN_VER), asincrono(async (req, res) => {
  const rango = rangoDe(req);
  const [totales] = await query(
    `SELECT (SELECT COUNT(*) FROM cliente) AS clientes,
            (SELECT COUNT(*) FROM cliente WHERE consentimiento_marketing = 1) AS con_consentimiento,
            (SELECT COUNT(*) FROM visita WHERE ${enRango()}) AS visitas,
            (SELECT COALESCE(SUM(monto),0) FROM visita WHERE ${enRango()}) AS gasto,
            (SELECT COUNT(*) FROM incidencia WHERE estado <> 'cerrada') AS incidencias_abiertas`,
    [rango.desde, rango.hasta, rango.desde, rango.hasta]);

  const porSegmento = await query(
    `SELECT s.codigo, s.nombre, COUNT(c.id) AS clientes
       FROM segmento s LEFT JOIN cliente c ON c.segmento_id = s.id GROUP BY s.id ORDER BY s.id`);

  const porArea = await query(
    `SELECT area, COUNT(*) AS visitas, COALESCE(SUM(monto),0) AS gasto
       FROM visita WHERE ${enRango()} GROUP BY area ORDER BY gasto DESC`, [rango.desde, rango.hasta]);

  const promociones = (await efectividadPromociones()).slice(0, 5);
  const topClientes = await clientesMasActivos(rango);

  res.json({ rango, totales, porSegmento, porArea, promociones, topClientes, generado: new Date().toISOString() });
}));

// ---------------- Exportación a Excel ----------------
const NOMBRE_AREA = { casino: 'Casino', hotel: 'Hotel', restaurante: 'Restaurante', espectaculos: 'Espectáculos' };
const area = a => NOMBRE_AREA[a] || 'Todas';

// Cada reporte: título, columnas y cómo obtener sus filas
const REPORTES = {
  clientes: {
    titulo: 'Clientes por segmento',
    columnas: [['Apellidos', 'apellidos', 24], ['Nombres', 'nombres', 20], ['Documento', 'documento', 16],
      ['Segmento', 'segmento', 12], ['Área preferida', 'area', 15], ['Acepta promociones', 'marketing', 18],
      [`Visitas en el rango`, 'visitas', 18], ['Consumo en el rango (S/)', 'gasto', 22]],
    filas: async r => (await query(
      `SELECT c.apellidos, c.nombres, CONCAT(c.tipo_documento, ' ', c.numero_documento) AS documento,
              s.codigo AS segmento, c.area_preferida, c.consentimiento_marketing,
              COUNT(v.id) AS visitas, COALESCE(SUM(v.monto), 0) AS gasto
         FROM cliente c LEFT JOIN segmento s ON s.id = c.segmento_id
         LEFT JOIN visita v ON v.cliente_id = c.id AND ${enRango('v.fecha')}
        GROUP BY c.id ORDER BY s.id, c.apellidos, c.nombres`, [r.desde, r.hasta]))
      .map(f => ({ ...f, area: area(f.area_preferida), marketing: f.consentimiento_marketing ? 'Sí' : 'No' }))
  },
  visitas: {
    titulo: 'Visitas y consumo',
    columnas: [['Fecha', 'fecha', 18], ['Cliente', 'cliente', 30], ['Área', 'area', 14], ['Monto (S/)', 'monto', 12]],
    filas: async r => (await query(
      `SELECT v.fecha, CONCAT(c.apellidos, ', ', c.nombres) AS cliente, v.area, v.monto
         FROM visita v JOIN cliente c ON c.id = v.cliente_id
        WHERE ${enRango('v.fecha')} ORDER BY v.fecha DESC`, [r.desde, r.hasta]))
      .map(f => ({ ...f, fecha: String(f.fecha).slice(0, 16), area: area(f.area) }))
  },
  promociones: {
    titulo: 'Efectividad de promociones (de la más exitosa a la menos)',
    columnas: [['Promoción', 'titulo', 34], ['Segmento', 'segmento', 12], ['Área', 'area', 14], ['Estado', 'estado', 11],
      ['Inicio', 'fecha_inicio', 12], ['Fin', 'fecha_fin', 12], ['Enviadas', 'enviados', 10], ['Usadas', 'usados', 10],
      ['Efectividad (%)', 'efectividad', 15]],
    filas: async () => (await efectividadPromociones()).map(p => ({ ...p, area: area(p.area) }))
  },
  incidencias: {
    titulo: 'Quejas y solicitudes',
    columnas: [['Fecha', 'creada_en', 18], ['Cliente', 'cliente', 30], ['Tipo', 'tipo', 11], ['Descripción', 'descripcion', 45],
      ['Estado', 'estado', 12], ['Responsable', 'responsable', 20], ['Cerrada', 'cerrada_en', 18]],
    filas: async r => (await query(
      `SELECT i.creada_en, CONCAT(c.apellidos, ', ', c.nombres) AS cliente, i.tipo, i.descripcion, i.estado,
              u.nombre AS responsable, i.cerrada_en
         FROM incidencia i JOIN cliente c ON c.id = i.cliente_id JOIN usuario u ON u.id = i.responsable_id
        WHERE ${enRango('i.creada_en')}
        ORDER BY i.creada_en DESC`, [r.desde, r.hasta]))
      .map(f => ({ ...f, creada_en: String(f.creada_en).slice(0, 16), cerrada_en: f.cerrada_en ? String(f.cerrada_en).slice(0, 16) : '—' }))
  }
};

// GET /api/reportes/excel?tipo=clientes|visitas|promociones|incidencias&desde=&hasta=
router.get('/excel', autorizar(...PUEDEN_VER), asincrono(async (req, res) => {
  const reporte = REPORTES[req.query.tipo];
  if (!reporte) throw new ErrorHttp(400, 'Tipo de reporte inválido', [`Use: ${Object.keys(REPORTES).join(', ')}`]);
  const rango = rangoDe(req);
  const filas = await reporte.filas(rango);

  const libro = new ExcelJS.Workbook();
  libro.creator = 'Atlantic City CRM';
  const hoja = libro.addWorksheet('Reporte');
  hoja.addRow([`Atlantic City · ${reporte.titulo}`]).font = { bold: true, size: 13 };
  hoja.addRow([req.query.tipo === 'promociones' ? 'Todas las promociones' : `Del ${rango.desde} al ${rango.hasta}`]);
  hoja.addRow([`Generado por ${req.usuario.nombre} el ${new Date().toLocaleString('es-PE', { timeZone: 'America/Lima' })}`]);
  hoja.addRow([]);
  const cabecera = hoja.addRow(reporte.columnas.map(c => c[0]));
  cabecera.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  cabecera.eachCell(celda => { celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B2545' } }; });
  for (const f of filas) hoja.addRow(reporte.columnas.map(c => f[c[1]]));
  reporte.columnas.forEach((c, i) => { hoja.getColumn(i + 1).width = c[2]; });
  hoja.views = [{ state: 'frozen', ySplit: 5 }];

  const nombre = `reporte_${req.query.tipo}_${rango.desde}_a_${rango.hasta}.xlsx`;
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${nombre}"`);
  res.setHeader('X-Total-Filas', String(filas.length));
  await libro.xlsx.write(res);
  res.end();
}));

module.exports = router;
