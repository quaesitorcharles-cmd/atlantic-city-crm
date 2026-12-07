import { useState } from 'react';
import { Routes, Route, Navigate, NavLink, useNavigate } from 'react-router-dom';
import { leerSesion, guardarSesion } from './api.js';
import Login from './paginas/Login.jsx';
import Dashboard from './paginas/Dashboard.jsx';
import Clientes from './paginas/Clientes.jsx';
import ClienteNuevo from './paginas/ClienteNuevo.jsx';
import Cliente360 from './paginas/Cliente360.jsx';
import Promociones from './paginas/Promociones.jsx';
import Incidencias from './paginas/Incidencias.jsx';
import ClienteEditar from './paginas/ClienteEditar.jsx';
import Usuarios from './paginas/Usuarios.jsx';

// Menú según el rol (el backend vuelve a validar cada permiso)
const MENU = [
  { ruta: '/dashboard', texto: 'Dashboard', roles: ['admin', 'gerencia', 'marketing', 'atencion'] },
  { ruta: '/clientes', texto: 'Clientes', roles: ['admin', 'operaciones', 'atencion', 'marketing', 'gerencia'] },
  { ruta: '/promociones', texto: 'Promociones', roles: ['admin', 'marketing'] },
  { ruta: '/incidencias', texto: 'Atención al cliente', roles: ['admin', 'atencion'] },
  { ruta: '/usuarios', texto: 'Usuarios', roles: ['admin'] }
];

export default function App() {
  const [sesion, setSesion] = useState(leerSesion());
  const navegar = useNavigate();

  function entrar(datos) {
    guardarSesion(datos);
    setSesion(datos);
    navegar(datos.usuario.rol === 'operaciones' ? '/clientes' : '/dashboard');
  }

  function salir() {
    guardarSesion(null);
    setSesion(null);
    navegar('/login');
  }

  if (!sesion) {
    return (
      <Routes>
        <Route path="*" element={<Login alEntrar={entrar} />} />
      </Routes>
    );
  }

  const rol = sesion.usuario.rol;
  const opciones = MENU.filter(m => m.roles.includes(rol));

  return (
    <div className="d-flex ac-contenedor">
      <nav className="ac-lateral p-3" aria-label="Menú principal">
        <div className="marca fs-5 mb-1">ATLANTIC CITY</div>
        <div className="small text-white-50 mb-4">Gestión de clientes · piloto</div>
        {opciones.map(o => (
          <NavLink key={o.ruta} to={o.ruta}>{o.texto}</NavLink>
        ))}
        <hr className="border-secondary" />
        <div className="small">{sesion.usuario.nombre}</div>
        <div className="small text-white-50 mb-2">Rol: {rol}</div>
        <button className="btn btn-sm btn-outline-light" onClick={salir}>Cerrar sesión</button>
      </nav>
      <main className="flex-grow-1 p-4">
        <Routes>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/clientes" element={<Clientes rol={rol} />} />
          <Route path="/clientes/nuevo" element={<ClienteNuevo />} />
          <Route path="/clientes/:id" element={<Cliente360 rol={rol} />} />
          <Route path="/clientes/:id/editar" element={<ClienteEditar />} />
          <Route path="/promociones" element={<Promociones />} />
          <Route path="/incidencias" element={<Incidencias />} />
          {rol === 'admin' && <Route path="/usuarios" element={<Usuarios />} />}
          <Route path="*" element={<Navigate to={opciones[0]?.ruta || '/clientes'} replace />} />
        </Routes>
      </main>
    </div>
  );
}
