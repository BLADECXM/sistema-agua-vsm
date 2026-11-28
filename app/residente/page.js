'use client';

import { useEffect, useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '../../lib/supabase';
import { obtenerSesion, cerrarSesionLocal } from '../../lib/sesion';
import RutaProtegida from '../../components/RutaProtegida';

export default function ResidentePage() {
  const router = useRouter();

  const [cargando, setCargando] = useState(true);
  const [perfil, setPerfil] = useState(null);
  const [rolUsuario, setRolUsuario] = useState('');
  const [vivienda, setVivienda] = useState(null);
  const [avisos, setAvisos] = useState([]);
  const [facturas, setFacturas] = useState([]);
  const [metodosPago, setMetodosPago] = useState([]);
  const [pagos, setPagos] = useState([]);

  // Alertas generales con Bootstrap
  const [alerta, setAlerta] = useState(null);

  // Formulario de reporte de pago + validación Bootstrap
  const [facturaSeleccionadaId, setFacturaSeleccionadaId] = useState('');
  const [metodoSeleccionadoId, setMetodoSeleccionadoId] = useState('');
  const [referencia, setReferencia] = useState('');
  const [montoDeclarado, setMontoDeclarado] = useState('');
  const [fechaPago, setFechaPago] = useState(() => new Date().toISOString().split('T')[0]);
  const [archivoComprobante, setArchivoComprobante] = useState(null);
  const [erroresPago, setErroresPago] = useState({});
  const [enviandoPago, setEnviandoPago] = useState(false);

  // Filtros de historial
  const [busquedaHistorial, setBusquedaHistorial] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('Todos');
  const [filtroMetodo, setFiltroMetodo] = useState('Todos');

  // Modal de detalle / recibo
  const [pagoDetalle, setPagoDetalle] = useState(null);

  // Cambio de contraseña (obligatorio por clave genérica o voluntario)
  const [requiereCambioClave, setRequiereCambioClave] = useState(false);
  const [modalCambioClaveVoluntario, setModalCambioClaveVoluntario] = useState(false);
  const [nuevaClave, setNuevaClave] = useState('');
  const [confirmarClave, setConfirmarClave] = useState('');
  const [erroresClave, setErroresClave] = useState({});
  const [guardandoClave, setGuardandoClave] = useState(false);

  const cargarDatosResidente = async () => {
    setCargando(true);
    try {
      const sesion = obtenerSesion();
      if (!sesion) return;

      let perfilData = null;

      if (sesion.id) {
        const { data } = await supabase
          .from('perfiles')
          .select('id, usuario, nombre_completo, id_vivienda, debe_cambiar_password, roles(nombre)')
          .eq('id', sesion.id)
          .maybeSingle();
        perfilData = data || null;
      }

      if (!perfilData && sesion.usuario) {
        const { data } = await supabase
          .from('perfiles')
          .select('id, usuario, nombre_completo, id_vivienda, debe_cambiar_password, roles(nombre)')
          .ilike('usuario', sesion.usuario.trim())
          .maybeSingle();
        perfilData = data || null;
      }

      const perfilEfectivo = perfilData || sesion;
      setPerfil(perfilEfectivo);
      setRolUsuario(perfilData?.roles?.nombre || sesion.rol || 'Residente');
      setRequiereCambioClave(
        Boolean(
          perfilData?.debe_cambiar_password !== undefined
            ? perfilData.debe_cambiar_password
            : sesion.debe_cambiar_password
        )
      );

      const [avisosRes, metodosRes] = await Promise.all([
        supabase
          .from('avisos')
          .select('*')
          .eq('activo', true)
          .order('fecha_publicacion', { ascending: false }),
        supabase.from('metodos_pago').select('*').order('id', { ascending: true })
      ]);

      setAvisos(avisosRes.data || []);
      setMetodosPago(metodosRes.data || []);
      if (metodosRes.data?.length > 0 && !metodoSeleccionadoId) {
        setMetodoSeleccionadoId(String(metodosRes.data[0].id));
      }

      // Buscar vivienda por id_vivienda o por numero_casa (ej. CASA-13)
      let vivData = null;
      const idViv = perfilData?.id_vivienda ?? sesion.id_vivienda;
      const codigoCasa = (perfilData?.usuario || sesion.usuario || '').trim().toUpperCase();

      if (idViv) {
        const { data } = await supabase
          .from('viviendas')
          .select('*, tarifas(nombre, monto_mensual)')
          .eq('id', Number(idViv))
          .maybeSingle();
        vivData = data || null;
      }

      if (!vivData && codigoCasa) {
        const { data } = await supabase
          .from('viviendas')
          .select('*, tarifas(nombre, monto_mensual)')
          .ilike('numero_casa', codigoCasa)
          .maybeSingle();
        vivData = data || null;
      }

      setVivienda(vivData);

      if (vivData?.tarifas?.monto_mensual && !montoDeclarado) {
        setMontoDeclarado(String(Number(vivData.tarifas.monto_mensual).toFixed(2)));
      }

      if (vivData?.id) {
        const [facRes, pagosRes] = await Promise.all([
          supabase
            .from('facturas')
            .select('*')
            .eq('id_vivienda', vivData.id)
            .order('id', { ascending: false }),
          supabase
            .from('pagos')
            .select('*, metodos_pago(id, nombre, requiere_comprobante), facturas(id, periodo_mes, monto)')
            .eq('id_vivienda', vivData.id)
            .order('id', { ascending: false })
        ]);

        setFacturas(facRes.data || []);
        setPagos(pagosRes.data || []);
      } else {
        setFacturas([]);
        setPagos([]);
      }
    } catch (err) {
      console.error('Error cargando portal residente:', err);
      setAlerta({
        tipo: 'danger',
        mensaje: 'Ocurrió un error al cargar la información de su vivienda.'
      });
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarDatosResidente();
  }, []);

  const facturasPendientes = useMemo(() => {
    return facturas.filter((f) => f.estado === 'Pendiente' || f.estado === 'Vencida');
  }, [facturas]);

  const saldoPendienteTotal = useMemo(() => {
    return facturasPendientes.reduce((acc, f) => acc + Number(f.monto || 0), 0);
  }, [facturasPendientes]);

  const metodoActual = useMemo(() => {
    return metodosPago.find((m) => String(m.id) === String(metodoSeleccionadoId)) || null;
  }, [metodosPago, metodoSeleccionadoId]);

  const pagosFiltrados = useMemo(() => {
    return pagos.filter((p) => {
      const q = busquedaHistorial.trim().toLowerCase();
      const matchTexto =
        !q ||
        (p.referencia || '').toLowerCase().includes(q) ||
        (p.facturas?.periodo_mes || '').toLowerCase().includes(q) ||
        (p.observaciones || '').toLowerCase().includes(q);

      const matchEstado = filtroEstado === 'Todos' || p.estado === filtroEstado;
      const matchMetodo =
        filtroMetodo === 'Todos' ||
        String(p.id_metodo) === String(filtroMetodo) ||
        (p.metodos_pago?.nombre || '').toLowerCase().includes(filtroMetodo.toLowerCase());

      return matchTexto && matchEstado && matchMetodo;
    });
  }, [pagos, busquedaHistorial, filtroEstado, filtroMetodo]);

  const manejarSeleccionFactura = (idFac) => {
    setFacturaSeleccionadaId(idFac);
    if (erroresPago.factura) {
      setErroresPago((prev) => ({ ...prev, factura: '' }));
    }
    if (idFac) {
      const fac = facturasPendientes.find((item) => String(item.id) === String(idFac));
      if (fac) {
        setMontoDeclarado(String(Number(fac.monto).toFixed(2)));
      }
    }
  };

  const validarFormularioPago = () => {
    const errs = {};
    const montoNum = parseFloat(montoDeclarado);

    if (!vivienda?.id) {
      errs.general = 'Su perfil no tiene una vivienda asignada.';
    }
    if (!metodoSeleccionadoId) {
      errs.metodo = 'Seleccione un método de pago.';
    }
    if (!referencia.trim()) {
      errs.referencia = 'Ingrese el número de referencia o recibo.';
    }
    if (isNaN(montoNum) || montoNum <= 0) {
      errs.monto = 'Ingrese un monto válido mayor a cero.';
    }
    if (!fechaPago) {
      errs.fecha = 'Seleccione la fecha del pago.';
    }
    if (metodoActual?.requiere_comprobante && !archivoComprobante) {
      errs.comprobante = 'Adjunte la fotografía o captura del comprobante para este método.';
    }

    setErroresPago(errs);
    return Object.keys(errs).length === 0;
  };

  const manejarRegistrarPago = async (e) => {
    e.preventDefault();
    setAlerta(null);
    if (!validarFormularioPago()) return;

    setEnviandoPago(true);
    try {
      let fotoUrlPublica = null;

      if (archivoComprobante) {
        const extension = archivoComprobante.name.split('.').pop() || 'jpg';
        const rutaArchivo = `${vivienda.numero_casa || vivienda.id}/${Date.now()}.${extension}`;

        const { error: uploadError } = await supabase.storage
          .from('comprobantes')
          .upload(rutaArchivo, archivoComprobante, { upsert: false });

        if (uploadError) {
          throw new Error('Error al subir el comprobante: ' + uploadError.message);
        }

        const { data: urlData } = supabase.storage
          .from('comprobantes')
          .getPublicUrl(rutaArchivo);

        fotoUrlPublica = urlData?.publicUrl || null;
      }

      const { error: insertError } = await supabase.from('pagos').insert([
        {
          id_vivienda: vivienda.id,
          id_factura: facturaSeleccionadaId ? parseInt(facturaSeleccionadaId, 10) : null,
          id_metodo: parseInt(metodoSeleccionadoId, 10),
          referencia: referencia.trim().toUpperCase(),
          monto_declarado: parseFloat(montoDeclarado),
          fecha_pago: fechaPago,
          foto_url: fotoUrlPublica,
          estado: 'En Revisión'
        }
      ]);

      if (insertError) {
        throw new Error('Error al guardar el reporte de pago: ' + insertError.message);
      }

      setReferencia('');
      setFacturaSeleccionadaId('');
      setArchivoComprobante(null);
      setErroresPago({});
      setAlerta({
        tipo: 'success',
        mensaje:
          'Su pago fue enviado y quedó en estado "En Revisión". Tesorería validará su comprobante.'
      });

      await cargarDatosResidente();
    } catch (err) {
      setAlerta({
        tipo: 'danger',
        mensaje: err.message || 'No se pudo registrar el pago.'
      });
    } finally {
      setEnviandoPago(false);
    }
  };

  const abrirCambioClaveVoluntario = () => {
    setNuevaClave('');
    setConfirmarClave('');
    setErroresClave({});
    setModalCambioClaveVoluntario(true);
  };

  const manejarGuardarClave = async (e, esObligatorio = false) => {
    e.preventDefault();
    const errs = {};

    if (!nuevaClave.trim() || nuevaClave.trim().length < 6) {
      errs.nuevaClave = 'La contraseña debe tener al menos 6 caracteres.';
    }
    if (nuevaClave !== confirmarClave) {
      errs.confirmarClave = 'Las contraseñas no coinciden.';
    }

    setErroresClave(errs);
    if (Object.keys(errs).length > 0) return;

    setGuardandoClave(true);
    try {
      if (perfil?.id) {
        const { error: rpcErr } = await supabase.rpc('actualizar_password_perfil', {
          p_perfil_id: perfil.id,
          p_nueva_password: nuevaClave.trim(),
          p_debe_cambiar: false
        });
        if (rpcErr) throw new Error(rpcErr.message);
      }

      setNuevaClave('');
      setConfirmarClave('');
      setErroresClave({});
      if (esObligatorio) {
        setRequiereCambioClave(false);
      } else {
        setModalCambioClaveVoluntario(false);
      }
      setAlerta({
        tipo: 'success',
        mensaje: 'Su contraseña se actualizó correctamente.'
      });
    } catch (err) {
      setErroresClave({
        general: 'No se pudo actualizar la contraseña: ' + err.message
      });
    } finally {
      setGuardandoClave(false);
    }
  };

  const cerrarSesion = () => {
    cerrarSesionLocal();
    router.replace('/');
  };

  const renderBadgeEstado = (estado) => {
    if (estado === 'Aprobado') {
      return <span className="badge bg-success">Aprobado</span>;
    }
    if (estado === 'Rechazado') {
      return <span className="badge bg-danger">Rechazado</span>;
    }
    if (estado === 'Anulado') {
      return <span className="badge bg-secondary">Anulado</span>;
    }
    return <span className="badge bg-warning text-dark">En Revisión</span>;
  };

  const nombreVisible = vivienda?.titular || perfil?.nombre_completo || perfil?.usuario || 'Residente';
  const estadoServicioRaw = (vivienda?.estado_servicio || 'Activo').trim();
  const estadoNormalizado = estadoServicioRaw.toLowerCase();
  const badgeServicioClass =
    estadoNormalizado === 'en mora'
      ? 'bg-danger'
      : estadoNormalizado === 'suspendido'
      ? 'bg-secondary'
      : 'bg-success';
  const textoServicio =
    estadoNormalizado === 'en mora'
      ? 'En Mora'
      : estadoNormalizado === 'suspendido'
      ? 'Suspendido'
      : 'Activo';

  return (
    <RutaProtegida rolesPermitidos={['Residente', 'Administrador']}>
      <div className="bg-light min-vh-100">
        {/* Barra Superior */}
        <nav className="navbar navbar-expand-lg navbar-dark bg-primary shadow-sm">
          <div className="container">
            <a className="navbar-brand fw-bold d-flex align-items-center" href="/residente">
              <i className="bi bi-droplet-fill me-2"></i>
              AquaControl | Portal del Residente
            </a>

            <button
              className="navbar-toggler"
              type="button"
              data-bs-toggle="collapse"
              data-bs-target="#menuResidente"
            >
              <span className="navbar-toggler-icon"></span>
            </button>

            <div className="collapse navbar-collapse" id="menuResidente">
              <ul className="navbar-nav ms-auto align-items-lg-center gap-2 mt-2 mt-lg-0">
                {rolUsuario === 'Administrador' && (
                  <li className="nav-item">
                    <button
                      onClick={() => router.push('/admin')}
                      className="btn btn-warning btn-sm fw-semibold text-dark"
                    >
                      <i className="bi bi-shield-lock-fill me-1"></i>Panel de Administrador
                    </button>
                  </li>
                )}
                <li className="nav-item">
                  <button
                    onClick={abrirCambioClaveVoluntario}
                    className="btn btn-outline-light btn-sm"
                  >
                    <i className="bi bi-key me-1"></i>Cambiar Contraseña
                  </button>
                </li>
                <li className="nav-item">
                  <span className="nav-link text-white small fw-semibold">
                    <i className="bi bi-person-circle me-1"></i>
                    {nombreVisible}
                  </span>
                </li>
                <li className="nav-item">
                  <button onClick={cerrarSesion} className="btn btn-dark btn-sm">
                    <i className="bi bi-box-arrow-left me-1"></i>Cerrar Sesión
                  </button>
                </li>
              </ul>
            </div>
          </div>
        </nav>

        <div className="container py-4 py-md-5">
          {alerta && (
            <div
              className={`alert alert-${alerta.tipo} alert-dismissible fade show rounded-4 shadow-sm mb-4`}
              role="alert"
            >
              <i className="bi bi-info-circle-fill me-2"></i>
              {alerta.mensaje}
              <button
                type="button"
                className="btn-close"
                onClick={() => setAlerta(null)}
              ></button>
            </div>
          )}

          {/* Avisos Comunitarios Activos */}
          {avisos.length > 0 && (
            <div className="mb-4">
              {avisos.map((av) => (
                <div
                  key={av.id}
                  className="alert alert-info border-0 shadow-sm rounded-4 d-flex align-items-start gap-3 mb-2"
                >
                  <i className="bi bi-megaphone-fill fs-5 text-primary mt-1"></i>
                  <div>
                    <div className="fw-bold text-dark">{av.titulo}</div>
                    <div className="small text-dark">{av.mensaje}</div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {cargando ? (
            <div className="text-center py-5">
              <div className="spinner-border text-primary mb-2" role="status"></div>
              <p className="text-muted small">Cargando información de su vivienda...</p>
            </div>
          ) : (
            <>
              {/* Tarjetas de Estado de Cuenta */}
              <div className="row g-3 mb-4">
                <div className="col-sm-6 col-lg-3">
                  <div className="card border-0 shadow-sm rounded-4 h-100 border-start border-4 border-primary">
                    <div className="card-body">
                      <small className="text-muted text-uppercase fw-bold">Vivienda</small>
                      <h3 className="mb-1 fw-bold text-primary mt-1">
                        {vivienda?.numero_casa || perfil?.usuario || '—'}
                      </h3>
                      <small className="text-muted d-block fw-semibold">{nombreVisible}</small>
                      <small className="text-muted d-block mt-1">
                        {vivienda?.tarifas?.nombre || 'Tarifa Residencial'} • Tarifa L{' '}
                        {Number(vivienda?.tarifas?.monto_mensual || 0).toFixed(2)}
                      </small>
                    </div>
                  </div>
                </div>

                <div className="col-sm-6 col-lg-3">
                  <div className="card border-0 shadow-sm rounded-4 h-100 border-start border-4 border-success">
                    <div className="card-body">
                      <small className="text-muted text-uppercase fw-bold">Estado del Servicio</small>
                      <h3 className="mb-1 fw-bold mt-1">
                        <span className={`badge ${badgeServicioClass}`}>{textoServicio}</span>
                      </h3>
                      <small className="text-muted d-block mt-2">
                        {vivienda?.tarifas?.nombre || 'Tarifa Residencial'}
                      </small>
                    </div>
                  </div>
                </div>

                <div className="col-sm-6 col-lg-3">
                  <div className="card border-0 shadow-sm rounded-4 h-100 border-start border-4 border-danger">
                    <div className="card-body">
                      <small className="text-muted text-uppercase fw-bold">Saldo Pendiente</small>
                      <h3
                        className={`mb-1 fw-bold mt-1 ${
                          saldoPendienteTotal > 0 ? 'text-danger' : 'text-success'
                        }`}
                      >
                        L {saldoPendienteTotal.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                      </h3>
                      <small className="text-muted d-block mt-2">
                        {facturasPendientes.length} factura(s) pendiente(s)
                      </small>
                    </div>
                  </div>
                </div>

                <div className="col-sm-6 col-lg-3">
                  <div className="card border-0 shadow-sm rounded-4 h-100 border-start border-4 border-info">
                    <div className="card-body">
                      <small className="text-muted text-uppercase fw-bold">Saldo a Favor</small>
                      <h3 className="mb-1 fw-bold text-info mt-1">
                        L{' '}
                        {Number(vivienda?.saldo_a_favor || 0).toLocaleString('en-US', {
                          minimumFractionDigits: 2
                        })}
                      </h3>
                      <small className="text-muted d-block mt-2">Abonos disponibles</small>
                    </div>
                  </div>
                </div>
              </div>

              <div className="row g-4 mb-4">
                {/* Formulario Reportar Pago */}
                <div className="col-lg-5">
                  <div className="card border-0 shadow-lg rounded-4 h-100">
                    <div className="card-header bg-dark text-white py-3 px-4 rounded-top-4">
                      <h5 className="mb-0 fw-bold">
                        <i className="bi bi-cloud-upload-fill text-info me-2"></i>
                        Reportar Pago o Comprobante
                      </h5>
                    </div>

                    <form onSubmit={manejarRegistrarPago} noValidate className="card-body p-4">
                      {erroresPago.general && (
                        <div className="alert alert-danger py-2 small">{erroresPago.general}</div>
                      )}

                      <div className="mb-3">
                        <label className="form-label small fw-semibold">
                          Factura / Periodo a Cancelar (Opcional)
                        </label>
                        <select
                          className="form-select"
                          value={facturaSeleccionadaId}
                          onChange={(e) => manejarSeleccionFactura(e.target.value)}
                        >
                          <option value="">Abono general / Adelanto</option>
                          {facturasPendientes.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.periodo_mes} — L {Number(f.monto).toFixed(2)} ({f.estado})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="mb-3">
                        <label className="form-label small fw-semibold">Método de Pago</label>
                        <select
                          className={`form-select ${erroresPago.metodo ? 'is-invalid' : ''}`}
                          value={metodoSeleccionadoId}
                          onChange={(e) => {
                            setMetodoSeleccionadoId(e.target.value);
                            if (erroresPago.metodo) {
                              setErroresPago((p) => ({ ...p, metodo: '' }));
                            }
                          }}
                        >
                          {metodosPago.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.nombre}
                            </option>
                          ))}
                        </select>
                        {erroresPago.metodo && (
                          <div className="invalid-feedback d-block">{erroresPago.metodo}</div>
                        )}
                      </div>

                      <div className="row g-2 mb-3">
                        <div className="col-sm-6">
                          <label className="form-label small fw-semibold">N° de Referencia</label>
                          <input
                            type="text"
                            className={`form-control ${erroresPago.referencia ? 'is-invalid' : ''}`}
                            placeholder="Ej. TRF-98412"
                            value={referencia}
                            onChange={(e) => {
                              setReferencia(e.target.value);
                              if (erroresPago.referencia) {
                                setErroresPago((p) => ({ ...p, referencia: '' }));
                              }
                            }}
                          />
                          {erroresPago.referencia && (
                            <div className="invalid-feedback d-block">
                              {erroresPago.referencia}
                            </div>
                          )}
                        </div>

                        <div className="col-sm-6">
                          <label className="form-label small fw-semibold">Monto (Lps)</label>
                          <div className="input-group">
                            <span className="input-group-text">L</span>
                            <input
                              type="number"
                              step="0.01"
                              min="1"
                              className={`form-control ${erroresPago.monto ? 'is-invalid' : ''}`}
                              value={montoDeclarado}
                              onChange={(e) => {
                                setMontoDeclarado(e.target.value);
                                if (erroresPago.monto) {
                                  setErroresPago((p) => ({ ...p, monto: '' }));
                                }
                              }}
                            />
                          </div>
                          {erroresPago.monto && (
                            <div className="invalid-feedback d-block">{erroresPago.monto}</div>
                          )}
                        </div>
                      </div>

                      <div className="mb-3">
                        <label className="form-label small fw-semibold">Fecha del Pago</label>
                        <input
                          type="date"
                          className={`form-control ${erroresPago.fecha ? 'is-invalid' : ''}`}
                          value={fechaPago}
                          onChange={(e) => {
                            setFechaPago(e.target.value);
                            if (erroresPago.fecha) {
                              setErroresPago((p) => ({ ...p, fecha: '' }));
                            }
                          }}
                        />
                        {erroresPago.fecha && (
                          <div className="invalid-feedback d-block">{erroresPago.fecha}</div>
                        )}
                      </div>

                      <div className="mb-4">
                        <label className="form-label small fw-semibold">
                          Fotografía / Captura del Comprobante
                          {metodoActual?.requiere_comprobante ? ' *' : ' (Opcional)'}
                        </label>
                        <input
                          type="file"
                          accept="image/*"
                          className={`form-control ${erroresPago.comprobante ? 'is-invalid' : ''}`}
                          onChange={(e) => {
                            const file = e.target.files?.[0] || null;
                            setArchivoComprobante(file);
                            if (erroresPago.comprobante) {
                              setErroresPago((p) => ({ ...p, comprobante: '' }));
                            }
                          }}
                        />
                        {erroresPago.comprobante && (
                          <div className="invalid-feedback d-block">
                            {erroresPago.comprobante}
                          </div>
                        )}
                      </div>

                      <button
                        type="submit"
                        disabled={enviandoPago}
                        className="btn btn-primary w-100 fw-bold"
                      >
                        {enviandoPago ? 'Enviando Comprobante...' : 'Enviar Reporte de Pago'}
                      </button>
                    </form>
                  </div>
                </div>

                {/* Facturas Pendientes y Historial con Motivo Visible */}
                <div className="col-lg-7">
                  {/* Facturas Pendientes */}
                  <div className="card border-0 shadow-sm rounded-4 mb-4">
                    <div className="card-header bg-white py-3 px-4 rounded-top-4">
                      <h6 className="mb-0 fw-bold text-dark">
                        <i className="bi bi-receipt text-danger me-2"></i>
                        Facturas Pendientes o Vencidas ({facturasPendientes.length})
                      </h6>
                    </div>
                    <div className="card-body p-3 table-responsive">
                      {facturasPendientes.length === 0 ? (
                        <div className="text-center py-3 text-success small fw-semibold">
                          <i className="bi bi-check-circle-fill me-1"></i>
                          No tiene facturas pendientes en este momento.
                        </div>
                      ) : (
                        <table className="table table-sm table-hover align-middle mb-0">
                          <thead>
                            <tr>
                              <th>Periodo</th>
                              <th>Vencimiento</th>
                              <th>Monto</th>
                              <th>Estado</th>
                              <th className="text-end">Acción</th>
                            </tr>
                          </thead>
                          <tbody>
                            {facturasPendientes.map((f) => (
                              <tr key={f.id}>
                                <td>
                                  <strong>{f.periodo_mes}</strong>
                                </td>
                                <td>{f.fecha_vencimiento}</td>
                                <td className="fw-bold">L {Number(f.monto).toFixed(2)}</td>
                                <td>
                                  <span
                                    className={`badge ${
                                      f.estado === 'Vencida'
                                        ? 'bg-danger'
                                        : 'bg-warning text-dark'
                                    }`}
                                  >
                                    {f.estado}
                                  </span>
                                </td>
                                <td className="text-end">
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-outline-primary"
                                    onClick={() => manejarSeleccionFactura(String(f.id))}
                                  >
                                    Seleccionar
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                    </div>
                  </div>

                  {/* Historial de Pagos con Motivo de Rechazo / Anulación Visible */}
                  <div className="card border-0 shadow-lg rounded-4">
                    <div className="card-header bg-white py-3 px-4 rounded-top-4">
                      <h5 className="mb-0 fw-bold text-dark">
                        <i className="bi bi-clock-history text-primary me-2"></i>
                        Historial de Pagos y Comprobantes
                      </h5>
                    </div>

                    <div className="card-body p-4">
                      <div className="row g-2 mb-3">
                        <div className="col-md-5">
                          <input
                            type="text"
                            className="form-control form-control-sm"
                            placeholder="Buscar por referencia, mes o motivo..."
                            value={busquedaHistorial}
                            onChange={(e) => setBusquedaHistorial(e.target.value)}
                          />
                        </div>
                        <div className="col-md-3">
                          <select
                            className="form-select form-select-sm"
                            value={filtroEstado}
                            onChange={(e) => setFiltroEstado(e.target.value)}
                          >
                            <option value="Todos">Todos los estados</option>
                            <option value="En Revisión">En Revisión</option>
                            <option value="Aprobado">Aprobado</option>
                            <option value="Rechazado">Rechazado</option>
                            <option value="Anulado">Anulado</option>
                          </select>
                        </div>
                        <div className="col-md-4">
                          <select
                            className="form-select form-select-sm"
                            value={filtroMetodo}
                            onChange={(e) => setFiltroMetodo(e.target.value)}
                          >
                            <option value="Todos">Todos los métodos</option>
                            {metodosPago.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.nombre}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="table-responsive">
                        <table className="table table-hover align-middle">
                          <thead className="table-dark">
                            <tr>
                              <th>Referencia</th>
                              <th>Fecha</th>
                              <th>Monto</th>
                              <th>Estado y Motivo</th>
                              <th className="text-center">Detalle</th>
                            </tr>
                          </thead>
                          <tbody>
                            {pagosFiltrados.length === 0 ? (
                              <tr>
                                <td colSpan="5" className="text-center py-4 text-muted">
                                  No hay pagos registrados con este filtro.
                                </td>
                              </tr>
                            ) : (
                              pagosFiltrados.map((p) => {
                                const esRechazadoOAnulado =
                                  p.estado === 'Rechazado' || p.estado === 'Anulado';

                                return (
                                  <tr key={p.id}>
                                    <td>
                                      <strong>{p.referencia}</strong>
                                      <small className="d-block text-muted">
                                        {p.metodos_pago?.nombre || 'Pago'}
                                      </small>
                                    </td>
                                    <td>{p.fecha_pago}</td>
                                    <td className="fw-bold">
                                      L {Number(p.monto_declarado || 0).toFixed(2)}
                                    </td>
                                    <td>
                                      {renderBadgeEstado(p.estado)}
                                      {esRechazadoOAnulado && (
                                        <div
                                          className={`small mt-1 fw-semibold ${
                                            p.estado === 'Rechazado'
                                              ? 'text-danger'
                                              : 'text-secondary'
                                          }`}
                                        >
                                          <i className="bi bi-info-circle me-1"></i>
                                          Motivo:{' '}
                                          {p.observaciones ||
                                            (p.estado === 'Rechazado'
                                              ? 'Comprobante rechazado por tesorería'
                                              : 'Pago anulado por administración')}
                                        </div>
                                      )}
                                    </td>
                                    <td className="text-center">
                                      <button
                                        type="button"
                                        className="btn btn-sm btn-outline-primary"
                                        onClick={() => setPagoDetalle(p)}
                                      >
                                        <i className="bi bi-eye me-1"></i>Ver
                                      </button>
                                    </td>
                                  </tr>
                                );
                              })
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Modal Detalle / Recibo de Pago con Motivo Visible */}
        {pagoDetalle && (
          <div
            className="modal fade show d-block"
            style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}
            tabIndex="-1"
          >
            <div className="modal-dialog modal-dialog-centered">
              <div className="modal-content rounded-4 border-0 shadow">
                <div className="modal-header bg-dark text-white">
                  <h5 className="modal-title fw-bold">
                    <i className="bi bi-receipt me-2 text-info"></i>Detalle del Registro de Pago
                  </h5>
                  <button
                    type="button"
                    className="btn-close btn-close-white"
                    onClick={() => setPagoDetalle(null)}
                  ></button>
                </div>
                <div className="modal-body p-4">
                  <div className="mb-2">
                    <strong>Referencia:</strong> {pagoDetalle.referencia}
                  </div>
                  <div className="mb-2">
                    <strong>Vivienda:</strong> {vivienda?.numero_casa || perfil?.usuario} —{' '}
                    {nombreVisible}
                  </div>
                  <div className="mb-2">
                    <strong>Periodo:</strong> {pagoDetalle.facturas?.periodo_mes || 'Abono general'}
                  </div>
                  <div className="mb-2">
                    <strong>Método de Pago:</strong> {pagoDetalle.metodos_pago?.nombre || '—'}
                  </div>
                  <div className="mb-2">
                    <strong>Fecha:</strong> {pagoDetalle.fecha_pago}
                  </div>
                  <div className="mb-3">
                    <strong>Monto:</strong>{' '}
                    <span className="fw-bold text-primary">
                      L {Number(pagoDetalle.monto_declarado || 0).toFixed(2)}
                    </span>
                  </div>
                  <div className="mb-3">
                    <strong>Estado:</strong> {renderBadgeEstado(pagoDetalle.estado)}
                  </div>

                  {(pagoDetalle.estado === 'Rechazado' ||
                    pagoDetalle.estado === 'Anulado' ||
                    pagoDetalle.observaciones) && (
                    <div
                      className={`alert ${
                        pagoDetalle.estado === 'Rechazado'
                          ? 'alert-danger'
                          : pagoDetalle.estado === 'Anulado'
                          ? 'alert-secondary'
                          : 'alert-light border'
                      } small mb-3`}
                    >
                      <strong>
                        {pagoDetalle.estado === 'Rechazado'
                          ? 'Motivo del Rechazo: '
                          : pagoDetalle.estado === 'Anulado'
                          ? 'Motivo de la Anulación: '
                          : 'Observaciones: '}
                      </strong>
                      {pagoDetalle.observaciones || 'Sin detalle adicional'}
                    </div>
                  )}

                  {pagoDetalle.foto_url && (
                    <div className="text-center mt-3">
                      <img
                        src={pagoDetalle.foto_url}
                        alt="Comprobante de pago"
                        className="img-fluid rounded-3 border"
                        style={{ maxHeight: '260px' }}
                      />
                    </div>
                  )}
                </div>
                <div className="modal-footer">
                  <button
                    type="button"
                    className="btn btn-outline-dark"
                    onClick={() => window.print()}
                  >
                    <i className="bi bi-printer me-1"></i>Imprimir / Guardar PDF
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setPagoDetalle(null)}
                  >
                    Cerrar
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Modal Cambio de Contraseña (Obligatorio por Clave Genérica o Voluntario) */}
        {(requiereCambioClave || modalCambioClaveVoluntario) && (
          <div
            className="modal fade show d-block"
            style={{ backgroundColor: 'rgba(0,0,0,0.65)' }}
            tabIndex="-1"
          >
            <div className="modal-dialog modal-dialog-centered">
              <div className="modal-content rounded-4 border-0 shadow">
                <div
                  className={`modal-header ${
                    requiereCambioClave ? 'bg-warning text-dark' : 'bg-dark text-white'
                  }`}
                >
                  <h5 className="modal-title fw-bold">
                    <i className="bi bi-key-fill me-2"></i>
                    {requiereCambioClave
                      ? 'Actualice su Contraseña Inicial'
                      : 'Cambiar Contraseña'}
                  </h5>
                  {!requiereCambioClave && (
                    <button
                      type="button"
                      className="btn-close btn-close-white"
                      onClick={() => setModalCambioClaveVoluntario(false)}
                    ></button>
                  )}
                </div>

                <form
                  onSubmit={(e) => manejarGuardarClave(e, requiereCambioClave)}
                  noValidate
                >
                  <div className="modal-body p-4">
                    <p className="small text-muted mb-3">
                      {requiereCambioClave
                        ? 'Ingresó con una contraseña genérica. Por seguridad, defina su nueva contraseña antes de continuar.'
                        : 'Ingrese su nueva contraseña de acceso al portal de residentes.'}
                    </p>

                    {erroresClave.general && (
                      <div className="alert alert-danger py-2 small">{erroresClave.general}</div>
                    )}

                    <div className="mb-3">
                      <label className="form-label fw-semibold">Nueva Contraseña</label>
                      <input
                        type="password"
                        className={`form-control ${erroresClave.nuevaClave ? 'is-invalid' : ''}`}
                        value={nuevaClave}
                        onChange={(e) => {
                          setNuevaClave(e.target.value);
                          if (erroresClave.nuevaClave) {
                            setErroresClave((p) => ({ ...p, nuevaClave: '' }));
                          }
                        }}
                      />
                      {erroresClave.nuevaClave && (
                        <div className="invalid-feedback d-block">{erroresClave.nuevaClave}</div>
                      )}
                    </div>

                    <div className="mb-2">
                      <label className="form-label fw-semibold">Confirmar Contraseña</label>
                      <input
                        type="password"
                        className={`form-control ${
                          erroresClave.confirmarClave ? 'is-invalid' : ''
                        }`}
                        value={confirmarClave}
                        onChange={(e) => {
                          setConfirmarClave(e.target.value);
                          if (erroresClave.confirmarClave) {
                            setErroresClave((p) => ({ ...p, confirmarClave: '' }));
                          }
                        }}
                      />
                      {erroresClave.confirmarClave && (
                        <div className="invalid-feedback d-block">
                          {erroresClave.confirmarClave}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="modal-footer">
                    {!requiereCambioClave && (
                      <button
                        type="button"
                        className="btn btn-outline-secondary"
                        onClick={() => setModalCambioClaveVoluntario(false)}
                      >
                        Cancelar
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={guardandoClave}
                      className="btn btn-primary fw-bold"
                    >
                      {guardandoClave ? 'Guardando...' : 'Guardar Nueva Contraseña'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        )}
      </div>
    </RutaProtegida>
  );
}