'use client';

import { useEffect, useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '../../lib/supabase';
import { obtenerSesion, cerrarSesionLocal } from '../../lib/sesion';
import RutaProtegida from '../../components/RutaProtegida';

const obtenerUrlComprobante = (fotoUrl) => {
  if (!fotoUrl) return null;
  if (fotoUrl.startsWith('http://') || fotoUrl.startsWith('https://')) {
    return fotoUrl;
  }
  const { data } = supabase.storage.from('comprobantes').getPublicUrl(fotoUrl);
  return data?.publicUrl || null;
};

export default function TesoreriaPage() {
  const router = useRouter();

  const [vistaActiva, setVistaActiva] = useState('conciliacion');
  const [cargando, setCargando] = useState(true);
  const [rolUsuario, setRolUsuario] = useState('');
  const [toastTexto, setToastTexto] = useState('');
  const [mostrarToast, setMostrarToast] = useState(false);

  const [pagos, setPagos] = useState([]);
  const [viviendas, setViviendas] = useState([]);
  const [facturas, setFacturas] = useState([]);
  const [egresos, setEgresos] = useState([]);
  const [metodosPago, setMetodosPago] = useState([]);

  const [busqueda, setBusqueda] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('Todos');
  const [filtroMetodo, setFiltroMetodo] = useState('Todos');

  const [comprobanteActual, setComprobanteActual] = useState(null);

  // Modal de rechazo estilizado del entorno del sitio
  const [modalRechazoPago, setModalRechazoPago] = useState(null);
  const [motivoRechazo, setMotivoRechazo] = useState('Comprobante ilegible o referencia inválida');
  const [errorRechazo, setErrorRechazo] = useState('');
  const [procesandoRechazo, setProcesandoRechazo] = useState(false);

  // Modal de eliminar egreso estilizado del entorno del sitio
  const [modalEliminarEgreso, setModalEliminarEgreso] = useState(null);
  const [procesandoEliminarEgreso, setProcesandoEliminarEgreso] = useState(false);

  // Modal Registrar Pago en Efectivo con factura vinculada y validación Bootstrap
  const [modalEfectivoAbierto, setModalEfectivoAbierto] = useState(false);
  const [casaEfectivoId, setCasaEfectivoId] = useState('');
  const [facturaEfectivoId, setFacturaEfectivoId] = useState('');
  const [mesEfectivo, setMesEfectivo] = useState('Noviembre 2026');
  const [montoEfectivo, setMontoEfectivo] = useState('500.00');
  const [observacionEfectivo, setObservacionEfectivo] = useState('');
  const [erroresEfectivo, setErroresEfectivo] = useState({});
  const [guardandoEfectivo, setGuardandoEfectivo] = useState(false);

  // Form Facturación por Vivienda + validación Bootstrap
  const [facViviendaId, setFacViviendaId] = useState('');
  const [facPeriodo, setFacPeriodo] = useState('Diciembre 2026');
  const [facVencimiento, setFacVencimiento] = useState('2026-12-10');
  const [facMonto, setFacMonto] = useState('500.00');
  const [erroresFactura, setErroresFactura] = useState({});
  const [guardandoFactura, setGuardandoFactura] = useState(false);

  // Form Egresos Operativos + validación Bootstrap
  const [egrConcepto, setEgrConcepto] = useState('');
  const [egrCategoria, setEgrCategoria] = useState('Energía');
  const [egrMonto, setEgrMonto] = useState('');
  const [egrFecha, setEgrFecha] = useState(new Date().toISOString().split('T')[0]);
  const [erroresEgreso, setErroresEgreso] = useState({});
  const [guardandoEgreso, setGuardandoEgreso] = useState(false);

  const dispararToast = (msg) => {
    setToastTexto(msg);
    setMostrarToast(true);
    setTimeout(() => setMostrarToast(false), 4000);
  };

  const cargarDatos = async () => {
    setCargando(true);
    try {
      const sesion = obtenerSesion();
      if (sesion?.rol) {
        setRolUsuario(sesion.rol);
      }

      const [pagosRes, vivRes, facRes, egrRes, metRes] = await Promise.all([
        supabase
          .from('pagos')
          .select(
            '*, viviendas(id, numero_casa, titular, telefono, estado_servicio), metodos_pago(id, nombre), facturas(id, periodo_mes, monto, estado)'
          )
          .order('id', { ascending: false }),
        supabase
          .from('viviendas')
          .select('*, tarifas(nombre, monto_mensual)')
          .order('id', { ascending: true }),
        supabase
          .from('facturas')
          .select('*, viviendas(numero_casa, titular)')
          .order('id', { ascending: false }),
        supabase.from('egresos').select('*').order('fecha_gasto', { ascending: false }),
        supabase.from('metodos_pago').select('*').order('id', { ascending: true })
      ]);

      setPagos(pagosRes.data || []);
      setViviendas(vivRes.data || []);
      setFacturas(facRes.data || []);
      setEgresos(egrRes.data || []);
      setMetodosPago(metRes.data || []);

      if (vivRes.data?.length > 0) {
        if (!casaEfectivoId) setCasaEfectivoId(String(vivRes.data[0].id));
        if (!facViviendaId) setFacViviendaId(String(vivRes.data[0].id));
      }
    } catch (err) {
      console.error('Error cargando tesorería:', err);
      dispararToast('Error al cargar datos de tesorería.');
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarDatos();
  }, []);

  // KPIs y cuadre de caja por método de pago
  const kpis = useMemo(() => {
    const aprobados = pagos.filter((p) => p.estado === 'Aprobado');
    const recaudado = aprobados.reduce(
      (acc, p) => acc + Number(p.monto_declarado || 0),
      0
    );

    const totalEfectivo = aprobados
      .filter((p) => (p.metodos_pago?.nombre || '').toLowerCase().includes('efectivo'))
      .reduce((acc, p) => acc + Number(p.monto_declarado || 0), 0);

    const totalTransferencia = Math.max(0, recaudado - totalEfectivo);

    const pendientes = pagos.filter((p) => p.estado === 'En Revisión');
    const montoPorValidar = pendientes.reduce(
      (acc, p) => acc + Number(p.monto_declarado || 0),
      0
    );

    const casasMora = viviendas.filter((v) => v.estado_servicio === 'En Mora').length;
    const carteraMora = facturas
      .filter((f) => f.estado === 'Pendiente' || f.estado === 'Vencida')
      .reduce((acc, f) => acc + Number(f.monto || 0), 0);

    const saldosFavor = viviendas.reduce(
      (acc, v) => acc + Number(v.saldo_a_favor || 0),
      0
    );

    const totalEgresos = egresos.reduce((acc, e) => acc + Number(e.monto || 0), 0);

    return {
      recaudado,
      totalEfectivo,
      totalTransferencia,
      montoPorValidar,
      cantidadPendientes: pendientes.length,
      casasMora,
      carteraMora,
      saldosFavor,
      totalEgresos,
      totalViviendas: viviendas.length
    };
  }, [pagos, viviendas, facturas, egresos]);

  const facturasPendientesCasa = useMemo(() => {
    if (!casaEfectivoId) return [];
    return facturas.filter(
      (f) =>
        String(f.id_vivienda) === String(casaEfectivoId) &&
        (f.estado === 'Pendiente' || f.estado === 'Vencida')
    );
  }, [facturas, casaEfectivoId]);

  const pagosFiltrados = useMemo(() => {
    return pagos.filter((p) => {
      const q = busqueda.trim().toLowerCase();
      const matchTexto =
        !q ||
        (p.referencia || '').toLowerCase().includes(q) ||
        (p.viviendas?.numero_casa || '').toLowerCase().includes(q) ||
        (p.viviendas?.titular || '').toLowerCase().includes(q) ||
        (p.facturas?.periodo_mes || '').toLowerCase().includes(q);

      const matchEstado = filtroEstado === 'Todos' || p.estado === filtroEstado;
      const nombreMetodo = (p.metodos_pago?.nombre || '').toLowerCase();
      const matchMetodo =
        filtroMetodo === 'Todos' ||
        (filtroMetodo === 'Efectivo' && nombreMetodo.includes('efectivo')) ||
        (filtroMetodo === 'Transferencia' && !nombreMetodo.includes('efectivo'));

      return matchTexto && matchEstado && matchMetodo;
    });
  }, [pagos, busqueda, filtroEstado, filtroMetodo]);

  const aprobarPago = async (pago) => {
    const { error } = await supabase
      .from('pagos')
      .update({ estado: 'Aprobado' })
      .eq('id', pago.id);

    if (error) {
      dispararToast('No se pudo aprobar el pago: ' + error.message);
      return;
    }

    if (pago.id_factura) {
      await supabase.from('facturas').update({ estado: 'Pagada' }).eq('id', pago.id_factura);
    }

    if (pago.id_vivienda) {
      await supabase
        .from('viviendas')
        .update({ estado_servicio: 'Activo' })
        .eq('id', pago.id_vivienda);
    }

    dispararToast(`Pago ${pago.referencia} APROBADO.`);
    await cargarDatos();
  };

  const abrirModalRechazo = (pago) => {
    setMotivoRechazo('Comprobante ilegible o referencia inválida');
    setErrorRechazo('');
    setModalRechazoPago(pago);
  };

  const confirmarRechazoPago = async (e) => {
    e.preventDefault();
    if (!modalRechazoPago) return;
    if (!motivoRechazo.trim()) {
      setErrorRechazo('Ingrese el motivo del rechazo.');
      return;
    }

    setProcesandoRechazo(true);
    try {
      const { error } = await supabase
        .from('pagos')
        .update({
          estado: 'Rechazado',
          observaciones: motivoRechazo.trim()
        })
        .eq('id', modalRechazoPago.id);

      if (error) throw new Error(error.message);

      const casaLabel = modalRechazoPago.viviendas?.numero_casa || 'Vivienda';
      setModalRechazoPago(null);
      dispararToast(`Comprobante de ${casaLabel} marcado como RECHAZADO.`);
      await cargarDatos();
    } catch (err) {
      setErrorRechazo(err.message);
    } finally {
      setProcesandoRechazo(false);
    }
  };

  const abrirModalEfectivo = () => {
    setErroresEfectivo({});
    setFacturaEfectivoId('');
    setObservacionEfectivo('');
    setMontoEfectivo('500.00');
    setModalEfectivoAbierto(true);
  };

  const manejarPagoEfectivo = async (e) => {
    e.preventDefault();
    const errs = {};
    const montoNum = parseFloat(montoEfectivo);

    if (!casaEfectivoId) errs.casa = 'Seleccione una vivienda.';
    if (!mesEfectivo.trim()) errs.mes = 'Seleccione o indique el mes cancelado.';
    if (isNaN(montoNum) || montoNum <= 0) {
      errs.monto = 'Ingrese un monto recibido mayor a cero.';
    }

    setErroresEfectivo(errs);
    if (Object.keys(errs).length > 0) return;

    setGuardandoEfectivo(true);
    try {
      const metodoEf = metodosPago.find((m) =>
        (m.nombre || '').toLowerCase().includes('efectivo')
      );
      const refNueva = 'EFEC-' + Math.floor(100 + Math.random() * 900);
      const hoy = new Date().toISOString().split('T')[0];

      const { error } = await supabase.from('pagos').insert([
        {
          id_vivienda: parseInt(casaEfectivoId, 10),
          id_factura: facturaEfectivoId ? parseInt(facturaEfectivoId, 10) : null,
          id_metodo: metodoEf ? metodoEf.id : 1,
          referencia: refNueva,
          monto_declarado: montoNum,
          fecha_pago: hoy,
          estado: 'Aprobado',
          observaciones:
            observacionEfectivo.trim() || `Pago en efectivo en ventanilla — ${mesEfectivo}`
        }
      ]);

      if (error) throw new Error(error.message);

      if (facturaEfectivoId) {
        await supabase
          .from('facturas')
          .update({ estado: 'Pagada' })
          .eq('id', parseInt(facturaEfectivoId, 10));
      }

      await supabase
        .from('viviendas')
        .update({ estado_servicio: 'Activo' })
        .eq('id', parseInt(casaEfectivoId, 10));

      setModalEfectivoAbierto(false);
      dispararToast(`Pago en efectivo (${refNueva}) registrado y aprobado.`);
      await cargarDatos();
    } catch (err) {
      dispararToast('Error al registrar efectivo: ' + err.message);
    } finally {
      setGuardandoEfectivo(false);
    }
  };

  const cambiarEstadoVivienda = async (vivienda, nuevoEstado) => {
    const { error } = await supabase
      .from('viviendas')
      .update({ estado_servicio: nuevoEstado })
      .eq('id', vivienda.id);

    if (error) {
      dispararToast('Error al actualizar estado: ' + error.message);
      return;
    }

    setViviendas((prev) =>
      prev.map((v) => (v.id === vivienda.id ? { ...v, estado_servicio: nuevoEstado } : v))
    );
    dispararToast(`${vivienda.numero_casa} actualizada a ${nuevoEstado}.`);
  };

  // --- FACTURACIÓN POR VIVIENDA ---
  const crearFacturaTesoreria = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!facViviendaId) errs.facViviendaId = 'Seleccione una vivienda.';
    if (!facPeriodo.trim()) errs.facPeriodo = 'Ingrese el periodo o mes.';
    if (!facVencimiento) errs.facVencimiento = 'Seleccione la fecha de vencimiento.';
    if (!facMonto || parseFloat(facMonto) <= 0) errs.facMonto = 'Ingrese un monto mayor a cero.';

    setErroresFactura(errs);
    if (Object.keys(errs).length > 0) return;

    setGuardandoFactura(true);
    try {
      const { error } = await supabase.from('facturas').insert([
        {
          id_vivienda: Number(facViviendaId),
          periodo_mes: facPeriodo.trim(),
          fecha_vencimiento: facVencimiento,
          monto: parseFloat(facMonto),
          estado: 'Pendiente'
        }
      ]);

      if (error) throw new Error(error.message);

      setErroresFactura({});
      dispararToast(`Factura de ${facPeriodo.trim()} emitida.`);
      await cargarDatos();
    } catch (err) {
      dispararToast('Error al emitir factura: ' + err.message);
    } finally {
      setGuardandoFactura(false);
    }
  };

  const cambiarEstadoFactura = async (id, estado) => {
    const { error } = await supabase.from('facturas').update({ estado }).eq('id', id);
    if (!error) {
      dispararToast(`Factura actualizada a ${estado}.`);
      await cargarDatos();
    }
  };

  // --- EGRESOS OPERATIVOS ---
  const crearEgresoTesoreria = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!egrConcepto.trim()) errs.egrConcepto = 'Ingrese el concepto del egreso.';
    if (!egrMonto || parseFloat(egrMonto) <= 0) errs.egrMonto = 'Ingrese un monto válido.';
    if (!egrFecha) errs.egrFecha = 'Seleccione la fecha.';

    setErroresEgreso(errs);
    if (Object.keys(errs).length > 0) return;

    setGuardandoEgreso(true);
    try {
      const { error } = await supabase.from('egresos').insert([
        {
          concepto: egrConcepto.trim(),
          categoria: egrCategoria,
          monto: parseFloat(egrMonto),
          fecha_gasto: egrFecha
        }
      ]);

      if (error) throw new Error(error.message);

      setEgrConcepto('');
      setEgrMonto('');
      setErroresEgreso({});
      dispararToast('Egreso operativo registrado.');
      await cargarDatos();
    } catch (err) {
      dispararToast('Error al registrar egreso: ' + err.message);
    } finally {
      setGuardandoEgreso(false);
    }
  };

  const confirmarEliminarEgreso = async () => {
    if (!modalEliminarEgreso) return;
    setProcesandoEliminarEgreso(true);
    try {
      const { error } = await supabase
        .from('egresos')
        .delete()
        .eq('id', modalEliminarEgreso.id);

      if (error) throw new Error(error.message);

      setModalEliminarEgreso(null);
      dispararToast('Egreso operativo eliminado.');
      await cargarDatos();
    } catch (err) {
      dispararToast('Error al eliminar egreso: ' + err.message);
    } finally {
      setProcesandoEliminarEgreso(false);
    }
  };

  const cerrarSesion = () => {
    cerrarSesionLocal();
    router.replace('/');
  };

  const urlComprobanteModal = comprobanteActual
    ? obtenerUrlComprobante(comprobanteActual.foto_url)
    : null;

  return (
    <RutaProtegida rolesPermitidos={['Tesorero', 'Administrador']}>
      <div className="bg-light min-vh-100">
        {/* Barra Superior de Tesorería */}
        <nav className="navbar navbar-expand-lg navbar-dark bg-dark shadow-sm">
          <div className="container">
            <a className="navbar-brand fw-bold d-flex align-items-center" href="/tesoreria">
              <i className="bi bi-cash-stack text-info me-2"></i>
              AquaControl | Panel de Tesorería
            </a>

            <button
              className="navbar-toggler"
              type="button"
              data-bs-toggle="collapse"
              data-bs-target="#menuTesoreria"
            >
              <span className="navbar-toggler-icon"></span>
            </button>

            <div className="collapse navbar-collapse" id="menuTesoreria">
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
                    onClick={() => router.push('/dashboard')}
                    className="btn btn-outline-info btn-sm"
                  >
                    <i className="bi bi-bar-chart-line me-1"></i>Ver Reportes / Dashboard
                  </button>
                </li>
                <li className="nav-item">
                  <span className="nav-link text-white small">
                    <i className="bi bi-person-badge me-1 text-info"></i>Tesorería Junta Directiva
                  </span>
                </li>
                <li className="nav-item">
                  <button onClick={cerrarSesion} className="btn btn-outline-light btn-sm">
                    <i className="bi bi-box-arrow-left me-1"></i>Cerrar Sesión
                  </button>
                </li>
              </ul>
            </div>
          </div>
        </nav>

        <div className="container py-4 py-md-5">
          {/* 4 Tarjetas de Indicadores Financieros */}
          <div className="row g-3 mb-3">
            <div className="col-sm-6 col-lg-3">
              <div className="card border-0 shadow-sm rounded-4 h-100 border-start border-4 border-success">
                <div className="card-body">
                  <small className="text-muted text-uppercase fw-bold">Recaudado Aprobado</small>
                  <h3 className="mb-0 fw-bold text-success mt-1">
                    L {kpis.recaudado.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </h3>
                  <small className="text-muted d-block mt-2">
                    <i className="bi bi-house-check text-success me-1"></i>
                    {kpis.totalViviendas} viviendas registradas
                  </small>
                </div>
              </div>
            </div>

            <div className="col-sm-6 col-lg-3">
              <div className="card border-0 shadow-sm rounded-4 h-100 border-start border-4 border-warning">
                <div className="card-body">
                  <small className="text-muted text-uppercase fw-bold">Por Validar</small>
                  <h3 className="mb-0 fw-bold text-warning mt-1">
                    L {kpis.montoPorValidar.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </h3>
                  <small className="text-muted d-block mt-2">
                    <i className="bi bi-hourglass-split text-warning me-1"></i>
                    {kpis.cantidadPendientes} comprobantes en espera
                  </small>
                </div>
              </div>
            </div>

            <div className="col-sm-6 col-lg-3">
              <div className="card border-0 shadow-sm rounded-4 h-100 border-start border-4 border-danger">
                <div className="card-body">
                  <small className="text-muted text-uppercase fw-bold">Cartera en Mora</small>
                  <h3 className="mb-0 fw-bold text-danger mt-1">
                    L {kpis.carteraMora.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </h3>
                  <small className="text-muted d-block mt-2">
                    <i className="bi bi-exclamation-circle text-danger me-1"></i>
                    {kpis.casasMora} viviendas con atraso
                  </small>
                </div>
              </div>
            </div>

            <div className="col-sm-6 col-lg-3">
              <div className="card border-0 shadow-sm rounded-4 h-100 border-start border-4 border-info">
                <div className="card-body">
                  <small className="text-muted text-uppercase fw-bold">Egresos Operativos</small>
                  <h3 className="mb-0 fw-bold text-dark mt-1">
                    L {kpis.totalEgresos.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </h3>
                  <small className="text-muted d-block mt-2">
                    <i className="bi bi-journal-minus text-danger me-1"></i>
                    Saldos a favor: L{' '}
                    {kpis.saldosFavor.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </small>
                </div>
              </div>
            </div>
          </div>

          {/* Barra de Cuadre de Caja por Método */}
          <div className="card border-0 shadow-sm rounded-4 mb-4 bg-white">
            <div className="card-body py-2 px-4 d-flex flex-wrap justify-content-between align-items-center gap-2 small">
              <span className="fw-bold text-dark">
                <i className="bi bi-calculator-fill text-primary me-2"></i>Cuadre de Caja Validado:
              </span>
              <div className="d-flex flex-wrap gap-3">
                <span>
                  <i className="bi bi-cash text-success me-1"></i>Efectivo:{' '}
                  <strong className="text-success">
                    L {kpis.totalEfectivo.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </strong>
                </span>
                <span>
                  <i className="bi bi-bank text-primary me-1"></i>Transferencia / Depósito:{' '}
                  <strong className="text-primary">
                    L {kpis.totalTransferencia.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </strong>
                </span>
              </div>
            </div>
          </div>

          {/* Selector de vistas dentro de Tesorería */}
          <div className="d-flex gap-2 mb-3 flex-wrap">
            <button
              className={`btn btn-sm fw-semibold ${
                vistaActiva === 'conciliacion' ? 'btn-dark' : 'btn-outline-dark'
              }`}
              onClick={() => setVistaActiva('conciliacion')}
            >
              <i className="bi bi-clipboard-check me-1"></i>Conciliación de Pagos
            </button>
            <button
              className={`btn btn-sm fw-semibold ${
                vistaActiva === 'facturas_egresos' ? 'btn-dark' : 'btn-outline-dark'
              }`}
              onClick={() => setVistaActiva('facturas_egresos')}
            >
              <i className="bi bi-journal-text me-1"></i>Facturas y Egresos
            </button>
            <button
              className={`btn btn-sm fw-semibold ${
                vistaActiva === 'estados' ? 'btn-dark' : 'btn-outline-dark'
              }`}
              onClick={() => setVistaActiva('estados')}
            >
              <i className="bi bi-houses me-1"></i>Estado de Viviendas ({viviendas.length})
            </button>
          </div>

          {cargando ? (
            <div className="text-center py-5">
              <div className="spinner-border text-primary mb-2" role="status"></div>
              <p className="text-muted small">Cargando datos...</p>
            </div>
          ) : vistaActiva === 'conciliacion' ? (
            <div className="card border-0 shadow-lg rounded-4">
              <div className="card-header bg-white py-3 px-4 d-flex flex-wrap justify-content-between align-items-center gap-3 rounded-top-4">
                <div>
                  <h4 className="mb-1 fw-bold text-dark">
                    <i className="bi bi-clipboard-check-fill text-primary me-2"></i>
                    Conciliación y Validación de Pagos
                  </h4>
                  <p className="mb-0 text-muted small">
                    Verifique las fotografías de transferencias/depósitos antes de aprobar el recibo oficial
                  </p>
                </div>

                <button
                  className="btn btn-primary fw-semibold shadow-sm"
                  onClick={abrirModalEfectivo}
                >
                  <i className="bi bi-cash-coin me-2"></i>Registrar Pago en Efectivo
                </button>
              </div>

              <div className="card-body p-4">
                <div className="row g-2 mb-3">
                  <div className="col-md-5">
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      placeholder="Buscar por referencia, vivienda o titular..."
                      value={busqueda}
                      onChange={(e) => setBusqueda(e.target.value)}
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
                      <option value="Efectivo">Efectivo en Ventanilla</option>
                      <option value="Transferencia">Transferencia / Depósito</option>
                    </select>
                  </div>
                </div>

                <div className="table-responsive">
                  <table className="table table-striped table-hover align-middle w-100">
                    <thead className="table-dark">
                      <tr>
                        <th>Referencia</th>
                        <th>Vivienda / Titular</th>
                        <th>Mes</th>
                        <th>Fecha</th>
                        <th>Monto</th>
                        <th>Comprobante</th>
                        <th>Estado</th>
                        <th className="text-center">Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pagosFiltrados.length === 0 ? (
                        <tr>
                          <td colSpan="8" className="text-center py-4 text-muted">
                            No hay registros para mostrar.
                          </td>
                        </tr>
                      ) : (
                        pagosFiltrados.map((p) => {
                          const urlFoto = obtenerUrlComprobante(p.foto_url);

                          return (
                            <tr key={p.id}>
                              <td>
                                <strong>{p.referencia}</strong>
                              </td>
                              <td>
                                {p.viviendas?.numero_casa || 'Casa'} — {p.viviendas?.titular || ''}
                                {p.viviendas?.telefono && (
                                  <small className="d-block text-muted">
                                    <i className="bi bi-telephone text-primary me-1"></i>
                                    {p.viviendas.telefono}
                                  </small>
                                )}
                              </td>
                              <td>{p.facturas?.periodo_mes || 'Noviembre 2026'}</td>
                              <td>{p.fecha_pago}</td>
                              <td className="fw-bold">
                                L {Number(p.monto_declarado || 0).toFixed(2)}
                              </td>
                              <td>
                                {urlFoto ? (
                                  <div className="d-flex align-items-center gap-2">
                                    <img
                                      src={urlFoto}
                                      alt={`Comprobante ${p.referencia}`}
                                      className="rounded-2 border shadow-sm"
                                      style={{
                                        width: '42px',
                                        height: '42px',
                                        objectFit: 'cover',
                                        cursor: 'pointer'
                                      }}
                                      onClick={() => setComprobanteActual(p)}
                                    />
                                    <button
                                      type="button"
                                      className="btn btn-sm btn-outline-primary"
                                      onClick={() => setComprobanteActual(p)}
                                    >
                                      <i className="bi bi-image me-1"></i>Ver Foto
                                    </button>
                                  </div>
                                ) : (
                                  <span className="badge bg-light text-dark border">
                                    <i className="bi bi-cash me-1"></i>
                                    {p.metodos_pago?.nombre || 'Efectivo'}
                                  </span>
                                )}
                              </td>
                              <td>
                                {p.estado === 'Aprobado' && (
                                  <span className="badge bg-success">Aprobado</span>
                                )}
                                {p.estado === 'En Revisión' && (
                                  <span className="badge bg-warning text-dark">En Revisión</span>
                                )}
                                {p.estado === 'Rechazado' && (
                                  <span className="badge bg-danger">Rechazado</span>
                                )}
                                {p.estado === 'Anulado' && (
                                  <span className="badge bg-secondary">Anulado</span>
                                )}
                              </td>
                              <td className="text-center">
                                {p.estado === 'En Revisión' ? (
                                  <>
                                    <button
                                      className="btn btn-sm btn-success me-1"
                                      title="Aprobar Pago"
                                      onClick={() => aprobarPago(p)}
                                    >
                                      <i className="bi bi-check-lg"></i> Aprobar
                                    </button>
                                    <button
                                      className="btn btn-sm btn-outline-danger"
                                      title="Rechazar Pago"
                                      onClick={() => abrirModalRechazo(p)}
                                    >
                                      <i className="bi bi-x-lg"></i>
                                    </button>
                                  </>
                                ) : p.estado === 'Aprobado' ? (
                                  <span className="text-success small fw-semibold">
                                    <i className="bi bi-check-circle-fill me-1"></i>Validado
                                  </span>
                                ) : (
                                  <span className="text-muted small fw-semibold">{p.estado}</span>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="card-footer bg-white text-center py-3">
                <small className="text-muted">
                  AquaControl VSM — Modulo de Conciliación Financiera
                </small>
              </div>
            </div>
          ) : vistaActiva === 'facturas_egresos' ? (
            /* Facturación por Vivienda y Egresos Operativos para Tesorería */
            <div className="row g-4">
              <div className="col-lg-6">
                <div className="card border-0 shadow-sm rounded-4 h-100">
                  <div className="card-header bg-primary text-white py-3 rounded-top-4">
                    <h6 className="mb-0 fw-bold">Facturación por Vivienda</h6>
                  </div>
                  <div className="card-body p-4">
                    <form onSubmit={crearFacturaTesoreria} noValidate className="row g-2 mb-3">
                      <div className="col-md-6">
                        <select
                          className={`form-select form-select-sm ${
                            erroresFactura.facViviendaId ? 'is-invalid' : ''
                          }`}
                          value={facViviendaId}
                          onChange={(e) => {
                            setFacViviendaId(e.target.value);
                            if (erroresFactura.facViviendaId) {
                              setErroresFactura((p) => ({ ...p, facViviendaId: '' }));
                            }
                          }}
                        >
                          {viviendas.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.numero_casa} — {v.titular}
                            </option>
                          ))}
                        </select>
                        {erroresFactura.facViviendaId && (
                          <div className="invalid-feedback d-block">
                            {erroresFactura.facViviendaId}
                          </div>
                        )}
                      </div>

                      <div className="col-md-6">
                        <input
                          type="text"
                          className={`form-control form-control-sm ${
                            erroresFactura.facPeriodo ? 'is-invalid' : ''
                          }`}
                          value={facPeriodo}
                          onChange={(e) => {
                            setFacPeriodo(e.target.value);
                            if (erroresFactura.facPeriodo) {
                              setErroresFactura((p) => ({ ...p, facPeriodo: '' }));
                            }
                          }}
                        />
                        {erroresFactura.facPeriodo && (
                          <div className="invalid-feedback d-block">
                            {erroresFactura.facPeriodo}
                          </div>
                        )}
                      </div>

                      <div className="col-md-6">
                        <input
                          type="date"
                          className={`form-control form-control-sm ${
                            erroresFactura.facVencimiento ? 'is-invalid' : ''
                          }`}
                          value={facVencimiento}
                          onChange={(e) => {
                            setFacVencimiento(e.target.value);
                            if (erroresFactura.facVencimiento) {
                              setErroresFactura((p) => ({ ...p, facVencimiento: '' }));
                            }
                          }}
                        />
                        {erroresFactura.facVencimiento && (
                          <div className="invalid-feedback d-block">
                            {erroresFactura.facVencimiento}
                          </div>
                        )}
                      </div>

                      <div className="col-md-6">
                        <input
                          type="number"
                          step="0.01"
                          className={`form-control form-control-sm ${
                            erroresFactura.facMonto ? 'is-invalid' : ''
                          }`}
                          value={facMonto}
                          onChange={(e) => {
                            setFacMonto(e.target.value);
                            if (erroresFactura.facMonto) {
                              setErroresFactura((p) => ({ ...p, facMonto: '' }));
                            }
                          }}
                        />
                        {erroresFactura.facMonto && (
                          <div className="invalid-feedback d-block">
                            {erroresFactura.facMonto}
                          </div>
                        )}
                      </div>

                      <div className="col-12">
                        <button
                          type="submit"
                          disabled={guardandoFactura}
                          className="btn btn-primary btn-sm w-100 fw-bold"
                        >
                          {guardandoFactura ? 'Emitiendo...' : 'Emitir Factura'}
                        </button>
                      </div>
                    </form>

                    <div className="table-responsive">
                      <table className="table table-sm align-middle">
                        <thead>
                          <tr>
                            <th>Casa</th>
                            <th>Periodo</th>
                            <th>Monto</th>
                            <th>Estado</th>
                          </tr>
                        </thead>
                        <tbody>
                          {facturas.slice(0, 10).map((f) => (
                            <tr key={f.id}>
                              <td>
                                <strong>{f.viviendas?.numero_casa}</strong>
                              </td>
                              <td>{f.periodo_mes}</td>
                              <td>L {Number(f.monto).toFixed(2)}</td>
                              <td>
                                <select
                                  className="form-select form-select-sm w-auto"
                                  value={f.estado}
                                  onChange={(e) => cambiarEstadoFactura(f.id, e.target.value)}
                                >
                                  <option value="Pendiente">Pendiente</option>
                                  <option value="Pagada">Pagada</option>
                                  <option value="Vencida">Vencida</option>
                                </select>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </div>

              <div className="col-lg-6">
                <div className="card border-0 shadow-sm rounded-4 h-100">
                  <div className="card-header bg-dark text-white py-3 rounded-top-4">
                    <h6 className="mb-0 fw-bold">Egresos Operativos</h6>
                  </div>
                  <div className="card-body p-4">
                    <form onSubmit={crearEgresoTesoreria} noValidate className="row g-2 mb-3">
                      <div className="col-md-6">
                        <input
                          type="text"
                          className={`form-control form-control-sm ${
                            erroresEgreso.egrConcepto ? 'is-invalid' : ''
                          }`}
                          placeholder="Concepto"
                          value={egrConcepto}
                          onChange={(e) => {
                            setEgrConcepto(e.target.value);
                            if (erroresEgreso.egrConcepto) {
                              setErroresEgreso((p) => ({ ...p, egrConcepto: '' }));
                            }
                          }}
                        />
                        {erroresEgreso.egrConcepto && (
                          <div className="invalid-feedback d-block">
                            {erroresEgreso.egrConcepto}
                          </div>
                        )}
                      </div>

                      <div className="col-md-3">
                        <select
                          className="form-select form-select-sm"
                          value={egrCategoria}
                          onChange={(e) => setEgrCategoria(e.target.value)}
                        >
                          <option value="Energía">Energía</option>
                          <option value="Insumos">Insumos</option>
                          <option value="Mantenimiento">Mantenimiento</option>
                        </select>
                      </div>

                      <div className="col-md-3">
                        <input
                          type="number"
                          step="0.01"
                          className={`form-control form-control-sm ${
                            erroresEgreso.egrMonto ? 'is-invalid' : ''
                          }`}
                          placeholder="Monto"
                          value={egrMonto}
                          onChange={(e) => {
                            setEgrMonto(e.target.value);
                            if (erroresEgreso.egrMonto) {
                              setErroresEgreso((p) => ({ ...p, egrMonto: '' }));
                            }
                          }}
                        />
                        {erroresEgreso.egrMonto && (
                          <div className="invalid-feedback d-block">
                            {erroresEgreso.egrMonto}
                          </div>
                        )}
                      </div>

                      <div className="col-md-6">
                        <input
                          type="date"
                          className={`form-control form-control-sm ${
                            erroresEgreso.egrFecha ? 'is-invalid' : ''
                          }`}
                          value={egrFecha}
                          onChange={(e) => {
                            setEgrFecha(e.target.value);
                            if (erroresEgreso.egrFecha) {
                              setErroresEgreso((p) => ({ ...p, egrFecha: '' }));
                            }
                          }}
                        />
                        {erroresEgreso.egrFecha && (
                          <div className="invalid-feedback d-block">
                            {erroresEgreso.egrFecha}
                          </div>
                        )}
                      </div>

                      <div className="col-md-6">
                        <button
                          type="submit"
                          disabled={guardandoEgreso}
                          className="btn btn-danger btn-sm w-100 fw-bold"
                        >
                          {guardandoEgreso ? 'Registrando...' : 'Registrar Egreso'}
                        </button>
                      </div>
                    </form>

                    <ul className="list-group list-group-flush">
                      {egresos.map((eg) => (
                        <li
                          key={eg.id}
                          className="list-group-item d-flex justify-content-between align-items-center px-0"
                        >
                          <div>
                            <strong>{eg.concepto}</strong>
                            <small className="d-block text-muted">
                              {eg.categoria} • {eg.fecha_gasto}
                            </small>
                          </div>
                          <div className="d-flex align-items-center gap-2">
                            <span className="fw-bold text-danger">
                              -L {Number(eg.monto).toFixed(2)}
                            </span>
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-danger"
                              title="Eliminar egreso"
                              onClick={() => setModalEliminarEgreso(eg)}
                            >
                              <i className="bi bi-trash"></i>
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* Estado de Viviendas unificado con badges y botones de acción */
            <div className="card border-0 shadow-lg rounded-4">
              <div className="card-header bg-white py-3 px-4 rounded-top-4">
                <h4 className="mb-1 fw-bold text-dark">
                  <i className="bi bi-houses-fill text-primary me-2"></i>
                  Estado de Servicio de Viviendas
                </h4>
                <p className="mb-0 text-muted small">
                  Actualice el estado operativo del servicio de agua por vivienda
                </p>
              </div>
              <div className="card-body p-4 table-responsive">
                <table className="table table-striped table-hover align-middle w-100">
                  <thead className="table-dark">
                    <tr>
                      <th>Casa</th>
                      <th>Titular</th>
                      <th>Tarifa</th>
                      <th>Estado</th>
                      <th className="text-center">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {viviendas.map((v) => {
                      const badgeClass =
                        v.estado_servicio === 'Activo'
                          ? 'bg-success'
                          : v.estado_servicio === 'En Mora'
                          ? 'bg-danger'
                          : 'bg-secondary';

                      return (
                        <tr key={v.id}>
                          <td>
                            <strong>{v.numero_casa}</strong>
                          </td>
                          <td>
                            {v.titular}
                            {v.telefono && (
                              <small className="d-block text-muted">
                                <i className="bi bi-telephone text-primary me-1"></i>
                                {v.telefono}
                              </small>
                            )}
                          </td>
                          <td>{v.tarifas?.nombre || '—'}</td>
                          <td>
                            <span className={`badge ${badgeClass}`}>{v.estado_servicio}</span>
                          </td>
                          <td className="text-center">
                            <div className="d-inline-flex gap-1 flex-wrap justify-content-center">
                              {v.estado_servicio !== 'Activo' && (
                                <button
                                  type="button"
                                  className="btn btn-sm btn-success"
                                  onClick={() => cambiarEstadoVivienda(v, 'Activo')}
                                >
                                  <i className="bi bi-check-lg me-1"></i>Activar
                                </button>
                              )}
                              {v.estado_servicio !== 'En Mora' && (
                                <button
                                  type="button"
                                  className="btn btn-sm btn-outline-danger"
                                  onClick={() => cambiarEstadoVivienda(v, 'En Mora')}
                                >
                                  <i className="bi bi-exclamation-circle me-1"></i>En Mora
                                </button>
                              )}
                              {v.estado_servicio !== 'Suspendido' && (
                                <button
                                  type="button"
                                  className="btn btn-sm btn-outline-secondary"
                                  onClick={() => cambiarEstadoVivienda(v, 'Suspendido')}
                                >
                                  <i className="bi bi-slash-circle me-1"></i>Suspender
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="card-footer bg-white text-center py-3">
                <small className="text-muted">
                  AquaControl VSM — Control de Estado de Servicio
                </small>
              </div>
            </div>
          )}
        </div>

        {/* Modal Ver Comprobante */}
        {comprobanteActual && (
          <div
            className="modal fade show d-block"
            style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}
            tabIndex="-1"
          >
            <div className="modal-dialog modal-lg modal-dialog-centered">
              <div className="modal-content rounded-4 border-0 shadow">
                <div className="modal-header bg-primary text-white">
                  <h5 className="modal-title fw-bold">
                    <i className="bi bi-receipt-cutoff me-2"></i>
                    Verificación de Comprobante — {comprobanteActual.referencia}
                  </h5>
                  <button
                    type="button"
                    className="btn-close btn-close-white"
                    onClick={() => setComprobanteActual(null)}
                  ></button>
                </div>
                <div className="modal-body p-4">
                  <div className="row g-3 align-items-center">
                    <div className="col-md-7 text-center">
                      {urlComprobanteModal ? (
                        <>
                          <img
                            src={urlComprobanteModal}
                            alt="Captura de Transferencia"
                            className="img-fluid rounded-3 border shadow-sm"
                            style={{ maxHeight: '380px', objectFit: 'contain' }}
                          />
                          <div className="mt-2">
                            <a
                              href={urlComprobanteModal}
                              target="_blank"
                              rel="noreferrer"
                              className="btn btn-sm btn-outline-secondary"
                            >
                              <i className="bi bi-box-arrow-up-right me-1"></i>
                              Abrir en pestaña nueva
                            </a>
                          </div>
                        </>
                      ) : (
                        <div className="border rounded-4 p-4 bg-light text-muted small">
                          Sin imagen de comprobante adjunta.
                        </div>
                      )}
                    </div>

                    <div className="col-md-5">
                      <div className="alert alert-light border text-start small mb-3">
                        <div className="mb-1">
                          <strong>Vivienda:</strong> {comprobanteActual.viviendas?.numero_casa} —{' '}
                          {comprobanteActual.viviendas?.titular}
                        </div>
                        <div className="mb-1">
                          <strong>Método:</strong>{' '}
                          {comprobanteActual.metodos_pago?.nombre || 'Transferencia / Depósito'}
                        </div>
                        <div className="mb-1">
                          <strong>Fecha de Pago:</strong> {comprobanteActual.fecha_pago}
                        </div>
                        <div className="mb-1">
                          <strong>Referencia Reportada:</strong> {comprobanteActual.referencia}
                        </div>
                        <div>
                          <strong>Monto Declarado:</strong>{' '}
                          <span className="text-success fw-bold">
                            L {Number(comprobanteActual.monto_declarado || 0).toFixed(2)}
                          </span>
                        </div>
                      </div>

                      {comprobanteActual.estado === 'En Revisión' && (
                        <div className="d-grid gap-2">
                          <button
                            type="button"
                            className="btn btn-success fw-bold"
                            onClick={async () => {
                              const pagoTmp = comprobanteActual;
                              setComprobanteActual(null);
                              await aprobarPago(pagoTmp);
                            }}
                          >
                            <i className="bi bi-check-lg me-1"></i>Aprobar Pago
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline-danger fw-semibold"
                            onClick={() => {
                              const pagoTmp = comprobanteActual;
                              setComprobanteActual(null);
                              abrirModalRechazo(pagoTmp);
                            }}
                          >
                            <i className="bi bi-x-lg me-1"></i>Rechazar Pago
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
                <div className="modal-footer">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setComprobanteActual(null)}
                  >
                    Cerrar
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Modal Rechazar Comprobante */}
        {modalRechazoPago && (
          <div
            className="modal fade show d-block"
            style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}
            tabIndex="-1"
          >
            <div className="modal-dialog modal-dialog-centered">
              <div className="modal-content rounded-4 border-0 shadow">
                <div className="modal-header bg-dark text-white">
                  <h5 className="modal-title fw-bold">
                    <i className="bi bi-x-circle text-danger me-2"></i>Rechazar Comprobante
                  </h5>
                  <button
                    type="button"
                    className="btn-close btn-close-white"
                    onClick={() => setModalRechazoPago(null)}
                  ></button>
                </div>
                <form onSubmit={confirmarRechazoPago} noValidate>
                  <div className="modal-body p-4">
                    <div className="alert alert-light border small mb-3">
                      <div>
                        <strong>Vivienda:</strong> {modalRechazoPago.viviendas?.numero_casa || 'Casa'} —{' '}
                        {modalRechazoPago.viviendas?.titular || ''}
                      </div>
                      <div>
                        <strong>Referencia:</strong> {modalRechazoPago.referencia}
                      </div>
                    </div>
                    <label className="form-label fw-semibold">Motivo del rechazo</label>
                    <input
                      type="text"
                      className={`form-control ${errorRechazo ? 'is-invalid' : ''}`}
                      value={motivoRechazo}
                      onChange={(e) => {
                        setMotivoRechazo(e.target.value);
                        if (errorRechazo) setErrorRechazo('');
                      }}
                    />
                    {errorRechazo && (
                      <div className="invalid-feedback d-block">{errorRechazo}</div>
                    )}
                  </div>
                  <div className="modal-footer">
                    <button
                      type="button"
                      className="btn btn-outline-secondary"
                      onClick={() => setModalRechazoPago(null)}
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={procesandoRechazo}
                      className="btn btn-danger fw-bold"
                    >
                      {procesandoRechazo ? 'Procesando...' : 'Confirmar Rechazo'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        )}

        {/* Modal Eliminar Egreso Operativo */}
        {modalEliminarEgreso && (
          <div
            className="modal fade show d-block"
            style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}
            tabIndex="-1"
          >
            <div className="modal-dialog modal-dialog-centered">
              <div className="modal-content rounded-4 border-0 shadow">
                <div className="modal-header bg-dark text-white">
                  <h5 className="modal-title fw-bold">
                    <i className="bi bi-trash-fill text-danger me-2"></i>Eliminar Egreso Operativo
                  </h5>
                  <button
                    type="button"
                    className="btn-close btn-close-white"
                    onClick={() => setModalEliminarEgreso(null)}
                  ></button>
                </div>
                <div className="modal-body p-4">
                  <p className="mb-2">
                    ¿Desea eliminar el registro de egreso{' '}
                    <strong>{modalEliminarEgreso.concepto}</strong>?
                  </p>
                  <div className="alert alert-light border small mb-0">
                    <div>
                      <strong>Categoría:</strong> {modalEliminarEgreso.categoria} •{' '}
                      {modalEliminarEgreso.fecha_gasto}
                    </div>
                    <div>
                      <strong>Monto:</strong> L{' '}
                      {Number(modalEliminarEgreso.monto || 0).toFixed(2)}
                    </div>
                  </div>
                </div>
                <div className="modal-footer">
                  <button
                    type="button"
                    className="btn btn-outline-secondary"
                    onClick={() => setModalEliminarEgreso(null)}
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={procesandoEliminarEgreso}
                    className="btn btn-danger fw-bold"
                    onClick={confirmarEliminarEgreso}
                  >
                    {procesandoEliminarEgreso ? 'Eliminando...' : 'Eliminar Egreso'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Modal Registrar Pago en Efectivo */}
        {modalEfectivoAbierto && (
          <div
            className="modal fade show d-block"
            style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}
            tabIndex="-1"
          >
            <div className="modal-dialog modal-dialog-centered">
              <div className="modal-content rounded-4 border-0 shadow">
                <div className="modal-header bg-dark text-white">
                  <h5 className="modal-title fw-bold">
                    <i className="bi bi-cash-coin text-info me-2"></i>Registrar Pago en Efectivo
                  </h5>
                  <button
                    type="button"
                    className="btn-close btn-close-white"
                    onClick={() => setModalEfectivoAbierto(false)}
                  ></button>
                </div>
                <form onSubmit={manejarPagoEfectivo} noValidate>
                  <div className="modal-body p-4">
                    <div className="mb-3">
                      <label className="form-label fw-semibold">Seleccionar Vivienda</label>
                      <select
                        className={`form-select ${erroresEfectivo.casa ? 'is-invalid' : ''}`}
                        value={casaEfectivoId}
                        onChange={(e) => {
                          setCasaEfectivoId(e.target.value);
                          setFacturaEfectivoId('');
                          if (erroresEfectivo.casa) {
                            setErroresEfectivo((p) => ({ ...p, casa: '' }));
                          }
                        }}
                      >
                        {viviendas.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.numero_casa} — {v.titular}
                          </option>
                        ))}
                      </select>
                      {erroresEfectivo.casa && (
                        <div className="invalid-feedback d-block">{erroresEfectivo.casa}</div>
                      )}
                    </div>

                    <div className="mb-3">
                      <label className="form-label fw-semibold">
                        Vincular Factura Pendiente (Opcional)
                      </label>
                      <select
                        className="form-select"
                        value={facturaEfectivoId}
                        onChange={(e) => {
                          const idFac = e.target.value;
                          setFacturaEfectivoId(idFac);
                          const encontrada = facturasPendientesCasa.find(
                            (f) => String(f.id) === String(idFac)
                          );
                          if (encontrada) {
                            setMesEfectivo(encontrada.periodo_mes);
                            setMontoEfectivo(String(Number(encontrada.monto).toFixed(2)));
                          }
                        }}
                      >
                        <option value="">Abono en ventanilla sin factura específica</option>
                        {facturasPendientesCasa.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.periodo_mes} — L {Number(f.monto).toFixed(2)} ({f.estado})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="row g-3">
                      <div className="col-md-6">
                        <label className="form-label fw-semibold">Mes Cancelado</label>
                        <select
                          className={`form-select ${erroresEfectivo.mes ? 'is-invalid' : ''}`}
                          value={mesEfectivo}
                          onChange={(e) => {
                            setMesEfectivo(e.target.value);
                            if (erroresEfectivo.mes) {
                              setErroresEfectivo((p) => ({ ...p, mes: '' }));
                            }
                          }}
                        >
                          <option value="Noviembre 2026">Noviembre 2026</option>
                          <option value="Diciembre 2026">Diciembre 2026</option>
                          <option value="Pago Adelantado">Pago Adelantado</option>
                        </select>
                        {erroresEfectivo.mes && (
                          <div className="invalid-feedback d-block">{erroresEfectivo.mes}</div>
                        )}
                      </div>

                      <div className="col-md-6">
                        <label className="form-label fw-semibold">Monto Recibido (Lps)</label>
                        <div className="input-group">
                          <span className="input-group-text">L</span>
                          <input
                            type="number"
                            step="0.01"
                            min="1"
                            className={`form-control ${
                              erroresEfectivo.monto ? 'is-invalid' : ''
                            }`}
                            value={montoEfectivo}
                            onChange={(e) => {
                              setMontoEfectivo(e.target.value);
                              if (erroresEfectivo.monto) {
                                setErroresEfectivo((p) => ({ ...p, monto: '' }));
                              }
                            }}
                          />
                        </div>
                        {erroresEfectivo.monto && (
                          <div className="invalid-feedback d-block">{erroresEfectivo.monto}</div>
                        )}
                      </div>
                    </div>

                    <div className="mt-3">
                      <label className="form-label fw-semibold">Observaciones</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="Detalle de entrega en ventanilla..."
                        value={observacionEfectivo}
                        onChange={(e) => setObservacionEfectivo(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="modal-footer">
                    <button
                      type="button"
                      className="btn btn-outline-secondary"
                      onClick={() => setModalEfectivoAbierto(false)}
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={guardandoEfectivo}
                      className="btn btn-primary fw-bold"
                    >
                      {guardandoEfectivo ? 'Guardando...' : 'Guardar y Emitir Recibo'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        )}

        {/* Toast */}
        {mostrarToast && (
          <div className="toast-container position-fixed bottom-0 end-0 p-3">
            <div className="toast show" role="alert">
              <div className="toast-header">
                <i className="bi bi-info-circle-fill text-primary me-2"></i>
                <strong className="me-auto">Tesorería AquaControl</strong>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setMostrarToast(false)}
                ></button>
              </div>
              <div className="toast-body">{toastTexto}</div>
            </div>
          </div>
        )}
      </div>
    </RutaProtegida>
  );
}