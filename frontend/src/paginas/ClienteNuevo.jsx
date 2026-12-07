import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { api } from '../api.js';
import { Alerta } from '../componentes.jsx';
import FormCliente, { CLIENTE_VACIO, validarFormCliente } from './FormCliente.jsx';

export default function ClienteNuevo() {
  const [f, setF] = useState(CLIENTE_VACIO);
  const [error, setError] = useState(null);
  const [parecidos, setParecidos] = useState(null);
  const navegar = useNavigate();

  async function guardar(e, confirmar = false) {
    e?.preventDefault();
    setError(null);
    const errores = validarFormCliente(f);
    if (errores.length) return setError({ message: 'Revise los datos', detalle: errores });
    try {
      const r = await api('/clientes', { metodo: 'POST', datos: { ...f, confirmar_duplicado: confirmar } });
      navegar(`/clientes/${r.id}`);
    } catch (err) {
      if (err.estado === 409 && err.detalle?.parecidos) setParecidos(err.detalle.parecidos);
      else setError(err);
    }
  }

  return (
    <>
      <Link to="/clientes" className="small">← Volver a clientes</Link>
      <h1 className="h3 my-3">Registrar cliente</h1>
      <Alerta error={error} />
      {error?.detalle?.existentes && (
        <div className="alert alert-warning">
          Ya registrado: {error.detalle.existentes.map(c => (
            <Link key={c.id} to={`/clientes/${c.id}`} className="me-2">{c.apellidos}, {c.nombres}</Link>
          ))}
        </div>
      )}
      {parecidos && (
        <div className="alert alert-warning">
          <strong>Posible duplicado:</strong> ya existe un cliente con el mismo nombre y fecha de nacimiento:
          <ul className="mb-2">{parecidos.map(c => (
            <li key={c.id}><Link to={`/clientes/${c.id}`}>{c.apellidos}, {c.nombres}</Link> — documento {c.numero_documento}</li>
          ))}</ul>
          <button className="btn btn-sm btn-warning" onClick={() => guardar(null, true)}>Es otra persona: registrar de todos modos</button>
        </div>
      )}
      <FormCliente f={f} setF={setF} alGuardar={guardar} textoBoton="Guardar cliente" alCambiar={() => setParecidos(null)} />
    </>
  );
}
