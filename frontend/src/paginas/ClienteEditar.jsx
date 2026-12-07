import { useEffect, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { api } from '../api.js';
import { Alerta, Cargando } from '../componentes.jsx';
import FormCliente, { CLIENTE_VACIO, validarFormCliente } from './FormCliente.jsx';

// Edición de los datos de un cliente (usa PUT /api/clientes/:id)
export default function ClienteEditar() {
  const { id } = useParams();
  const [f, setF] = useState(null);
  const [error, setError] = useState(null);
  const navegar = useNavigate();

  useEffect(() => {
    api(`/clientes/${id}`)
      .then(c => setF(Object.fromEntries(Object.keys(CLIENTE_VACIO).map(k => [k, c[k] ?? CLIENTE_VACIO[k]]))))
      .catch(setError);
  }, [id]);

  async function guardar(e) {
    e.preventDefault();
    setError(null);
    const errores = validarFormCliente(f);
    if (errores.length) return setError({ message: 'Revise los datos', detalle: errores });
    try {
      await api(`/clientes/${id}`, { metodo: 'PUT', datos: f });
      navegar(`/clientes/${id}`, { state: { aviso: 'Datos del cliente actualizados.' } });
    } catch (err) {
      setError(err);
    }
  }

  if (!f) return error ? <Alerta error={error} /> : <Cargando />;

  return (
    <>
      <Link to={`/clientes/${id}`} className="small">← Volver al perfil</Link>
      <h1 className="h3 my-3">Editar cliente</h1>
      <Alerta error={error} />
      {error?.detalle?.existentes && (
        <div className="alert alert-warning">
          Ese documento o correo ya lo usa: {error.detalle.existentes.map(c => (
            <Link key={c.id} to={`/clientes/${c.id}`} className="me-2">{c.apellidos}, {c.nombres}</Link>
          ))}
        </div>
      )}
      <FormCliente f={f} setF={setF} alGuardar={guardar} textoBoton="Guardar cambios" />
    </>
  );
}
