'use client';

import { useEffect, useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '../../lib/supabase';
import { cerrarSesionLocal } from '../../lib/sesion';
import RutaProtegida from '../../components/RutaProtegida';

const CLAVE_GENERICA_DEFECTO = 'AguaVSM2026!';

export default function AdminPage() {
  const router = useRouter();

  const [pestana, setPestana] = useState('residentes');
  const [cargando, setCargando] = useState(true);
  const [toastTexto, setToastTexto] = useState('');
  const [mostrarToast, setMostrarToast] = useState(false);

  // Datos desde Supabase
  const [viviendas, setViviendas] = useState([]);
  const [perfiles, setPerfiles] = useState([]);
  const [roles, setRoles] = useState([]);
  const [sectorPorDefectoId, setSectorPorDefectoId] = useState(1);
  const [tarifas, setTarifas] = useState([]);
  const [metodosPago, setMetodosPago] = useState([]);
  const [pagos, setPagos] = useState([]);
  const [facturas, setFacturas] = useState([]);
  const [egresos, setEgresos] = useState([]);
  const [avisos, setAvisos] = useState([]);

  // Filtros
  const [busquedaResidente, setBusquedaResidente] = useState('');
  const [busquedaPago, setBusquedaPago] = useState('');

  // Modales estilizados del entorno del sitio
  const [modalAnularPago, setModalAnularPago] = useState(null);
  const [motivoAnulacion, setMotivoAnulacion] = useState('Anulado por administración');
  const [errorMotivoAnular, setErrorMotivoAnular] = useState('');
  const [procesandoAnular, setProcesandoAnular] = useState(false);

  const [modalEliminarPago, setModalEliminarPago] = useState(null);
  const [procesandoEliminarPago, setProcesandoEliminarPago] = useState(false);

  const [modalEliminarResidente, setModalEliminarResidente] = useState(null);
  const [procesandoEliminarResidente, setProcesandoEliminarResidente] = useState(false);

  const [modalEliminarUsuario, setModalEliminarUsuario] = useState(null);
  const [procesandoEliminarUsuario, setProcesandoEliminarUsuario] = useState(false);

  const [modalClaveGenerica, setModalClaveGenerica] = useState(null);
  const [nuevaClaveGenericaInput, setNuevaClaveGenericaInput] = useState(CLAVE_GENERICA_DEFECTO);
  const [errorClaveModal, setErrorClaveModal] = useState('');
  const [procesandoClave, setProcesandoClave] = useState(false);

  // Form Residente / Vivienda + errores Bootstrap en español
  const [vivEditId, setVivEditId] = useState(null);
  const [vivPerfilId, setVivPerfilId] = useState(null);
  const [numeroCasa, setNumeroCasa] = useState('');
  const [titular, setTitular] = useState('');
  const [telefono, setTelefono] = useState('');
  const [tarifaId, setTarifaId] = useState('');
  const [estadoServicio, setEstadoServicio] = useState('Activo');
  const [saldoFavor, setSaldoFavor] = useState('0.00');
  const [passwordGenerica, setPasswordGenerica] = useState(CLAVE_GENERICA_DEFECTO);
  const [erroresResidente, setErroresResidente] = useState({});
  const [creandoResidente, setCreandoResidente] = useState(false);

  // Form Usuario Interno (Crear / Editar / Renombrar) + errores Bootstrap en español
  const [usrEditId, setUsrEditId] = useState(null);
  const [usrLogin, setUsrLogin] = useState('');
  const [usrNombre, setUsrNombre] = useState('');
  const [usrRol, setUsrRol] = useState('Tesorero');
  const [usrClave, setUsrClave] = useState(CLAVE_GENERICA_DEFECTO);
  const [erroresUsuario, setErroresUsuario] = useState({});
  const [guardandoUsuario, setGuardandoUsuario] = useState(false);

  // Form Factura + errores Bootstrap en español
  const [facViviendaId, setFacViviendaId] = useState('');
  const [facPeriodo, setFacPeriodo] = useState('Diciembre 2026');
  const [facVencimiento, setFacVencimiento] = useState('2026-12-10');
  const [facMonto, setFacMonto] = useState('500.00');
  const [erroresFactura, setErroresFactura] = useState({});

  // Form Egreso + errores Bootstrap en español
  const [egrConcepto, setEgrConcepto] = useState('');
  const [egrCategoria, setEgrCategoria] = useState('Energía');
  const [egrMonto, setEgrMonto] = useState('');
  const [egrFecha, setEgrFecha] = useState(new Date().toISOString().split('T')[0]);
  const [erroresEgreso, setErroresEgreso] = useState({});

  // Form Tarifas, Métodos de Pago y Avisos
  const [nuevaTarifaNombre, setNuevaTarifaNombre] = useState('');
  const [nuevaTarifaMonto, setNuevaTarifaMonto] = useState('500.00');
  const [erroresTarifa, setErroresTarifa] = useState({});

  const [nuevoMetodoNombre, setNuevoMetodoNombre] = useState('');
  const [nuevoMetodoRequiereFoto, setNuevoMetodoRequiereFoto] = useState(true);
  const [errorMetodo, setErrorMetodo] = useState('');

  const [aviTitulo, setAviTitulo] = useState('');
  const [aviMensaje, setAviMensaje] = useState('');
  const [erroresAviso, setErroresAviso] = useState({});

  const dispararToast = (msg) => {
    setToastTexto(msg);
    setMostrarToast(true);
    setTimeout(() => setMostrarToast(false), 4500);
  };

  const cargarTodoAdmin = async () => {
    setCargando(true);
    try {
      const [
        vivRes,
        perfRes,
        rolesRes,
        secRes,
        tarRes,
        metRes,
        pagosRes,
        facRes,
        egrRes,
        aviRes
      ] = await Promise.all([
        supabase
          .from('viviendas')
          .select('*, tarifas(nombre, monto_mensual)')
          .order('id', { ascending: true }),
        supabase
          .from('perfiles')
          .select('id, usuario, id_rol, id_vivienda, nombre_completo, activo, debe_cambiar_password, roles(nombre)')
          .order('usuario', { ascending: true }),
        supabase.from('roles').select('*').order('id', { ascending: true }),
        supabase.from('sectores').select('id').order('id', { ascending: true }).limit(1),
        supabase.from('tarifas').select('*').order('id', { ascending: true }),
        supabase.from('metodos_pago').select('*').order('id', { ascending: true }),
        supabase
          .from('pagos')
          .select('*, viviendas(numero_casa, titular), metodos_pago(nombre), facturas(periodo_mes)')
          .order('id', { ascending: false }),
        supabase
          .from('facturas')
          .select('*, viviendas(numero_casa, titular)')
          .order('id', { ascending: false }),
        supabase.from('egresos').select('*').order('fecha_gasto', { ascending: false }),
        supabase.from('avisos').select('*').order('fecha_publicacion', { ascending: false })
      ]);

      setViviendas(vivRes.data || []);
      setPerfiles(perfRes.data || []);
      setRoles(rolesRes.data || []);
      if (secRes.data?.length > 0) setSectorPorDefectoId(secRes.data[0].id);
      setTarifas(tarRes.data || []);
      setMetodosPago(metRes.data || []);
      setPagos(pagosRes.data || []);
      setFacturas(facRes.data || []);
      setEgresos(egrRes.data || []);
      setAvisos(aviRes.data || []);

      if (tarRes.data?.length > 0 && !tarifaId) setTarifaId(String(tarRes.data[0].id));
      if (vivRes.data?.length > 0 && !facViviendaId) setFacViviendaId(String(vivRes.data[0].id));
    } catch (err) {
      console.error('Error cargando panel administrador:', err);
      dispararToast('Error al cargar los datos administrativos.');
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarTodoAdmin();
  }, []);

  const residentesLista = useMemo(() => {
    return viviendas.map((v) => {
      const perfil =
        perfiles.find((p) => p.id_vivienda === v.id) ||
        perfiles.find(
          (p) => (p.usuario || '').toUpperCase() === (v.numero_casa || '').toUpperCase()
        );

      return {
        ...v,
        perfil: perfil || null,
        habilitado: perfil ? Boolean(perfil.activo) : v.estado_servicio !== 'Suspendido',
        debeCambiarClave: perfil ? Boolean(perfil.debe_cambiar_password) : false
      };
    });
  }, [viviendas, perfiles]);

  const residentesFiltrados = useMemo(() => {
    const q = busquedaResidente.trim().toLowerCase();
    if (!q) return residentesLista;
    return residentesLista.filter(
      (r) =>
        (r.numero_casa || '').toLowerCase().includes(q) ||
        (r.titular || '').toLowerCase().includes(q) ||
        (r.telefono || '').toLowerCase().includes(q)
    );
  }, [residentesLista, busquedaResidente]);

  const usuariosInternos = useMemo(() => {
    return perfiles.filter((p) => (p.roles?.nombre || '') !== 'Residente');
  }, [perfiles]);

  const pagosFiltrados = useMemo(() => {
    const q = busquedaPago.trim().toLowerCase();
    if (!q) return pagos;
    return pagos.filter(
      (p) =>
        (p.referencia || '').toLowerCase().includes(q) ||
        (p.viviendas?.numero_casa || '').toLowerCase().includes(q) ||
        (p.viviendas?.titular || '').toLowerCase().includes(q) ||
        (p.estado || '').toLowerCase().includes(q)
    );
  }, [pagos, busquedaPago]);

  // --- RESIDENTES ---
  const limpiarFormResidente = () => {
    setVivEditId(null);
    setVivPerfilId(null);
    setNumeroCasa('');
    setTitular('');
    setTelefono('');
    setEstadoServicio('Activo');
    setSaldoFavor('0.00');
    setPasswordGenerica(CLAVE_GENERICA_DEFECTO);
    setErroresResidente({});
  };

  const editarResidente = (r) => {
    setVivEditId(r.id);
    setVivPerfilId(r.perfil?.id || null);
    setNumeroCasa(r.numero_casa);
    setTitular(r.titular);
    setTelefono(r.telefono || '');
    setTarifaId(String(r.id_tarifa));
    setEstadoServicio(r.estado_servicio);
    setSaldoFavor(String(r.saldo_a_favor || 0));
    setPasswordGenerica('');
    setErroresResidente({});
  };

  const validarResidente = () => {
    const errs = {};
    if (!numeroCasa.trim()) errs.numeroCasa = 'Ingrese el código de casa.';
    if (!titular.trim()) errs.titular = 'Ingrese el nombre completo del residente.';
    if (!tarifaId) errs.tarifaId = 'Seleccione una tarifa.';
    if (!vivEditId && (!passwordGenerica.trim() || passwordGenerica.trim().length < 6)) {
      errs.passwordGenerica = 'Ingrese una contraseña genérica (mínimo 6 caracteres).';
    }
    setErroresResidente(errs);
    return Object.keys(errs).length === 0;
  };

  const guardarResidente = async (e) => {
    e.preventDefault();
    if (!validarResidente()) return;

    setCreandoResidente(true);
    try {
      if (vivEditId) {
        const res = await fetch('/api/residentes', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id_vivienda: vivEditId,
            perfil_id: vivPerfilId,
            numero_casa: numeroCasa.trim().toUpperCase(),
            titular: titular.trim(),
            telefono: telefono.trim() || null,
            id_sector: Number(sectorPorDefectoId),
            id_tarifa: Number(tarifaId),
            estado_servicio: estadoServicio,
            saldo_a_favor: Number(saldoFavor || 0),
            nuevaPasswordGenerica:
              passwordGenerica && passwordGenerica.trim().length >= 6
                ? passwordGenerica.trim()
                : undefined
          })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Error al actualizar residente.');
        dispararToast(`Residente ${numeroCasa.trim().toUpperCase()} actualizado.`);
      } else {
        const res = await fetch('/api/residentes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            numero_casa: numeroCasa.trim().toUpperCase(),
            titular: titular.trim(),
            telefono: telefono.trim() || null,
            id_sector: Number(sectorPorDefectoId),
            id_tarifa: Number(tarifaId),
            estado_servicio: estadoServicio,
            saldo_a_favor: Number(saldoFavor || 0),
            passwordGenerica: passwordGenerica.trim(),
            activo: true
          })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Error al crear residente.');
        dispararToast(
          `Residente ${data.usuario} creado con clave genérica "${passwordGenerica.trim()}". Deberá cambiarla al ingresar.`
        );
      }

      limpiarFormResidente();
      await cargarTodoAdmin();
    } catch (err) {
      dispararToast('Error: ' + err.message);
    } finally {
      setCreandoResidente(false);
    }
  };

  const toggleAccesoResidente = async (r) => {
    const nuevoActivo = !r.habilitado;
    try {
      const res = await fetch('/api/residentes', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id_vivienda: r.id,
          perfil_id: r.perfil?.id || null,
          activo: nuevoActivo,
          estado_servicio: nuevoActivo ? 'Activo' : 'Suspendido'
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al cambiar estado.');
      dispararToast(
        `Residente ${r.numero_casa} ${nuevoActivo ? 'HABILITADO' : 'DESHABILITADO'}.`
      );
      await cargarTodoAdmin();
    } catch (err) {
      dispararToast('Error: ' + err.message);
    }
  };

  const abrirModalClaveGenerica = (r) => {
    if (!r.perfil?.id) {
      dispararToast(`La vivienda ${r.numero_casa} no tiene cuenta de usuario vinculada.`);
      return;
    }
    setNuevaClaveGenericaInput(CLAVE_GENERICA_DEFECTO);
    setErrorClaveModal('');
    setModalClaveGenerica(r);
  };

  const confirmarClaveGenerica = async (e) => {
    e.preventDefault();
    if (!modalClaveGenerica) return;
    if (!nuevaClaveGenericaInput.trim() || nuevaClaveGenericaInput.trim().length < 6) {
      setErrorClaveModal('Ingrese una contraseña de al menos 6 caracteres.');
      return;
    }

    setProcesandoClave(true);
    try {
      const res = await fetch('/api/residentes', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          perfil_id: modalClaveGenerica.perfil.id,
          nuevaPasswordGenerica: nuevaClaveGenericaInput.trim()
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al restablecer clave.');

      const casaTmp = modalClaveGenerica.numero_casa;
      const claveTmp = nuevaClaveGenericaInput.trim();
      setModalClaveGenerica(null);
      dispararToast(`Clave genérica "${claveTmp}" asignada a ${casaTmp}.`);
      await cargarTodoAdmin();
    } catch (err) {
      setErrorClaveModal(err.message);
    } finally {
      setProcesandoClave(false);
    }
  };

  const confirmarEliminarResidente = async () => {
    if (!modalEliminarResidente) return;
    setProcesandoEliminarResidente(true);
    try {
      const params = new URLSearchParams({ viviendaId: String(modalEliminarResidente.id) });
      if (modalEliminarResidente.perfil?.id) {
        params.set('perfilId', modalEliminarResidente.perfil.id);
      }
      const res = await fetch(`/api/residentes?${params.toString()}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al eliminar residente.');

      const casaTmp = modalEliminarResidente.numero_casa;
      setModalEliminarResidente(null);
      dispararToast(`Residente ${casaTmp} eliminado.`);
      await cargarTodoAdmin();
    } catch (err) {
      dispararToast('Error: ' + err.message);
    } finally {
      setProcesandoEliminarResidente(false);
    }
  };

  // --- USUARIOS INTERNOS (CREAR / EDITAR / RENOMBRAR / ELIMINAR) ---
  const limpiarFormUsuario = () => {
    setUsrEditId(null);
    setUsrLogin('');
    setUsrNombre('');
    setUsrRol('Tesorero');
    setUsrClave(CLAVE_GENERICA_DEFECTO);
    setErroresUsuario({});
  };

  const editarUsuarioInterno = (u) => {
    setUsrEditId(u.id);
    setUsrLogin((u.usuario || '').toUpperCase());
    setUsrNombre(u.nombre_completo || '');
    setUsrRol(u.roles?.nombre || 'Tesorero');
    setUsrClave('');
    setErroresUsuario({});
  };

  const guardarUsuarioInterno = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!usrLogin.trim()) errs.usrLogin = 'Ingrese el nombre de usuario.';
    if (!usrNombre.trim()) errs.usrNombre = 'Ingrese el nombre completo.';
    if (!usrEditId && (!usrClave.trim() || usrClave.trim().length < 6)) {
      errs.usrClave = 'Ingrese una contraseña inicial (mínimo 6 caracteres).';
    }
    if (usrEditId && usrClave.trim() && usrClave.trim().length < 6) {
      errs.usrClave = 'Si desea cambiar la contraseña, debe tener al menos 6 caracteres.';
    }
    setErroresUsuario(errs);
    if (Object.keys(errs).length > 0) return;

    setGuardandoUsuario(true);
    try {
      const usuarioMayus = usrLogin.trim().toUpperCase();

      if (usrEditId) {
        const rolSeleccionado = roles.find((r) => r.nombre === usrRol);
        const res = await fetch('/api/residentes', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            perfil_id: usrEditId,
            numero_casa: usuarioMayus,
            nombre_completo: usrNombre.trim(),
            id_rol: rolSeleccionado ? rolSeleccionado.id : undefined,
            nuevaPasswordGenerica:
              usrClave.trim().length >= 6 ? usrClave.trim() : undefined
          })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'No se pudo actualizar el usuario interno.');
        dispararToast(`Usuario "${usuarioMayus}" actualizado.`);
      } else {
        const res = await fetch('/api/residentes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            tipo: 'usuario_interno',
            usuario: usuarioMayus,
            nombre_completo: usrNombre.trim(),
            rolNombre: usrRol,
            passwordInicial: usrClave.trim(),
            activo: true
          })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'No se pudo crear el usuario interno.');
        dispararToast(`Usuario interno "${data.usuario}" creado con rol ${usrRol}.`);
      }

      limpiarFormUsuario();
      await cargarTodoAdmin();
    } catch (err) {
      dispararToast('Error: ' + err.message);
    } finally {
      setGuardandoUsuario(false);
    }
  };

  const toggleUsuarioInterno = async (perfil) => {
    const res = await fetch('/api/residentes', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        perfil_id: perfil.id,
        activo: !perfil.activo
      })
    });
    if (res.ok) {
      dispararToast(
        `Usuario ${(perfil.usuario || '').toUpperCase()} ${!perfil.activo ? 'activado' : 'desactivado'}.`
      );
      await cargarTodoAdmin();
    }
  };

  const confirmarEliminarUsuarioInterno = async () => {
    if (!modalEliminarUsuario) return;
    setProcesandoEliminarUsuario(true);
    try {
      const params = new URLSearchParams({ perfilId: modalEliminarUsuario.id });
      const res = await fetch(`/api/residentes?${params.toString()}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al eliminar usuario interno.');

      const userTmp = (modalEliminarUsuario.usuario || '').toUpperCase();
      if (usrEditId === modalEliminarUsuario.id) {
        limpiarFormUsuario();
      }
      setModalEliminarUsuario(null);
      dispararToast(`Usuario ${userTmp} eliminado.`);
      await cargarTodoAdmin();
    } catch (err) {
      dispararToast('Error: ' + err.message);
    } finally {
      setProcesandoEliminarUsuario(false);
    }
  };

  // --- PAGOS (ANULAR / ELIMINAR) ---
  const abrirModalAnular = (pago) => {
    setMotivoAnulacion('Anulado por administración');
    setErrorMotivoAnular('');
    setModalAnularPago(pago);
  };

  const confirmarAnularPago = async (e) => {
    e.preventDefault();
    if (!modalAnularPago) return;
    if (!motivoAnulacion.trim()) {
      setErrorMotivoAnular('Ingrese el motivo de anulación.');
      return;
    }

    setProcesandoAnular(true);
    try {
      const { error } = await supabase
        .from('pagos')
        .update({
          estado: 'Anulado',
          observaciones: motivoAnulacion.trim()
        })
        .eq('id', modalAnularPago.id);

      if (error) throw new Error(error.message);

      if (modalAnularPago.id_factura) {
        await supabase
          .from('facturas')
          .update({ estado: 'Pendiente' })
          .eq('id', modalAnularPago.id_factura);
      }

      const refTmp = modalAnularPago.referencia;
      setModalAnularPago(null);
      dispararToast(`Pago ${refTmp} ANULADO.`);
      await cargarTodoAdmin();
    } catch (err) {
      setErrorMotivoAnular(err.message);
    } finally {
      setProcesandoAnular(false);
    }
  };

  const confirmarEliminarPago = async () => {
    if (!modalEliminarPago) return;

    setProcesandoEliminarPago(true);
    try {
      const { error } = await supabase.from('pagos').delete().eq('id', modalEliminarPago.id);
      if (error) throw new Error(error.message);

      const refTmp = modalEliminarPago.referencia;
      setModalEliminarPago(null);
      dispararToast(`Pago ${refTmp} eliminado.`);
      await cargarTodoAdmin();
    } catch (err) {
      dispararToast('Error al eliminar pago: ' + err.message);
    } finally {
      setProcesandoEliminarPago(false);
    }
  };

  // --- FACTURAS Y EGRESOS ---
  const crearFactura = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!facViviendaId) errs.facViviendaId = 'Seleccione una vivienda.';
    if (!facPeriodo.trim()) errs.facPeriodo = 'Ingrese el periodo o mes.';
    if (!facVencimiento) errs.facVencimiento = 'Seleccione la fecha de vencimiento.';
    if (!facMonto || parseFloat(facMonto) <= 0) errs.facMonto = 'Ingrese un monto mayor a cero.';
    setErroresFactura(errs);
    if (Object.keys(errs).length > 0) return;

    const { error } = await supabase.from('facturas').insert([
      {
        id_vivienda: Number(facViviendaId),
        periodo_mes: facPeriodo.trim(),
        fecha_vencimiento: facVencimiento,
        monto: parseFloat(facMonto),
        estado: 'Pendiente'
      }
    ]);
    if (error) return dispararToast('Error al emitir factura: ' + error.message);
    setErroresFactura({});
    dispararToast(`Factura de ${facPeriodo} emitida.`);
    await cargarTodoAdmin();
  };

  const cambiarEstadoFactura = async (id, estado) => {
    const { error } = await supabase.from('facturas').update({ estado }).eq('id', id);
    if (!error) {
      dispararToast(`Factura actualizada a ${estado}.`);
      await cargarTodoAdmin();
    }
  };

  const crearEgreso = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!egrConcepto.trim()) errs.egrConcepto = 'Ingrese el concepto del egreso.';
    if (!egrMonto || parseFloat(egrMonto) <= 0) errs.egrMonto = 'Ingrese un monto válido.';
    if (!egrFecha) errs.egrFecha = 'Seleccione la fecha.';
    setErroresEgreso(errs);
    if (Object.keys(errs).length > 0) return;

    const { error } = await supabase.from('egresos').insert([
      {
        concepto: egrConcepto.trim(),
        categoria: egrCategoria,
        monto: parseFloat(egrMonto),
        fecha_gasto: egrFecha
      }
    ]);
    if (error) return dispararToast('Error al registrar egreso: ' + error.message);
    setEgrConcepto('');
    setEgrMonto('');
    setErroresEgreso({});
    dispararToast('Egreso registrado.');
    await cargarTodoAdmin();
  };

  const eliminarEgreso = async (id) => {
    const { error } = await supabase.from('egresos').delete().eq('id', id);
    if (!error) {
      dispararToast('Egreso eliminado.');
      await cargarTodoAdmin();
    }
  };

  // --- TARIFAS, MÉTODOS DE PAGO Y AVISOS ---
  const crearTarifa = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!nuevaTarifaNombre.trim()) errs.nombre = 'Ingrese el nombre de la tarifa.';
    if (!nuevaTarifaMonto || parseFloat(nuevaTarifaMonto) <= 0) {
      errs.monto = 'Ingrese un monto mayor a cero.';
    }
    setErroresTarifa(errs);
    if (Object.keys(errs).length > 0) return;

    const { error } = await supabase.from('tarifas').insert([
      {
        nombre: nuevaTarifaNombre.trim(),
        monto_mensual: parseFloat(nuevaTarifaMonto)
      }
    ]);
    if (error) return dispararToast('Error al registrar tarifa: ' + error.message);
    setNuevaTarifaNombre('');
    setErroresTarifa({});
    dispararToast('Tarifa registrada.');
    await cargarTodoAdmin();
  };

  const eliminarTarifa = async (id) => {
    const { error } = await supabase.from('tarifas').delete().eq('id', id);
    if (error) {
      dispararToast('No se puede eliminar esta tarifa porque está asignada a viviendas.');
      return;
    }
    dispararToast('Tarifa eliminada.');
    await cargarTodoAdmin();
  };

  const crearMetodoPago = async (e) => {
    e.preventDefault();
    if (!nuevoMetodoNombre.trim()) {
      setErrorMetodo('Ingrese el nombre del método de pago.');
      return;
    }
    const { error } = await supabase.from('metodos_pago').insert([
      {
        nombre: nuevoMetodoNombre.trim(),
        requiere_comprobante: Boolean(nuevoMetodoRequiereFoto)
      }
    ]);
    if (error) return dispararToast('Error al agregar método: ' + error.message);
    setNuevoMetodoNombre('');
    setErrorMetodo('');
    dispararToast('Método de pago agregado.');
    await cargarTodoAdmin();
  };

  const eliminarMetodoPago = async (id) => {
    const { error } = await supabase.from('metodos_pago').delete().eq('id', id);
    if (error) {
      dispararToast('No se puede eliminar este método porque ya tiene pagos registrados.');
      return;
    }
    dispararToast('Método de pago eliminado.');
    await cargarTodoAdmin();
  };

  const crearAviso = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!aviTitulo.trim()) errs.titulo = 'Ingrese el título del aviso.';
    if (!aviMensaje.trim()) errs.mensaje = 'Ingrese el mensaje del aviso.';
    setErroresAviso(errs);
    if (Object.keys(errs).length > 0) return;

    const { error } = await supabase.from('avisos').insert([
      {
        titulo: aviTitulo.trim(),
        mensaje: aviMensaje.trim(),
        activo: true
      }
    ]);
    if (error) return dispararToast('Error al publicar aviso: ' + error.message);
    setAviTitulo('');
    setAviMensaje('');
    setErroresAviso({});
    dispararToast('Aviso publicado.');
    await cargarTodoAdmin();
  };

  const toggleAviso = async (av) => {
    const { error } = await supabase
      .from('avisos')
      .update({ activo: !av.activo })
      .eq('id', av.id);
    if (!error) await cargarTodoAdmin();
  };

  const eliminarAviso = async (id) => {
    const { error } = await supabase.from('avisos').delete().eq('id', id);
    if (!error) {
      dispararToast('Aviso eliminado.');
      await cargarTodoAdmin();
    }
  };

  const cerrarSesion = () => {
    cerrarSesionLocal();
    router.replace('/');
  };

  return (
    <RutaProtegida rolesPermitidos={['Administrador']}>
      <div className="bg-light min-vh-100">
        {/* Barra Superior */}
        <nav className="navbar navbar-expand-lg navbar-dark bg-dark shadow-sm">
          <div className="container">
            <a className="navbar-brand fw-bold d-flex align-items-center" href="/admin">
              <i className="bi bi-shield-lock-fill text-warning me-2"></i>
              AquaControl | Panel de Administrador
            </a>

            <button
              className="navbar-toggler"
              type="button"
              data-bs-toggle="collapse"
              data-bs-target="#menuAdminPrincipal"
            >
              <span className="navbar-toggler-icon"></span>
            </button>

            <div className="collapse navbar-collapse" id="menuAdminPrincipal">
              <ul className="navbar-nav ms-auto align-items-lg-center gap-2 mt-2 mt-lg-0">
                <li className="nav-item">
                  <button
                    onClick={() => router.push('/tesoreria')}
                    className="btn btn-outline-info btn-sm"
                  >
                    <i className="bi bi-cash-coin me-1"></i>Panel de Tesorería
                  </button>
                </li>
                <li className="nav-item">
                  <button
                    onClick={() => router.push('/dashboard')}
                    className="btn btn-outline-light btn-sm"
                  >
                    <i className="bi bi-bar-chart-line me-1"></i>Dashboard
                  </button>
                </li>
                <li className="nav-item">
                  <button
                    onClick={() => router.push('/residente')}
                    className="btn btn-outline-secondary btn-sm text-white"
                  >
                    <i className="bi bi-house-door me-1"></i>Vista Residente
                  </button>
                </li>
                <li className="nav-item">
                  <button onClick={cerrarSesion} className="btn btn-outline-danger btn-sm text-white">
                    <i className="bi bi-box-arrow-left me-1"></i>Cerrar Sesión
                  </button>
                </li>
              </ul>
            </div>
          </div>
        </nav>

        <div className="container py-4 py-md-5">
          {/* Pestañas del Administrador */}
          <ul className="nav nav-pills mb-4 gap-2 flex-wrap">
            <li className="nav-item">
              <button
                className={`nav-link fw-semibold ${
                  pestana === 'residentes' ? 'active' : 'bg-white text-dark border'
                }`}
                onClick={() => setPestana('residentes')}
              >
                <i className="bi bi-people-fill me-1"></i>Residentes y Claves ({residentesLista.length})
              </button>
            </li>
            <li className="nav-item">
              <button
                className={`nav-link fw-semibold ${
                  pestana === 'usuarios' ? 'active' : 'bg-white text-dark border'
                }`}
                onClick={() => setPestana('usuarios')}
              >
                <i className="bi bi-person-gear me-1"></i>Usuarios y Roles ({usuariosInternos.length})
              </button>
            </li>
            <li className="nav-item">
              <button
                className={`nav-link fw-semibold ${
                  pestana === 'pagos' ? 'active' : 'bg-white text-dark border'
                }`}
                onClick={() => setPestana('pagos')}
              >
                <i className="bi bi-receipt-cutoff me-1"></i>Anular / Eliminar Pagos ({pagos.length})
              </button>
            </li>
            <li className="nav-item">
              <button
                className={`nav-link fw-semibold ${
                  pestana === 'finanzas' ? 'active' : 'bg-white text-dark border'
                }`}
                onClick={() => setPestana('finanzas')}
              >
                <i className="bi bi-journal-text me-1"></i>Facturas y Egresos
              </button>
            </li>
            <li className="nav-item">
              <button
                className={`nav-link fw-semibold ${
                  pestana === 'catalogos' ? 'active' : 'bg-white text-dark border'
                }`}
                onClick={() => setPestana('catalogos')}
              >
                <i className="bi bi-sliders me-1"></i>Tarifas, Métodos y Avisos
              </button>
            </li>
          </ul>

          {cargando ? (
            <div className="text-center py-5">
              <div className="spinner-border text-primary mb-2" role="status"></div>
              <p className="text-muted small">Cargando panel administrativo...</p>
            </div>
          ) : (
            <>
              {/* 1. RESIDENTES Y CONTRASEÑAS GENÉRICAS */}
              {pestana === 'residentes' && (
                <div className="row g-4">
                  <div className="col-lg-4">
                    <div className="card border-0 shadow-sm rounded-4">
                      <div className="card-header bg-dark text-white py-3 rounded-top-4">
                        <h6 className="mb-0 fw-bold">
                          {vivEditId ? 'Editar Residente' : 'Nuevo Residente'}
                        </h6>
                      </div>
                      <form onSubmit={guardarResidente} noValidate className="card-body p-4">
                        <div className="mb-3">
                          <label className="form-label small fw-semibold">Código de Casa</label>
                          <input
                            type="text"
                            className={`form-control text-uppercase ${
                              erroresResidente.numeroCasa ? 'is-invalid' : ''
                            }`}
                            placeholder="Ej. CASA-15"
                            value={numeroCasa}
                            onChange={(e) => {
                              setNumeroCasa(e.target.value.toUpperCase());
                              if (erroresResidente.numeroCasa) {
                                setErroresResidente((p) => ({ ...p, numeroCasa: '' }));
                              }
                            }}
                          />
                          {erroresResidente.numeroCasa && (
                            <div className="invalid-feedback d-block">
                              {erroresResidente.numeroCasa}
                            </div>
                          )}
                        </div>

                        <div className="mb-3">
                          <label className="form-label small fw-semibold">Titular</label>
                          <input
                            type="text"
                            className={`form-control ${
                              erroresResidente.titular ? 'is-invalid' : ''
                            }`}
                            placeholder="Nombre completo"
                            value={titular}
                            onChange={(e) => {
                              setTitular(e.target.value);
                              if (erroresResidente.titular) {
                                setErroresResidente((p) => ({ ...p, titular: '' }));
                              }
                            }}
                          />
                          {erroresResidente.titular && (
                            <div className="invalid-feedback d-block">
                              {erroresResidente.titular}
                            </div>
                          )}
                        </div>

                        <div className="mb-3">
                          <label className="form-label small fw-semibold">Teléfono</label>
                          <input
                            type="text"
                            className="form-control"
                            placeholder="xxxx-xxxx"
                            value={telefono}
                            onChange={(e) => setTelefono(e.target.value)}
                          />
                        </div>

                        <div className="mb-3">
                          <label className="form-label small fw-semibold">
                            {vivEditId
                              ? 'Nueva Clave Genérica (opcional)'
                              : 'Contraseña Genérica Inicial'}
                          </label>
                          <input
                            type="text"
                            className={`form-control ${
                              erroresResidente.passwordGenerica ? 'is-invalid' : ''
                            }`}
                            value={passwordGenerica}
                            onChange={(e) => {
                              setPasswordGenerica(e.target.value);
                              if (erroresResidente.passwordGenerica) {
                                setErroresResidente((p) => ({ ...p, passwordGenerica: '' }));
                              }
                            }}
                          />
                          {erroresResidente.passwordGenerica ? (
                            <div className="invalid-feedback d-block">
                              {erroresResidente.passwordGenerica}
                            </div>
                          ) : (
                            <div className="form-text small">
                              El residente debe cambiar esta clave en su primer inicio de sesión.
                            </div>
                          )}
                        </div>

                        <div className="mb-3">
                          <label className="form-label small fw-semibold">Tarifa Asignada</label>
                          <select
                            className={`form-select ${
                              erroresResidente.tarifaId ? 'is-invalid' : ''
                            }`}
                            value={tarifaId}
                            onChange={(e) => {
                              setTarifaId(e.target.value);
                              if (erroresResidente.tarifaId) {
                                setErroresResidente((p) => ({ ...p, tarifaId: '' }));
                              }
                            }}
                          >
                            {tarifas.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.nombre} — L {Number(t.monto_mensual).toFixed(2)}
                              </option>
                            ))}
                          </select>
                          {erroresResidente.tarifaId && (
                            <div className="invalid-feedback d-block">
                              {erroresResidente.tarifaId}
                            </div>
                          )}
                        </div>

                        <div className="row g-2 mb-4">
                          <div className="col-6">
                            <label className="form-label small fw-semibold">Estado Servicio</label>
                            <select
                              className="form-select"
                              value={estadoServicio}
                              onChange={(e) => setEstadoServicio(e.target.value)}
                            >
                              <option value="Activo">Activo</option>
                              <option value="En Mora">En Mora</option>
                              <option value="Suspendido">Suspendido</option>
                            </select>
                          </div>
                          <div className="col-6">
                            <label className="form-label small fw-semibold">Saldo a Favor (L)</label>
                            <input
                              type="number"
                              step="0.01"
                              className="form-control"
                              value={saldoFavor}
                              onChange={(e) => setSaldoFavor(e.target.value)}
                            />
                          </div>
                        </div>

                        <div className="d-grid gap-2">
                          <button
                            type="submit"
                            disabled={creandoResidente}
                            className="btn btn-primary fw-bold"
                          >
                            {creandoResidente
                              ? 'Guardando...'
                              : vivEditId
                              ? 'Guardar Cambios'
                              : 'Crear Residente'}
                          </button>
                          {vivEditId && (
                            <button
                              type="button"
                              className="btn btn-outline-secondary btn-sm"
                              onClick={limpiarFormResidente}
                            >
                              Cancelar Edición
                            </button>
                          )}
                        </div>
                      </form>
                    </div>
                  </div>

                  <div className="col-lg-8">
                    <div className="card border-0 shadow-sm rounded-4">
                      <div className="card-body p-4">
                        <div className="mb-3">
                          <input
                            type="text"
                            className="form-control form-control-sm"
                            placeholder="Buscar residente por casa, titular o teléfono..."
                            value={busquedaResidente}
                            onChange={(e) => setBusquedaResidente(e.target.value)}
                          />
                        </div>

                        <div className="table-responsive">
                          <table className="table table-hover align-middle">
                            <thead className="table-dark">
                              <tr>
                                <th>Casa</th>
                                <th>Titular</th>
                                <th>Acceso</th>
                                <th>Clave</th>
                                <th className="text-center">Acciones</th>
                              </tr>
                            </thead>
                            <tbody>
                              {residentesFiltrados.map((r) => (
                                <tr key={r.id}>
                                  <td>
                                    <strong>{r.numero_casa}</strong>
                                    <small className="d-block text-muted">
                                      {r.tarifas?.nombre || 'Tarifa'} • {r.estado_servicio}
                                    </small>
                                  </td>
                                  <td>
                                    {r.titular}
                                    {r.telefono && (
                                      <small className="d-block text-muted">{r.telefono}</small>
                                    )}
                                  </td>
                                  <td>
                                    {r.habilitado ? (
                                      <span className="badge bg-success">Habilitado</span>
                                    ) : (
                                      <span className="badge bg-secondary">Deshabilitado</span>
                                    )}
                                  </td>
                                  <td>
                                    {r.debeCambiarClave ? (
                                      <span className="badge bg-warning text-dark">
                                        Cambio pendiente
                                      </span>
                                    ) : (
                                      <span className="badge bg-light text-dark border">
                                        Actualizada
                                      </span>
                                    )}
                                  </td>
                                  <td className="text-center">
                                    <div className="d-flex justify-content-center gap-1 flex-wrap">
                                      <button
                                        className="btn btn-sm btn-outline-primary"
                                        title="Editar"
                                        onClick={() => editarResidente(r)}
                                      >
                                        <i className="bi bi-pencil"></i>
                                      </button>
                                      <button
                                        className={`btn btn-sm ${
                                          r.habilitado
                                            ? 'btn-outline-warning'
                                            : 'btn-outline-success'
                                        }`}
                                        title={r.habilitado ? 'Deshabilitar' : 'Habilitar'}
                                        onClick={() => toggleAccesoResidente(r)}
                                      >
                                        <i
                                          className={`bi ${
                                            r.habilitado ? 'bi-person-slash' : 'bi-person-check'
                                          }`}
                                        ></i>
                                      </button>
                                      <button
                                        className="btn btn-sm btn-outline-secondary"
                                        title="Asignar contraseña genérica"
                                        onClick={() => abrirModalClaveGenerica(r)}
                                      >
                                        <i className="bi bi-key"></i>
                                      </button>
                                      <button
                                        className="btn btn-sm btn-outline-danger"
                                        title="Eliminar residente"
                                        onClick={() => setModalEliminarResidente(r)}
                                      >
                                        <i className="bi bi-trash"></i>
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Usuarios internos y roles */}
              {pestana === 'usuarios' && (
                <div className="row g-4">
                  <div className="col-lg-4">
                    <div className="card border-0 shadow-sm rounded-4">
                      <div className="card-header bg-dark text-white py-3 rounded-top-4">
                        <h6 className="mb-0 fw-bold">
                          {usrEditId ? 'Editar Usuario Interno' : 'Nuevo Usuario Interno'}
                        </h6>
                      </div>
                      <form onSubmit={guardarUsuarioInterno} noValidate className="card-body p-4">
                        <div className="mb-3">
                          <label className="form-label small fw-semibold">Usuario de Acceso</label>
                          <input
                            type="text"
                            className={`form-control text-uppercase ${
                              erroresUsuario.usrLogin ? 'is-invalid' : ''
                            }`}
                            placeholder="Ej. TESORERO2 o SECRETARIA2"
                            value={usrLogin}
                            onChange={(e) => {
                              setUsrLogin(e.target.value.toUpperCase());
                              if (erroresUsuario.usrLogin) {
                                setErroresUsuario((p) => ({ ...p, usrLogin: '' }));
                              }
                            }}
                          />
                          {erroresUsuario.usrLogin && (
                            <div className="invalid-feedback d-block">{erroresUsuario.usrLogin}</div>
                          )}
                        </div>

                        <div className="mb-3">
                          <label className="form-label small fw-semibold">Nombre Completo</label>
                          <input
                            type="text"
                            className={`form-control ${erroresUsuario.usrNombre ? 'is-invalid' : ''}`}
                            placeholder="Nombre del funcionario"
                            value={usrNombre}
                            onChange={(e) => {
                              setUsrNombre(e.target.value);
                              if (erroresUsuario.usrNombre) {
                                setErroresUsuario((p) => ({ ...p, usrNombre: '' }));
                              }
                            }}
                          />
                          {erroresUsuario.usrNombre && (
                            <div className="invalid-feedback d-block">{erroresUsuario.usrNombre}</div>
                          )}
                        </div>

                        <div className="mb-3">
                          <label className="form-label small fw-semibold">Rol Asignado</label>
                          <select
                            className="form-select"
                            value={usrRol}
                            onChange={(e) => setUsrRol(e.target.value)}
                          >
                            <option value="Tesorero">Tesorero</option>
                            <option value="Secretaria">Secretaria</option>
                            <option value="Administrador">Administrador</option>
                          </select>
                        </div>

                        <div className="mb-4">
                          <label className="form-label small fw-semibold">
                            {usrEditId
                              ? 'Nueva Contraseña (opcional)'
                              : 'Contraseña Inicial'}
                          </label>
                          <input
                            type="text"
                            className={`form-control ${erroresUsuario.usrClave ? 'is-invalid' : ''}`}
                            placeholder={usrEditId ? 'Dejar vacío para mantener la actual' : ''}
                            value={usrClave}
                            onChange={(e) => {
                              setUsrClave(e.target.value);
                              if (erroresUsuario.usrClave) {
                                setErroresUsuario((p) => ({ ...p, usrClave: '' }));
                              }
                            }}
                          />
                          {erroresUsuario.usrClave && (
                            <div className="invalid-feedback d-block">{erroresUsuario.usrClave}</div>
                          )}
                        </div>

                        <div className="d-grid gap-2">
                          <button
                            type="submit"
                            disabled={guardandoUsuario}
                            className="btn btn-primary w-100 fw-bold"
                          >
                            {guardandoUsuario
                              ? 'Guardando...'
                              : usrEditId
                              ? 'Guardar Cambios'
                              : 'Crear Usuario Interno'}
                          </button>
                          {usrEditId && (
                            <button
                              type="button"
                              className="btn btn-outline-secondary btn-sm"
                              onClick={limpiarFormUsuario}
                            >
                              Cancelar Edición
                            </button>
                          )}
                        </div>
                      </form>
                    </div>
                  </div>

                  <div className="col-lg-8">
                    <div className="card border-0 shadow-sm rounded-4">
                      <div className="card-body p-4 table-responsive">
                        <table className="table table-hover align-middle">
                          <thead className="table-dark">
                            <tr>
                              <th>Usuario</th>
                              <th>Nombre</th>
                              <th>Rol</th>
                              <th>Estado</th>
                              <th className="text-center">Acciones</th>
                            </tr>
                          </thead>
                          <tbody>
                            {usuariosInternos.map((u) => {
                              const rolNombre = u.roles?.nombre || 'Tesorero';
                              const rolBadge =
                                rolNombre === 'Administrador'
                                  ? 'bg-dark text-warning'
                                  : rolNombre === 'Tesorero'
                                  ? 'bg-info text-dark'
                                  : 'bg-primary';

                              return (
                                <tr key={u.id}>
                                  <td>
                                    <strong>{(u.usuario || '').toUpperCase()}</strong>
                                  </td>
                                  <td>{u.nombre_completo}</td>
                                  <td>
                                    <span className={`badge ${rolBadge}`}>{rolNombre}</span>
                                  </td>
                                  <td>
                                    {u.activo ? (
                                      <span className="badge bg-success">Activo</span>
                                    ) : (
                                      <span className="badge bg-secondary">Inactivo</span>
                                    )}
                                  </td>
                                  <td className="text-center">
                                    <div className="d-flex justify-content-center gap-1 flex-wrap">
                                      <button
                                        type="button"
                                        className="btn btn-sm btn-outline-primary"
                                        title="Editar / Renombrar usuario"
                                        onClick={() => editarUsuarioInterno(u)}
                                      >
                                        <i className="bi bi-pencil me-1"></i>Editar
                                      </button>
                                      <button
                                        type="button"
                                        className={`btn btn-sm ${
                                          u.activo ? 'btn-outline-warning' : 'btn-outline-success'
                                        }`}
                                        title={u.activo ? 'Desactivar cuenta' : 'Activar cuenta'}
                                        onClick={() => toggleUsuarioInterno(u)}
                                      >
                                        {u.activo ? 'Desactivar' : 'Activar'}
                                      </button>
                                      <button
                                        type="button"
                                        className="btn btn-sm btn-outline-danger"
                                        title="Eliminar usuario"
                                        onClick={() => setModalEliminarUsuario(u)}
                                      >
                                        <i className="bi bi-trash"></i>
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Anular y eliminar pagos */}
              {pestana === 'pagos' && (
                <div className="card border-0 shadow-sm rounded-4">
                  <div className="card-header bg-white py-3 px-4 rounded-top-4">
                    <h5 className="mb-0 fw-bold text-dark">
                      <i className="bi bi-exclamation-octagon-fill text-danger me-2"></i>
                      Auditoría y Control Excepcional de Pagos
                    </h5>
                  </div>
                  <div className="card-body p-4">
                    <div className="mb-3">
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        placeholder="Buscar por referencia, vivienda, titular o estado..."
                        value={busquedaPago}
                        onChange={(e) => setBusquedaPago(e.target.value)}
                      />
                    </div>

                    <div className="table-responsive">
                      <table className="table table-striped table-hover align-middle">
                        <thead className="table-dark">
                          <tr>
                            <th>Referencia</th>
                            <th>Vivienda / Titular</th>
                            <th>Fecha</th>
                            <th>Monto</th>
                            <th>Estado</th>
                            <th className="text-center">Acciones</th>
                          </tr>
                        </thead>
                        <tbody>
                          {pagosFiltrados.map((p) => (
                            <tr key={p.id}>
                              <td>
                                <strong>{p.referencia}</strong>
                              </td>
                              <td>
                                {p.viviendas?.numero_casa || 'Casa'} — {p.viviendas?.titular || ''}
                              </td>
                              <td>{p.fecha_pago}</td>
                              <td className="fw-bold">
                                L {Number(p.monto_declarado || 0).toFixed(2)}
                              </td>
                              <td>
                                <span
                                  className={`badge ${
                                    p.estado === 'Aprobado'
                                      ? 'bg-success'
                                      : p.estado === 'Anulado'
                                      ? 'bg-secondary'
                                      : p.estado === 'Rechazado'
                                      ? 'bg-danger'
                                      : 'bg-warning text-dark'
                                  }`}
                                >
                                  {p.estado}
                                </span>
                              </td>
                              <td className="text-center">
                                {p.estado !== 'Anulado' && (
                                  <button
                                    className="btn btn-sm btn-outline-warning me-1"
                                    onClick={() => abrirModalAnular(p)}
                                  >
                                    <i className="bi bi-slash-circle me-1"></i>Anular
                                  </button>
                                )}
                                <button
                                  className="btn btn-sm btn-outline-danger"
                                  onClick={() => setModalEliminarPago(p)}
                                >
                                  <i className="bi bi-trash me-1"></i>Eliminar
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* Facturas y egresos */}
              {pestana === 'finanzas' && (
                <div className="row g-4">
                  <div className="col-lg-6">
                    <div className="card border-0 shadow-sm rounded-4">
                      <div className="card-header bg-primary text-white py-3 rounded-top-4">
                        <h6 className="mb-0 fw-bold">Facturación por Vivienda</h6>
                      </div>
                      <div className="card-body p-4">
                        <form onSubmit={crearFactura} noValidate className="row g-2 mb-3">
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
                            <button type="submit" className="btn btn-primary btn-sm w-100 fw-bold">
                              Emitir Factura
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
                    <div className="card border-0 shadow-sm rounded-4">
                      <div className="card-header bg-dark text-white py-3 rounded-top-4">
                        <h6 className="mb-0 fw-bold">Egresos Operativos</h6>
                      </div>
                      <div className="card-body p-4">
                        <form onSubmit={crearEgreso} noValidate className="row g-2 mb-3">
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
                            <button type="submit" className="btn btn-danger btn-sm w-100 fw-bold">
                              Registrar Egreso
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
                                  className="btn btn-sm btn-outline-danger"
                                  onClick={() => eliminarEgreso(eg.id)}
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
              )}

              {/* Tarifas, metodos de pagos y avisaos */}
              {pestana === 'catalogos' && (
                <div className="row g-4">
                  {/* Columna Izquierda: Tarifas del Servicio */}
                  <div className="col-lg-5">
                    <div className="card border-0 shadow-sm rounded-4 h-100">
                      <div className="card-header bg-dark text-white py-3 rounded-top-4">
                        <h6 className="mb-0 fw-bold">
                          <i className="bi bi-tags-fill text-warning me-2"></i>
                          Tarifas Mensuales del Servicio
                        </h6>
                      </div>
                      <div className="card-body p-4">
                        <p className="small text-muted mb-3">
                          Defina las cuotas mensuales aplicables a las viviendas (residencial, comercial o exonerada).
                        </p>

                        <form onSubmit={crearTarifa} noValidate className="row g-2 mb-4">
                          <div className="col-7">
                            <input
                              type="text"
                              className={`form-control form-control-sm ${
                                erroresTarifa.nombre ? 'is-invalid' : ''
                              }`}
                              placeholder="Ej. Comercial / Pulpería"
                              value={nuevaTarifaNombre}
                              onChange={(e) => {
                                setNuevaTarifaNombre(e.target.value);
                                if (erroresTarifa.nombre) {
                                  setErroresTarifa((p) => ({ ...p, nombre: '' }));
                                }
                              }}
                            />
                            {erroresTarifa.nombre && (
                              <div className="invalid-feedback d-block">{erroresTarifa.nombre}</div>
                            )}
                          </div>
                          <div className="col-3">
                            <input
                              type="number"
                              step="0.01"
                              className={`form-control form-control-sm ${
                                erroresTarifa.monto ? 'is-invalid' : ''
                              }`}
                              value={nuevaTarifaMonto}
                              onChange={(e) => {
                                setNuevaTarifaMonto(e.target.value);
                                if (erroresTarifa.monto) {
                                  setErroresTarifa((p) => ({ ...p, monto: '' }));
                                }
                              }}
                            />
                            {erroresTarifa.monto && (
                              <div className="invalid-feedback d-block">{erroresTarifa.monto}</div>
                            )}
                          </div>
                          <div className="col-2">
                            <button type="submit" className="btn btn-success btn-sm w-100 fw-bold">
                              +
                            </button>
                          </div>
                        </form>

                        <ul className="list-group list-group-flush">
                          {tarifas.map((t) => (
                            <li
                              key={t.id}
                              className="list-group-item d-flex justify-content-between align-items-center px-0"
                            >
                              <span>{t.nombre}</span>
                              <div className="d-flex align-items-center gap-2">
                                <strong className="text-primary">
                                  L {Number(t.monto_mensual).toFixed(2)}
                                </strong>
                                <button
                                  type="button"
                                  className="btn btn-sm btn-outline-danger"
                                  title="Eliminar tarifa"
                                  onClick={() => eliminarTarifa(t.id)}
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

                  {/* Columna Derecha: Métodos de Pago y Avisos */}
                  <div className="col-lg-7">
                    <div className="card border-0 shadow-sm rounded-4">
                      <div className="card-header bg-primary text-white py-3 rounded-top-4">
                        <h6 className="mb-0 fw-bold">
                          <i className="bi bi-credit-card-2-front-fill me-2"></i>
                          Métodos de Pago y Avisos Comunitarios
                        </h6>
                      </div>
                      <div className="card-body p-4">
                        <label className="form-label small fw-bold text-dark">
                          Canales Habilitados para el Residente
                        </label>
                        <form onSubmit={crearMetodoPago} noValidate className="mb-3">
                          <div className="row g-2">
                            <div className="col-md-6">
                              <input
                                type="text"
                                className={`form-control form-control-sm ${
                                  errorMetodo ? 'is-invalid' : ''
                                }`}
                                placeholder="Ej. Transferencia BAC / Atlántida"
                                value={nuevoMetodoNombre}
                                onChange={(e) => {
                                  setNuevoMetodoNombre(e.target.value);
                                  if (errorMetodo) setErrorMetodo('');
                                }}
                              />
                            </div>
                            <div className="col-md-4 d-flex align-items-center">
                              <div className="form-check">
                                <input
                                  className="form-check-input"
                                  type="checkbox"
                                  id="chkReqFoto"
                                  checked={nuevoMetodoRequiereFoto}
                                  onChange={(e) => setNuevoMetodoRequiereFoto(e.target.checked)}
                                />
                                <label className="form-check-label small" htmlFor="chkReqFoto">
                                  Exigir foto
                                </label>
                              </div>
                            </div>
                            <div className="col-md-2">
                              <button type="submit" className="btn btn-primary btn-sm w-100 fw-bold">
                                +
                              </button>
                            </div>
                          </div>
                          {errorMetodo && (
                            <div className="invalid-feedback d-block">{errorMetodo}</div>
                          )}
                        </form>

                        <div className="d-flex flex-wrap gap-2 mb-4 pb-3 border-bottom">
                          {metodosPago.map((m) => (
                            <span
                              key={m.id}
                              className="badge bg-info text-dark d-inline-flex align-items-center gap-2 py-2 px-3"
                            >
                              <span>
                                {m.nombre}{' '}
                                {m.requiere_comprobante ? '(Req. foto)' : '(Sin foto)'}
                              </span>
                              <button
                                type="button"
                                className="btn-close"
                                style={{ fontSize: '0.6rem' }}
                                title="Eliminar método"
                                onClick={() => eliminarMetodoPago(m.id)}
                              ></button>
                            </span>
                          ))}
                        </div>

                        <label className="form-label small fw-bold text-dark">
                          Publicar Aviso en Portal de Residentes
                        </label>
                        <form onSubmit={crearAviso} noValidate className="mb-3">
                          <div className="mb-2">
                            <input
                              type="text"
                              className={`form-control form-control-sm ${
                                erroresAviso.titulo ? 'is-invalid' : ''
                              }`}
                              placeholder="Título del aviso comunitario"
                              value={aviTitulo}
                              onChange={(e) => {
                                setAviTitulo(e.target.value);
                                if (erroresAviso.titulo) {
                                  setErroresAviso((p) => ({ ...p, titulo: '' }));
                                }
                              }}
                            />
                            {erroresAviso.titulo && (
                              <div className="invalid-feedback d-block">{erroresAviso.titulo}</div>
                            )}
                          </div>

                          <div className="mb-2">
                            <textarea
                              className={`form-control form-control-sm ${
                                erroresAviso.mensaje ? 'is-invalid' : ''
                              }`}
                              rows="2"
                              placeholder="Mensaje para los residentes..."
                              value={aviMensaje}
                              onChange={(e) => {
                                setAviMensaje(e.target.value);
                                if (erroresAviso.mensaje) {
                                  setErroresAviso((p) => ({ ...p, mensaje: '' }));
                                }
                              }}
                            ></textarea>
                            {erroresAviso.mensaje && (
                              <div className="invalid-feedback d-block">{erroresAviso.mensaje}</div>
                            )}
                          </div>

                          <button type="submit" className="btn btn-dark btn-sm w-100 fw-bold">
                            Publicar Aviso
                          </button>
                        </form>

                        <ul className="list-group list-group-flush">
                          {avisos.map((av) => (
                            <li
                              key={av.id}
                              className="list-group-item d-flex justify-content-between align-items-start px-0"
                            >
                              <div className="me-2">
                                <strong>{av.titulo}</strong>
                                <p className="mb-0 small text-muted">{av.mensaje}</p>
                              </div>
                              <div className="d-flex gap-1">
                                <button
                                  className={`btn btn-sm ${
                                    av.activo ? 'btn-outline-success' : 'btn-outline-secondary'
                                  }`}
                                  onClick={() => toggleAviso(av)}
                                >
                                  {av.activo ? 'Activo' : 'Oculto'}
                                </button>
                                <button
                                  className="btn btn-sm btn-outline-danger"
                                  title="Eliminar aviso"
                                  onClick={() => eliminarAviso(av.id)}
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
              )}
            </>
          )}
        </div>

        {/* Modal del sitio Anular pago */}
        {modalAnularPago && (
          <div
            className="modal fade show d-block"
            style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}
            tabIndex="-1"
          >
            <div className="modal-dialog modal-dialog-centered">
              <div className="modal-content rounded-4 border-0 shadow">
                <div className="modal-header bg-dark text-white">
                  <h5 className="modal-title fw-bold">
                    <i className="bi bi-slash-circle text-warning me-2"></i>Anular Pago
                  </h5>
                  <button
                    type="button"
                    className="btn-close btn-close-white"
                    onClick={() => setModalAnularPago(null)}
                  ></button>
                </div>
                <form onSubmit={confirmarAnularPago} noValidate>
                  <div className="modal-body p-4">
                    <div className="alert alert-light border small mb-3">
                      <div>
                        <strong>Referencia:</strong> {modalAnularPago.referencia}
                      </div>
                      <div>
                        <strong>Vivienda:</strong> {modalAnularPago.viviendas?.numero_casa || 'Casa'} —{' '}
                        {modalAnularPago.viviendas?.titular || ''}
                      </div>
                      <div>
                        <strong>Monto:</strong>{' '}
                        <span className="fw-bold">
                          L {Number(modalAnularPago.monto_declarado || 0).toFixed(2)}
                        </span>
                      </div>
                    </div>
                    <label className="form-label fw-semibold">Motivo de anulación</label>
                    <input
                      type="text"
                      className={`form-control ${errorMotivoAnular ? 'is-invalid' : ''}`}
                      value={motivoAnulacion}
                      onChange={(e) => {
                        setMotivoAnulacion(e.target.value);
                        if (errorMotivoAnular) setErrorMotivoAnular('');
                      }}
                    />
                    {errorMotivoAnular && (
                      <div className="invalid-feedback d-block">{errorMotivoAnular}</div>
                    )}
                  </div>
                  <div className="modal-footer">
                    <button
                      type="button"
                      className="btn btn-outline-secondary"
                      onClick={() => setModalAnularPago(null)}
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={procesandoAnular}
                      className="btn btn-warning fw-bold text-dark"
                    >
                      {procesandoAnular ? 'Anulando...' : 'Confirmar Anulación'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        )}

        {/* Modal del sitio Eliminar Pago */}
        {modalEliminarPago && (
          <div
            className="modal fade show d-block"
            style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}
            tabIndex="-1"
          >
            <div className="modal-dialog modal-dialog-centered">
              <div className="modal-content rounded-4 border-0 shadow">
                <div className="modal-header bg-dark text-white">
                  <h5 className="modal-title fw-bold">
                    <i className="bi bi-trash-fill text-danger me-2"></i>Eliminar Pago
                  </h5>
                  <button
                    type="button"
                    className="btn-close btn-close-white"
                    onClick={() => setModalEliminarPago(null)}
                  ></button>
                </div>
                <div className="modal-body p-4">
                  <p className="mb-2">
                    ¿Desea eliminar definitivamente el registro de pago{' '}
                    <strong>{modalEliminarPago.referencia}</strong>?
                  </p>
                  <div className="alert alert-light border small mb-0">
                    <div>
                      <strong>Vivienda:</strong> {modalEliminarPago.viviendas?.numero_casa || 'Casa'} —{' '}
                      {modalEliminarPago.viviendas?.titular || ''}
                    </div>
                    <div>
                      <strong>Monto:</strong> L{' '}
                      {Number(modalEliminarPago.monto_declarado || 0).toFixed(2)}
                    </div>
                  </div>
                </div>
                <div className="modal-footer">
                  <button
                    type="button"
                    className="btn btn-outline-secondary"
                    onClick={() => setModalEliminarPago(null)}
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={procesandoEliminarPago}
                    className="btn btn-danger fw-bold"
                    onClick={confirmarEliminarPago}
                  >
                    {procesandoEliminarPago ? 'Eliminando...' : 'Eliminar Definitivamente'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* MODAL DEL SITIO: ELIMINAR RESIDENTE */}
        {modalEliminarResidente && (
          <div
            className="modal fade show d-block"
            style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}
            tabIndex="-1"
          >
            <div className="modal-dialog modal-dialog-centered">
              <div className="modal-content rounded-4 border-0 shadow">
                <div className="modal-header bg-dark text-white">
                  <h5 className="modal-title fw-bold">
                    <i className="bi bi-person-x-fill text-danger me-2"></i>Eliminar Residente
                  </h5>
                  <button
                    type="button"
                    className="btn-close btn-close-white"
                    onClick={() => setModalEliminarResidente(null)}
                  ></button>
                </div>
                <div className="modal-body p-4">
                  <p className="mb-2">
                    ¿Desea eliminar al residente y la vivienda{' '}
                    <strong>{modalEliminarResidente.numero_casa}</strong>?
                  </p>
                  <div className="alert alert-light border small mb-0">
                    <div>
                      <strong>Titular:</strong> {modalEliminarResidente.titular}
                    </div>
                    <div>
                      <strong>Tarifa:</strong> {modalEliminarResidente.tarifas?.nombre || '—'}
                    </div>
                  </div>
                </div>
                <div className="modal-footer">
                  <button
                    type="button"
                    className="btn btn-outline-secondary"
                    onClick={() => setModalEliminarResidente(null)}
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={procesandoEliminarResidente}
                    className="btn btn-danger fw-bold"
                    onClick={confirmarEliminarResidente}
                  >
                    {procesandoEliminarResidente ? 'Eliminando...' : 'Eliminar Residente'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* MODAL DEL SITIO: ELIMINAR USUARIO INTERNO */}
        {modalEliminarUsuario && (
          <div
            className="modal fade show d-block"
            style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}
            tabIndex="-1"
          >
            <div className="modal-dialog modal-dialog-centered">
              <div className="modal-content rounded-4 border-0 shadow">
                <div className="modal-header bg-dark text-white">
                  <h5 className="modal-title fw-bold">
                    <i className="bi bi-person-x-fill text-danger me-2"></i>Eliminar Usuario Interno
                  </h5>
                  <button
                    type="button"
                    className="btn-close btn-close-white"
                    onClick={() => setModalEliminarUsuario(null)}
                  ></button>
                </div>
                <div className="modal-body p-4">
                  <p className="mb-2">
                    ¿Desea eliminar definitivamente la cuenta de usuario{' '}
                    <strong>{(modalEliminarUsuario.usuario || '').toUpperCase()}</strong>?
                  </p>
                  <div className="alert alert-light border small mb-0">
                    <div>
                      <strong>Nombre:</strong> {modalEliminarUsuario.nombre_completo}
                    </div>
                    <div>
                      <strong>Rol:</strong> {modalEliminarUsuario.roles?.nombre || '—'}
                    </div>
                  </div>
                </div>
                <div className="modal-footer">
                  <button
                    type="button"
                    className="btn btn-outline-secondary"
                    onClick={() => setModalEliminarUsuario(null)}
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={procesandoEliminarUsuario}
                    className="btn btn-danger fw-bold"
                    onClick={confirmarEliminarUsuarioInterno}
                  >
                    {procesandoEliminarUsuario ? 'Eliminando...' : 'Eliminar Usuario'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Modal del Sitio Clave Generica*/}
        {modalClaveGenerica && (
          <div
            className="modal fade show d-block"
            style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}
            tabIndex="-1"
          >
            <div className="modal-dialog modal-dialog-centered">
              <div className="modal-content rounded-4 border-0 shadow">
                <div className="modal-header bg-dark text-white">
                  <h5 className="modal-title fw-bold">
                    <i className="bi bi-key-fill text-warning me-2"></i>Asignar Contraseña Genérica
                  </h5>
                  <button
                    type="button"
                    className="btn-close btn-close-white"
                    onClick={() => setModalClaveGenerica(null)}
                  ></button>
                </div>
                <form onSubmit={confirmarClaveGenerica} noValidate>
                  <div className="modal-body p-4">
                    <p className="small text-muted mb-3">
                      Vivienda: <strong>{modalClaveGenerica.numero_casa}</strong> —{' '}
                      {modalClaveGenerica.titular}. El residente deberá cambiarla al iniciar sesión.
                    </p>
                    <label className="form-label fw-semibold">Contraseña Genérica</label>
                    <input
                      type="text"
                      className={`form-control ${errorClaveModal ? 'is-invalid' : ''}`}
                      value={nuevaClaveGenericaInput}
                      onChange={(e) => {
                        setNuevaClaveGenericaInput(e.target.value);
                        if (errorClaveModal) setErrorClaveModal('');
                      }}
                    />
                    {errorClaveModal && (
                      <div className="invalid-feedback d-block">{errorClaveModal}</div>
                    )}
                  </div>
                  <div className="modal-footer">
                    <button
                      type="button"
                      className="btn btn-outline-secondary"
                      onClick={() => setModalClaveGenerica(null)}
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={procesandoClave}
                      className="btn btn-primary fw-bold"
                    >
                      {procesandoClave ? 'Guardando...' : 'Guardar Clave Genérica'}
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
                <i className="bi bi-shield-check text-primary me-2"></i>
                <strong className="me-auto">Administración AquaControl</strong>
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