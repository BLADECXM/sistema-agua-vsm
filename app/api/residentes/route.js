import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

function getSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
}

export async function POST(req) {
  try {
    const supabase = getSupabase();
    const body = await req.json();

    // MODO 1: Crear usuario interno (Administrador, Tesorero, Secretaria)
    if (body.tipo === 'usuario_interno') {
      const { usuario, nombre_completo, rolNombre, passwordInicial, activo = true } = body;
      const loginUser = String(usuario || '').trim().toUpperCase();

      if (!loginUser || !nombre_completo || !rolNombre || !passwordInicial) {
        return NextResponse.json(
          { error: 'Usuario, nombre, rol y contraseña inicial son obligatorios.' },
          { status: 400 }
        );
      }

      const { data: rolData, error: rolErr } = await supabase
        .from('roles')
        .select('id')
        .eq('nombre', rolNombre)
        .single();

      if (rolErr || !rolData) {
        return NextResponse.json(
          { error: `No se encontró el rol "${rolNombre}".` },
          { status: 400 }
        );
      }

      const { data: perfilCreado, error: perfErr } = await supabase
        .from('perfiles')
        .upsert(
          [
            {
              usuario: loginUser,
              id_rol: rolData.id,
              id_vivienda: null,
              nombre_completo: nombre_completo.trim(),
              activo: Boolean(activo),
              debe_cambiar_password: false
            }
          ],
          { onConflict: 'usuario' }
        )
        .select('id')
        .single();

      if (perfErr) {
        return NextResponse.json({ error: perfErr.message }, { status: 400 });
      }

      const { error: passErr } = await supabase.rpc('actualizar_password_perfil', {
        p_perfil_id: perfilCreado.id,
        p_nueva_password: passwordInicial.trim(),
        p_debe_cambiar: false
      });

      if (passErr) {
        return NextResponse.json({ error: passErr.message }, { status: 400 });
      }

      return NextResponse.json({ ok: true, usuario: loginUser });
    }

    // MODO 2: Crear residente y vivienda con contraseña genérica inicial
    const {
      numero_casa,
      titular,
      telefono,
      id_sector = 1,
      id_tarifa = 1,
      estado_servicio = 'Activo',
      saldo_a_favor = 0,
      passwordGenerica,
      activo = true
    } = body;

    const codigoCasa = String(numero_casa || '').trim().toUpperCase();
    if (!codigoCasa || !titular || !passwordGenerica) {
      return NextResponse.json(
        { error: 'Código de casa, titular y contraseña genérica son obligatorios.' },
        { status: 400 }
      );
    }

    const { data: rolResidente, error: rolError } = await supabase
      .from('roles')
      .select('id')
      .eq('nombre', 'Residente')
      .single();

    if (rolError || !rolResidente) {
      return NextResponse.json(
        { error: 'No se encontró el rol Residente en la tabla roles.' },
        { status: 400 }
      );
    }

    const { data: viviendaData, error: vivError } = await supabase
      .from('viviendas')
      .upsert(
        [
          {
            numero_casa: codigoCasa,
            titular: titular.trim(),
            telefono: telefono ? telefono.trim() : null,
            id_sector: Number(id_sector),
            id_tarifa: Number(id_tarifa),
            estado_servicio,
            saldo_a_favor: Number(saldo_a_favor || 0)
          }
        ],
        { onConflict: 'numero_casa' }
      )
      .select()
      .single();

    if (vivError) {
      return NextResponse.json({ error: vivError.message }, { status: 400 });
    }

    const { data: perfilData, error: perfilError } = await supabase
      .from('perfiles')
      .upsert(
        [
          {
            usuario: codigoCasa,
            id_rol: rolResidente.id,
            id_vivienda: viviendaData.id,
            nombre_completo: titular.trim(),
            activo: Boolean(activo),
            debe_cambiar_password: true
          }
        ],
        { onConflict: 'usuario' }
      )
      .select('id')
      .single();

    if (perfilError) {
      return NextResponse.json({ error: perfilError.message }, { status: 400 });
    }

    const { error: passErr } = await supabase.rpc('actualizar_password_perfil', {
      p_perfil_id: perfilData.id,
      p_nueva_password: passwordGenerica.trim(),
      p_debe_cambiar: true
    });

    if (passErr) {
      return NextResponse.json({ error: passErr.message }, { status: 400 });
    }

    return NextResponse.json({
      ok: true,
      usuario: codigoCasa,
      vivienda: viviendaData
    });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function PATCH(req) {
  try {
    const supabase = getSupabase();
    const body = await req.json();
    const {
      id_vivienda,
      perfil_id,
      activo,
      id_rol,
      nuevaPasswordGenerica,
      marcarCambioCompletado,
      ...camposVivienda
    } = body;

    let viviendaActualizada = null;

    if (id_vivienda) {
      const updateViv = {};
      if (camposVivienda.numero_casa) {
        updateViv.numero_casa = camposVivienda.numero_casa.trim().toUpperCase();
      }
      if (camposVivienda.titular) {
        updateViv.titular = camposVivienda.titular.trim();
      }
      if (camposVivienda.telefono !== undefined) {
        updateViv.telefono = camposVivienda.telefono || null;
      }
      if (camposVivienda.id_sector) {
        updateViv.id_sector = Number(camposVivienda.id_sector);
      }
      if (camposVivienda.id_tarifa) {
        updateViv.id_tarifa = Number(camposVivienda.id_tarifa);
      }
      if (camposVivienda.estado_servicio) {
        updateViv.estado_servicio = camposVivienda.estado_servicio;
      }
      if (camposVivienda.saldo_a_favor !== undefined) {
        updateViv.saldo_a_favor = Number(camposVivienda.saldo_a_favor);
      }

      if (Object.keys(updateViv).length > 0) {
        const { data: vivData, error } = await supabase
          .from('viviendas')
          .update(updateViv)
          .eq('id', Number(id_vivienda))
          .select()
          .single();

        if (error) {
          return NextResponse.json({ error: error.message }, { status: 400 });
        }
        viviendaActualizada = vivData;
      } else {
        const { data: vivData } = await supabase
          .from('viviendas')
          .select('*')
          .eq('id', Number(id_vivienda))
          .single();
        viviendaActualizada = vivData;
      }
    }

    let perfilObjetivoId = perfil_id;

    // Si la vivienda aún no tenía perfil, crearlo automáticamente
    if (!perfilObjetivoId && viviendaActualizada) {
      const { data: rolResidente } = await supabase
        .from('roles')
        .select('id')
        .eq('nombre', 'Residente')
        .single();

      if (rolResidente) {
        const { data: nuevoPerf } = await supabase
          .from('perfiles')
          .upsert(
            [
              {
                usuario: viviendaActualizada.numero_casa.trim().toUpperCase(),
                id_rol: rolResidente.id,
                id_vivienda: viviendaActualizada.id,
                nombre_completo: viviendaActualizada.titular,
                activo: typeof activo === 'boolean' ? activo : true,
                debe_cambiar_password: Boolean(nuevaPasswordGenerica)
              }
            ],
            { onConflict: 'usuario' }
          )
          .select('id')
          .single();

        if (nuevoPerf) perfilObjetivoId = nuevoPerf.id;
      }
    }

    if (perfilObjetivoId) {
      const updatePerfil = {};
      if (typeof activo === 'boolean') updatePerfil.activo = activo;
      if (id_rol) updatePerfil.id_rol = Number(id_rol);
      if (camposVivienda.numero_casa) {
        updatePerfil.usuario = camposVivienda.numero_casa.trim().toUpperCase();
      }
      if (camposVivienda.titular) {
        updatePerfil.nombre_completo = camposVivienda.titular.trim();
      }
      if (camposVivienda.nombre_completo) {
        updatePerfil.nombre_completo = camposVivienda.nombre_completo.trim();
      }
      if (marcarCambioCompletado === true) {
        updatePerfil.debe_cambiar_password = false;
      }

      if (Object.keys(updatePerfil).length > 0) {
        const { error: pErr } = await supabase
          .from('perfiles')
          .update(updatePerfil)
          .eq('id', perfilObjetivoId);
        if (pErr) {
          return NextResponse.json({ error: pErr.message }, { status: 400 });
        }
      }

      if (nuevaPasswordGenerica && nuevaPasswordGenerica.trim().length >= 6) {
        const { error: passErr } = await supabase.rpc('actualizar_password_perfil', {
          p_perfil_id: perfilObjetivoId,
          p_nueva_password: nuevaPasswordGenerica.trim(),
          p_debe_cambiar: true
        });
        if (passErr) {
          return NextResponse.json({ error: passErr.message }, { status: 400 });
        }
      }
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function DELETE(req) {
  try {
    const supabase = getSupabase();
    const { searchParams } = new URL(req.url);
    const perfilId = searchParams.get('perfilId');
    const viviendaId = searchParams.get('viviendaId');

    if (perfilId) {
      await supabase.from('perfiles').delete().eq('id', perfilId);
    }

    if (viviendaId) {
      const { error } = await supabase
        .from('viviendas')
        .delete()
        .eq('id', Number(viviendaId));
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}