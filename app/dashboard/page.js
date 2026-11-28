'use client';

import { useEffect, useState, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '../../lib/supabase';
import { obtenerSesion, cerrarSesionLocal } from '../../lib/sesion';
import RutaProtegida from '../../components/RutaProtegida';

const obtenerEstiloCumplimiento = (porcentaje) => {
  const valor = Number(porcentaje || 0);

  if (valor >= 85) {
    return {
      barraClass: 'bg-success',
      textoClass: 'text-success',
      textoOscuroEnBarra: false
    };
  }

  if (valor >= 60) {
    return {
      barraClass: 'bg-warning',
      textoClass: 'text-warning',
      textoOscuroEnBarra: true
    };
  }

  return {
    barraClass: 'bg-danger',
    textoClass: 'text-danger',
    textoOscuroEnBarra: false
  };
};

export default function DashboardPage() {
  const router = useRouter();
  const graficaPastelRef = useRef(null);
  const graficaBarrasRef = useRef(null);
  const chartPastelInstance = useRef(null);
  const chartBarrasInstance = useRef(null);

  const [cargando, setCargando] = useState(true);
  const [highchartsListo, setHighchartsListo] = useState(false);
  const [rolUsuario, setRolUsuario] = useState('');

  const [viviendas, setViviendas] = useState([]);
  const [sectores, setSectores] = useState([]);
  const [facturas, setFacturas] = useState([]);
  const [pagos, setPagos] = useState([]);
  const [egresos, setEgresos] = useState([]);

  const [busquedaCasa, setBusquedaCasa] = useState('');
  const [filtroEstadoCasa, setFiltroEstadoCasa] = useState('Todos');

  useEffect(() => {
    const sesion = obtenerSesion();
    if (sesion?.rol) {
      setRolUsuario(sesion.rol);
    }
  }, []);

  // Cargar Highcharts de forma segura en el cliente
  useEffect(() => {
    if (typeof window === 'undefined') return;

    if (window.Highcharts) {
      setHighchartsListo(true);
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://cdnjs.cloudflare.com/ajax/libs/highcharts/11.4.8/highcharts.min.js';
    script.async = true;
    script.onload = () => setHighchartsListo(true);
    script.onerror = () => {
      const fallback = document.createElement('script');
      fallback.src = 'https://cdn.jsdelivr.net/npm/highcharts@11.4.8/highcharts.js';
      fallback.async = true;
      fallback.onload = () => setHighchartsListo(true);
      document.body.appendChild(fallback);
    };
    document.body.appendChild(script);
  }, []);

  const cargarDatosDashboard = async () => {
    setCargando(true);
    try {
      const [vivRes, secRes, facRes, pagosRes, egrRes] = await Promise.all([
        supabase
          .from('viviendas')
          .select('*, sectores(id, nombre), tarifas(monto_mensual)')
          .order('id', { ascending: true }),
        supabase.from('sectores').select('*').order('id', { ascending: true }),
        supabase.from('facturas').select('*').order('id', { ascending: false }),
        supabase
          .from('pagos')
          .select('*, viviendas(numero_casa, titular)')
          .order('fecha_pago', { ascending: false }),
        supabase.from('egresos').select('*').order('fecha_gasto', { ascending: false })
      ]);

      setViviendas(vivRes.data || []);
      setSectores(secRes.data || []);
      setFacturas(facRes.data || []);
      setPagos(pagosRes.data || []);
      setEgresos(egrRes.data || []);
    } catch (err) {
      console.error('Error cargando dashboard:', err);
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarDatosDashboard();
  }, []);

  // Métricas y consolidado por vivienda
  const resumen = useMemo(() => {
    const totalCasas = viviendas.length;
    const casasSolventes = viviendas.filter((v) => v.estado_servicio === 'Activo').length;
    const casasMora = viviendas.filter((v) => v.estado_servicio === 'En Mora').length;
    const casasSuspendidas = viviendas.filter((v) => v.estado_servicio === 'Suspendido').length;

    const cumplimientoPct =
      totalCasas > 0 ? ((casasSolventes / totalCasas) * 100).toFixed(1) : '0.0';

    const metaMensual = viviendas.reduce(
      (acc, v) => acc + Number(v.tarifas?.monto_mensual || 500),
      0
    );

    const pagosAprobados = pagos.filter((p) => p.estado === 'Aprobado');
    const pagosRevision = pagos.filter((p) => p.estado === 'En Revisión');

    const ingresoValidado = pagosAprobados.reduce(
      (acc, p) => acc + Number(p.monto_declarado || 0),
      0
    );
    const montoRevision = pagosRevision.reduce(
      (acc, p) => acc + Number(p.monto_declarado || 0),
      0
    );
    const totalEgresos = egresos.reduce((acc, e) => acc + Number(e.monto || 0), 0);

    const facturasPendientesTotal = facturas
      .filter((f) => f.estado === 'Pendiente' || f.estado === 'Vencida')
      .reduce((acc, f) => acc + Number(f.monto || 0), 0);

    // Avance por bloque / sector
    const avanceSectores = sectores.map((sec) => {
      const casasBloque = viviendas.filter((v) => v.id_sector === sec.id);
      const alDiaBloque = casasBloque.filter((v) => v.estado_servicio === 'Activo').length;
      const pct =
        casasBloque.length > 0 ? Math.round((alDiaBloque / casasBloque.length) * 100) : 0;
      return {
        id: sec.id,
        nombre: sec.nombre,
        total: casasBloque.length,
        alDia: alDiaBloque,
        pct
      };
    });

    // Ingresos aprobados agrupados por mes (YYYY-MM)
    const mapaMeses = {};
    pagosAprobados.forEach((p) => {
      const mesClave = (p.fecha_pago || '').slice(0, 7) || 'Sin fecha';
      mapaMeses[mesClave] = (mapaMeses[mesClave] || 0) + Number(p.monto_declarado || 0);
    });
    const mesesOrdenados = Object.keys(mapaMeses).sort();
    const montosPorMes = mesesOrdenados.map((m) => Number(mapaMeses[m].toFixed(2)));

    // Detalle por vivienda para tabla
    const detalleViviendas = viviendas.map((v) => {
      const pagosCasa = pagos.filter((p) => p.id_vivienda === v.id);
      const ultimoAprobado = pagosCasa.find((p) => p.estado === 'Aprobado');
      const tieneRevision = pagosCasa.some((p) => p.estado === 'En Revisión');

      const saldoPendiente = facturas
        .filter(
          (f) =>
            f.id_vivienda === v.id && (f.estado === 'Pendiente' || f.estado === 'Vencida')
        )
        .reduce((acc, f) => acc + Number(f.monto || 0), 0);

      let estadoVisual = 'Solvente';
      if (v.estado_servicio === 'En Mora' || saldoPendiente > 0) {
        estadoVisual = 'En Mora';
      } else if (tieneRevision) {
        estadoVisual = 'En Revisión';
      }

      return {
        ...v,
        ultimoPagoFecha: ultimoAprobado?.fecha_pago || 'Sin registro',
        saldoPendiente,
        estadoVisual
      };
    });

    return {
      totalCasas,
      casasSolventes,
      casasMora,
      casasSuspendidas,
      cumplimientoPct,
      metaMensual,
      ingresoValidado,
      montoRevision,
      totalEgresos,
      facturasPendientesTotal,
      avanceSectores,
      mesesOrdenados,
      montosPorMes,
      detalleViviendas
    };
  }, [viviendas, sectores, facturas, pagos, egresos]);

  // Dibujar / actualizar gráficas de Highcharts
  useEffect(() => {
    if (!highchartsListo || cargando || !window.Highcharts) return;

    if (chartPastelInstance.current) {
      chartPastelInstance.current.destroy();
    }
    if (chartBarrasInstance.current) {
      chartBarrasInstance.current.destroy();
    }

    if (graficaPastelRef.current) {
      chartPastelInstance.current = window.Highcharts.chart(graficaPastelRef.current, {
        chart: { type: 'pie' },
        title: { text: 'Estado de Pago — Residencias' },
        subtitle: { text: 'Consolidado actual en base de datos' },
        colors: ['#198754', '#ffc107', '#dc3545'],
        tooltip: {
          pointFormat: '{series.name}: <b>{point.y} casas ({point.percentage:.1f}%)</b>'
        },
        series: [
          {
            name: 'Viviendas',
            dataLabels: [
              { format: '{point.name}', connectorColor: '#333' },
              {
                format: '{point.percentage:.0f}%',
                distance: -35,
                style: { fontSize: '0.9em', color: '#ffffff', textOutline: 'none' }
              }
            ],
            data: [
              { name: 'Solventes / Activas', y: resumen.casasSolventes },
              {
                name: 'Con Pagos en Revisión',
                y: pagos.filter((p) => p.estado === 'En Revisión').length
              },
              { name: 'En Mora', y: resumen.casasMora }
            ]
          }
        ],
        credits: { enabled: false }
      });
    }

    if (graficaBarrasRef.current) {
      chartBarrasInstance.current = window.Highcharts.chart(graficaBarrasRef.current, {
        chart: { type: 'column' },
        title: { text: 'Ingresos Aprobados por Periodo (Lempiras)' },
        subtitle: { text: 'Pagos validados en tesorería' },
        xAxis: {
          categories:
            resumen.mesesOrdenados.length > 0 ? resumen.mesesOrdenados : ['Sin datos'],
          crosshair: true
        },
        yAxis: {
          min: 0,
          title: { text: 'Monto Validado (Lps)' }
        },
        tooltip: {
          valuePrefix: 'L ',
          valueDecimals: 2
        },
        colors: ['#0d6efd'],
        series: [
          {
            name: 'Pagos Aprobados',
            data: resumen.montosPorMes.length > 0 ? resumen.montosPorMes : [0]
          }
        ],
        credits: { enabled: false }
      });
    }
  }, [highchartsListo, cargando, resumen, pagos]);

  const viviendasFiltradas = useMemo(() => {
    return resumen.detalleViviendas.filter((v) => {
      const q = busquedaCasa.trim().toLowerCase();
      const matchTexto =
        !q ||
        v.numero_casa.toLowerCase().includes(q) ||
        v.titular.toLowerCase().includes(q) ||
        (v.telefono || '').toLowerCase().includes(q);

      const matchEstado =
        filtroEstadoCasa === 'Todos' || v.estadoVisual === filtroEstadoCasa;

      return matchTexto && matchEstado;
    });
  }, [resumen.detalleViviendas, busquedaCasa, filtroEstadoCasa]);

  const exportarCSV = () => {
    const encabezados = [
      'Casa',
      'Titular',
      'Telefono',
      'Sector',
      'Estado',
      'Ultimo Pago Aprobado',
      'Saldo Pendiente (L)',
      'Saldo a Favor (L)'
    ];
    const filas = viviendasFiltradas.map((v) => [
      v.numero_casa,
      `"${v.titular}"`,
      v.telefono || '',
      `"${v.sectores?.nombre || ''}"`,
      v.estadoVisual,
      v.ultimoPagoFecha,
      Number(v.saldoPendiente).toFixed(2),
      Number(v.saldo_a_favor || 0).toFixed(2)
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [encabezados.join(','), ...filas.map((f) => f.join(','))].join('\n');

    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csvContent));
    link.setAttribute('download', 'reporte-viviendas-aquacontrol.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const cerrarSesion = () => {
    cerrarSesionLocal();
    router.replace('/');
  };

  const estiloCumplimientoGlobal = obtenerEstiloCumplimiento(resumen.cumplimientoPct);

  return (
    <RutaProtegida rolesPermitidos={['Administrador', 'Tesorero', 'Secretaria']}>
      <div className="bg-light min-vh-100">
        {/* Barra Superior */}
        <nav className="navbar navbar-expand-lg navbar-dark bg-primary shadow-sm">
          <div className="container">
            <a className="navbar-brand fw-bold d-flex align-items-center" href="/dashboard">
              <i className="bi bi-file-earmark-bar-graph-fill me-2"></i>
              AquaControl | Reportes
            </a>

            <button
              className="navbar-toggler"
              type="button"
              data-bs-toggle="collapse"
              data-bs-target="#menuDashboard"
            >
              <span className="navbar-toggler-icon"></span>
            </button>

            <div className="collapse navbar-collapse" id="menuDashboard">
              <ul className="navbar-nav ms-auto align-items-lg-center gap-2 mt-2 mt-lg-0">
                <li className="nav-item">
                  <span className="badge bg-white text-primary py-2 px-3">
                    <i className="bi bi-eye-fill me-1"></i>Vista Ejecutiva / Reportes
                  </span>
                </li>
                {rolUsuario === 'Tesorero' && (
                  <li className="nav-item">
                    <button
                      onClick={() => router.push('/tesoreria')}
                      className="btn btn-outline-light btn-sm"
                    >
                      <i className="bi bi-cash-coin me-1"></i>Ir a Tesorería
                    </button>
                  </li>
                )}
                {rolUsuario === 'Administrador' && (
                  <li className="nav-item">
                    <button
                      onClick={() => router.push('/admin')}
                      className="btn btn-outline-light btn-sm"
                    >
                      <i className="bi bi-shield-check me-1"></i>Ir a Administración
                    </button>
                  </li>
                )}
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
          {/* Encabezado y Acciones */}
          <div className="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-3">
            <div>
              <h2 className="fw-bold text-dark mb-1">Informe Ejecutivo y Estadístico</h2>
              <p className="text-muted mb-0">
                Consolidado general y auditado de las viviendas para actas y asamblea comunitaria
              </p>
            </div>
            <div className="d-flex gap-2">
              <button className="btn btn-success fw-semibold shadow-sm" onClick={exportarCSV}>
                <i className="bi bi-file-earmark-excel-fill me-2"></i>Exportar CSV / Excel
              </button>
              <button
                className="btn btn-danger fw-semibold shadow-sm"
                onClick={() => window.print()}
              >
                <i className="bi bi-printer-fill me-2"></i>Imprimir / Guardar PDF
              </button>
            </div>
          </div>

          {cargando ? (
            <div className="text-center py-5">
              <div className="spinner-border text-primary mb-2" role="status"></div>
              <p className="text-muted">Calculando métricas del dashboard...</p>
            </div>
          ) : (
            <>
              {/* 4 Tarjetas de Indicadores */}
              <div className="row g-3 mb-4">
                <div className="col-sm-6 col-lg-3">
                  <div className="card border-0 shadow-sm rounded-4 h-100">
                    <div className="card-body">
                      <div className="d-flex justify-content-between align-items-center">
                        <div>
                          <small className="text-muted text-uppercase fw-bold">Total Casas</small>
                          <h3 className="mb-0 fw-bold text-primary mt-1">
                            {resumen.totalCasas} Casas
                          </h3>
                        </div>
                        <div className="bg-primary bg-opacity-10 p-3 rounded-circle text-primary">
                          <i className="bi bi-houses-fill fs-4"></i>
                        </div>
                      </div>
                      <small className="text-muted d-block mt-2">
                        Meta mensual estimada: L{' '}
                        {resumen.metaMensual.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                      </small>
                    </div>
                  </div>
                </div>

                <div className="col-sm-6 col-lg-3">
                  <div className="card border-0 shadow-sm rounded-4 h-100">
                    <div className="card-body">
                      <div className="d-flex justify-content-between align-items-center">
                        <div>
                          <small className="text-muted text-uppercase fw-bold">Cumplimiento</small>
                          <h3
                            className={`mb-0 fw-bold mt-1 ${estiloCumplimientoGlobal.textoClass}`}
                          >
                            {resumen.cumplimientoPct}%
                          </h3>
                        </div>
                        <div className="bg-success bg-opacity-10 p-3 rounded-circle text-success">
                          <i className="bi bi-graph-up-arrow fs-4"></i>
                        </div>
                      </div>
                      <small className="text-muted d-block mt-2">
                        {resumen.casasSolventes} viviendas activas/solventes
                      </small>
                    </div>
                  </div>
                </div>

                <div className="col-sm-6 col-lg-3">
                  <div className="card border-0 shadow-sm rounded-4 h-100">
                    <div className="card-body">
                      <div className="d-flex justify-content-between align-items-center">
                        <div>
                          <small className="text-muted text-uppercase fw-bold">Ingreso Validado</small>
                          <h3 className="mb-0 fw-bold text-dark mt-1">
                            L{' '}
                            {resumen.ingresoValidado.toLocaleString('en-US', {
                              minimumFractionDigits: 2
                            })}
                          </h3>
                        </div>
                        <div className="bg-info bg-opacity-10 p-3 rounded-circle text-info">
                          <i className="bi bi-cash-stack fs-4"></i>
                        </div>
                      </div>
                      <small className="text-muted d-block mt-2">
                        + L {resumen.montoRevision.toFixed(2)} en revisión
                      </small>
                    </div>
                  </div>
                </div>

                <div className="col-sm-6 col-lg-3">
                  <div className="card border-0 shadow-sm rounded-4 h-100">
                    <div className="card-body">
                      <div className="d-flex justify-content-between align-items-center">
                        <div>
                          <small className="text-muted text-uppercase fw-bold">Saldo en Mora</small>
                          <h3 className="mb-0 fw-bold text-danger mt-1">
                            L{' '}
                            {resumen.facturasPendientesTotal.toLocaleString('en-US', {
                              minimumFractionDigits: 2
                            })}
                          </h3>
                        </div>
                        <div className="bg-danger bg-opacity-10 p-3 rounded-circle text-danger">
                          <i className="bi bi-exclamation-triangle-fill fs-4"></i>
                        </div>
                      </div>
                      <small className="text-danger d-block mt-2">
                        {resumen.casasMora} viviendas en mora
                      </small>
                    </div>
                  </div>
                </div>
              </div>

              {/* 2 Gráficas con Highcharts */}
              <div className="row g-4 mb-4">
                <div className="col-lg-6">
                  <div className="card border-0 shadow-lg rounded-4 h-100">
                    <div className="card-header bg-primary text-white py-3 rounded-top-4">
                      <h5 className="mb-0 fw-bold">
                        <i className="bi bi-pie-chart-fill me-2"></i>Distribución de Estado de Viviendas
                      </h5>
                    </div>
                    <div className="card-body p-4 d-flex align-items-center justify-content-center">
                      <div
                        ref={graficaPastelRef}
                        className="w-100"
                        style={{ minHeight: '340px' }}
                      ></div>
                    </div>
                  </div>
                </div>

                <div className="col-lg-6">
                  <div className="card border-0 shadow-lg rounded-4 h-100">
                    <div className="card-header bg-dark text-white py-3 rounded-top-4">
                      <h5 className="mb-0 fw-bold">
                        <i className="bi bi-bar-chart-fill text-info me-2"></i>
                        Comparativa de Pagos Mensuales (Lps)
                      </h5>
                    </div>
                    <div className="card-body p-4 d-flex align-items-center justify-content-center">
                      <div
                        ref={graficaBarrasRef}
                        className="w-100"
                        style={{ minHeight: '340px' }}
                      ></div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Cumplimiento por Bloque y Resumen Contable */}
              <div className="row g-4 mb-4">
                <div className="col-lg-7">
                  <div className="card border-0 shadow-sm rounded-4 h-100">
                    <div className="card-header bg-white py-3">
                      <h5 className="mb-0 fw-bold text-dark">
                        <i className="bi bi-layers-fill text-primary me-2"></i>
                        Cumplimiento de Pago por Bloque Residencial
                      </h5>
                    </div>
                    <div className="card-body p-4">
                      {resumen.avanceSectores.map((sec) => {
                        const estilo = obtenerEstiloCumplimiento(sec.pct);

                        return (
                          <div key={sec.id} className="mb-4 last:mb-0">
                            <div className="d-flex justify-content-between mb-1">
                              <span className="fw-semibold">{sec.nombre}</span>
                              <span className={`fw-bold ${estilo.textoClass}`}>
                                {sec.pct}% ({sec.alDia} de {sec.total} al día)
                              </span>
                            </div>
                            <div className="progress" style={{ height: '14px' }}>
                              <div
                                className={`progress-bar ${estilo.barraClass} fw-semibold`}
                                style={{
                                  width: `${sec.pct}%`,
                                  color: estilo.textoOscuroEnBarra ? '#212529' : '#ffffff'
                                }}
                              >
                                {sec.pct}%
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="col-lg-5">
                  <div className="card border-0 shadow-sm rounded-4 h-100 bg-white">
                    <div className="card-body p-4 d-flex flex-column justify-content-between">
                      <div>
                        <span className="badge bg-info text-dark mb-2">AUDITORÍA DE CAJA</span>
                        <h4 className="fw-bold text-dark mb-3">Resumen Contable del Periodo</h4>
                        <ul className="list-group list-group-flush">
                          <li className="list-group-item d-flex justify-content-between px-0">
                            <span>Ingresos Validados:</span>
                            <strong className="text-success">
                              + L {resumen.ingresoValidado.toFixed(2)}
                            </strong>
                          </li>
                          <li className="list-group-item d-flex justify-content-between px-0">
                            <span>Comprobantes en Revisión:</span>
                            <strong className="text-warning">
                              L {resumen.montoRevision.toFixed(2)}
                            </strong>
                          </li>
                          <li className="list-group-item d-flex justify-content-between px-0">
                            <span>Egresos / Gastos Junta:</span>
                            <strong className="text-danger">
                              - L {resumen.totalEgresos.toFixed(2)}
                            </strong>
                          </li>
                          <li className="list-group-item d-flex justify-content-between px-0 fw-bold">
                            <span>Balance Neto Validado:</span>
                            <span className="text-primary">
                              L {(resumen.ingresoValidado - resumen.totalEgresos).toFixed(2)}
                            </span>
                          </li>
                        </ul>
                      </div>
                      <div className="alert alert-light border text-dark mb-0 mt-3 py-2 small">
                        <i className="bi bi-lock-fill text-primary me-1"></i> Vista de consulta y
                        reportes para Junta Directiva y Secretaría.
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Tabla Consolidada de Viviendas */}
              <div className="card border-0 shadow-lg rounded-4">
                <div className="card-header bg-white py-3 px-4 d-flex flex-wrap justify-content-between align-items-center gap-2 rounded-top-4">
                  <div>
                    <h5 className="mb-0 fw-bold text-dark">
                      <i className="bi bi-table text-primary me-2"></i>
                      Reporte Detallado de Estado por Vivienda
                    </h5>
                    <small className="text-muted">
                      Listado de seguimiento y gestión de recordatorios vía WhatsApp
                    </small>
                  </div>
                  <span className="badge bg-primary fs-6">
                    Mostrando: {viviendasFiltradas.length}
                  </span>
                </div>

                <div className="card-body p-4">
                  <div className="row g-2 mb-3">
                    <div className="col-md-6">
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        placeholder="Buscar por CASA-XX, titular o teléfono..."
                        value={busquedaCasa}
                        onChange={(e) => setBusquedaCasa(e.target.value)}
                      />
                    </div>
                    <div className="col-md-4">
                      <select
                        className="form-select form-select-sm"
                        value={filtroEstadoCasa}
                        onChange={(e) => setFiltroEstadoCasa(e.target.value)}
                      >
                        <option value="Todos">Todos los estados</option>
                        <option value="Solvente">Solvente</option>
                        <option value="En Revisión">En Revisión</option>
                        <option value="En Mora">En Mora</option>
                      </select>
                    </div>
                  </div>

                  <div className="table-responsive">
                    <table className="table table-striped table-hover align-middle w-100">
                      <thead className="table-dark">
                        <tr>
                          <th>Casa</th>
                          <th>Titular / Propietario</th>
                          <th>Teléfono</th>
                          <th>Último Pago</th>
                          <th>Estado</th>
                          <th>Saldo Pendiente</th>
                          <th className="text-center">Recordatorio</th>
                        </tr>
                      </thead>
                      <tbody>
                        {viviendasFiltradas.map((v) => {
                          const telLimpio = (v.telefono || '').replace(/\D/g, '');
                          const mensajeWa = encodeURIComponent(
                            `Estimado/a ${v.titular} (${v.numero_casa}), la Junta Directiva de Agua le recuerda su saldo pendiente de L ${Number(
                              v.saldoPendiente
                            ).toFixed(2)}.`
                          );

                          return (
                            <tr key={v.id}>
                              <td>
                                <strong>{v.numero_casa}</strong>
                              </td>
                              <td>{v.titular}</td>
                              <td>{v.telefono || 'N/D'}</td>
                              <td>{v.ultimoPagoFecha}</td>
                              <td>
                                {v.estadoVisual === 'Solvente' && (
                                  <span className="badge bg-success">Solvente</span>
                                )}
                                {v.estadoVisual === 'En Revisión' && (
                                  <span className="badge bg-warning text-dark">En Revisión</span>
                                )}
                                {v.estadoVisual === 'En Mora' && (
                                  <span className="badge bg-danger">En Mora</span>
                                )}
                              </td>
                              <td>
                                <span
                                  className={
                                    v.saldoPendiente > 0 ? 'text-danger fw-bold' : ''
                                  }
                                >
                                  L {Number(v.saldoPendiente).toFixed(2)}
                                </span>
                                {Number(v.saldo_a_favor) > 0 && (
                                  <small className="text-info d-block">
                                    (L {Number(v.saldo_a_favor).toFixed(2)} a favor)
                                  </small>
                                )}
                              </td>
                              <td className="text-center">
                                {v.saldoPendiente > 0 && telLimpio ? (
                                  <a
                                    href={`https://wa.me/504${telLimpio}?text=${mensajeWa}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="btn btn-sm btn-success"
                                  >
                                    <i className="bi bi-whatsapp me-1"></i>Recordatorio
                                  </a>
                                ) : (
                                  <span className="text-muted small">
                                    <i className="bi bi-check2-all text-success me-1"></i>Al día
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </RutaProtegida>
  );
}