# Guía de Despliegue: Frontend en Vercel + Backend & MySQL en Alwaysdata

El proyecto ya quedó preparado para funcionar tanto en tu **XAMPP local** como separado en **Vercel (Frontend)** + **Alwaysdata (PHP + MySQL + Uploads)**.

---

## Parte 1: Subir el Backend y la Base de Datos a Alwaysdata

### 1. Crear la base de datos MySQL en Alwaysdata
1. Entrá al panel de Alwaysdata → **Databases → MySQL**.
2. Creá una base de datos nueva (por ejemplo `tuusuario_barberia`) y anotá:
   - **Host**: `mysql-tuusuario.alwaysdata.net`
   - **Base de datos**: `tuusuario_barberia`
   - **Usuario**: `tuusuario`
   - **Contraseña**: la contraseña de tu usuario MySQL de Alwaysdata.
3. Abrí **phpMyAdmin** desde el panel de Alwaysdata, seleccioná tu base `tuusuario_barberia` en el menú izquierdo, andá a **Importar** y subí el archivo **`database_alwaysdata.sql`**.

### 2. Subir los archivos del backend a Alwaysdata
Subí (por FTP/SFTP con FileZilla o desde el administrador de archivos / Git SSH de Alwaysdata) estos archivos y carpetas dentro de **`/www/`** (vaciando el `index.html` por defecto de Alwaysdata):
- `public/`
- `src/`
- `vendor/`
- `uploads/` *(con permisos de escritura para que se puedan subir fotos de productos)*
- `.htaccess`
- `composer.json`

*(No hace falta subir `frontend/`, `database.sql`, ni los archivos `test_*.php`.)*

### 3. Configurar la conexión a MySQL en Alwaysdata
Dentro de **`/www/`** en Alwaysdata, creá el archivo **`config.local.php`** (podés copiar `config.local.example.php` y renombrarlo) con tus datos reales:

```php
<?php
return [
    'DB_HOST' => 'mysql-tuusuario.alwaysdata.net',
    'DB_PORT' => '3306',
    'DB_NAME' => 'tuusuario_barberia',
    'DB_USER' => 'tuusuario',
    'DB_PASS' => 'TU_CONTRASEÑA_MYSQL',
    'FRONTEND_URL' => 'https://tu-proyecto.vercel.app',
    'CORS_ORIGIN' => '*'
];
```

### 4. Configurar el sitio en Alwaysdata
1. Andá a **Web → Sites** y editá el sitio por defecto (`tuusuario.alwaysdata.net`).
2. Verificá que:
   - **Type**: `PHP` (versión **PHP 8.2** o superior).
   - **Root directory**: `/www` *(o `/www/public`; el backend detecta ambos automáticamente)*.
   - **HTTPS / Force HTTPS**: activado.
3. Abrí en tu navegador `https://tuusuario.alwaysdata.net/` → debería responder:
   ```json
   {"success":true,"service":"La Barbería del Barrio API","status":"online"}
   ```
   Y `https://tuusuario.alwaysdata.net/api/tienda/productos` debería devolver el JSON de productos.

---

## Parte 2: Subir el Frontend a Vercel

### 1. Apuntar el Frontend a tu Backend de Alwaysdata
Antes de subir a Vercel, abrí **`frontend/config.js`** y poné la URL de tu Alwaysdata (sin barra `/` al final):

```js
window.APP_CONFIG = {
    BACKEND_URL: 'https://tuusuario.alwaysdata.net'
};
```

*(Tu XAMPP local sigue funcionando igual aunque completes `BACKEND_URL`, porque `app.js` detecta `localhost` automáticamente.)*

### 2. Desplegar en Vercel
- **Opción A (con GitHub — recomendada):**
  1. Subí el proyecto a un repositorio de GitHub.
  2. En [vercel.com](https://vercel.com) → **Add New → Project** → elegí tu repo.
  3. En **Root Directory**, hacé clic en **Edit** y elegí **`frontend`**.
  4. Framework Preset: **Other** (sin build command).
  5. Clic en **Deploy**.
- **Opción B (sin GitHub, desde la PC):**
  En una terminal dentro de la carpeta `frontend/`, ejecutá:
  ```bash
  npx vercel --prod
  ```

### 3. Probar todo
1. Abrí tu URL de Vercel (ej. `https://barberia-del-barrio.vercel.app`).
2. Probá iniciar sesión con tu cuenta admin, cargar un producto con foto, y hacer una compra de prueba en la Tienda.
3. Cuando tengas tu URL final de Vercel, actualizá `'FRONTEND_URL'` en el `config.local.php` de Alwaysdata (eso asegura que Mercado Pago redirija bien al volver del pago).
