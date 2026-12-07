// Reglas de los reportes (RF-08). Funciones puras: se prueban sin base de datos.

const FECHA_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_DIAS = 366;

function esFechaValida(texto) {
  if (!FECHA_RE.test(String(texto || ''))) return false;
  const d = new Date(`${texto}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === texto;
}

// Fecha local 'YYYY-MM-DD' (sin pasar por UTC, para no correr un día en Lima)
function aTexto(d) {
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/**
 * Valida el rango de fechas de un reporte. Si no se envía, usa los últimos 30 días.
 * @returns {{desde:string, hasta:string, errores:string[]}}
 */
function resolverRango(desde, hasta, hoy = new Date()) {
  const errores = [];
  const fin = hasta || aTexto(hoy);
  let inicio = desde;
  if (!inicio) {
    const d = new Date(`${fin}T12:00:00`);
    d.setDate(d.getDate() - 29); // 30 días contando hoy
    inicio = Number.isNaN(d.getTime()) ? '' : aTexto(d);
  }
  if (!esFechaValida(inicio) || !esFechaValida(fin)) {
    errores.push('Las fechas deben tener el formato AAAA-MM-DD');
  } else {
    const dias = (new Date(fin) - new Date(inicio)) / 86400000;
    if (dias < 0) errores.push('La fecha "desde" no puede ser posterior a "hasta"');
    else if (dias >= MAX_DIAS) errores.push('El rango no puede superar un año');
  }
  return { desde: inicio, hasta: fin, errores };
}

// Ordena las promociones de la más exitosa a la menos exitosa (efectividad y luego usos)
function ordenarPorExito(promociones) {
  return [...promociones].sort((a, b) => (b.efectividad - a.efectividad) || (b.usados - a.usados) || (a.id - b.id));
}

module.exports = { resolverRango, esFechaValida, ordenarPorExito, MAX_DIAS };
