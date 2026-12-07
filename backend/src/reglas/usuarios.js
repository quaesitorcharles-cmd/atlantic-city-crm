// Reglas para la administración de usuarios (RF-12). Funciones puras.

const ROLES = ['admin', 'marketing', 'atencion', 'operaciones', 'gerencia'];
const CORREO_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Contraseña segura: 8 o más caracteres, con al menos una letra y un número
function validarClave(clave) {
  const c = String(clave || '');
  const errores = [];
  if (c.length < 8) errores.push('La contraseña debe tener al menos 8 caracteres');
  if (!/[A-Za-z]/.test(c) || !/\d/.test(c)) errores.push('La contraseña debe tener letras y números');
  return errores;
}

// Valida un usuario nuevo (con contraseña) o una edición (sin contraseña)
function validarUsuario(u, { nuevo = false } = {}) {
  const errores = [];
  if (nuevo || u.nombre !== undefined) {
    if (!String(u.nombre || '').trim()) errores.push('El nombre es obligatorio');
  }
  if (nuevo && !CORREO_RE.test(String(u.correo || '').trim())) errores.push('Correo inválido');
  if ((nuevo || u.rol !== undefined) && !ROLES.includes(u.rol)) errores.push('Rol inválido');
  if (nuevo) errores.push(...validarClave(u.clave));
  return errores;
}

/**
 * Evita que el administrador se quite el acceso a sí mismo
 * (desactivarse o cambiarse de rol), porque podría dejar el sistema sin administrador.
 */
function cambioSobreSiMismo(idSesion, idObjetivo, cambios) {
  if (Number(idSesion) !== Number(idObjetivo)) return null;
  if (cambios.activo !== undefined && !cambios.activo) return 'No puede desactivar su propio usuario';
  if (cambios.rol !== undefined && cambios.rol !== 'admin') return 'No puede quitarse el rol de administrador';
  return null;
}

module.exports = { validarClave, validarUsuario, cambioSobreSiMismo, ROLES };
