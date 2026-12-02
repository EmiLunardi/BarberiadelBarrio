<?php
System.Management.Automation.Internal.Host.InternalHost = '127.0.0.1';
 = 'barberbook';
 = 'root';
 = '';

try {
     = new PDO("mysql:host=System.Management.Automation.Internal.Host.InternalHost;dbname=;charset=utf8", , );
    ->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);

    ->beginTransaction();

    // 1. Borrar todas las asignaciones de servicios a turnos
    ->exec("DELETE FROM turno_servicio");
    
    // 2. Borrar todos los turnos
    ->exec("DELETE FROM turnos");
    
    // 3. Borrar a todos los clientes (id_rol = 2) pero dejar al admin (id_rol = 1)
     = ->exec("DELETE FROM usuarios WHERE id_rol = 2");

    ->commit();
    echo "<h1>¡Limpieza Exitosa!</h1>";
    echo "<p>Se borraron todos los turnos y <strong></strong> usuarios (clientes).</p>";
    echo "<p>La cuenta de <strong>admin@admin.com</strong> y los peluqueros/servicios se mantuvieron intactos.</p>";
    echo "<p>Por seguridad, ya puedes borrar este archivo (reset.php).</p>";
    echo "<a href='/barberbook/frontend/'>Volver a BarberBook</a>";

} catch (PDOException ) {
    if (->inTransaction()) {
        ->rollBack();
    }
    echo "<h1>Error</h1>";
    echo "<p>" . ->getMessage() . "</p>";
}
?>
