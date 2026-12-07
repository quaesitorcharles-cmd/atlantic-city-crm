-- =============================================================
-- Sistema piloto de gestión de clientes - Atlantic City
-- Base de datos: MySQL 8 (compatible con MariaDB 10.6+)
-- Autor: Carlos Oraldo Falcon Castellano
-- =============================================================

CREATE DATABASE IF NOT EXISTS atlantic_city
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE atlantic_city;

SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS incidencia;
DROP TABLE IF EXISTS promocion_cliente;
DROP TABLE IF EXISTS promocion;
DROP TABLE IF EXISTS visita;
DROP TABLE IF EXISTS cliente;
DROP TABLE IF EXISTS segmento;
DROP TABLE IF EXISTS usuario;
SET FOREIGN_KEY_CHECKS = 1;

-- Usuarios internos del sistema (empleados) y su rol (RF-12)
CREATE TABLE usuario (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  nombre        VARCHAR(100) NOT NULL,
  correo        VARCHAR(120) NOT NULL UNIQUE,
  clave_hash    VARCHAR(100) NOT NULL,
  rol           ENUM('admin','marketing','atencion','operaciones','gerencia') NOT NULL,
  activo        TINYINT(1) NOT NULL DEFAULT 1,
  creado_en     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Segmentos de clientes (RF-05)
CREATE TABLE segmento (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  codigo        VARCHAR(20) NOT NULL UNIQUE,
  nombre        VARCHAR(60) NOT NULL,
  descripcion   VARCHAR(255) NOT NULL
);

-- Perfil único del cliente (RF-01). Documento y correo únicos (RNF integridad)
CREATE TABLE cliente (
  id                       INT AUTO_INCREMENT PRIMARY KEY,
  tipo_documento           ENUM('DNI','CE','PASAPORTE') NOT NULL,
  numero_documento         VARCHAR(20) NOT NULL,
  nombres                  VARCHAR(80) NOT NULL,
  apellidos                VARCHAR(80) NOT NULL,
  correo                   VARCHAR(120) NULL,
  telefono                 VARCHAR(20) NULL,
  fecha_nacimiento         DATE NULL,
  consentimiento_datos     TINYINT(1) NOT NULL DEFAULT 0,  -- Ley N.° 29733
  consentimiento_marketing TINYINT(1) NOT NULL DEFAULT 0,
  segmento_id              INT NULL,
  area_preferida           ENUM('casino','hotel','restaurante','espectaculos') NULL, -- se calcula con el segmento (RF-05)
  creado_por               INT NULL,
  creado_en                DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actualizado_en           DATETIME NULL ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT uq_cliente_documento UNIQUE (tipo_documento, numero_documento),
  CONSTRAINT uq_cliente_correo UNIQUE (correo),
  CONSTRAINT fk_cliente_segmento FOREIGN KEY (segmento_id) REFERENCES segmento(id),
  CONSTRAINT fk_cliente_usuario FOREIGN KEY (creado_por) REFERENCES usuario(id)
);
CREATE INDEX ix_cliente_apellidos ON cliente (apellidos, nombres);
CREATE INDEX ix_cliente_segmento_area ON cliente (segmento_id, area_preferida);

-- Visitas e interacciones del cliente (RF-03 / RF-04)
CREATE TABLE visita (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  cliente_id    INT NOT NULL,
  fecha         DATETIME NOT NULL,
  area          ENUM('casino','hotel','restaurante','espectaculos') NOT NULL,
  monto         DECIMAL(10,2) NOT NULL DEFAULT 0 CHECK (monto >= 0),
  registrado_por INT NULL,
  CONSTRAINT fk_visita_cliente FOREIGN KEY (cliente_id) REFERENCES cliente(id) ON DELETE CASCADE,
  CONSTRAINT fk_visita_usuario FOREIGN KEY (registrado_por) REFERENCES usuario(id)
);
CREATE INDEX ix_visita_cliente_fecha ON visita (cliente_id, fecha);

-- Promociones dirigidas a un segmento (RF-06 / RF-07)
CREATE TABLE promocion (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  titulo        VARCHAR(100) NOT NULL,
  descripcion   VARCHAR(255) NOT NULL,
  segmento_id   INT NOT NULL,
  area          ENUM('casino','hotel','restaurante','espectaculos') NULL, -- NULL = todas las áreas
  descuento     DECIMAL(5,2) NOT NULL CHECK (descuento > 0 AND descuento <= 100),
  fecha_inicio  DATE NOT NULL,
  fecha_fin     DATE NOT NULL,
  estado        ENUM('borrador','enviada','finalizada') NOT NULL DEFAULT 'borrador',
  creado_por    INT NULL,
  creado_en     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT ck_promocion_fechas CHECK (fecha_fin >= fecha_inicio),
  CONSTRAINT fk_promocion_segmento FOREIGN KEY (segmento_id) REFERENCES segmento(id),
  CONSTRAINT fk_promocion_usuario FOREIGN KEY (creado_por) REFERENCES usuario(id)
);

-- Quién recibió cada promoción y si la usó (mide efectividad, CU-07)
CREATE TABLE promocion_cliente (
  promocion_id  INT NOT NULL,
  cliente_id    INT NOT NULL,
  enviado_en    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  usado_en      DATETIME NULL,
  PRIMARY KEY (promocion_id, cliente_id),
  CONSTRAINT fk_pc_promocion FOREIGN KEY (promocion_id) REFERENCES promocion(id) ON DELETE CASCADE,
  CONSTRAINT fk_pc_cliente FOREIGN KEY (cliente_id) REFERENCES cliente(id) ON DELETE CASCADE
);

-- Quejas y solicitudes de atención al cliente (RF-11)
CREATE TABLE incidencia (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  cliente_id     INT NOT NULL,
  tipo           ENUM('queja','solicitud') NOT NULL,
  descripcion    VARCHAR(500) NOT NULL,
  estado         ENUM('abierta','en_proceso','cerrada') NOT NULL DEFAULT 'abierta',
  responsable_id INT NOT NULL,
  creada_en      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  cerrada_en     DATETIME NULL,
  CONSTRAINT fk_incidencia_cliente FOREIGN KEY (cliente_id) REFERENCES cliente(id) ON DELETE CASCADE,
  CONSTRAINT fk_incidencia_usuario FOREIGN KEY (responsable_id) REFERENCES usuario(id)
);
