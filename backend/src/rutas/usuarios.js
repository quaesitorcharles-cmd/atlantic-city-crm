// Usuarios del sistema (RF-12)
//  GET  /api/usuarios            -> empleados activos (para asignar responsables)  · todos los roles
//  GET  /api/usuarios/admin      -> todos los usuarios, activos e inactivos        · admin
//  POST /api/usuarios            -> crea un usuario                                · admin
//  PATCH /api/usuarios/:id       -> cambia nombre, rol o estado (activo)           · admin
//  PUT  /api/usuarios/:id/clave  -> asigna una nueva contraseña                    · admin
const express = require('express');
const bcrypt = require('bcryptjs');
const { query } = require('../config/db');
const { asincrono, ErrorHttp } = require('../middleware/errores');
const { autorizar } = require('../middleware/auth');
const { validarUsuario, validarClave, cambioSobreSiMismo } = require('../reglas/usuarios');

const router = express.Router();

router.get('/', asincrono(async (req, res) => {
  res.json(await query('SELECT id, nombre, rol FROM usuario WHERE activo = 1 ORDER BY nombre'));
}));

router.get('/admin', autorizar(), asincrono(async (req, res) => {
  res.json(await query('SELECT id, nombre, correo, rol, activo, creado_en FROM usuario ORDER BY activo DESC, nombre'));
}));

router.post('/', autorizar(), asincrono(async (req, res) => {
  const errores = validarUsuario(req.body, { nuevo: true });
  if (errores.length) throw new ErrorHttp(400, 'Datos inválidos', errores);
  const correo = String(req.body.correo).trim().toLowerCase();
  const [existe] = await query('SELECT id FROM usuario WHERE correo = ?', [correo]);
  if (existe) throw new ErrorHttp(409, 'Ya existe un usuario con ese correo');
  const hash = await bcrypt.hash(String(req.body.clave), 10);
  const r = await query('INSERT INTO usuario (nombre, correo, clave_hash, rol) VALUES (?,?,?,?)',
    [String(req.body.nombre).trim(), correo, hash, req.body.rol]);
  res.status(201).json({ id: r.insertId, nombre: String(req.body.nombre).trim(), correo, rol: req.body.rol, activo: 1 });
}));

router.patch('/:id', autorizar(), asincrono(async (req, res) => {
  const id = Number(req.params.id);
  const cambios = {};
  for (const campo of ['nombre', 'rol', 'activo']) if (req.body[campo] !== undefined) cambios[campo] = req.body[campo];
  if (!Object.keys(cambios).length) throw new ErrorHttp(400, 'No se indicó ningún cambio');
  const errores = validarUsuario(cambios);
  if (errores.length) throw new ErrorHttp(400, 'Datos inválidos', errores);
  const prohibido = cambioSobreSiMismo(req.usuario.id, id, cambios);
  if (prohibido) throw new ErrorHttp(400, prohibido);

  const r = await query(
    `UPDATE usuario SET nombre = COALESCE(?, nombre), rol = COALESCE(?, rol), activo = COALESCE(?, activo) WHERE id = ?`,
    [cambios.nombre !== undefined ? String(cambios.nombre).trim() : null, cambios.rol ?? null,
      cambios.activo !== undefined ? (cambios.activo ? 1 : 0) : null, id]);
  if (!r.affectedRows) throw new ErrorHttp(404, 'Usuario no encontrado');
  const [u] = await query('SELECT id, nombre, correo, rol, activo FROM usuario WHERE id = ?', [id]);
  res.json(u);
}));

router.put('/:id/clave', autorizar(), asincrono(async (req, res) => {
  const errores = validarClave(req.body.clave);
  if (errores.length) throw new ErrorHttp(400, 'Contraseña no válida', errores);
  const hash = await bcrypt.hash(String(req.body.clave), 10);
  const r = await query('UPDATE usuario SET clave_hash = ? WHERE id = ?', [hash, Number(req.params.id)]);
  if (!r.affectedRows) throw new ErrorHttp(404, 'Usuario no encontrado');
  res.json({ ok: true });
}));

module.exports = router;
