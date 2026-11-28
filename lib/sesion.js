const KEY_SESION = 'aquacontrol_sesion';

export function guardarSesion(datosUsuario) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(KEY_SESION, JSON.stringify(datosUsuario));
}

export function obtenerSesion() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(KEY_SESION);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function cerrarSesionLocal() {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(KEY_SESION);
}