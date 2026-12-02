<?php
/**
 * Configuración para Alwaysdata (cuenta: emilunardi).
 *
 * En Alwaysdata (/www/), renombrá este archivo a "config.local.php"
 * y completá solo DB_NAME (si usaste otro nombre) y DB_PASS (tu contraseña MySQL).
 */
return [
    'DB_HOST' => 'mysql-emilunardi.alwaysdata.net',
    'DB_PORT' => '3306',
    'DB_NAME' => 'emilunardi_barberia',
    'DB_USER' => 'emilunardi',
    'DB_PASS' => 'PEGA_AQUI_TU_CONTRASENA_MYSQL',

    // URL donde desplegaste el frontend en Vercel (sin barra al final)
    'FRONTEND_URL' => '',

    // Dominio permitido para CORS ('*' funciona con tu Vercel)
    'CORS_ORIGIN' => '*'
];
