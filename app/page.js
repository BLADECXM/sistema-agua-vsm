'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '../lib/supabase';
import { guardarSesion } from '../lib/sesion';

export default function LoginPage() {
  const router = useRouter();
  const [usuario, setUsuario] = useState('');
  const [password, setPassword] = useState('');
  const [cargando, setCargando] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const manejarLogin = async (e) => {
    e.preventDefault();
    setCargando(true);
    setErrorMsg('');

    try {
      const usuarioMayus = usuario.trim().toUpperCase();
      if (!usuarioMayus || !password) {
        throw new Error('Ingrese su usuario y contraseña.');
      }

      // Autenticación directa por usuario y contraseña en PostgreSQL (sin correos)
      const { data, error } = await supabase.rpc('iniciar_sesion_usuario', {
        p_usuario: usuarioMayus,
        p_password: password
      });

      if (error) {
        throw new Error(`Error al validar acceso: ${error.message}`);
      }

      const perfil = Array.isArray(data) ? data[0] : data;

      if (!perfil) {
        throw new Error('Usuario o contraseña incorrectos.');
      }

      if (!perfil.activo) {
        throw new Error('Esta cuenta se encuentra desactivada. Contacta a la Junta.');
      }

      guardarSesion({
        id: perfil.id,
        usuario: perfil.usuario,
        nombre_completo: perfil.nombre_completo,
        id_vivienda: perfil.id_vivienda,
        debe_cambiar_password: perfil.debe_cambiar_password,
        rol: perfil.rol
      });

      if (perfil.rol === 'Administrador') {
        router.push('/admin');
      } else if (perfil.rol === 'Tesorero') {
        router.push('/tesoreria');
      } else if (perfil.rol === 'Secretaria') {
        router.push('/dashboard');
      } else {
        router.push('/residente');
      }
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setCargando(false);
    }
  };

  return (
    <div
      className="d-flex align-items-center min-vh-100"
      style={{
        backgroundImage:
          "linear-gradient(rgba(13, 37, 63, 0.82), rgba(10, 25, 47, 0.92)), url('/img/water-background.jpg')",
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundAttachment: 'fixed'
      }}
    >
      <div className="container py-5">
        <div className="row justify-content-center">
          <div className="col-12 col-lg-10">
            <div className="card border-0 shadow-lg rounded-4 overflow-hidden">
              <div className="row g-0">
                
                {/* Columna Izquierda */}
                <div className="col-lg-6 bg-primary text-white d-flex flex-column justify-content-between p-4 p-md-5">
                  <div>
                    <span className="badge bg-white text-primary fw-bold px-3 py-2 rounded-pill mb-3">
                      <i className="bi bi-droplet-fill me-1"></i> AquaControl Residencial
                    </span>
                    <h2 className="fw-bold mb-2 text-center">Sistema de Servicio de Agua Potable</h2>
                    <h4 className="fw-semibold mb-3 text-center text-white-50">Col. Villa Santa Martha</h4>
                  </div>

                  {/* Tarjetas visuales de la comunidad y pagos */}
                  <div className="row g-3 my-2">
                    <div className="col-6">
                      <div className="bg-white bg-opacity-10 rounded-3 p-2 border border-white border-opacity-25 h-100 text-center">
                        <img
                          src="/img/residential-houses.jpg"
                          alt="Comunidad Villa Santa Martha"
                          className="w-100 rounded-2 mb-2"
                          style={{ height: '95px', objectFit: 'cover' }}
                        />
                        <small className="fw-semibold d-block">Control Residencial</small>
                      </div>
                    </div>
                    <div className="col-6">
                      <div className="bg-white bg-opacity-10 rounded-3 p-2 border border-white border-opacity-25 h-100 text-center">
                        <img
                          src="/img/mobile-payment.jpg"
                          alt="Reportes y Pagos Digitales"
                          className="w-100 rounded-2 mb-2"
                          style={{ height: '95px', objectFit: 'cover' }}
                        />
                        <small className="fw-semibold d-block">Pagos y Recibos</small>
                      </div>
                    </div>
                  </div>

                  <div className="bg-white bg-opacity-10 rounded-4 p-3 text-center border border-white border-opacity-25 my-2">
                    <i className="bi bi-shield-check fs-4 me-2 align-middle"></i>
                    <small>Acceso protegido con autenticación encriptada.</small>
                  </div>

                  <div className="d-flex justify-content-between text-white-50 small pt-3 border-top border-white border-opacity-25">
                    <span><i className="bi bi-lock-fill me-1"></i>Sesión Segura</span>
                    <span>Junta de Agua VSM</span>
                  </div>
                </div>

                {/* Columna Derecha: Formulario */}
                <div className="col-lg-6 bg-white p-4 p-md-5 d-flex flex-column justify-content-center">
                  <div className="text-center mb-4">
                    <img
                      src="/img/logo-aquacontrol.png"
                      alt="Logo AquaControl"
                      className="mb-2"
                      style={{ width: '92px', height: '92px', objectFit: 'contain' }}
                    />
                    <h3 className="fw-bold text-dark mb-1">Iniciar Sesión</h3>
                    <p className="text-muted small">Ingrese su código de casa o usuario</p>
                  </div>

                  {errorMsg && (
                    <div className="alert alert-danger py-2 small" role="alert">
                      <i className="bi bi-exclamation-triangle-fill me-2"></i>
                      {errorMsg}
                    </div>
                  )}

                  <form onSubmit={manejarLogin}>
                    <div className="mb-3">
                      <label htmlFor="usuario" className="form-label fw-semibold">Usuario / N° de Casa</label>
                      <div className="input-group">
                        <span className="input-group-text bg-light">
                          <i className="bi bi-person text-primary"></i>
                        </span>
                        <input
                          type="text"
                          className="form-control form-control-lg text-uppercase"
                          id="usuario"
                          placeholder="Ej. CASA-01 o ADMIN"
                          value={usuario}
                          onChange={(e) => setUsuario(e.target.value.toUpperCase())}
                          required
                        />
                      </div>
                    </div>

                    <div className="mb-4">
                      <label htmlFor="password" className="form-label fw-semibold">Contraseña</label>
                      <div className="input-group">
                        <span className="input-group-text bg-light">
                          <i className="bi bi-key text-primary"></i>
                        </span>
                        <input
                          type="password"
                          className="form-control form-control-lg"
                          id="password"
                          placeholder="••••••••"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          required
                        />
                      </div>
                    </div>

                    <div className="d-grid">
                      <button type="submit" disabled={cargando} className="btn btn-primary btn-lg fw-bold shadow-sm">
                        {cargando ? (
                          <>
                            <span className="spinner-border spinner-border-sm me-2"></span>
                            Ingresando...
                          </>
                        ) : (
                          <>
                            <i className="bi bi-box-arrow-in-right me-2"></i>
                            Ingresar al Sistema
                          </>
                        )}
                      </button>
                    </div>
                  </form>

                  <div className="text-center mt-4 pt-3 border-top">
                    <small className="text-muted">
                      Sistema de Control y Pagos de Agua Potable
                    </small>
                  </div>
                </div>

              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}