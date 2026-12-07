// Middleware de autenticación (JWT) y autorización por rol (RF-12, RNF seguridad)
const jwt = require('jsonwebtoken');
const { query } = require('../config/db');

function secreto() {
  return process.env.JWT_SECRET || 'solo-para-desarrollo';
}

// Verifica el token "Authorization: Bearer <token>" y guarda el usuario en req.usuario.
// Además consulta la base: si el administrador desactivó al usuario o le cambió el rol,
// el cambio rige de inmediato (no hay que esperar a que venza el token).
async function autenticar(req, res, next) {
  const cabecera = req.headers.authorization || '';
  const token = cabecera.startsWith('Bearer ') ? cabecera.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Debe iniciar sesión' });
  let datos;
  try {
    datos = jwt.verify(token, secreto());
  } catch {
    return res.status(401).json({ error: 'Sesión inválida o vencida' });
  }
  try {
    const [usuario] = await query('SELECT id, nombre, rol FROM usuario WHERE id = ? AND activo = 1', [datos.id]);
    if (!usuario) return res.status(401).json({ error: 'Su usuario fue desactivado. Consulte con TI' });
    req.usuario = usuario;
    next();
  } catch (err) {
    next(err);
  }
}

// Permite el acceso solo a los roles indicados. El admin siempre tiene acceso.
// autorizar() sin roles = solo admin.
function autorizar(...roles) {
  return (req, res, next) => {
    if (req.usuario.rol === 'admin' || roles.includes(req.usuario.rol)) return next();
    return res.status(403).json({ error: 'No tiene permiso para esta acción' });
  };
}

module.exports = { autenticar, autorizar, secreto };
