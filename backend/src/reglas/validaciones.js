// Validaciones en el backend. El frontend también valida, pero el backend
// es la última línea de defensa (no se confía solo en el frontend).

const TIPOS_DOC = ['DNI', 'CE', 'PASAPORTE'];
const AREAS = ['casino', 'hotel', 'restaurante', 'espectaculos'];
const CORREO_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validarCliente(c) {
  const errores = [];
  if (!TIPOS_DOC.includes(c.tipo_documento)) errores.push('Tipo de documento inválido');
  const doc = String(c.numero_documento || '').replace(/[\s.\-]/g, '');
  if (c.tipo_documento === 'DNI' && !/^\d{8}$/.test(doc)) errores.push('El DNI debe tener 8 dígitos');
  if (c.tipo_documento !== 'DNI' && !/^[A-Za-z0-9]{6,20}$/.test(doc)) errores.push('Documento inválido');
  if (!String(c.nombres || '').trim()) errores.push('Los nombres son obligatorios');
  if (!String(c.apellidos || '').trim()) errores.push('Los apellidos son obligatorios');
  if (c.correo && !CORREO_RE.test(String(c.correo).trim())) errores.push('Correo inválido');
  if (c.telefono && !/^\+?\d{7,15}$/.test(String(c.telefono).replace(/\s/g, ''))) errores.push('Teléfono inválido');
  if (!c.consentimiento_datos) errores.push('Se requiere el consentimiento de tratamiento de datos (Ley N.° 29733)');
  return errores;
}

function validarVisita(v) {
  const errores = [];
  if (!AREAS.includes(v.area)) errores.push('Área inválida');
  const monto = Number(v.monto);
  if (Number.isNaN(monto) || monto < 0) errores.push('El monto debe ser un número mayor o igual a 0');
  return errores;
}

function validarPromocion(p) {
  const errores = [];
  if (!String(p.titulo || '').trim()) errores.push('El título es obligatorio');
  if (!String(p.descripcion || '').trim()) errores.push('La descripción es obligatoria');
  const d = Number(p.descuento);
  if (!(d > 0 && d <= 100)) errores.push('El descuento debe estar entre 1 y 100');
  if (!p.segmento_id) errores.push('Debe elegir un segmento');
  if (p.area && !AREAS.includes(p.area)) errores.push('Área inválida');
  if (!p.fecha_inicio || !p.fecha_fin) errores.push('Las fechas son obligatorias');
  else if (p.fecha_fin < p.fecha_inicio) errores.push('La fecha de fin no puede ser anterior a la de inicio');
  return errores;
}

module.exports = { validarCliente, validarVisita, validarPromocion, TIPOS_DOC, AREAS };
