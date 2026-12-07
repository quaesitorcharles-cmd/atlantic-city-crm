// Componentes reutilizables

export function Alerta({ error }) {
  if (!error) return null;
  return (
    <div className="alert alert-danger" role="alert">
      <strong>{error.message}</strong>
      {Array.isArray(error.detalle) && (
        <ul className="mb-0 mt-1">{error.detalle.map(d => <li key={d}>{d}</li>)}</ul>
      )}
    </div>
  );
}

export function Segmento({ codigo }) {
  if (!codigo) return <span className="badge bg-light text-dark">Sin segmento</span>;
  return <span className={`badge badge-${codigo}`}>{codigo}</span>;
}

export function Cargando() {
  return <div className="text-muted py-4">Cargando…</div>;
}
