'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { obtenerSesion, cerrarSesionLocal } from '../lib/sesion';
import { supabase } from '../lib/supabase';

export default function RutaProtegida({ children, rolesPermitidos = [] }) {
  const router = useRouter();
  const [autorizado, setAutorizado] = useState(false);
  const [sinAcceso, setSinAcceso] = useState(false);

  const rolesKey = rolesPermitidos.join(',');

  useEffect(() => {
    let activo = true;
    let timer = null;

    const verificar = async () => {
      const sesion = obtenerSesion();
      if (!sesion || !sesion.id) {
        if (activo) router.replace('/');
        return;
      }

      // Verificar en vivo que la cuenta siga activa en perfiles
      const { data: perfilActual, error } = await supabase
        .from('perfiles')
        .select('activo, roles(nombre)')
        .eq('id', sesion.id)
        .single();

      if (!activo) return;

      if (error || !perfilActual || perfilActual.activo === false) {
        cerrarSesionLocal();
        router.replace('/');
        return;
      }

      const listaRoles = rolesKey ? rolesKey.split(',') : [];
      const rolReal = perfilActual.roles?.nombre || sesion.rol;
      if (listaRoles.length > 0 && !listaRoles.includes(rolReal)) {
        setSinAcceso(true);
        timer = setTimeout(() => {
          if (activo) router.replace('/');
        }, 1500);
        return;
      }

      setAutorizado(true);
    };

    verificar();

    return () => {
      activo = false;
      if (timer) clearTimeout(timer);
    };
  }, [router, rolesKey]);

  if (sinAcceso) {
    return (
      <div className="bg-light min-vh-100 d-flex align-items-center justify-content-center p-4">
        <div className="card border-0 shadow-lg rounded-4 text-center p-4" style={{ maxWidth: '420px' }}>
          <div className="text-danger mb-2">
            <i className="bi bi-shield-x fs-1"></i>
          </div>
          <h5 className="fw-bold text-dark mb-1">No tiene acceso</h5>
          <p className="text-muted small mb-3">
            No cuenta con permisos para ver esta página. Redirigiendo al inicio...
          </p>
          <button
            type="button"
            className="btn btn-primary btn-sm fw-bold"
            onClick={() => router.replace('/')}
          >
            Volver al Inicio
          </button>
        </div>
      </div>
    );
  }

  if (!autorizado) {
    return (
      <div className="bg-light min-vh-100 d-flex align-items-center justify-content-center">
        <div className="text-center">
          <div className="spinner-border text-primary mb-2" role="status"></div>
          <p className="text-muted small">Verificando acceso...</p>
        </div>
      </div>
    );
  }

  return children;
}