// POST /api/auth/login  -> inicia sesión y devuelve un token JWT
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { query } = require('../config/db');
const { asincrono, ErrorHttp } = require('../middleware/errores');
const { autenticar, secreto } = require('../middleware/auth');

const router = express.Router();

router.post('/login', asincrono(async (req, res) => {
  const correo = String(req.body.correo || '').trim().toLowerCase();
  const clave = String(req.body.clave || '');
  if (!correo || !clave) throw new ErrorHttp(400, 'Ingrese correo y contraseña');

  const [usuario] = await query('SELECT * FROM usuario WHERE correo = ?', [correo]);
  // Mismo mensaje si falla el correo o la clave: no revela qué dato está mal
  if (!usuario || !(await bcrypt.compare(clave, usuario.clave_hash))) {
    throw new ErrorHttp(401, 'Correo o contraseña incorrectos');
  }
  // Solo con la clave correcta se informa que la cuenta está desactivada (observación del revisor)
  if (!usuario.activo) throw new ErrorHttp(403, 'Su usuario está desactivado. Consulte con TI');

  const datos = { id: usuario.id, nombre: usuario.nombre, rol: usuario.rol };
  const token = jwt.sign(datos, secreto(), { expiresIn: process.env.JWT_EXPIRA || '8h' });
  res.json({ token, usuario: datos });
}));

// GET /api/auth/yo -> datos del usuario de la sesión
router.get('/yo', autenticar, (req, res) => res.json(req.usuario));

module.exports = router;
