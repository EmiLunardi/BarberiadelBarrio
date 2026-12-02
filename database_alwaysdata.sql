-- SQL listo para importar en Alwaysdata (phpMyAdmin)
-- NOTA: No incluye CREATE DATABASE ni USE para evitar error #1044 en Alwaysdata.
-- Antes de importar, seleccioná tu base de datos (ej: tuusuario_barberia) en phpMyAdmin.

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
SET FOREIGN_KEY_CHECKS = 0;
SET NAMES utf8mb4;

DROP TABLE IF EXISTS `turno_servicio`;
DROP TABLE IF EXISTS `turnos`;
DROP TABLE IF EXISTS `peluquero_servicio`;
DROP TABLE IF EXISTS `pedido_detalle`;
DROP TABLE IF EXISTS `pedidos`;
DROP TABLE IF EXISTS `productos`;
DROP TABLE IF EXISTS `servicios`;
DROP TABLE IF EXISTS `peluqueros`;
DROP TABLE IF EXISTS `usuarios`;
DROP TABLE IF EXISTS `roles`;
DROP TABLE IF EXISTS `config_pagos`;
DROP TABLE IF EXISTS `config_apariencia`;

CREATE TABLE `roles` (
  `id_rol` int(11) NOT NULL AUTO_INCREMENT,
  `nombre` varchar(50) NOT NULL,
  `descripcion` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`id_rol`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

INSERT INTO `roles` (`id_rol`, `nombre`, `descripcion`) VALUES
(1, 'Administrador', 'Peluquero/Admin'),
(2, 'Cliente', 'Cliente de la barbería');

CREATE TABLE `usuarios` (
  `id_usuario` int(11) NOT NULL AUTO_INCREMENT,
  `nombre` varchar(100) NOT NULL,
  `email` varchar(100) NOT NULL,
  `password_hash` varchar(255) NOT NULL,
  `telefono` varchar(20) DEFAULT NULL,
  `id_rol` int(11) NOT NULL,
  `fecha_registro` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id_usuario`),
  UNIQUE KEY `email` (`email`),
  KEY `id_rol` (`id_rol`),
  CONSTRAINT `usuarios_ibfk_1` FOREIGN KEY (`id_rol`) REFERENCES `roles` (`id_rol`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

INSERT INTO `usuarios` (`id_usuario`, `nombre`, `email`, `password_hash`, `telefono`, `id_rol`, `fecha_registro`) VALUES
(4, 'admin', 'admin@admin.com', '$2y$10$/H61lshmY1qD27VX3xuEHe9Uwd3eNOX.uh8E1DcXjKwWUTdg2cM5S', '', 1, '2026-09-14 17:49:34'),
(7, 'santino', 'santi@gmail.com', '$2y$10$cM2flzNT8.MNF89tLurZLugI28iGJHMQ8CbiuGDmOmWscACSnaCBu', '', 2, '2026-09-22 16:43:00');

CREATE TABLE `peluqueros` (
  `id_peluquero` int(11) NOT NULL AUTO_INCREMENT,
  `nombre` varchar(100) NOT NULL,
  `telefono` varchar(20) DEFAULT NULL,
  `especialidad` varchar(100) DEFAULT NULL,
  PRIMARY KEY (`id_peluquero`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

INSERT INTO `peluqueros` (`id_peluquero`, `nombre`, `telefono`, `especialidad`) VALUES
(4, 'Emiliano Lunardi', '', ''),
(5, 'Pepito', '', '');

CREATE TABLE `servicios` (
  `id_servicio` int(11) NOT NULL AUTO_INCREMENT,
  `nombre` varchar(100) NOT NULL,
  `descripcion` text DEFAULT NULL,
  `precio_base` decimal(10,2) NOT NULL,
  `duracion_minutos` int(11) NOT NULL,
  PRIMARY KEY (`id_servicio`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

INSERT INTO `servicios` (`id_servicio`, `nombre`, `descripcion`, `precio_base`, `duracion_minutos`) VALUES
(6, 'Corte de pelo', NULL, 5000.00, 30),
(9, 'Barba', NULL, 2500.00, 30),
(10, 'Color', NULL, 10000.00, 60);

CREATE TABLE `peluquero_servicio` (
  `id_peluquero` int(11) NOT NULL,
  `id_servicio` int(11) NOT NULL,
  PRIMARY KEY (`id_peluquero`, `id_servicio`),
  KEY `id_servicio` (`id_servicio`),
  CONSTRAINT `peluquero_servicio_ibfk_1` FOREIGN KEY (`id_peluquero`) REFERENCES `peluqueros` (`id_peluquero`) ON DELETE CASCADE,
  CONSTRAINT `peluquero_servicio_ibfk_2` FOREIGN KEY (`id_servicio`) REFERENCES `servicios` (`id_servicio`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

INSERT INTO `peluquero_servicio` (`id_peluquero`, `id_servicio`) VALUES
(4, 6), (5, 6), (5, 9), (5, 10);

CREATE TABLE `productos` (
  `id_producto` int(11) NOT NULL AUTO_INCREMENT,
  `nombre` varchar(100) NOT NULL,
  `categoria` varchar(50) NOT NULL,
  `precio` decimal(10,2) NOT NULL,
  `stock` int(11) NOT NULL DEFAULT 0,
  `imagen_url` varchar(255) DEFAULT NULL,
  `activo` tinyint(1) DEFAULT 1,
  PRIMARY KEY (`id_producto`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

INSERT INTO `productos` (`id_producto`, `nombre`, `categoria`, `precio`, `stock`, `imagen_url`, `activo`) VALUES
(5, 'Máquina Profesional Corta Pelo', 'Maquina', 110000.00, 23, 'uploads/3c24728142d54708.png', 1);

CREATE TABLE `pedidos` (
  `id_pedido` int(11) NOT NULL AUTO_INCREMENT,
  `id_usuario` int(11) NOT NULL,
  `fecha` datetime DEFAULT current_timestamp(),
  `total` decimal(10,2) NOT NULL,
  `estado` enum('Pendiente','Completado','Cancelado') DEFAULT 'Pendiente',
  `entregado` tinyint(1) NOT NULL DEFAULT 0,
  `metodo_pago` varchar(50) NOT NULL DEFAULT 'local',
  `estado_pago` varchar(30) NOT NULL DEFAULT 'pendiente_local',
  `mp_payment_id` varchar(100) DEFAULT NULL,
  `mp_preference_id` varchar(120) DEFAULT NULL,
  `stock_descontado` tinyint(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (`id_pedido`),
  KEY `id_usuario` (`id_usuario`),
  CONSTRAINT `pedidos_ibfk_1` FOREIGN KEY (`id_usuario`) REFERENCES `usuarios` (`id_usuario`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `pedido_detalle` (
  `id_pedido` int(11) NOT NULL,
  `id_producto` int(11) NOT NULL,
  `cantidad` int(11) NOT NULL,
  `precio_unitario` decimal(10,2) NOT NULL,
  PRIMARY KEY (`id_pedido`, `id_producto`),
  KEY `id_producto` (`id_producto`),
  CONSTRAINT `pedido_detalle_ibfk_1` FOREIGN KEY (`id_pedido`) REFERENCES `pedidos` (`id_pedido`) ON DELETE CASCADE,
  CONSTRAINT `pedido_detalle_ibfk_2` FOREIGN KEY (`id_producto`) REFERENCES `productos` (`id_producto`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `turnos` (
  `id_turno` int(11) NOT NULL AUTO_INCREMENT,
  `fecha` date NOT NULL,
  `hora_inicio` time NOT NULL,
  `hora_fin` time NOT NULL,
  `observaciones` text DEFAULT NULL,
  `estado` enum('Pendiente','Confirmado','Cancelado','Completado') DEFAULT 'Pendiente',
  `id_usuario` int(11) NOT NULL,
  `id_peluquero` int(11) NOT NULL,
  `fecha_creacion` datetime DEFAULT current_timestamp(),
  `calificacion` int(11) DEFAULT NULL,
  `comentario` text DEFAULT NULL,
  PRIMARY KEY (`id_turno`),
  KEY `turnos_ibfk_1` (`id_usuario`),
  KEY `turnos_ibfk_2` (`id_peluquero`),
  CONSTRAINT `turnos_ibfk_1` FOREIGN KEY (`id_usuario`) REFERENCES `usuarios` (`id_usuario`) ON DELETE CASCADE,
  CONSTRAINT `turnos_ibfk_2` FOREIGN KEY (`id_peluquero`) REFERENCES `peluqueros` (`id_peluquero`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `turno_servicio` (
  `id_turno` int(11) NOT NULL,
  `id_servicio` int(11) NOT NULL,
  PRIMARY KEY (`id_turno`, `id_servicio`),
  KEY `id_servicio` (`id_servicio`),
  CONSTRAINT `turno_servicio_ibfk_1` FOREIGN KEY (`id_turno`) REFERENCES `turnos` (`id_turno`) ON DELETE CASCADE,
  CONSTRAINT `turno_servicio_ibfk_2` FOREIGN KEY (`id_servicio`) REFERENCES `servicios` (`id_servicio`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `config_pagos` (
  `id` int(11) NOT NULL DEFAULT 1,
  `mp_habilitado` tinyint(1) NOT NULL DEFAULT 1,
  `modo` varchar(20) NOT NULL DEFAULT 'demo',
  `access_token` varchar(255) NOT NULL DEFAULT '',
  `public_key` varchar(255) NOT NULL DEFAULT '',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

INSERT INTO `config_pagos` (`id`, `mp_habilitado`, `modo`, `access_token`, `public_key`) VALUES
(1, 1, 'demo', '', '');

CREATE TABLE `config_apariencia` (
  `id` int(11) NOT NULL DEFAULT 1,
  `logo_url` longtext DEFAULT NULL,
  `fotos_json` longtext DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

SET FOREIGN_KEY_CHECKS = 1;
