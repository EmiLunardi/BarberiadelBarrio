# Guion de Exposición y Guía de Demo en Vivo — La Barbería del Barrio

> **Duración estimada:** 8 a 10 minutos (3–4 min diapositivas + 4–5 min demo en vivo + 1 min cierre).  
> **Si te apuran y tenés solo 5 minutos:** pasá rápido las Diapos 1, 2, 4 y 5 (2 min en total), hacé una demo corta (reservar turno → confirmar como admin → mostrar notificación + tienda, 2:30 min) y cerrá en la Diapo 8 (30 seg).

---

## 1. Checklist 10 minutos antes de presentar

Hacé esto antes de compartir pantalla para evitar nervios o demoras:

1. **Abrí 3 pestañas/ventanas ordenadas:**
   - **Ventana 1, Pestaña A:** `presentacion/presentacion.html` en pantalla completa (presioná `F`).
   - **Ventana 1, Pestaña B:** tu web de **La Barbería del Barrio** logueada como **Cliente** (ej. `santi@gmail.com` o una cuenta de prueba).
   - **Ventana 2 (modo Incógnito):** la misma web logueada como **Administrador** (`admin@admin.com`).  
     *Truco pro:* usar incógnito para el Admin te permite mostrar el flujo en vivo entre Cliente y Admin **sin cerrar sesión ni perder tiempo**.
2. **Verificá datos limpios para la demo:**
   - Que haya al menos 2 peluqueros con servicios asignados (ej. Corte de pelo, Barba, Color).
   - Que haya al menos 1 o 2 productos activos con stock > 1 y foto visible en la **Tienda**.
   - Que el modo de Mercado Pago esté en **Demo** (o Sandbox si querés probar checkout real) para poder simular la compra sin trabarte con tarjetas reales.
3. **Tené listo el Plan B (por si falla el internet del aula):**
   - Dejá iniciado **XAMPP** (Apache + MySQL) por si necesitás mostrarlo en `localhost/barberia_del_barrio/frontend/`.
   - Opcional: abrí `presentacion.html` → botón **PDF** → guardalo como respaldo.
4. **En la presentación:** recordá que la tecla **`N`** muestra/oculta tus notas rápidas abajo (usala para practicar; dejala apagada al presentar).

---

## 2. Guion Diapositiva por Diapositiva

*(No leas textual: usalo como guía para hablar natural y con seguridad.)*

### Diapositiva 1 — Portada *(30 seg)*
- *"Hola, hoy les voy a presentar **La Barbería del Barrio**, un sistema web full-stack pensado para digitalizar por completo la gestión de una barbería: reserva de turnos, avisos automáticos y tienda online de insumos."*
- *"Primero les cuento brevemente qué problema resuelve y cómo está armado a nivel técnico, y enseguida pasamos a la página funcionando en vivo."*

### Diapositiva 2 — El Problema y la Solución *(1 min)*
- *"En muchas barberías de barrio, los turnos todavía se manejan por WhatsApp o en un cuaderno. Eso interrumpe al barbero mientras trabaja, genera superposiciones de horarios y hace que las ventas de productos se lleven sin control de stock."*
- *"Con esta aplicación, el cliente puede autogestionar su turno 24/7 viendo solo horarios realmente libres, el sistema aplica las reglas del negocio automáticamente y además centraliza las notificaciones y la tienda con pagos integrados."*

### Diapositiva 3 — Dos Perfiles, Una Plataforma *(1 min)*
- *"El sistema separa la experiencia en dos roles bien definidos:"*
  - *"Por un lado, el **Cliente** puede registrarse, reservar turnos eligiendo barbero y uno o varios servicios, consultar su historial, calificar con estrellas, ver avisos y correos recibidos, y comprar productos en la tienda."*
  - *"Por otro lado, el **Administrador** tiene su agenda diaria para confirmar, completar o cancelar turnos, puede cargar **turnos fijos semanales**, administrar peluqueros, servicios, stock de insumos, pedidos y hasta personalizar el logo, la galería de trabajos, el correo SMTP y Mercado Pago desde el mismo panel."*

### Diapositiva 4 — Arquitectura y Despliegue en Producción *(1 min)*
- *"A nivel técnico, el proyecto está desacoplado y funcionando en la nube:"*
  - *"El **Frontend** es una SPA hecha con **Vue.js 3, Vue Router, Tailwind CSS y Axios**, desplegada en **Vercel**, usable tanto en PC como en celular."*
  - *"Se comunica vía API REST en formato JSON (con CORS y autenticación por **JWT**) contra un **Backend en PHP 8 con Slim Framework 4** alojado en **Alwaysdata**."*
  - *"El backend se conecta a **MySQL / MariaDB** usando **PDO** y se integra con **Mercado Pago** (incluyendo webhooks) y envío de **correos SMTP**."*
  - *"Además, el proyecto detecta automáticamente si corre en local (XAMPP) o en producción sin tener que cambiar código."*

### Diapositiva 5 — Arquitectura en Capas (Clean Architecture) *(1 min)*
- *"Para que el backend sea ordenado y mantenible, no mezclé lógica con vistas ni scripts sueltos. Usé una **arquitectura en 4 capas** con autoload PSR-4 e inyección de dependencias:"*
  - **Presentation:** controladores HTTP (`AuthController`, `TurnoController`, `CatalogoController`, `TiendaController`) y el `JwtMiddleware` que protege todas las rutas privadas.
  - **Application:** los servicios con la lógica de negocio (`TurnoService`, `AuthService`, `MercadoPagoService`, `EmailService`).
  - **Domain:** las entidades puras del negocio (`Usuario`, `Peluquero`, `Servicio`, `Turno`).
  - **Infrastructure:** repositorios y conexión PDO a MySQL.
- *"Esto permite cambiar una regla de negocio o un medio de pago sin romper el resto del sistema."*

### Diapositiva 6 — Modelo de Datos, Reglas y Seguridad *(45 seg)*
- *"La base de datos está normalizada en InnoDB con tablas relacionales para usuarios, roles, peluqueros, servicios, turnos, productos y pedidos, incluyendo relaciones muchos-a-muchos (como `peluquero_servicio` y `turno_servicio`) más tablas para notificaciones, correos, turnos fijos y configuración."*
- *"Algo importante es que las **reglas de negocio se validan en el servidor**, no solo en pantalla: la barbería atiende de martes a sábado en franjas de 09:20 a 13:20 y de 15:20 a 20:00 cada 40 minutos, y siempre verifica que no haya superposición con otro turno ni con turnos fijos."*
- *"En seguridad usamos **bcrypt** para hashear contraseñas, **tokens JWT** para las rutas privadas y **consultas preparadas con PDO** para evitar SQL Injection."*

### Diapositiva 7 — Transición a Demo en Vivo *(15 seg)*
- *"Ahora sí, dejemos las diapositivas un momento y veamos todo esto funcionando en tiempo real."*
- Cambiá a la **Ventana del Cliente**.

---

## 3. Ruta Paso a Paso de la Demo en Vivo *(4 a 5 minutos)*

Seguí exactamente este orden para contar una historia coherente y mostrar lo mejor sin dar vueltas:

### Paso 1 — Vista Cliente: Reservar un Turno *(1 min)*
1. Mostrá brevemente la pantalla principal, la navegación clara y la galería de fotos / logo de la barbería.
2. Entrá a **Reservar**:
   - Elegí un **peluquero** y marcá uno o dos **servicios** (ej. Corte de pelo + Barba).
   - *Detalle para mencionar:* si elegís un domingo o lunes, mostrá o comentá que el sistema lo bloquea porque la barbería cierra esos días.
   - Elegí un día hábil (martes a sábado) y un horario disponible de los bloques de 40 min.
   - Confirmá la reserva.
3. Entrá a **Mis Turnos** (`/historial`) para mostrar que el turno ya quedó registrado con estado **Pendiente**.

### Paso 2 — Vista Admin (Ventana Incógnito): Agenda y Confirmación *(1 min)*
1. Cambiá a la ventana del **Administrador**.
2. Abrí **Agenda** (`/agenda-admin`):
   - Filtrá por el peluquero y la fecha que acabás de reservar → mostrá que el turno aparece inmediatamente.
   - Hacé clic en **Confirmar** (o cambiá el estado del turno).
   - Señalá brevemente la sección de **Turnos Fijos** (explicá que sirve para clientes habituales que vienen todos los martes/sábados a la misma hora).

### Paso 3 — Vuelta al Cliente: El efecto "Wow" (Avisos + Mails + Reseña) *(45 seg)*
1. Volvé a la ventana del **Cliente** (refrescá si hace falta).
2. Mostrá el **banner superior de "Nuevo Aviso"** y la **campanita de Avisos** con el contador.
3. Hacé clic en el botón flotante **"Mis Mails"** abajo a la derecha para mostrar el correo de confirmación registrado para el cliente (comentá que además el admin puede vincular un correo SMTP real).
4. Si tenés un turno en estado **Completado**, mostrá en **Mis Turnos** la calificación con estrellas y comentario.

### Paso 4 — Tienda Online + Mercado Pago + Ventas *(1 min)*
1. En la vista **Cliente**, entrá a **Tienda** (`/tienda`).
2. Agregá un producto al carrito y avanzá al pago:
   - Mostrá el flujo de pago con **Mercado Pago** (en modo Demo confirmás el pago al instante y se descuenta el stock automáticamente).
3. Cambiá a la ventana **Admin** → entrá a **Ventas** (`/admin-pedidos`):
   - Mostrá el pedido recién generado con su detalle y cómo el admin puede marcarlo como **Entregado**.

### Paso 5 — Gestión de Catálogo y Marca *(45 seg)*
1. En la ventana **Admin**, hacé un paneo rápido (sin necesidad de crear todo desde cero para no perder tiempo) por:
   - **Peluqueros** (`/gestion-peluqueros`): alta de barberos y asignación de servicios.
   - **Insumos** (`/admin-productos`): carga de productos con imagen y control de stock.
   - **Cargar Logo** en la barra superior y **Fotos Trabajos**: comentá que se guarda en base de datos para verse igual en PC y en celular.

---

## 4. Cierre — Diapositiva 8 *(45 seg)*

Volvé a `presentacion.html` y pasá a la **Diapositiva 8**:
- *"En resumen, logramos llevar **La Barbería del Barrio** a un sistema funcional y desplegado en producción, con arquitectura limpia, seguridad real y resolviendo tanto la gestión de turnos como la venta de insumos."*
- *"Como próximos pasos, la base quedó lista para sumar recordatorios automáticos por WhatsApp, un panel de estadísticas de ingresos y convertir el frontend en una PWA instalable."*
- *"Eso es todo por mi parte, ¡muchas gracias! Si tienen alguna pregunta técnica o funcional, con gusto la respondo."*

---

## 5. Preguntas Típicas del Profesor / Jurado (y cómo responderlas)

| Pregunta probable | Respuesta corta y segura |
| :--- | :--- |
| **¿Por qué usaste Vercel y Alwaysdata separados?** | Para desacoplar el frontend estático (SPA en Vue con CDN global rápido en Vercel) del backend PHP + MySQL (Alwaysdata). Además, así la API REST queda independiente y el día de mañana podría alimentar una app móvil sin reescribir el backend. |
| **¿Cómo evitás que dos clientes reserven el mismo horario?** | Antes de insertar el turno, `TurnoService` valida día hábil y franja horaria, y `TurnoRepository::verificarDisponibilidad` consulta en MySQL tanto turnos activos como turnos fijos para ese peluquero en ese rango horario. La validación está en el servidor, no solo en el frontend. |
| **¿Cómo manejás la seguridad y autenticación?** | Las contraseñas nunca se guardan en texto plano: se hashean con `password_hash` (bcrypt). Al iniciar sesión, `AuthService` emite un token **JWT** firmado (`firebase/php-jwt`) que el frontend envía en el header `Authorization: Bearer ...` y que `JwtMiddleware` verifica en todo el grupo `/api/privado`. Además, todas las queries usan **PDO con sentencias preparadas** para prevenir SQL Injection. |
| **¿Cómo funciona Mercado Pago si no cobran plata real ahora?** | `MercadoPagoService` soporta 3 modos configurables desde el panel admin: **Demo** (para pruebas/presentaciones sin credenciales reales), **Sandbox** (cuentas de prueba de MP) y **Producción** (con Access Token real y endpoint `/api/webhooks/mercadopago` para confirmar pagos). |
| **¿Por qué elegiste Slim 4 y Arquitectura en Capas en PHP?** | Slim 4 es liviano, sigue el estándar PSR-7 y me permitió construir una API REST limpia sin sobrecarga. Separar en `Presentation`, `Application`, `Domain` e `Infrastructure` mantiene las reglas de negocio aisladas de la base de datos y facilita escalar o testear cada capa. |
| **¿Cómo evitás que un cliente entre a rutas del administrador?** | Doble barrera: en el frontend Vue Router verifica `meta: { requiresAdmin: true }` para bloquear las vistas, y en el backend los controladores leen el `id_rol` directamente desde el payload del JWT firmado (no desde un parámetro que el usuario pueda falsificar). |
| **¿Qué fue lo más desafiante del proyecto?** | *(Elegí la que más te represente)*: integrar el despliegue desacoplado (CORS, rutas de imágenes subidas y configuración dual local/producción) o coordinar el flujo completo de notificaciones/correos y pagos con Mercado Pago entre ambos roles. |
