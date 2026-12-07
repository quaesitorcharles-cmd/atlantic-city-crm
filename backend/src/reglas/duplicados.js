// Reglas para detectar clientes duplicados (RF-02).
// Son funciones puras: no usan la base de datos, por eso se prueban con pruebas unitarias.

// Quita espacios, guiones y puntos; pasa a mayúsculas. "  4512-3378 " -> "45123378"
function normalizarDocumento(numero) {
  return String(numero || '').replace(/[\s.\-]/g, '').toUpperCase();
}

// Correo sin espacios y en minúsculas. Si viene vacío devuelve null.
function normalizarCorreo(correo) {
  const limpio = String(correo || '').trim().toLowerCase();
  return limpio === '' ? null : limpio;
}

// Nombre sin tildes, sin espacios dobles y en mayúsculas. "José  Pérez" -> "JOSE PEREZ"
function normalizarNombre(texto) {
  return String(texto || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

// Dos registros son "posible duplicado" si tienen el mismo nombre completo
// y la misma fecha de nacimiento, aunque el documento o el correo sean distintos.
function esPosibleDuplicado(a, b) {
  if (!a.fecha_nacimiento || !b.fecha_nacimiento) return false;
  const mismoNombre =
    normalizarNombre(a.nombres) === normalizarNombre(b.nombres) &&
    normalizarNombre(a.apellidos) === normalizarNombre(b.apellidos);
  return mismoNombre && String(a.fecha_nacimiento).slice(0, 10) === String(b.fecha_nacimiento).slice(0, 10);
}

module.exports = { normalizarDocumento, normalizarCorreo, normalizarNombre, esPosibleDuplicado };
