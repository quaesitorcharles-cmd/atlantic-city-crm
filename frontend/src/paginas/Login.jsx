import { useState } from 'react';
import { api, tomarAviso } from '../api.js';
import { Alerta } from '../componentes.jsx';

export default function Login({ alEntrar }) {
  const [correo, setCorreo] = useState('');
  const [clave, setClave] = useState('');
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const [aviso] = useState(() => tomarAviso());

  async function enviar(e) {
    e.preventDefault();
    setError(null);
    setEnviando(true);
    try {
      alEntrar(await api('/auth/login', { metodo: 'POST', datos: { correo, clave } }));
    } catch (err) {
      setError(err);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="min-vh-100 d-flex align-items-center justify-content-center" style={{ background: 'var(--ac-azul)' }}>
      <form className="card ac-tarjeta p-4" style={{ width: 360 }} onSubmit={enviar} noValidate>
        <h1 className="h4 mb-1" style={{ color: 'var(--ac-azul)' }}>Atlantic City</h1>
        <p className="text-muted small">Sistema piloto de gestión de clientes</p>
        {aviso && !error && <div className="alert alert-warning" role="alert">{aviso}</div>}
        <Alerta error={error} />
        <label className="form-label" htmlFor="correo">Correo</label>
        <input id="correo" type="email" className="form-control mb-3" value={correo}
          onChange={e => setCorreo(e.target.value)} autoComplete="username" required />
        <label className="form-label" htmlFor="clave">Contraseña</label>
        <input id="clave" type="password" className="form-control mb-3" value={clave}
          onChange={e => setClave(e.target.value)} autoComplete="current-password" required />
        <button className="btn btn-primary w-100" disabled={enviando || !correo || !clave}>
          {enviando ? 'Ingresando…' : 'Ingresar'}
        </button>
      </form>
    </div>
  );
}
