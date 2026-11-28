-- AQUACONTROL VSM

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Tabla de Roles
CREATE TABLE IF NOT EXISTS public.roles (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(50) NOT NULL UNIQUE,
    descripcion TEXT
);

-- Tabla de Sectores / Bloques
CREATE TABLE IF NOT EXISTS public.sectores (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(50) NOT NULL UNIQUE,
    descripcion TEXT
);

-- Tabla de Tarifas
CREATE TABLE IF NOT EXISTS public.tarifas (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(60) NOT NULL,
    monto_mensual NUMERIC(10,2) NOT NULL CHECK (monto_mensual > 0),
    recargo_mora NUMERIC(10,2) DEFAULT 0.00,
    activa BOOLEAN DEFAULT TRUE
);

-- Tabla de Viviendas
CREATE TABLE IF NOT EXISTS public.viviendas (
    id SERIAL PRIMARY KEY,
    numero_casa VARCHAR(20) NOT NULL UNIQUE,
    titular VARCHAR(120) NOT NULL,
    telefono VARCHAR(20),
    id_sector INT NOT NULL REFERENCES public.sectores(id),
    id_tarifa INT NOT NULL REFERENCES public.tarifas(id),
    estado_servicio VARCHAR(20) DEFAULT 'Activo' CHECK (estado_servicio IN ('Activo', 'Suspendido', 'En Mora')),
    saldo_a_favor NUMERIC(10,2) DEFAULT 0.00,
    creado_en TIMESTAMPTZ DEFAULT NOW()
);

-- Tabla de Perfiles de Usuario
CREATE TABLE IF NOT EXISTS public.perfiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario VARCHAR(50) NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    id_rol INT NOT NULL REFERENCES public.roles(id),
    id_vivienda INT REFERENCES public.viviendas(id) ON DELETE SET NULL,
    nombre_completo VARCHAR(120) NOT NULL,
    activo BOOLEAN DEFAULT TRUE,
    debe_cambiar_password BOOLEAN DEFAULT FALSE,
    creado_en TIMESTAMPTZ DEFAULT NOW()
);

-- Tabla de Metodos de Pago
CREATE TABLE IF NOT EXISTS public.metodos_pago (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(60) NOT NULL UNIQUE,
    requiere_comprobante BOOLEAN DEFAULT TRUE
);

-- Tabla de Facturas Mensuales
CREATE TABLE IF NOT EXISTS public.facturas (
    id SERIAL PRIMARY KEY,
    id_vivienda INT NOT NULL REFERENCES public.viviendas(id) ON DELETE CASCADE,
    periodo_mes VARCHAR(30) NOT NULL,
    fecha_emision DATE NOT NULL DEFAULT CURRENT_DATE,
    fecha_vencimiento DATE NOT NULL,
    monto NUMERIC(10,2) NOT NULL CHECK (monto > 0),
    estado VARCHAR(20) DEFAULT 'Pendiente' CHECK (estado IN ('Pendiente', 'Pagada', 'Vencida'))
);

-- Tabla de Pagos Reportados
CREATE TABLE IF NOT EXISTS public.pagos (
    id SERIAL PRIMARY KEY,
    id_factura INT REFERENCES public.facturas(id) ON DELETE SET NULL,
    id_vivienda INT NOT NULL REFERENCES public.viviendas(id) ON DELETE CASCADE,
    id_metodo INT NOT NULL REFERENCES public.metodos_pago(id),
    referencia VARCHAR(60) NOT NULL,
    monto_declarado NUMERIC(10,2) NOT NULL CHECK (monto_declarado > 0),
    foto_url TEXT,
    fecha_pago DATE NOT NULL DEFAULT CURRENT_DATE,
    estado VARCHAR(20) DEFAULT 'En Revisión' CHECK (estado IN ('En Revisión', 'Aprobado', 'Rechazado', 'Anulado')),
    observaciones TEXT,
    creado_en TIMESTAMPTZ DEFAULT NOW()
);

-- Tabla de Egresos / Gastos de la Junta
CREATE TABLE IF NOT EXISTS public.egresos (
    id SERIAL PRIMARY KEY,
    concepto VARCHAR(150) NOT NULL,
    categoria VARCHAR(50) NOT NULL,
    monto NUMERIC(10,2) NOT NULL CHECK (monto > 0),
    fecha_gasto DATE NOT NULL DEFAULT CURRENT_DATE
);

-- Tabla de Avisos Comunitarios
CREATE TABLE IF NOT EXISTS public.avisos (
    id SERIAL PRIMARY KEY,
    titulo VARCHAR(120) NOT NULL,
    mensaje TEXT NOT NULL,
    fecha_publicacion TIMESTAMPTZ DEFAULT NOW(),
    activo BOOLEAN DEFAULT TRUE
);


-- Funciones de Seguridad y Autenticacion Encriptada

CREATE OR REPLACE FUNCTION public.iniciar_sesion_usuario(
  p_usuario TEXT,
  p_password TEXT
)
RETURNS TABLE (
  id UUID,
  usuario TEXT,
  nombre_completo TEXT,
  id_vivienda INT,
  activo BOOLEAN,
  debe_cambiar_password BOOLEAN,
  rol TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN QUERY
  SELECT
    p.id::UUID,
    p.usuario::TEXT,
    p.nombre_completo::TEXT,
    p.id_vivienda::INT,
    COALESCE(p.activo, true)::BOOLEAN,
    COALESCE(p.debe_cambiar_password, false)::BOOLEAN,
    COALESCE(r.nombre, 'Residente')::TEXT
  FROM public.perfiles p
  LEFT JOIN public.roles r ON r.id = p.id_rol
  WHERE UPPER(TRIM(p.usuario)) = UPPER(TRIM(p_usuario))
    AND p.password_hash = crypt(p_password, p.password_hash)
  LIMIT 1;
END;
$$;

CREATE OR REPLACE FUNCTION public.actualizar_password_perfil(
  p_perfil_id UUID,
  p_nueva_password TEXT,
  p_debe_cambiar BOOLEAN DEFAULT FALSE
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  UPDATE public.perfiles
  SET
    password_hash = crypt(p_nueva_password, gen_salt('bf')),
    debe_cambiar_password = p_debe_cambiar
  WHERE id = p_perfil_id;

  RETURN FOUND;
END;
$$;

GRANT EXECUTE ON FUNCTION public.iniciar_sesion_usuario(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.actualizar_password_perfil(UUID, TEXT, BOOLEAN) TO anon, authenticated;

-- Datos de prueba

INSERT INTO public.roles (nombre, descripcion) VALUES
('Administrador', 'Control total del sistema, usuarios, catalogos y auditoría'),
('Tesorero', 'Conciliacion de pagos, facturación y egresos operativos'),
('Secretaria', 'Consulta ejecutiva y reportes'),
('Residente', 'Propietario o inquilino de vivienda')
ON CONFLICT (nombre) DO NOTHING;

INSERT INTO public.sectores (nombre, descripcion) VALUES
('Bloque A', 'Casas CASA-01 a CASA-20'),
('Bloque B', 'Casas CASA-21 a CASA-40'),
('Bloque C', 'Casas CASA-41 a CASA-55')
ON CONFLICT (nombre) DO NOTHING;

INSERT INTO public.tarifas (nombre, monto_mensual, recargo_mora) VALUES
('Residencial Estándar', 350.00, 150.00);

INSERT INTO public.metodos_pago (nombre, requiere_comprobante) VALUES
('Transferencia Bancaria', TRUE),
('Depósito en Banco / Agente', TRUE),
('Efectivo en Tesorería', FALSE)
ON CONFLICT (nombre) DO NOTHING;

INSERT INTO public.viviendas (numero_casa, titular, telefono, id_sector, id_tarifa, estado_servicio, saldo_a_favor)
SELECT
  datos.numero_casa,
  datos.titular,
  datos.telefono,
  (SELECT id FROM public.sectores WHERE nombre = datos.sector_nombre LIMIT 1),
  (SELECT id FROM public.tarifas ORDER BY id LIMIT 1),
  datos.estado_servicio,
  datos.saldo_a_favor
FROM (VALUES
  ('CASA-01', 'Ostin Crisanto', '9988-7766', 'Bloque A', 'Activo', 250.00),
  ('CASA-02', 'Marcos J. Tulio', '9911-2233', 'Bloque A', 'Activo', 0.00),
  ('CASA-03', 'Juana Martínez', '8844-5566', 'Bloque A', 'En Mora', 0.00),
  ('CASA-04', 'Antonio Robledo', '3322-1100', 'Bloque A', 'Activo', 0.00),
  ('CASA-05', 'Ana R. Martínez', '9876-5432', 'Bloque A', 'Activo', 0.00),
  ('CASA-06', 'Pedro Ruiz', '9512-3456', 'Bloque A', 'Activo', 0.00),
  ('CASA-07', 'Aníbal Ramos', '8765-4321', 'Bloque A', 'Activo', 0.00),
  ('CASA-08', 'Jorge Ramos', '9456-7890', 'Bloque A', 'Activo', 0.00),
  ('CASA-09', 'Carlos Mendoza', '9700-1122', 'Bloque A', 'En Mora', 0.00),
  ('CASA-10', 'Elena Pineda', '9611-2244', 'Bloque A', 'Activo', 100.00),
  ('CASA-11', 'Luis Castro', '9822-3355', 'Bloque A', 'En Mora', 0.00),
  ('CASA-12', 'Sofia Mejía', '9933-4466', 'Bloque A', 'Activo', 0.00),
  ('CASA-13', 'Roberto Paz', '9444-5577', 'Bloque A', 'Activo', 800.00),
  ('CASA-14', 'Maria López', '9555-6688', 'Bloque A', 'En Mora', 0.00),
  ('CASA-15', 'Hector Gómez', '9666-7799', 'Bloque A', 'Activo', 0.00),
  ('CASA-21', 'Daniela Cruz', '9777-8800', 'Bloque B', 'Activo', 0.00),
  ('CASA-22', 'Óscar Hernández', '9888-9911', 'Bloque B', 'Activo', 500.00),
  ('CASA-23', 'Yenith Nava', '9999-0022', 'Bloque B', 'En Mora', 0.00),
  ('CASA-24', 'Fernando Díaz', '8811-2233', 'Bloque B', 'En Mora', 0.00),
  ('CASA-25', 'Gabriela Flores', '8822-3344', 'Bloque B', 'Activo', 0.00),
  ('CASA-41', 'Ricardo Morales', '8833-4455', 'Bloque C', 'Activo', 0.00),
  ('CASA-42', 'Patricia Reyes', '8844-5577', 'Bloque C', 'Activo', 0.00),
  ('CASA-43', 'Manuel Ortega', '8855-6688', 'Bloque C', 'En Mora', 0.00),
  ('CASA-44', 'Laura Castillo', '8866-7799', 'Bloque C', 'Activo', 0.00),
  ('CASA-45', 'Jose Zelaya', '8877-8800', 'Bloque C', 'Activo', 0.00)
) AS datos(numero_casa, titular, telefono, sector_nombre, estado_servicio, saldo_a_favor)
ON CONFLICT (numero_casa) DO NOTHING;

-- Usuarios Administrativos y Residentes de Prueba (contraseñas encriptadas con bcrypt)
INSERT INTO public.perfiles (usuario, password_hash, id_rol, id_vivienda, nombre_completo, activo, debe_cambiar_password)
SELECT 'ADMIN', crypt('Admin123!', gen_salt('bf')), id, NULL, 'Administrador General', TRUE, FALSE
FROM public.roles WHERE nombre = 'Administrador'
ON CONFLICT (usuario) DO NOTHING;

INSERT INTO public.perfiles (usuario, password_hash, id_rol, id_vivienda, nombre_completo, activo, debe_cambiar_password)
SELECT 'TESORERO', crypt('Tesorero123!', gen_salt('bf')), id, NULL, 'Tesorería', TRUE, FALSE
FROM public.roles WHERE nombre = 'Tesorero'
ON CONFLICT (usuario) DO NOTHING;

INSERT INTO public.perfiles (usuario, password_hash, id_rol, id_vivienda, nombre_completo, activo, debe_cambiar_password)
SELECT 'SECRETARIA', crypt('Secretaria123!', gen_salt('bf')), id, NULL, 'Secretaría', TRUE, FALSE
FROM public.roles WHERE nombre = 'Secretaria'
ON CONFLICT (usuario) DO NOTHING;

INSERT INTO public.perfiles (usuario, password_hash, id_rol, id_vivienda, nombre_completo, activo, debe_cambiar_password)
SELECT v.numero_casa, crypt('AguaVSM2026!', gen_salt('bf')), r.id, v.id, v.titular, TRUE, FALSE
FROM public.viviendas v
CROSS JOIN public.roles r
WHERE r.nombre = 'Residente'
ON CONFLICT (usuario) DO NOTHING;

-- Facturas de ejemplo
INSERT INTO public.facturas (id_vivienda, periodo_mes, fecha_vencimiento, monto, estado)
SELECT v.id, datos.periodo_mes, datos.fecha_vencimiento::DATE, datos.monto, datos.estado
FROM (VALUES
  ('CASA-01', 'Octubre 2026', '2026-10-12', 350.00, 'Pagada'),
  ('CASA-02', 'Octubre 2026', '2026-10-14', 350.00, 'Pendiente'),
  ('CASA-03', 'Octubre 2026', '2026-10-15', 350.00, 'Vencida'),
  ('CASA-04', 'Octubre 2026', '2026-10-21', 350.00, 'Pagada'),
  ('CASA-05', 'Noviembre 2026', '2026-11-11', 350.00, 'Pagada'),
  ('CASA-06', 'Noviembre 2026', '2026-11-15', 350.00, 'Pendiente'),
  ('CASA-07', 'Noviembre 2026', '2026-11-18', 350.00, 'Pendiente'),
  ('CASA-08', 'Noviembre 2026', '2026-11-01', 350.00, 'Vencida'),
  ('CASA-09', 'Noviembre 2026', '2026-11-19', 350.00, 'Vencida'),
  ('CASA-10', 'Noviembre 2026', '2026-11-19', 350.00, 'Vencida')
) AS datos(numero_casa, periodo_mes, fecha_vencimiento, monto, estado)
JOIN public.viviendas v ON v.numero_casa = datos.numero_casa;

-- Pagos de ejemplo
INSERT INTO public.pagos (id_factura, id_vivienda, id_metodo, referencia, monto_declarado, fecha_pago, estado, observaciones)
SELECT
  CASE
    WHEN datos.vincular_factura THEN (SELECT f.id FROM public.facturas f WHERE f.id_vivienda = v.id LIMIT 1)
    ELSE NULL
  END,
  v.id,
  (SELECT m.id FROM public.metodos_pago m WHERE m.nombre = datos.metodo_nombre LIMIT 1),
  datos.referencia,
  datos.monto_declarado,
  datos.fecha_pago::DATE,
  datos.estado,
  datos.observaciones
FROM (VALUES
  (TRUE,  'CASA-01', 'Transferencia Bancaria',     'REF-HN002', 750.00, '2026-11-05', 'Aprobado',    'Incluye L 250 de abono adelantado'),
  (TRUE,  'CASA-02', 'Transferencia Bancaria',     'REF-HN005', 350.00, '2026-11-24', 'En Revisión', 'Transferencia bancaria pendiente de validar'),
  (TRUE,  'CASA-04', 'Efectivo en Tesorería',      'REF-HN010', 350.00, '2026-11-04', 'Aprobado',    'Pago en efectivo en tesorería'),
  (TRUE,  'CASA-05', 'Transferencia Bancaria',     'REF-HN004', 350.00, '2026-11-06', 'Aprobado',    'Transferencia validada'),
  (TRUE,  'CASA-06', 'Depósito en Banco / Agente', 'REF-HN100', 350.00, '2026-11-23', 'En Revisión', 'Deposito en agente bancario'),
  (FALSE, 'CASA-01', 'Transferencia Bancaria',     'REF-HN006', 350.00, '2026-10-04', 'Aprobado',    'Pago mes de Octubre'),
  (FALSE, 'CASA-04', 'Transferencia Bancaria',     'REF-HN070', 350.00, '2026-09-05', 'Aprobado',    'Pago mes de Septiembre'),
  (TRUE,  'CASA-06', 'Depósito en Banco / Agente', 'REF-HN001', 350.00, '2026-11-30', 'En Revisión', 'Deposito en agente bancario')
) AS datos(vincular_factura, numero_casa, metodo_nombre, referencia, monto_declarado, fecha_pago, estado, observaciones)
JOIN public.viviendas v ON v.numero_casa = datos.numero_casa;

-- Egresos y Avisos
INSERT INTO public.egresos (concepto, categoria, monto, fecha_gasto) VALUES
('Factura ENEE Bomba de Agua', 'Energía', 4200.00, '2026-11-15'),
('Compra de Cloro Granulado', 'Insumos', 1350.00, '2026-11-10');

INSERT INTO public.avisos (titulo, mensaje) VALUES
('Fecha límite de pago', 'Les recordamos que la fecha límite de pago mensual sin recargo es el día 10 de cada mes.');