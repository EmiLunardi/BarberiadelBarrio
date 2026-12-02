// 1. Configuración de Axios
const { createApp, ref, onMounted, watch } = Vue;
const { createRouter, createWebHashHistory } = VueRouter;

// Configuración base de Axios (Detecta XAMPP local o Backend en Alwaysdata desde config.js)
const esLocalXampp = ['localhost', '127.0.0.1'].includes(window.location.hostname)
    || window.location.pathname.startsWith('/barberia_del_barrio');
const BACKEND_BASE = esLocalXampp
    ? '/barberia_del_barrio'
    : (window.APP_CONFIG?.BACKEND_URL || '').replace(/\/+$/, '');

const api = axios.create({
    baseURL: BACKEND_BASE + '/api'
});

const assetUrl = (path) => {
    if (!path) return '';
    if (/^https?:\/\//i.test(path) || path.startsWith('data:')) return path;
    return BACKEND_BASE + '/' + String(path).replace(/^\/+/, '');
};

const INTERVALO_TURNO_MIN = 40;
const FRANJAS_HORARIAS = [
    { inicio: 9 * 60 + 20, fin: 13 * 60 + 20 },  // 09:20 a 13:20
    { inicio: 15 * 60 + 20, fin: 20 * 60 }       // 15:20 a 20:00
];

const generarListaHorarios = (intervaloMin = INTERVALO_TURNO_MIN) => {
    const horarios = [];
    for (const franja of FRANJAS_HORARIAS) {
        for (let min = franja.inicio; min <= franja.fin; min += intervaloMin) {
            const h = String(Math.floor(min / 60)).padStart(2, '0');
            const m = String(min % 60).padStart(2, '0');
            horarios.push(`${h}:${m}`);
        }
    }
    return horarios;
};

// Estado reactivo global para el logo de la barbería
const globalLogoUrl = ref(localStorage.getItem('barberia_del_barrio_logo') || '');

// Helper para saber si el JWT guardado está vigente
function isTokenValid(token) {
    if (!token) return false;
    try {
        const parts = token.split('.');
        if (parts.length !== 3) return false;
        const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
        if (payload.exp && Date.now() >= payload.exp * 1000) return false;
        return true;
    } catch (e) {
        return false;
    }
}

let sesionExpiradaManejada = false;
function cerrarSesionPorExpiracion() {
    if (sesionExpiradaManejada) return;
    sesionExpiradaManejada = true;
    localStorage.removeItem('jwt_token');
    localStorage.removeItem('user');
    window.dispatchEvent(new Event('auth-change'));
    if (window.location.hash !== '#/login') {
        alert('Tu sesión expiró. Por favor, iniciá sesión nuevamente.');
        window.location.hash = '#/login';
    }
    setTimeout(() => { sesionExpiradaManejada = false; }, 1500);
}

// Interceptor para inyectar el Token JWT en cada petición
api.interceptors.request.use(config => {
    const token = localStorage.getItem('jwt_token');
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

// Interceptor para detectar sesión expirada (401) automáticamente
api.interceptors.response.use(
    response => response,
    error => {
        if (error.response && error.response.status === 401 && localStorage.getItem('jwt_token')) {
            cerrarSesionPorExpiracion();
        }
        return Promise.reject(error);
    }
);

// --- COMPONENTES VUE ---

// 1. Componente: Inicio / Home
const Home = {
    setup() {
        const user = JSON.parse(localStorage.getItem('user') || '{}');
        const isAdmin = user.id_rol === 1;
        return { logoUrl: globalLogoUrl, isAdmin };
    },
    template: `
        <div class="text-center py-14 px-4 bg-white border border-blue-600/40 rounded-xl shadow-2xl max-w-3xl mx-auto mt-6">
            <div v-if="logoUrl" class="mb-6 flex justify-center">
                <img :src="logoUrl" alt="Logo La Barbería del Barrio" class="h-32 w-32 object-contain rounded-full border-4 border-blue-600 bg-white p-1 shadow-lg">
            </div>
            <h2 class="text-4xl md:text-5xl font-extrabold mb-4 text-black tracking-wide">
                Bienvenidos a la <span class="text-blue-600">Barbería del Barrio</span>
            </h2>
            <template v-if="!isAdmin">
                <p class="text-xl text-black/90 mb-8">Reserva tu turno online de forma rápida y sencilla.</p>
                <router-link to="/reservar" class="inline-block bg-blue-600 hover:bg-blue-700 text-white px-8 py-3.5 rounded-lg font-bold text-lg shadow-lg border border-blue-500 transition-colors">
                    Reservar Turno Ahora
                </router-link>
            </template>
            <template v-else>
                <p class="text-xl text-black/90 mb-8">Panel de Administración de la Barbería.</p>
                <div class="flex flex-wrap justify-center gap-4">
                    <router-link to="/agenda-admin" class="inline-block bg-blue-600 hover:bg-blue-700 text-white px-6 py-3 rounded-lg font-bold text-lg shadow-lg border border-blue-500 transition-colors">
                        Ver Agenda
                    </router-link>
                    <router-link to="/reservar" class="inline-block bg-white hover:bg-blue-600 text-black hover:text-white px-6 py-3 rounded-lg font-bold text-lg shadow-lg border border-blue-600 transition-colors">
                        &#x1F4F7; Cargar Fotos de Trabajos
                    </router-link>
                </div>
            </template>
        </div>
    `
};

// 2. Componente: Login
const Login = {
    template: `
        <div class="max-w-md mx-auto bg-white text-black p-8 rounded-lg shadow-xl border border-blue-600/50 mt-6">
            <div v-if="logoUrl" class="mb-4 flex justify-center">
                <img :src="logoUrl" alt="Logo La Barbería del Barrio" class="h-24 w-24 object-contain rounded-full border-4 border-blue-600 bg-white p-1 shadow-md">
            </div>
            <h2 class="text-2xl font-bold mb-6 text-center text-black border-b border-blue-600/40 pb-3">Iniciar Sesión</h2>
            <div v-if="error" class="bg-blue-50 border border-blue-600 text-black p-3 rounded mb-4">{{ error }}</div>
            <form @submit.prevent="login">
                <div class="mb-4">
                    <label class="block text-black font-semibold mb-2">Email</label>
                    <input v-model="form.email" type="email" required class="w-full border border-blue-600/50 bg-white text-black p-2.5 rounded focus:outline-none focus:ring-2 focus:ring-blue-600">
                </div>
                <div class="mb-6">
                    <label class="block text-black font-semibold mb-2">Contraseña</label>
                    <div class="relative">
                        <input v-model="form.password" :type="mostrarPassword ? 'text' : 'password'" required class="w-full border border-blue-600/50 bg-white text-black p-2.5 pr-11 rounded focus:outline-none focus:ring-2 focus:ring-blue-600">
                        <button type="button" @click="mostrarPassword = !mostrarPassword" :title="mostrarPassword ? 'Ocultar contraseña' : 'Ver contraseña'" :aria-label="mostrarPassword ? 'Ocultar contraseña' : 'Ver contraseña'" class="absolute inset-y-0 right-0 flex items-center px-3 text-gray-500 hover:text-blue-600 focus:outline-none cursor-pointer">
                            <svg v-if="!mostrarPassword" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.8" stroke="currentColor" class="w-5 h-5">
                                <path stroke-linecap="round" stroke-linejoin="round" d="M2.036 12.322a1.012 1.012 0 0 1 0-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178Z" />
                                <path stroke-linecap="round" stroke-linejoin="round" d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
                            </svg>
                            <svg v-else xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.8" stroke="currentColor" class="w-5 h-5">
                                <path stroke-linecap="round" stroke-linejoin="round" d="M3.98 8.223A10.477 10.477 0 0 0 1.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.451 10.451 0 0 1 12 4.5c4.756 0 8.773 3.162 10.065 7.498a10.522 10.522 0 0 1-4.293 5.774M6.228 6.228 3 3m3.228 3.228 3.65 3.65m7.894 7.894L21 21m-3.228-3.228-3.65-3.65m0 0a3 3 0 1 0-4.243-4.243m4.242 4.242L9.88 9.88" />
                            </svg>
                        </button>
                    </div>
                </div>
                <button type="submit" class="w-full bg-blue-600 text-white font-bold py-2.5 rounded hover:bg-blue-700 transition-colors shadow-md" :disabled="loading">
                    {{ loading ? 'Ingresando...' : 'Entrar' }}
                </button>
            </form>
            <p class="text-center text-sm text-black/80 mt-5">
                ¿No tenés cuenta? <router-link to="/registro" class="text-blue-600 font-bold hover:underline">Registrate acá</router-link>
            </p>
        </div>
    `,
    setup() {
        const form = ref({ email: '', password: '' });
        const mostrarPassword = ref(false);
        const error = ref('');
        const loading = ref(false);
        const router = VueRouter.useRouter();

        const login = async () => {
            error.value = '';
            loading.value = true;
            try {
                const res = await api.post('/login', form.value);
                localStorage.setItem('jwt_token', res.data.token);
                localStorage.setItem('user', JSON.stringify(res.data.usuario));
                window.dispatchEvent(new Event('auth-change'));
                router.push('/');
            } catch (err) {
                error.value = err.response?.data?.message || 'Error al iniciar sesión';
            } finally {
                loading.value = false;
            }
        };

        return { form, mostrarPassword, login, error, loading, logoUrl: globalLogoUrl };
    }
};

// 3. Componente: Registro (Avisos de Confirmación y Cancelación al Email)
const Registro = {
    template: `
        <div class="max-w-md mx-auto bg-white text-black p-8 rounded-lg shadow-xl border border-blue-600/50">
            <h2 class="text-2xl font-bold mb-6 text-center text-black border-b border-blue-600/40 pb-3">Crear Cuenta</h2>
            <div v-if="error" class="bg-blue-50 border border-blue-600 text-black p-3 rounded mb-4 text-sm">{{ error }}</div>

            <form @submit.prevent="registrar">
                <div class="mb-4">
                    <label class="block text-black font-semibold mb-2">Nombre Completo *</label>
                    <input v-model="form.nombre" type="text" required class="w-full border border-blue-600/50 bg-white text-black p-2.5 rounded focus:outline-none focus:ring-2 focus:ring-blue-600">
                </div>
                <div class="mb-4">
                    <label class="block text-black font-semibold mb-2">Email (recibirás aquí la confirmación de tus turnos) *</label>
                    <input v-model="form.email" type="email" required placeholder="tuemail@gmail.com" class="w-full border border-blue-600/50 bg-white text-black p-2.5 rounded focus:outline-none focus:ring-2 focus:ring-blue-600">
                </div>
                <div class="mb-4">
                    <label class="block text-black font-semibold mb-2">Teléfono (Opcional)</label>
                    <input v-model="form.telefono" type="tel" placeholder="Ej: 1123456789" class="w-full border border-blue-600/50 bg-white text-black p-2.5 rounded focus:outline-none focus:ring-2 focus:ring-blue-600">
                </div>
                <div class="mb-6">
                    <label class="block text-black font-semibold mb-2">Contraseña *</label>
                    <div class="relative">
                        <input v-model="form.password" :type="mostrarPassword ? 'text' : 'password'" required class="w-full border border-blue-600/50 bg-white text-black p-2.5 pr-11 rounded focus:outline-none focus:ring-2 focus:ring-blue-600">
                        <button type="button" @click="mostrarPassword = !mostrarPassword" :title="mostrarPassword ? 'Ocultar contraseña' : 'Ver contraseña'" :aria-label="mostrarPassword ? 'Ocultar contraseña' : 'Ver contraseña'" class="absolute inset-y-0 right-0 flex items-center px-3 text-gray-500 hover:text-blue-600 focus:outline-none cursor-pointer">
                            <svg v-if="!mostrarPassword" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.8" stroke="currentColor" class="w-5 h-5">
                                <path stroke-linecap="round" stroke-linejoin="round" d="M2.036 12.322a1.012 1.012 0 0 1 0-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178Z" />
                                <path stroke-linecap="round" stroke-linejoin="round" d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
                            </svg>
                            <svg v-else xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.8" stroke="currentColor" class="w-5 h-5">
                                <path stroke-linecap="round" stroke-linejoin="round" d="M3.98 8.223A10.477 10.477 0 0 0 1.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.451 10.451 0 0 1 12 4.5c4.756 0 8.773 3.162 10.065 7.498a10.522 10.522 0 0 1-4.293 5.774M6.228 6.228 3 3m3.228 3.228 3.65 3.65m7.894 7.894L21 21m-3.228-3.228-3.65-3.65m0 0a3 3 0 1 0-4.243-4.243m4.242 4.242L9.88 9.88" />
                            </svg>
                        </button>
                    </div>
                </div>
                <button type="submit" class="w-full bg-blue-600 text-white font-bold py-2.5 rounded hover:bg-blue-700 transition-colors shadow-md disabled:opacity-50" :disabled="loading">
                    {{ loading ? 'Registrando...' : 'Registrarse' }}
                </button>
            </form>
        </div>
    `,
    setup() {
        const form = ref({ nombre: '', email: '', password: '', telefono: '' });
        const mostrarPassword = ref(false);
        const error = ref('');
        const loading = ref(false);
        const router = VueRouter.useRouter();

        const registrar = async () => {
            error.value = '';
            loading.value = true;
            try {
                await api.post('/registro', form.value);
                alert('¡Cuenta creada con éxito! Recibirás por mail las confirmaciones o cancelaciones de tus turnos.');
                router.push('/login');
            } catch (err) {
                error.value = err.response?.data?.message || 'Error en el registro';
            } finally {
                loading.value = false;
            }
        };

        return { form, mostrarPassword, registrar, error, loading };
    }
};

// 4. Componente: Reservar Turno (Para Cliente: Reserva + Galería | Para Admin: Solo Cargar Imágenes)
const Reservar = {
    template: `
        <div class="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            
            <!-- COSTADO IZQUIERDO: Cuadro de Reservar un Turno (SOLO CLIENTES) -->
            <div v-if="!isAdmin" class="lg:col-span-7 bg-white text-black p-8 rounded-lg shadow-xl border border-blue-600/50">
                <h2 class="text-2xl font-bold mb-6 text-black border-b border-blue-600/40 pb-3">Reservar un Turno</h2>
                <div v-if="success" class="bg-blue-50 border-2 border-blue-600 text-black p-6 rounded mb-6 text-center font-bold">
                    ¡Turno reservado con éxito!
                    <br><br>
                    <router-link to="/historial" class="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded text-sm font-bold inline-block">Ver mis turnos</router-link>
                </div>
                <div v-if="error" class="bg-blue-50 border border-blue-600 text-black p-3 rounded mb-4">{{ error }}</div>
                
                <form v-if="!success" @submit.prevent="reservar">
                    <!-- Elegir Peluquero -->
                    <div class="flex flex-col md:flex-row gap-4 mb-6">
                        <div class="w-full md:w-1/2">
                            <label class="block text-black mb-2 font-bold">1. Peluquero</label>
                            <select v-model="form.id_peluquero" required class="w-full border border-blue-600/50 bg-white text-black p-2.5 rounded">
                                <option value="" disabled>Seleccione un peluquero...</option>
                                <option v-for="p in peluqueros" :key="p.id_peluquero" :value="p.id_peluquero">{{ p.nombre }}</option>
                            </select>
                        </div>

                        <!-- Elegir Servicio -->
                        <div class="w-full md:w-1/2">
                            <label class="block text-black mb-2 font-bold">2. Servicio/s</label>
                            <div v-if="servicios.length === 0" class="text-black/80 text-sm mt-2">
                                Seleccione un peluquero primero.
                            </div>
                            <div v-else class="w-full border border-blue-600/50 bg-white text-black p-3 rounded max-h-40 overflow-y-auto space-y-2">
                                <label v-for="s in servicios" :key="s.id_servicio" class="flex items-center space-x-2 cursor-pointer text-black">
                                    <input type="checkbox" :value="s.id_servicio" v-model="form.id_servicios" @change="calcularHoraFin" class="accent-blue-600">
                                    <span class="text-sm text-black">{{ s.nombre }} ($\{{ s.precio_base }} - {{ s.duracion_minutos }} min)</span>
                                </label>
                            </div>
                        </div>
                    </div>

                    <!-- Elegir Fecha (Calendario Martes a Sábado) y Hora -->
                    <div class="mb-6">
                        <div class="flex items-center justify-between mb-2">
                            <label class="block text-black font-bold">3. Fecha</label>
                            <span class="text-xs font-semibold text-blue-600 bg-blue-50 border border-blue-600/30 px-2.5 py-0.5 rounded-full">
                                Martes a Sábado · Dom y Lun cerrado
                            </span>
                        </div>

                        <div class="border border-blue-600/50 rounded-lg bg-white p-3.5 shadow-sm">
                            <!-- Navegación de mes -->
                            <div class="flex items-center justify-between mb-3">
                                <button type="button" @click="mesAnterior" :disabled="!puedeIrMesAnterior"
                                    class="px-3 py-1 rounded border border-blue-600/40 text-black font-bold hover:bg-blue-50 disabled:opacity-30 disabled:cursor-not-allowed transition-colors">
                                    &#10094;
                                </button>
                                <span class="font-extrabold text-black capitalize">{{ nombreMesAnio }}</span>
                                <button type="button" @click="mesSiguiente"
                                    class="px-3 py-1 rounded border border-blue-600/40 text-black font-bold hover:bg-blue-50 transition-colors">
                                    &#10095;
                                </button>
                            </div>

                            <!-- Encabezado de días hábiles (sin Domingo ni Lunes) -->
                            <div class="grid grid-cols-5 gap-1.5 text-center text-xs font-bold text-blue-600 mb-2">
                                <div>Mar</div>
                                <div>Mié</div>
                                <div>Jue</div>
                                <div>Vie</div>
                                <div>Sáb</div>
                            </div>

                            <!-- Grilla de días (solo Martes a Sábado) -->
                            <div class="grid grid-cols-5 gap-1.5">
                                <template v-for="(celda, idx) in celdasCalendario" :key="idx">
                                    <div v-if="celda.vacia" class="h-10"></div>
                                    <button v-else type="button"
                                        :disabled="celda.pasado"
                                        @click="seleccionarFecha(celda.iso)"
                                        class="h-10 rounded-lg font-bold text-sm transition-all border"
                                        :class="form.fecha === celda.iso
                                            ? 'bg-blue-600 text-white border-blue-700 shadow-md scale-[1.03]'
                                            : (celda.pasado
                                                ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed line-through'
                                                : 'bg-white text-black border-gray-200 hover:border-blue-600 hover:bg-blue-50 cursor-pointer')">
                                        {{ celda.dia }}
                                    </button>
                                </template>
                            </div>

                            <div class="mt-3 pt-2.5 border-t border-gray-200 text-xs text-black/80 flex items-center justify-between">
                                <span v-if="form.fecha">
                                    Seleccionada: <strong class="text-blue-600">{{ fechaSeleccionadaTexto }}</strong>
                                </span>
                                <span v-else class="text-black/60">Tocá un día disponible en el calendario.</span>
                            </div>
                        </div>
                    </div>

                    <div class="mb-6">
                        <label class="block text-black mb-2 font-bold">4. Hora</label>
                        <select v-model="form.hora_inicio" required class="w-full border border-blue-600/50 bg-white text-black p-2.5 rounded" @change="calcularHoraFin" :disabled="!form.fecha">
                            <option value="" disabled>{{ form.fecha ? 'Seleccione horario...' : 'Primero elegí una fecha en el calendario...' }}</option>
                            <option v-for="hora in horariosDisponibles" :key="hora" :value="hora">{{ hora }}</option>
                        </select>
                    </div>

                    <button type="submit" class="w-full bg-blue-600 text-white font-bold py-3 rounded hover:bg-blue-700 transition-colors shadow-lg" :disabled="loading">
                        {{ loading ? 'Procesando...' : 'Confirmar Reserva' }}
                    </button>
                </form>
            </div>

            <!-- COSTADO DERECHO (para Cliente) o CENTRADO (para Admin): Carrusel Automático de Fotos de Trabajos -->
            <div :class="isAdmin ? 'lg:col-span-6 lg:col-start-4' : 'lg:col-span-5'" class="bg-white text-black p-6 rounded-lg shadow-xl border border-blue-600/50 flex flex-col">
                <div class="flex justify-between items-center mb-4 border-b border-blue-600/40 pb-3 gap-2 flex-wrap">
                    <h2 class="text-xl font-bold text-black">Trabajos Realizados</h2>
                    <label v-if="isAdmin" class="cursor-pointer bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 rounded text-xs font-bold transition-colors shadow flex items-center gap-1">
                        <span>&#x1F4F7; Cargar Fotos</span>
                        <input type="file" accept="image/*" multiple class="hidden" @change="subirFotosTrabajos">
                    </label>
                </div>

                <!-- Visor del Carrusel -->
                <div v-if="fotosTrabajos.length > 0" class="relative w-full h-80 sm:h-96 bg-gray-100 rounded-lg overflow-hidden border border-gray-300 group">
                    <img :src="fotosTrabajos[indiceFotoActual]" alt="Trabajo de barbería" class="w-full h-full object-cover transition-all duration-500">
                    
                    <!-- Botón para borrar la foto actual (SOLO ADMIN) -->
                    <button v-if="isAdmin" type="button" @click="eliminarFotoTrabajo(indiceFotoActual)" class="absolute top-3 right-3 bg-blue-600 hover:bg-blue-700 text-white border border-white/60 px-2.5 py-1 rounded text-xs font-bold transition-colors" title="Eliminar esta foto">
                        &#x1F5D1; Quitar
                    </button>

                    <!-- Flechas Anterior / Siguiente -->
                    <button v-if="fotosTrabajos.length > 1" type="button" @click="fotoAnterior" class="absolute left-2 top-1/2 -translate-y-1/2 bg-blue-600/80 hover:bg-blue-700 text-white w-9 h-9 rounded-full flex items-center justify-center font-bold text-lg transition-colors">
                        &#10094;
                    </button>
                    <button v-if="fotosTrabajos.length > 1" type="button" @click="fotoSiguiente" class="absolute right-2 top-1/2 -translate-y-1/2 bg-blue-600/80 hover:bg-blue-700 text-white w-9 h-9 rounded-full flex items-center justify-center font-bold text-lg transition-colors">
                        &#10095;
                    </button>

                    <!-- Indicadores inferiores -->
                    <div class="absolute bottom-3 inset-x-0 flex justify-center items-center gap-2">
                        <span v-for="(foto, idx) in fotosTrabajos" :key="idx" @click="indiceFotoActual = idx"
                            class="h-2.5 rounded-full cursor-pointer transition-all"
                            :class="indiceFotoActual === idx ? 'w-7 bg-blue-600' : 'w-2.5 bg-white/80 hover:bg-white'">
                        </span>
                    </div>
                </div>

                <!-- Estado vacío cuando todavía no se cargaron fotos -->
                <div v-else class="w-full h-80 sm:h-96 bg-gray-50 border-2 border-dashed border-blue-600/50 rounded-lg flex flex-col items-center justify-center p-6 text-center">
                    <span class="text-4xl mb-3">&#x1F4F8;</span>
                    <p class="font-bold text-black mb-1">Galería de Cortes y Trabajos</p>
                    <template v-if="isAdmin">
                        <p class="text-sm text-black/80 mb-4">Subí fotos de los cortes de los peluqueros para que se vayan pasando automáticamente.</p>
                        <label class="cursor-pointer bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded font-bold text-sm transition-colors shadow">
                            + Seleccionar Fotos
                            <input type="file" accept="image/*" multiple class="hidden" @change="subirFotosTrabajos">
                        </label>
                    </template>
                    <p v-else class="text-sm text-black/80">Próximamente fotos de nuestros cortes y trabajos.</p>
                </div>

                <p v-if="fotosTrabajos.length > 0" class="text-xs text-black/80 text-center mt-3">
                    Mostrando foto {{ indiceFotoActual + 1 }} de {{ fotosTrabajos.length }}
                </p>
            </div>
        </div>
    `,
    setup() {
        const { onUnmounted, computed } = Vue;
        const peluqueros = ref([]);
        const servicios = ref([]);
        const todosLosServicios = ref([]);
        const horariosDisponibles = ref([]);
        const todosLosHorarios = ref([]);

        // Calendario personalizado (solo Martes a Sábado; oculta Domingos y Lunes)
        const ahora = new Date();
        const hoyIso = `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, '0')}-${String(ahora.getDate()).padStart(2, '0')}`;
        const mesCalendario = ref(ahora.getMonth());
        const anioCalendario = ref(ahora.getFullYear());

        const nombresMeses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
        const nombresDias = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

        const nombreMesAnio = computed(() => `${nombresMeses[mesCalendario.value]} ${anioCalendario.value}`);

        const puedeIrMesAnterior = computed(() => {
            return anioCalendario.value > ahora.getFullYear()
                || (anioCalendario.value === ahora.getFullYear() && mesCalendario.value > ahora.getMonth());
        });

        const mesAnterior = () => {
            if (!puedeIrMesAnterior.value) return;
            if (mesCalendario.value === 0) {
                mesCalendario.value = 11;
                anioCalendario.value -= 1;
            } else {
                mesCalendario.value -= 1;
            }
        };

        const mesSiguiente = () => {
            if (mesCalendario.value === 11) {
                mesCalendario.value = 0;
                anioCalendario.value += 1;
            } else {
                mesCalendario.value += 1;
            }
        };

        const celdasCalendario = computed(() => {
            const year = anioCalendario.value;
            const month = mesCalendario.value;
            const ultimoDia = new Date(year, month + 1, 0).getDate();
            const celdas = [];
            let primerDiaHabilAgregado = false;

            for (let d = 1; d <= ultimoDia; d++) {
                const fechaObj = new Date(year, month, d);
                const dow = fechaObj.getDay(); // 0=Dom, 1=Lun, 2=Mar..6=Sab
                if (dow === 0 || dow === 1) continue; // Excluir domingos y lunes

                if (!primerDiaHabilAgregado) {
                    const offset = dow - 2; // Mar=0, Mie=1, Jue=2, Vie=3, Sab=4
                    for (let i = 0; i < offset; i++) {
                        celdas.push({ vacia: true });
                    }
                    primerDiaHabilAgregado = true;
                }

                const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
                celdas.push({
                    vacia: false,
                    dia: d,
                    iso,
                    pasado: iso < hoyIso
                });
            }
            return celdas;
        });

        // Si ya no quedan días hábiles futuros en el mes actual (ej. domingo fin de mes), avanzar al mes siguiente
        if (celdasCalendario.value.every(c => c.vacia || c.pasado)) {
            mesSiguiente();
        }

        // Galería de fotos de trabajos con auto-carrusel
        const STORAGE_FOTOS_KEY = 'barberia_del_barrio_trabajos_fotos';
        const fotosTrabajos = ref(JSON.parse(localStorage.getItem(STORAGE_FOTOS_KEY) || '[]'));
        const indiceFotoActual = ref(0);
        let carruselTimer = null;

        const iniciarCarrusel = () => {
            if (carruselTimer) clearInterval(carruselTimer);
            carruselTimer = setInterval(() => {
                if (fotosTrabajos.value.length > 1) {
                    indiceFotoActual.value = (indiceFotoActual.value + 1) % fotosTrabajos.value.length;
                }
            }, 3500);
        };

        const fotoSiguiente = () => {
            if (fotosTrabajos.value.length > 0) {
                indiceFotoActual.value = (indiceFotoActual.value + 1) % fotosTrabajos.value.length;
                iniciarCarrusel();
            }
        };

        const fotoAnterior = () => {
            if (fotosTrabajos.value.length > 0) {
                indiceFotoActual.value = (indiceFotoActual.value - 1 + fotosTrabajos.value.length) % fotosTrabajos.value.length;
                iniciarCarrusel();
            }
        };

        const comprimirImagen = (file) => {
            return new Promise((resolve) => {
                const reader = new FileReader();
                reader.onload = (e) => {
                    const img = new Image();
                    img.onload = () => {
                        const canvas = document.createElement('canvas');
                        const maxDim = 900;
                        let w = img.width;
                        let h = img.height;
                        if (w > maxDim || h > maxDim) {
                            if (w > h) {
                                h = Math.round((h * maxDim) / w);
                                w = maxDim;
                            } else {
                                w = Math.round((w * maxDim) / h);
                                h = maxDim;
                            }
                        }
                        canvas.width = w;
                        canvas.height = h;
                        const ctx = canvas.getContext('2d');
                        ctx.drawImage(img, 0, 0, w, h);
                        resolve(canvas.toDataURL('image/jpeg', 0.82));
                    };
                    img.src = e.target.result;
                };
                reader.readAsDataURL(file);
            });
        };

        const subirFotosTrabajos = async (e) => {
            const files = Array.from(e.target.files || []);
            if (!files.length) return;
            for (const f of files) {
                const dataUrl = await comprimirImagen(f);
                fotosTrabajos.value.push(dataUrl);
            }
            localStorage.setItem(STORAGE_FOTOS_KEY, JSON.stringify(fotosTrabajos.value));
            try { await api.post('/privado/apariencia', { fotos: fotosTrabajos.value }); } catch (err) {}
            indiceFotoActual.value = fotosTrabajos.value.length - 1;
            iniciarCarrusel();
            e.target.value = '';
        };

        const eliminarFotoTrabajo = async (idx) => {
            fotosTrabajos.value.splice(idx, 1);
            localStorage.setItem(STORAGE_FOTOS_KEY, JSON.stringify(fotosTrabajos.value));
            try { await api.post('/privado/apariencia', { fotos: fotosTrabajos.value }); } catch (err) {}
            if (indiceFotoActual.value >= fotosTrabajos.value.length) {
                indiceFotoActual.value = Math.max(0, fotosTrabajos.value.length - 1);
            }
        };
        
        const user = JSON.parse(localStorage.getItem('user') || '{}');
        const isAdmin = user.id_rol === 1;
        
        const form = ref({
            id_usuario: user.id_usuario,
            id_peluquero: '',
            id_servicios: [],
            fecha: '',
            hora_inicio: '',
            hora_fin: '00:00:00'
        });

        const error = ref('');
        const success = ref(false);
        const loading = ref(false);

        const generarHorarios = () => {
            const horarios = generarListaHorarios();
            todosLosHorarios.value = horarios;
            horariosDisponibles.value = [...horarios];
        };

        // Cargar catálogos al montar
        onMounted(async () => {
            generarHorarios();
            iniciarCarrusel();
            try {
                const resAp = await api.get('/apariencia');
                if (Array.isArray(resAp.data?.fotos) && resAp.data.fotos.length > 0) {
                    fotosTrabajos.value = resAp.data.fotos;
                    localStorage.setItem(STORAGE_FOTOS_KEY, JSON.stringify(fotosTrabajos.value));
                } else if (fotosTrabajos.value.length > 0 && isAdmin) {
                    await api.post('/privado/apariencia', { fotos: fotosTrabajos.value });
                }
            } catch (err) {}
            try {
                const [resP, resS] = await Promise.all([
                    api.get('/peluqueros'),
                    api.get('/servicios')
                ]);
                peluqueros.value = resP.data.data;
                todosLosServicios.value = resS.data.data;
            } catch (err) {
                console.error("Error al cargar catálogos");
            }
        });

        onUnmounted(() => {
            if (carruselTimer) clearInterval(carruselTimer);
        });

        const actualizarHorarios = async () => {
            if (!form.value.id_peluquero || !form.value.fecha) {
                horariosDisponibles.value = [...todosLosHorarios.value];
                return;
            }
            
            try {
                const res = await api.get(`/privado/agenda/${form.value.id_peluquero}?fecha=${form.value.fecha}&_t=${Date.now()}`);
                const turnosOcupados = res.data.data.filter(t => t.estado === 'Pendiente' || t.estado === 'Confirmado' || t.estado === 'Fijo' || Number(t.es_fijo) === 1);
                
                let duracionTotal = 0;
                if (form.value.id_servicios && form.value.id_servicios.length > 0) {
                    form.value.id_servicios.forEach(id => {
                        const serv = todosLosServicios.value.find(s => s.id_servicio === id);
                        if (serv) duracionTotal += Number(serv.duracion_minutos || 0);
                    });
                }
                if (duracionTotal === 0) duracionTotal = INTERVALO_TURNO_MIN;

                horariosDisponibles.value = todosLosHorarios.value.filter(hora => {
                    const [h, m] = hora.split(':').map(Number);
                    const minStartTurnoPropuesto = h * 60 + m;
                    const minEndTurnoPropuesto = minStartTurnoPropuesto + duracionTotal;
                    
                    for (let t of turnosOcupados) {
                        const [thStart, tmStart] = t.hora_inicio.substring(0, 5).split(':').map(Number);
                        const [thEnd, tmEnd] = t.hora_fin.substring(0, 5).split(':').map(Number);
                        const minStart = thStart * 60 + tmStart;
                        const minEnd = thEnd * 60 + tmEnd;
                        
                        if (minStartTurnoPropuesto < minEnd && minEndTurnoPropuesto > minStart) {
                            return false;
                        }
                    }
                    return true;
                });
                
                if (form.value.hora_inicio && !horariosDisponibles.value.includes(form.value.hora_inicio)) {
                    form.value.hora_inicio = '';
                }
            } catch (err) {
                console.error("Error al verificar disponibilidad de horarios");
            }
        };

        watch(() => form.value.id_peluquero, () => {
            form.value.id_servicios = [];
            const peluqueroSeleccionado = peluqueros.value.find(p => p.id_peluquero === form.value.id_peluquero);
            if (peluqueroSeleccionado && peluqueroSeleccionado?.servicios) {
                servicios.value = todosLosServicios.value.filter(s => peluqueroSeleccionado?.servicios.includes(s.id_servicio));
            } else {
                servicios.value = [];
            }
        });

        watch(() => [form.value.id_peluquero, form.value.fecha, form.value.id_servicios], () => {
            actualizarHorarios();
        }, { deep: true });

        const calcularHoraFin = () => {
            if (form.value.hora_inicio) {
                let [h, m] = form.value.hora_inicio.split(':');
                let hInt = parseInt(h);
                let mInt = parseInt(m);
                
                let duracionTotal = 0;
                if (form.value.id_servicios && form.value.id_servicios.length > 0) {
                    form.value.id_servicios.forEach(id => {
                        const serv = todosLosServicios.value.find(s => s.id_servicio === id);
                        if (serv) {
                            duracionTotal += Number(serv.duracion_minutos || 0);
                        }
                    });
                }
                
                if (duracionTotal === 0) duracionTotal = INTERVALO_TURNO_MIN;

                mInt += duracionTotal;
                while (mInt >= 60) {
                    hInt += 1;
                    mInt -= 60;
                }
                
                let hStr = hInt < 10 ? '0' + hInt : '' + hInt;
                let mStr = mInt < 10 ? '0' + mInt : '' + mInt;
                
                form.value.hora_fin = `${hStr}:${mStr}:00`;
            }
        };

        const seleccionarFecha = (iso) => {
            form.value.fecha = iso;
            form.value.hora_inicio = '';
            error.value = '';
        };

        const fechaSeleccionadaTexto = computed(() => {
            if (!form.value.fecha) return '';
            const [y, m, d] = form.value.fecha.split('-').map(Number);
            const dt = new Date(y, m - 1, d);
            return `${nombresDias[dt.getDay()]} ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
        });

        const reservar = async () => {
            if (!form.value.fecha) {
                error.value = 'Debes seleccionar una fecha disponible (martes a sábado).';
                return;
            }
            const [y, m, d] = form.value.fecha.split('-').map(Number);
            const dow = new Date(y, m - 1, d).getDay();
            if (dow === 0 || dow === 1) {
                error.value = 'La barbería permanece cerrada los domingos y lunes.';
                return;
            }
            if (form.value.id_servicios.length === 0) {
                error.value = 'Debes seleccionar al menos una especialidad.';
                return;
            }
            error.value = '';
            loading.value = true;
            try {
                if (form.value.hora_inicio.length === 5) form.value.hora_inicio += ':00';
                
                await api.post('/privado/turnos/reservar', form.value);
                success.value = true;
                form.value = { id_usuario: user.id_usuario, id_peluquero: '', id_servicios: [], fecha: '', hora_inicio: '', hora_fin: '00:00:00' };
            } catch (err) {
                error.value = err.response?.data?.message || 'Error al reservar. Puede que el horario esté ocupado.';
            } finally {
                loading.value = false;
            }
        };

        return {
            form, peluqueros, servicios, horariosDisponibles, reservar, calcularHoraFin, error, success, loading,
            isAdmin, fotosTrabajos, indiceFotoActual, subirFotosTrabajos, eliminarFotoTrabajo, fotoSiguiente, fotoAnterior,
            nombreMesAnio, puedeIrMesAnterior, mesAnterior, mesSiguiente, celdasCalendario, seleccionarFecha, fechaSeleccionadaTexto
        };
    }
};

// 5. Componente: Historial / Mis Turnos
const Historial = {
    template: `
        <div class="bg-white text-black p-4 md:p-8 rounded-lg shadow-xl border border-blue-600/50 max-w-5xl mx-auto">
            <h2 class="text-2xl font-bold mb-6 text-black border-b border-blue-600/40 pb-3">Mi Historial de Turnos</h2>
            <div v-if="loading" class="text-center py-4 text-black">Cargando historial...</div>
            <div v-else-if="error" class="bg-blue-50 border border-blue-600 text-black p-3 rounded mb-4">{{ error }}</div>
            <div v-else class="overflow-x-auto">
                <table class="w-full border-collapse min-w-[600px] text-black">
                    <thead>
                        <tr class="bg-blue-50 border-b-2 border-blue-600 text-black">
                            <th class="border border-gray-200 p-3 text-left">Fecha</th>
                            <th class="border border-gray-200 p-3 text-left">Hora</th>
                            <th class="border border-gray-200 p-3 text-left">Peluquero</th>
                            <th class="border border-gray-200 p-3 text-left">Servicios</th>
                            <th class="border border-gray-200 p-3 text-left">Estado</th>
                            <th class="border border-gray-200 p-3 text-center">Acción</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-if="turnos.length === 0">
                            <td colspan="6" class="border border-gray-200 p-4 text-center text-black">No tienes turnos registrados aún.</td>
                        </tr>
                        <template v-for="(t, index) in turnos" :key="index">
                            <tr class="hover:bg-gray-50 bg-white text-black">
                                <td class="border border-gray-200 p-3">{{ formatFecha(t.fecha) }}</td>
                                <td class="border border-gray-200 p-3">{{ formatHora(t.hora_inicio) }}</td>
                                <td class="border border-gray-200 p-3">{{ t.peluquero_nombre }}</td>
                                <td class="border border-gray-200 p-3">{{ t.servicio_nombre }}</td>
                                <td class="border border-gray-200 p-3">
                                    <span class="px-2 py-1 rounded text-xs font-bold text-white" :class="{'bg-amber-600': t.estado === 'Pendiente', 'bg-green-600': t.estado === 'Confirmado' || t.estado === 'Completado', 'bg-blue-600': t.estado === 'Cancelado'}">
                                        {{ t.estado }}
                                    </span>
                                </td>
                                <td class="border border-gray-200 p-3 text-center space-y-1">
                                    <button v-if="t.estado === 'Pendiente' || t.estado === 'Confirmado'" @click="cancelarTurno(t.id_turno)" class="bg-blue-600 text-white px-3 py-1 rounded text-sm hover:bg-blue-700 block w-full font-bold">
                                        Cancelar
                                    </button>
                                    <button v-if="t.estado === 'Completado' && !t.calificacion" @click="turnoACalificar = t.id_turno" class="bg-blue-600 text-white px-3 py-1 rounded text-sm hover:bg-blue-700 block w-full font-bold">
                                        Calificar
                                    </button>
                                    <span v-if="t.calificacion" class="text-blue-600 font-bold text-sm">
                                        {{ '★'.repeat(t.calificacion) }}
                                    </span>
                                    <span v-if="t.estado === 'Cancelado'" class="text-black text-sm">-</span>
                                </td>
                            </tr>
                            <!-- Fila desplegable para calificar -->
                            <tr v-if="turnoACalificar === t.id_turno" class="bg-blue-50/50 text-black">
                                <td colspan="6" class="border border-blue-600 p-4">
                                    <form @submit.prevent="enviarCalificacion(t.id_turno)" class="flex flex-col sm:flex-row items-center gap-4">
                                        <label class="font-bold whitespace-nowrap text-black">Calificación:</label>
                                        <select v-model.number="calificacionForm.estrellas" required class="border border-blue-600/50 bg-white text-black p-2 rounded w-full sm:w-auto">
                                            <option value="5">5 - Excelente</option>
                                            <option value="4">4 - Muy Bueno</option>
                                            <option value="3">3 - Bueno</option>
                                            <option value="2">2 - Regular</option>
                                            <option value="1">1 - Malo</option>
                                        </select>
                                        <input type="text" v-model="calificacionForm.comentario" placeholder="Comentario (opcional)" class="border border-blue-600/50 bg-white text-black p-2 rounded w-full sm:flex-grow">
                                        <div class="flex space-x-2 w-full sm:w-auto justify-center">
                                            <button type="submit" class="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 text-sm font-bold w-full sm:w-auto">Enviar</button>
                                            <button type="button" @click="turnoACalificar = null" class="bg-gray-200 text-black px-4 py-2 rounded hover:bg-gray-300 text-sm w-full sm:w-auto">Cancelar</button>
                                        </div>
                                    </form>
                                </td>
                            </tr>
                        </template>
                    </tbody>
                </table>
            </div>
        </div>
    `,
    setup() {
        const { computed } = Vue;
        const turnos = ref([]);
        const loading = ref(true);
        const error = ref('');
        const turnoACalificar = ref(null);
        const calificacionForm = ref({ estrellas: 5, comentario: '' });

        const cargarHistorial = async () => {
            try {
                const res = await api.get('/privado/mis-turnos');
                turnos.value = res.data.data;
            } catch (err) {
                error.value = "Error al cargar historial.";
            } finally {
                loading.value = false;
            }
        };

        const cancelarTurno = async (idTurno) => {
            if (!confirm("¿Estás seguro de cancelar este turno?")) return;
            try {
                await api.put(`/privado/turnos/${idTurno}/estado`, { estado: 'Cancelado' });
                alert("Turno cancelado exitosamente.");
                cargarHistorial();
            } catch (err) {
                alert("Error al cancelar.");
            }
        };

        const enviarCalificacion = async (id) => {
            try {
                await api.post(`/privado/turnos/${id}/calificar`, { 
                    calificacion: calificacionForm.value.estrellas,
                    comentario: calificacionForm.value.comentario
                });
                alert("¡Gracias por tu calificación!");
                turnoACalificar.value = null;
                calificacionForm.value = { estrellas: 5, comentario: '' };
                cargarHistorial();
            } catch (err) {
                alert(err.response?.data?.message || "Error al enviar la calificación.");
            }
        };

        const formatFecha = (fechaStr) => {
            const [y, m, d] = fechaStr.split('-');
            return `${d}/${m}/${y}`;
        };

        const formatHora = (horaStr) => {
            return horaStr.substring(0, 5);
        };

        onMounted(() => {
            cargarHistorial();
        });

        return { turnos, loading, error, formatFecha, formatHora, cancelarTurno, turnoACalificar, calificacionForm, enviarCalificacion };
    }
};

// 6. Componente: Agenda Admin
const AgendaAdmin = {
    template: `
        <div class="bg-white text-black p-4 md:p-8 rounded-lg shadow-xl border border-blue-600/50 max-w-5xl mx-auto">
            <div class="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-6 border-b border-blue-600/40 pb-3">
                <h2 class="text-2xl font-bold text-black">Agenda (Administración)</h2>
                <div class="flex flex-wrap gap-2">
                    <button @click="mostrarPanelFijos = !mostrarPanelFijos" class="bg-white hover:bg-blue-600 border border-blue-600 text-black hover:text-white text-xs font-bold px-3.5 py-2 rounded transition-colors shadow">
                        &#x1F4CC; {{ mostrarPanelFijos ? 'Ocultar Turnos Fijos' : 'Cargar Turnos Fijos (' + turnosFijos.length + ')' }}
                    </button>
                    <button @click="mostrarConfigSmtp = !mostrarConfigSmtp" class="bg-blue-600 hover:bg-blue-700 border border-blue-700 text-white text-xs font-bold px-3.5 py-2 rounded transition-colors shadow">
                        &#x2709;&#xFE0F; {{ smtpConfigurado ? 'Configurar Correo (' + formSmtp.smtp_email + ')' : 'Configurar Correo para Envío Real' }}
                    </button>
                </div>
            </div>

            <!-- Panel desplegable para cargar Turnos Fijos al peluquero seleccionado -->
            <div v-if="mostrarPanelFijos" class="bg-gray-50 border-2 border-blue-600 p-5 rounded-lg mb-6 shadow-xl">
                <h3 class="font-bold text-blue-600 text-base mb-1">
                    &#x1F4CC; Asignar Turnos Fijos al Peluquero
                </h3>
                <p class="text-xs text-black/80 mb-4">
                    Los horarios que cargues acá como fijos se bloquearán automáticamente en todas las fechas correspondientes y <strong>ya no les aparecerán en la lista de horarios disponibles a los demás clientes</strong>.
                </p>

                <form @submit.prevent="guardarTurnoFijo" class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3 items-end mb-4 bg-white p-3.5 rounded border border-gray-200">
                    <div>
                        <label class="block text-xs font-bold text-black mb-1">Día que se repite</label>
                        <select v-model.number="formFijo.dia_semana" class="w-full border border-blue-600/50 bg-white text-black p-2 rounded text-xs">
                            <option :value="-1">Todos los días (Mar a Sáb)</option>
                            <option :value="2">Todos los Martes</option>
                            <option :value="3">Todos los Miércoles</option>
                            <option :value="4">Todos los Jueves</option>
                            <option :value="5">Todos los Viernes</option>
                            <option :value="6">Todos los Sábados</option>
                        </select>
                    </div>
                    <div>
                        <label class="block text-xs font-bold text-black mb-1">Hora</label>
                        <select v-model="formFijo.hora_inicio" required class="w-full border border-blue-600/50 bg-white text-black p-2 rounded text-xs">
                            <option v-for="h in listaHorariosFijos" :key="h" :value="h">{{ h }} hs</option>
                        </select>
                    </div>
                    <div>
                        <label class="block text-xs font-bold text-black mb-1">Duración</label>
                        <select v-model.number="formFijo.duracion" class="w-full border border-blue-600/50 bg-white text-black p-2 rounded text-xs">
                            <option :value="40">40 min (1 turno)</option>
                            <option :value="80">80 min (2 turnos)</option>
                            <option :value="120">120 min (3 turnos)</option>
                        </select>
                    </div>
                    <div>
                        <label class="block text-xs font-bold text-black mb-1">Cliente / Motivo</label>
                        <input v-model="formFijo.cliente_nombre" type="text" required placeholder="Ej: Juan (Turno Fijo)" class="w-full border border-blue-600/50 bg-white text-black p-2 rounded text-xs">
                    </div>
                    <div>
                        <button type="submit" class="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-3 rounded text-xs transition-colors shadow">
                            + Agregar Turno Fijo
                        </button>
                    </div>
                </form>

                <!-- Lista de turnos fijos actuales de este peluquero -->
                <div v-if="turnosFijos.length > 0">
                    <p class="text-xs font-bold text-black/90 mb-2">Turnos Fijos activos de este peluquero:</p>
                    <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                        <div v-for="tf in turnosFijos" :key="tf.id_turno_fijo" class="flex justify-between items-center bg-white border border-blue-600/40 px-3 py-2 rounded text-xs">
                            <div>
                                <span class="font-bold text-blue-600">{{ nombreDiaSemana(tf.dia_semana) }}</span>
                                <span class="text-black font-bold ml-1">{{ formatHora(tf.hora_inicio) }} a {{ formatHora(tf.hora_fin) }}</span>
                                <p class="text-black/80 text-[11px]">{{ tf.cliente_nombre }}</p>
                            </div>
                            <button @click="quitarTurnoFijo(tf.id_turno_fijo)" class="bg-blue-600 hover:bg-blue-700 text-white px-2 py-1 rounded text-[11px] font-bold ml-2">
                                Quitar
                            </button>
                        </div>
                    </div>
                </div>
                <p v-else class="text-xs text-black/60 italic">Este peluquero aún no tiene turnos fijos asignados.</p>
            </div>

            <!-- Panel desplegable para configurar Gmail / iCloud SMTP automático -->
            <div v-if="mostrarConfigSmtp" class="bg-gray-50 border-2 border-blue-600 p-4 rounded-lg mb-6 shadow-xl">
                <h3 class="font-bold text-blue-600 text-sm mb-2">Configurar Envío Automático al Mail Real (Gmail o iCloud)</h3>
                <div class="text-xs text-black/90 space-y-1.5 mb-4 bg-white p-3 rounded border border-gray-200">
                    <p class="font-bold text-amber-700">&#x26A0;&#xFE0F; ¡Importante! Por seguridad, ni Gmail ni iCloud aceptan tu contraseña normal para enviar mails desde una página web. Tenés que generar una clave de 16 letras:</p>
                    <p>&#x1F449; <strong>Si usás Gmail (ej. emilianolunardi@gmail.com):</strong> Entrá a <a href="https://myaccount.google.com/apppasswords" target="_blank" class="text-blue-600 underline font-bold">myaccount.google.com/apppasswords</a>, poné "Barberia", copiá la clave de 16 letras y pegala abajo.</p>
                    <p>&#x1F449; <strong>Si usás iCloud (ej. emilunardi@icloud.com):</strong> Entrá a <a href="https://appleid.apple.com/account/manage/section/security" target="_blank" class="text-blue-600 underline font-bold">appleid.apple.com</a> &rarr; <em>Contraseñas para apps</em>, generá una clave y pegala abajo.</p>
                </div>

                <div v-if="mensajeSmtp" class="p-3 rounded mb-3 text-xs font-bold border" :class="exitoSmtp ? 'bg-green-50 border-green-600 text-green-800' : 'bg-blue-50 border-blue-600 text-blue-700'">
                    {{ mensajeSmtp }}
                </div>

                <form @submit.prevent="guardarConfigSmtp" class="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                    <div>
                        <label class="block text-xs font-bold text-black mb-1">Tu Email Remitente (Gmail o iCloud)</label>
                        <input v-model="formSmtp.smtp_email" type="email" required placeholder="emilianolunardi@gmail.com" class="w-full border border-blue-600/50 bg-white text-black p-2 rounded text-xs">
                    </div>
                    <div>
                        <label class="block text-xs font-bold text-black mb-1">Contraseña de Aplicación (16 letras)</label>
                        <div class="relative">
                            <input v-model="formSmtp.smtp_password" :type="mostrarPasswordSmtp ? 'text' : 'password'" required placeholder="xxxx xxxx xxxx xxxx" class="w-full border border-blue-600/50 bg-white text-black p-2 pr-9 rounded text-xs">
                            <button type="button" @click="mostrarPasswordSmtp = !mostrarPasswordSmtp" :title="mostrarPasswordSmtp ? 'Ocultar contraseña' : 'Ver contraseña'" :aria-label="mostrarPasswordSmtp ? 'Ocultar contraseña' : 'Ver contraseña'" class="absolute inset-y-0 right-0 flex items-center px-2.5 text-gray-500 hover:text-blue-600 focus:outline-none cursor-pointer">
                                <svg v-if="!mostrarPasswordSmtp" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.8" stroke="currentColor" class="w-4 h-4">
                                    <path stroke-linecap="round" stroke-linejoin="round" d="M2.036 12.322a1.012 1.012 0 0 1 0-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178Z" />
                                    <path stroke-linecap="round" stroke-linejoin="round" d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
                                </svg>
                                <svg v-else xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.8" stroke="currentColor" class="w-4 h-4">
                                    <path stroke-linecap="round" stroke-linejoin="round" d="M3.98 8.223A10.477 10.477 0 0 0 1.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.451 10.451 0 0 1 12 4.5c4.756 0 8.773 3.162 10.065 7.498a10.522 10.522 0 0 1-4.293 5.774M6.228 6.228 3 3m3.228 3.228 3.65 3.65m7.894 7.894L21 21m-3.228-3.228-3.65-3.65m0 0a3 3 0 1 0-4.243-4.243m4.242 4.242L9.88 9.88" />
                                </svg>
                            </button>
                        </div>
                    </div>
                    <div class="flex gap-2">
                        <button type="submit" :disabled="probandoSmtp" class="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-4 py-2 rounded w-full disabled:opacity-50">
                            {{ probandoSmtp ? 'Probando conexión...' : 'Guardar y Enviar Mail de Prueba' }}
                        </button>
                    </div>
                </form>
            </div>

            <!-- Aviso de Mail enviado automáticamente al cliente -->
            <div v-if="avisoNotificacion" class="bg-gray-50 border-2 text-black p-4 rounded-lg mb-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-lg"
                :class="avisoNotificacion.enviado_smtp ? 'border-green-600' : 'border-amber-500'">
                <div class="w-full">
                    <p v-if="avisoNotificacion.enviado_smtp" class="font-bold text-green-700 text-sm uppercase tracking-wider mb-1">
                        &#x2705; ¡Correo enviado automáticamente a la bandeja de entrada real de {{ avisoNotificacion.email_destino }}!
                    </p>
                    <div v-else class="mb-2">
                        <p class="font-bold text-amber-700 text-sm uppercase tracking-wider">
                            &#x26A0;&#xFE0F; Se avisó en la App, pero NO pudo salir al correo real ({{ avisoNotificacion.email_destino }})
                        </p>
                        <p class="text-xs text-blue-600 font-semibold mt-0.5">
                            Motivo: {{ avisoNotificacion.error_smtp || 'Falta configurar una Contraseña de Aplicación válida en Configurar Correo.' }}
                        </p>
                    </div>
                    <p class="text-xs text-black/80 mb-1">
                        <strong>Destinatario:</strong> {{ avisoNotificacion.cliente_nombre }} ({{ avisoNotificacion.email_destino }}) |
                        <strong>Asunto:</strong> {{ avisoNotificacion.asunto }}
                    </p>
                    <p class="text-xs text-black whitespace-pre-line bg-white p-2.5 rounded border border-gray-200 mt-1">{{ avisoNotificacion.cuerpo }}</p>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                    <button @click="avisoNotificacion = null" class="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-4 py-2 rounded">
                        Entendido
                    </button>
                </div>
            </div>
            
            <div class="bg-gray-50 p-4 rounded-lg border border-blue-600/40 mb-6 space-y-4">
                <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                    <div class="w-full sm:max-w-xs">
                        <label class="block text-black font-bold mb-1.5 text-sm">Peluquero</label>
                        <select v-model="filtro.id_peluquero" @change="alCambiarPeluqueroAgenda" class="w-full border border-blue-600/50 bg-white text-black p-2.5 rounded font-semibold">
                            <option value="">Seleccione un peluquero...</option>
                            <option v-for="p in peluqueros" :key="p.id_peluquero" :value="p.id_peluquero">
                                {{ p.nombre }}
                            </option>
                        </select>
                    </div>
                    <div class="flex items-center justify-between sm:justify-end gap-2">
                        <span class="text-sm font-extrabold text-blue-600 capitalize">{{ fechaAgendaLarga }}</span>
                        <button type="button" @click="irADiaHabilHoy"
                            class="bg-white hover:bg-blue-600 text-blue-600 hover:text-white border border-blue-600 px-3 py-1.5 rounded text-xs font-bold transition-colors whitespace-nowrap">
                            Ir a Hoy
                        </button>
                    </div>
                </div>

                <!-- Navegador horizontal día por día (solo Martes a Sábado; sin Domingos ni Lunes) -->
                <div>
                    <div class="flex items-center justify-between mb-1.5">
                        <span class="text-xs font-bold text-black/80">Navegar día por día</span>
                        <span class="text-[11px] font-semibold text-blue-600">Martes a Sábado · Dom y Lun cerrado</span>
                    </div>
                    <div class="flex items-center gap-2">
                        <button type="button" @click="moverDiaHabil(-1)" title="Día anterior"
                            class="shrink-0 w-10 h-16 rounded-lg border border-blue-600/50 bg-white hover:bg-blue-600 text-black hover:text-white font-black text-xl flex items-center justify-center transition-colors shadow-sm">
                            &#10094;
                        </button>

                        <div class="grid grid-cols-5 gap-2 flex-1">
                            <button v-for="dia in diasSemanaHorizontal" :key="dia.iso" type="button"
                                @click="seleccionarDiaAgenda(dia.iso)"
                                class="h-16 rounded-lg border flex flex-col items-center justify-center transition-all px-1"
                                :class="filtro.fecha === dia.iso
                                    ? 'bg-blue-600 text-white border-blue-700 shadow-md scale-[1.02]'
                                    : 'bg-white text-black border-gray-300 hover:border-blue-600 hover:bg-blue-50'">
                                <span class="text-[10px] sm:text-xs font-bold uppercase tracking-wide"
                                    :class="filtro.fecha === dia.iso ? 'text-blue-100' : 'text-blue-600'">
                                    {{ dia.diaCorto }}
                                </span>
                                <span class="text-lg sm:text-xl font-black leading-tight">{{ dia.numero }}</span>
                                <span class="text-[10px] uppercase font-semibold"
                                    :class="filtro.fecha === dia.iso ? 'text-blue-100' : 'text-black/60'">
                                    {{ dia.esHoy ? 'HOY' : dia.mesCorto }}
                                </span>
                            </button>
                        </div>

                        <button type="button" @click="moverDiaHabil(1)" title="Día siguiente"
                            class="shrink-0 w-10 h-16 rounded-lg border border-blue-600/50 bg-white hover:bg-blue-600 text-black hover:text-white font-black text-xl flex items-center justify-center transition-colors shadow-sm">
                            &#10095;
                        </button>
                    </div>
                </div>
            </div>

            <div v-if="loading" class="text-center py-4 text-black">Cargando agenda...</div>
            <div v-else-if="error" class="bg-blue-50 border border-blue-600 text-black p-3 rounded mb-4">{{ error }}</div>
            
            <div v-else class="overflow-x-auto">
                <table class="w-full border-collapse min-w-[600px] text-black">
                    <thead>
                        <tr class="bg-blue-50 border-b-2 border-blue-600 text-black">
                            <th class="border border-gray-200 p-3 text-left">Hora</th>
                            <th class="border border-gray-200 p-3 text-left">Cliente / Email</th>
                            <th class="border border-gray-200 p-3 text-left">Servicios</th>
                            <th class="border border-gray-200 p-3 text-left">Estado</th>
                            <th class="border border-gray-200 p-3 text-center">Acciones</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-if="turnos.length === 0">
                            <td colspan="5" class="border border-gray-200 p-4 text-center text-black">No hay turnos para esta fecha.</td>
                        </tr>
                        <template v-for="(t, index) in turnos" :key="index">
                            <tr class="hover:bg-gray-50 bg-white text-black">
                                <td class="border border-gray-200 p-3 font-bold">{{ formatHora(t.hora_inicio) }} - {{ formatHora(t.hora_fin) }}</td>
                                <td class="border border-gray-200 p-3">
                                    <div class="font-semibold text-black">{{ t.cliente_nombre }}</div>
                                    <div v-if="t.es_fijo" class="text-xs text-blue-600 mt-0.5 font-bold">&#x1F4CC; {{ nombreDiaSemana(t.dia_semana) }} (Horario bloqueado a otros clientes)</div>
                                    <div v-if="t.cliente_email" class="text-xs text-blue-600 mt-0.5">&#x2709;&#xFE0F; {{ t.cliente_email }}</div>
                                    <div v-if="t.cliente_telefono" class="text-xs text-black/70 mt-0.5">&#x1F4F1; {{ t.cliente_telefono }}</div>
                                </td>
                                <td class="border border-gray-200 p-3">{{ t.servicio_nombre }}</td>
                                <td class="border border-gray-200 p-3">
                                    <span v-if="t.es_fijo || t.estado === 'Fijo'" class="px-2 py-1 rounded text-xs font-bold text-white bg-blue-700 border border-blue-600">
                                        &#x1F4CC; Turno Fijo
                                    </span>
                                    <span v-else class="px-2 py-1 rounded text-xs font-bold text-white" :class="{'bg-amber-600': t.estado === 'Pendiente', 'bg-green-600': t.estado === 'Confirmado' || t.estado === 'Completado', 'bg-blue-600': t.estado === 'Cancelado'}">
                                        {{ t.estado }}
                                    </span>
                                </td>
                                <td class="border border-gray-200 p-3 text-center flex justify-center flex-wrap gap-2">
                                    <template v-if="t.es_fijo || t.estado === 'Fijo'">
                                        <button @click="quitarTurnoFijo(t.id_turno_fijo)" class="bg-white hover:bg-blue-700 border border-blue-600 text-black hover:text-white px-3 py-1 rounded text-xs font-bold">
                                            Quitar Turno Fijo
                                        </button>
                                    </template>
                                    <template v-else>
                                        <button v-if="t.estado === 'Pendiente'" :disabled="procesandoId === t.id_turno" @click="cambiarEstado(t.id_turno, 'Confirmado')" class="bg-blue-600 text-white px-3 py-1 rounded text-sm hover:bg-blue-700 font-bold disabled:opacity-50">
                                            {{ procesandoId === t.id_turno ? 'Enviando mail...' : 'Aceptar / Confirmar' }}
                                        </button>
                                        <button v-if="t.estado === 'Confirmado'" :disabled="procesandoId === t.id_turno" @click="cambiarEstado(t.id_turno, 'Completado')" class="bg-green-600 text-white px-3 py-1 rounded text-sm hover:bg-green-700 font-bold disabled:opacity-50">
                                            {{ procesandoId === t.id_turno ? 'Enviando...' : 'Completar' }}
                                        </button>
                                        <button v-if="t.estado !== 'Cancelado' && t.estado !== 'Completado'" :disabled="procesandoId === t.id_turno" @click="cambiarEstado(t.id_turno, 'Cancelado')" class="bg-white border border-blue-600 text-black hover:bg-blue-700 hover:text-white px-3 py-1 rounded text-sm font-bold disabled:opacity-50">
                                            {{ procesandoId === t.id_turno ? 'Cancelando...' : 'Cancelar' }}
                                        </button>
                                    </template>
                                </td>
                            </tr>
                            <tr v-if="t.calificacion" class="bg-gray-50 text-sm text-black">
                                <td colspan="5" class="border border-gray-200 p-3 text-black">
                                    <span class="font-bold text-blue-600">Reseña del cliente ({{ '★'.repeat(t.calificacion) }}):</span> 
                                    {{ t.comentario || 'Sin comentario adicional.' }}
                                </td>
                            </tr>
                        </template>
                    </tbody>
                </table>
            </div>
        </div>
    `,
    setup() {
        const { computed } = Vue;
        const turnos = ref([]);
        const peluqueros = ref([]);
        const turnosFijos = ref([]);
        const mostrarPanelFijos = ref(false);
        const loading = ref(false);
        const error = ref('');
        const avisoNotificacion = ref(null);
        const procesandoId = ref(null);
        const mostrarConfigSmtp = ref(false);
        const smtpConfigurado = ref(false);
        const probandoSmtp = ref(false);
        const mensajeSmtp = ref('');
        const exitoSmtp = ref(false);
        const formSmtp = ref({ smtp_email: '', smtp_password: '' });
        const mostrarPasswordSmtp = ref(false);

        const listaHorariosFijos = generarListaHorarios();

        const formFijo = ref({
            dia_semana: -1,
            hora_inicio: '10:00',
            duracion: INTERVALO_TURNO_MIN,
            cliente_nombre: ''
        });
        
        const aIsoLocal = (dt) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
        const parseIsoLocal = (iso) => {
            const [y, m, d] = iso.split('-').map(Number);
            return new Date(y, m - 1, d);
        };
        const siguienteDiaHabil = (dt) => {
            const copia = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate());
            while (copia.getDay() === 0 || copia.getDay() === 1) {
                copia.setDate(copia.getDate() + 1);
            }
            return copia;
        };

        const hoyRealIso = aIsoLocal(new Date());
        const fechaInicialHabil = aIsoLocal(siguienteDiaHabil(new Date()));
        const filtro = ref({ id_peluquero: '', fecha: fechaInicialHabil });

        const diasCortos = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
        const diasLargos = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
        const mesesCortos = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
        const mesesLargos = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

        // Genera los 5 días hábiles (Martes a Sábado) de la semana de la fecha seleccionada
        const diasSemanaHorizontal = computed(() => {
            const base = siguienteDiaHabil(parseIsoLocal(filtro.value.fecha));
            const offsetDesdeMartes = base.getDay() - 2; // Mar=0 .. Sab=4
            const martes = new Date(base.getFullYear(), base.getMonth(), base.getDate() - offsetDesdeMartes);
            const lista = [];
            for (let i = 0; i < 5; i++) {
                const d = new Date(martes.getFullYear(), martes.getMonth(), martes.getDate() + i);
                const iso = aIsoLocal(d);
                lista.push({
                    iso,
                    diaCorto: diasCortos[d.getDay()],
                    numero: String(d.getDate()).padStart(2, '0'),
                    mesCorto: mesesCortos[d.getMonth()],
                    esHoy: iso === hoyRealIso
                });
            }
            return lista;
        });

        const fechaAgendaLarga = computed(() => {
            if (!filtro.value.fecha) return '';
            const d = parseIsoLocal(filtro.value.fecha);
            return `${diasLargos[d.getDay()]} ${d.getDate()} de ${mesesLargos[d.getMonth()]} de ${d.getFullYear()}`;
        });

        const seleccionarDiaAgenda = (iso) => {
            if (filtro.value.fecha === iso) return;
            filtro.value.fecha = iso;
            cargarAgenda();
        };

        const moverDiaHabil = (direccion) => {
            const d = parseIsoLocal(filtro.value.fecha);
            do {
                d.setDate(d.getDate() + (direccion >= 0 ? 1 : -1));
            } while (d.getDay() === 0 || d.getDay() === 1);
            filtro.value.fecha = aIsoLocal(d);
            cargarAgenda();
        };

        const irADiaHabilHoy = () => {
            filtro.value.fecha = aIsoLocal(siguienteDiaHabil(new Date()));
            cargarAgenda();
        };

        const nombreDiaSemana = (d) => {
            const mapa = {
                '-1': 'Todos los días',
                0: 'Todos los Domingos',
                1: 'Todos los Lunes',
                2: 'Todos los Martes',
                3: 'Todos los Miércoles',
                4: 'Todos los Jueves',
                5: 'Todos los Viernes',
                6: 'Todos los Sábados'
            };
            return mapa[d] ?? 'Todos los días';
        };

        const calcularFinFijo = (horaInicio, duracionMin) => {
            let [h, m] = horaInicio.split(':').map(Number);
            m += Number(duracionMin || INTERVALO_TURNO_MIN);
            while (m >= 60) {
                h += 1;
                m -= 60;
            }
            const hStr = h < 10 ? '0' + h : '' + h;
            const mStr = m < 10 ? '0' + m : '' + m;
            return `${hStr}:${mStr}:00`;
        };

        const cargarTurnosFijos = async () => {
            if (!filtro.value.id_peluquero) return;
            try {
                const res = await api.get(`/privado/turnos-fijos/${filtro.value.id_peluquero}?_t=${Date.now()}`);
                turnosFijos.value = res.data?.data || [];
            } catch (err) {
                turnosFijos.value = [];
            }
        };

        const guardarTurnoFijo = async () => {
            if (!filtro.value.id_peluquero) return;
            try {
                const horaFin = calcularFinFijo(formFijo.value.hora_inicio, formFijo.value.duracion);
                await api.post('/privado/turnos-fijos', {
                    id_peluquero: filtro.value.id_peluquero,
                    dia_semana: formFijo.value.dia_semana,
                    hora_inicio: formFijo.value.hora_inicio,
                    hora_fin: horaFin,
                    cliente_nombre: formFijo.value.cliente_nombre || 'Cliente Fijo',
                    servicio_nombre: 'Turno Fijo'
                });
                formFijo.value.cliente_nombre = '';
                await cargarTurnosFijos();
                await cargarAgenda();
            } catch (err) {
                alert(err.response?.data?.message || 'Error al guardar el turno fijo');
            }
        };

        const quitarTurnoFijo = async (idTurnoFijo) => {
            try {
                await api.delete(`/privado/turnos-fijos/${idTurnoFijo}`);
                await cargarTurnosFijos();
                await cargarAgenda();
            } catch (err) {
                alert('Error al quitar el turno fijo');
            }
        };

        const alCambiarPeluqueroAgenda = () => {
            cargarTurnosFijos();
            cargarAgenda();
        };

        onMounted(async () => {
            try {
                const resP = await api.get('/peluqueros');
                peluqueros.value = resP.data.data;
                if (peluqueros.value.length > 0) {
                    filtro.value.id_peluquero = peluqueros.value[0].id_peluquero;
                    cargarTurnosFijos();
                    cargarAgenda();
                }
            } catch (err) {
                error.value = "Error al cargar los peluqueros.";
            }

            try {
                const resCfg = await api.get('/privado/config-correo');
                if (resCfg.data?.data) {
                    formSmtp.value.smtp_email = resCfg.data.data.smtp_email || '';
                    smtpConfigurado.value = !!resCfg.data.data.tiene_password;
                }
            } catch (err) {}
        });

        const guardarConfigSmtp = async () => {
            probandoSmtp.value = true;
            mensajeSmtp.value = '';
            try {
                const res = await api.post('/privado/config-correo', formSmtp.value);
                smtpConfigurado.value = true;
                exitoSmtp.value = true;
                mensajeSmtp.value = res.data?.message || '¡Conexión exitosa! Revisá tu bandeja de entrada.';
            } catch (err) {
                exitoSmtp.value = false;
                mensajeSmtp.value = err.response?.data?.message || 'Error al conectar con el servidor de correo.';
            } finally {
                probandoSmtp.value = false;
            }
        };

        const cargarAgenda = async () => {
            if (!filtro.value.id_peluquero || !filtro.value.fecha) return;
            loading.value = true;
            error.value = '';
            try {
                const res = await api.get(`/privado/agenda/${filtro.value.id_peluquero}?fecha=${filtro.value.fecha}&_t=${Date.now()}`);
                turnos.value = res.data.data;
            } catch (err) {
                error.value = 'Error al cargar la agenda.';
            } finally {
                loading.value = false;
            }
        };

        const cambiarEstado = async (idTurno, nuevoEstado) => {
            procesandoId.value = idTurno;
            try {
                const res = await api.put(`/privado/turnos/${idTurno}/estado`, { estado: nuevoEstado });
                if (res.data?.notificacion) {
                    avisoNotificacion.value = res.data.notificacion;
                    if (!res.data.notificacion.enviado_smtp) {
                        mostrarConfigSmtp.value = true;
                    }
                }
                await cargarAgenda();
            } catch (err) {
                alert(err.response?.data?.message || 'Error al cambiar estado');
            } finally {
                procesandoId.value = null;
            }
        };

        const formatHora = (horaStr) => horaStr.substring(0, 5);

        return {
            turnos, peluqueros, filtro, loading, error,
            cargarAgenda, alCambiarPeluqueroAgenda, cambiarEstado, formatHora, avisoNotificacion, procesandoId,
            mostrarConfigSmtp, smtpConfigurado, probandoSmtp, mensajeSmtp, exitoSmtp, formSmtp, mostrarPasswordSmtp, guardarConfigSmtp,
            turnosFijos, mostrarPanelFijos, listaHorariosFijos, formFijo, guardarTurnoFijo, quitarTurnoFijo, nombreDiaSemana,
            diasSemanaHorizontal, fechaAgendaLarga, seleccionarDiaAgenda, moverDiaHabil, irADiaHabilHoy
        };
    }
};

// 7. Componente: Gestión Peluqueros (Admin)
const GestionPeluqueros = {
    template: `
        <div class="bg-white text-black p-8 rounded-lg shadow-xl border border-blue-600/50 max-w-7xl mx-auto">
            <h2 class="text-2xl font-bold mb-6 text-black border-b border-blue-600/40 pb-3">Gestión de Peluqueros, Especialidades y Turnos Fijos</h2>
            
            <div class="flex flex-col lg:flex-row gap-8">
                <!-- Columna 1: Especialidades (Servicios) -->
                <div class="w-full lg:w-1/3 lg:border-r lg:border-gray-200 lg:pr-8">
                    <h3 class="text-xl font-bold mb-4 text-blue-600">Especialidades</h3>
                    <div v-if="loading" class="text-black">Cargando...</div>
                    <ul v-else class="space-y-3 max-h-64 overflow-y-auto mb-4 border border-gray-200 bg-gray-50 p-3 rounded">
                        <li v-for="s in servicios" :key="s.id_servicio" class="flex justify-between items-center p-2 hover:bg-white border-b border-gray-200 text-black">
                            <div>
                                <span class="font-bold text-black">{{ s.nombre }}</span> 
                                <span class="text-sm text-black/80">($\{{ s.precio_base }} - {{ s.duracion_minutos }} min)</span>
                            </div>
                            <button @click="eliminarServicio(s.id_servicio)" class="bg-blue-600 hover:bg-blue-700 text-white px-2 py-1 rounded text-xs font-bold">Quitar</button>
                        </li>
                    </ul>

                    <h4 class="font-bold mb-2 text-black">Crear Especialidad</h4>
                    <form @submit.prevent="agregarServicio" class="space-y-3 bg-gray-50 p-4 rounded border border-blue-600/40">
                        <div>
                            <input v-model="nuevoServicio.nombre" type="text" placeholder="Nombre (ej. Corte)" required class="w-full border border-blue-600/50 bg-white text-black p-2 rounded text-sm">
                        </div>
                        <div class="flex space-x-2">
                            <input v-model.number="nuevoServicio.precio_base" type="number" placeholder="Precio ($)" required class="w-1/2 border border-blue-600/50 bg-white text-black p-2 rounded text-sm">
                            <input v-model.number="nuevoServicio.duracion_minutos" type="number" placeholder="Duración (Min)" required class="w-1/2 border border-blue-600/50 bg-white text-black p-2 rounded text-sm">
                        </div>
                        <button type="submit" class="w-full bg-blue-600 text-white font-bold py-2 rounded hover:bg-blue-700 text-sm">Crear</button>
                    </form>
                </div>

                <!-- Columna 2: Lista de Peluqueros -->
                <div class="w-full lg:w-1/3 lg:border-r lg:border-gray-200 lg:pr-8">
                    <h3 class="text-xl font-bold mb-4 text-blue-600">Peluqueros</h3>
                    <ul class="space-y-3 mb-4">
                        <li v-for="p in peluqueros" :key="p.id_peluquero" class="border border-gray-300 bg-white p-4 rounded flex justify-between items-center cursor-pointer hover:border-blue-500 text-black" :class="{'border-2 border-blue-600 bg-blue-50': peluqueroSeleccionado?.id_peluquero === p.id_peluquero}" @click="seleccionarPeluquero(p)">
                            <div>
                                <p class="font-bold text-black">{{ p.nombre }}</p>
                                <p class="text-sm text-black/80">{{ p.especialidad }}</p>
                            </div>
                            <button @click.stop="eliminarPeluquero(p.id_peluquero)" class="bg-blue-600 hover:bg-blue-700 text-white px-2.5 py-1 rounded text-xs font-bold">X</button>
                        </li>
                    </ul>

                    <h4 class="font-bold mb-2 text-black">Crear Peluquero</h4>
                    <form @submit.prevent="agregarPeluquero" class="space-y-3 bg-gray-50 p-4 rounded border border-blue-600/40">
                        <div>
                            <input v-model="nuevo.nombre" type="text" placeholder="Nombre" required class="w-full border border-blue-600/50 bg-white text-black p-2 rounded text-sm">
                        </div>
                        <div>
                            <input v-model="nuevo.especialidad" type="text" placeholder="Especialidad (opcional)" class="w-full border border-blue-600/50 bg-white text-black p-2 rounded text-sm">
                        </div>
                        <button type="submit" class="w-full bg-blue-600 text-white font-bold py-2 rounded hover:bg-blue-700 text-sm">Crear</button>
                    </form>
                </div>

                <!-- Columna 3: Asignar Especialidades y Turnos Fijos al Peluquero -->
                <div class="w-full lg:w-1/3">
                    <div v-if="peluqueroSeleccionado" class="space-y-6">
                        <div>
                            <h3 class="text-xl font-bold mb-4 text-blue-600">Especialidades de {{ peluqueroSeleccionado?.nombre }}</h3>
                            <form @submit.prevent="guardarServicios">
                                <div class="space-y-2 max-h-56 overflow-y-auto border border-blue-600/40 bg-gray-50 p-4 rounded">
                                    <label v-for="s in servicios" :key="s.id_servicio" class="flex items-center space-x-2 p-2 hover:bg-white rounded cursor-pointer text-black">
                                        <input type="checkbox" :value="s.id_servicio" v-model="serviciosSeleccionados" class="accent-blue-600">
                                        <span class="text-black">{{ s.nombre }} ($\{{ s.precio_base }} - {{ s.duracion_minutos }} min)</span>
                                    </label>
                                </div>
                                <button type="submit" class="mt-3 w-full bg-blue-600 text-white font-bold py-2 rounded hover:bg-blue-700 text-sm">Guardar Especialidades</button>
                            </form>
                        </div>

                        <!-- Turnos Fijos del Peluquero Seleccionado -->
                        <div class="border-t border-gray-200 pt-5">
                            <h3 class="text-lg font-bold mb-2 text-blue-600">&#x1F4CC; Turnos Fijos de {{ peluqueroSeleccionado?.nombre }}</h3>
                            <p class="text-xs text-black/75 mb-3">
                                Estos horarios se descuentan automáticamente todos los días (o el día elegido) para que ningún otro cliente pueda reservarlos.
                            </p>

                            <form @submit.prevent="agregarTurnoFijoPeluquero" class="space-y-2.5 bg-gray-50 p-3.5 rounded border border-blue-600/40 mb-3">
                                <div>
                                    <label class="block text-xs font-bold text-black mb-1">Día</label>
                                    <select v-model.number="nuevoFijo.dia_semana" class="w-full border border-blue-600/50 bg-white text-black p-2 rounded text-xs">
                                        <option :value="-1">Todos los días (Mar a Sáb)</option>
                                        <option :value="2">Todos los Martes</option>
                                        <option :value="3">Todos los Miércoles</option>
                                        <option :value="4">Todos los Jueves</option>
                                        <option :value="5">Todos los Viernes</option>
                                        <option :value="6">Todos los Sábados</option>
                                    </select>
                                </div>
                                <div class="flex gap-2">
                                    <div class="w-1/2">
                                        <label class="block text-xs font-bold text-black mb-1">Hora</label>
                                        <select v-model="nuevoFijo.hora_inicio" required class="w-full border border-blue-600/50 bg-white text-black p-2 rounded text-xs">
                                            <option v-for="h in horariosFijosDisponibles" :key="h" :value="h">{{ h }} hs</option>
                                        </select>
                                    </div>
                                    <div class="w-1/2">
                                        <label class="block text-xs font-bold text-black mb-1">Duración</label>
                                        <select v-model.number="nuevoFijo.duracion" class="w-full border border-blue-600/50 bg-white text-black p-2 rounded text-xs">
                                            <option :value="40">40 min</option>
                                            <option :value="80">80 min</option>
                                            <option :value="120">120 min</option>
                                        </select>
                                    </div>
                                </div>
                                <div>
                                    <input v-model="nuevoFijo.cliente_nombre" type="text" required placeholder="Nombre del cliente fijo (ej: Martín)" class="w-full border border-blue-600/50 bg-white text-black p-2 rounded text-xs">
                                </div>
                                <button type="submit" class="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 rounded text-xs">
                                    + Cargar Turno Fijo
                                </button>
                            </form>

                            <ul v-if="turnosFijosPeluquero.length > 0" class="space-y-2 max-h-48 overflow-y-auto">
                                <li v-for="tf in turnosFijosPeluquero" :key="tf.id_turno_fijo" class="flex justify-between items-center bg-gray-50 border border-gray-200 px-3 py-2 rounded text-xs">
                                    <div>
                                        <span class="font-bold text-blue-600">{{ nombreDia(tf.dia_semana) }}</span>
                                        <span class="text-black font-bold ml-1">{{ tf.hora_inicio.substring(0,5) }} - {{ tf.hora_fin.substring(0,5) }}</span>
                                        <p class="text-black/80">{{ tf.cliente_nombre }}</p>
                                    </div>
                                    <button @click="borrarTurnoFijoPeluquero(tf.id_turno_fijo)" class="bg-blue-600 hover:bg-blue-700 text-white px-2 py-1 rounded text-[11px] font-bold">
                                        Quitar
                                    </button>
                                </li>
                            </ul>
                            <p v-else class="text-xs text-black/60 italic">Sin turnos fijos cargados para este peluquero.</p>
                        </div>
                    </div>
                    <div v-else class="text-black flex h-full items-center justify-center border-2 border-dashed border-blue-600/50 bg-gray-50 p-8 rounded text-center">
                        Selecciona un peluquero de la lista para asignarle especialidades y turnos fijos.
                    </div>
                </div>
            </div>
        </div>
    `,
    setup() {
        const peluqueros = ref([]);
        const servicios = ref([]);
        const loading = ref(false);
        const peluqueroSeleccionado = ref(null);
        const serviciosSeleccionados = ref([]);
        const turnosFijosPeluquero = ref([]);
        
        const nuevo = ref({ nombre: '', especialidad: '' });
        const nuevoServicio = ref({ nombre: '', precio_base: '', duracion_minutos: INTERVALO_TURNO_MIN });
        const nuevoFijo = ref({ dia_semana: -1, hora_inicio: '10:00', duracion: INTERVALO_TURNO_MIN, cliente_nombre: '' });

        const horariosFijosDisponibles = generarListaHorarios();

        const nombreDia = (d) => {
            const mapa = {
                '-1': 'Todos los días',
                0: 'Domingos',
                1: 'Lunes',
                2: 'Martes',
                3: 'Miércoles',
                4: 'Jueves',
                5: 'Viernes',
                6: 'Sábados'
            };
            return mapa[d] ?? 'Todos los días';
        };

        const cargarTurnosFijosDePeluquero = async (idPeluquero) => {
            try {
                const res = await api.get(`/privado/turnos-fijos/${idPeluquero}?_t=${Date.now()}`);
                turnosFijosPeluquero.value = res.data?.data || [];
            } catch (err) {
                turnosFijosPeluquero.value = [];
            }
        };

        const agregarTurnoFijoPeluquero = async () => {
            if (!peluqueroSeleccionado.value) return;
            try {
                let [h, m] = nuevoFijo.value.hora_inicio.split(':').map(Number);
                m += Number(nuevoFijo.value.duracion || INTERVALO_TURNO_MIN);
                while (m >= 60) {
                    h += 1;
                    m -= 60;
                }
                const horaFin = `${h < 10 ? '0' + h : h}:${m < 10 ? '0' + m : m}:00`;

                await api.post('/privado/turnos-fijos', {
                    id_peluquero: peluqueroSeleccionado.value.id_peluquero,
                    dia_semana: nuevoFijo.value.dia_semana,
                    hora_inicio: nuevoFijo.value.hora_inicio,
                    hora_fin: horaFin,
                    cliente_nombre: nuevoFijo.value.cliente_nombre,
                    servicio_nombre: 'Turno Fijo'
                });
                nuevoFijo.value.cliente_nombre = '';
                await cargarTurnosFijosDePeluquero(peluqueroSeleccionado.value.id_peluquero);
            } catch (err) {
                alert(err.response?.data?.message || 'Error al cargar el turno fijo');
            }
        };

        const borrarTurnoFijoPeluquero = async (idTurnoFijo) => {
            if (!peluqueroSeleccionado.value) return;
            try {
                await api.delete(`/privado/turnos-fijos/${idTurnoFijo}`);
                await cargarTurnosFijosDePeluquero(peluqueroSeleccionado.value.id_peluquero);
            } catch (err) {
                alert('Error al eliminar turno fijo');
            }
        };

        const cargarDatos = async () => {
            loading.value = true;
            try {
                const [resP, resS] = await Promise.all([
                    api.get('/peluqueros'),
                    api.get('/servicios')
                ]);
                peluqueros.value = resP.data.data;
                servicios.value = resS.data.data;
                
                if (peluqueroSeleccionado.value) {
                    const actualizado = peluqueros.value.find(p => p.id_peluquero === peluqueroSeleccionado.value.id_peluquero);
                    if (actualizado) {
                        seleccionarPeluquero(actualizado);
                    } else {
                        peluqueroSeleccionado.value = null;
                    }
                }
            } catch (err) {
                alert("Error al cargar los datos.");
            } finally {
                loading.value = false;
            }
        };

        const seleccionarPeluquero = (p) => {
            peluqueroSeleccionado.value = p;
            serviciosSeleccionados.value = [...(p.servicios || [])];
            cargarTurnosFijosDePeluquero(p.id_peluquero);
        };

        const agregarPeluquero = async () => {
            try {
                await api.post('/privado/peluqueros', nuevo.value);
                nuevo.value = { nombre: '', especialidad: '' };
                cargarDatos();
            } catch (err) {
                alert(err.response?.data?.message || 'Error al agregar peluquero');
            }
        };

        const eliminarPeluquero = async (id) => {
            if (!confirm("¿Eliminar este peluquero?")) return;
            try {
                await api.delete(`/privado/peluqueros/${id}`);
                cargarDatos();
            } catch (err) {
                alert(err.response?.data?.message || 'Error al eliminar');
            }
        };

        const agregarServicio = async () => {
            try {
                await api.post('/privado/servicios', nuevoServicio.value);
                nuevoServicio.value = { nombre: '', precio_base: '', duracion_minutos: INTERVALO_TURNO_MIN };
                cargarDatos();
            } catch (err) {
                alert(err.response?.data?.message || 'Error al agregar servicio');
            }
        };

        const eliminarServicio = async (id) => {
            if (!confirm("¿Eliminar esta especialidad? Se quitará de todos los peluqueros.")) return;
            try {
                await api.delete(`/privado/servicios/${id}`);
                cargarDatos();
            } catch (err) {
                alert(err.response?.data?.message || 'Error al eliminar');
            }
        };

        const guardarServicios = async () => {
            try {
                await api.put(`/privado/peluqueros/${peluqueroSeleccionado.value.id_peluquero}/servicios`, {
                    servicios: serviciosSeleccionados.value
                });
                alert("Especialidades asignadas.");
                cargarDatos();
            } catch (err) {
                alert(err.response?.data?.message || 'Error al actualizar');
            }
        };

        onMounted(() => {
            cargarDatos();
        });

        return { 
            peluqueros, servicios, loading, nuevo, nuevoServicio, peluqueroSeleccionado, serviciosSeleccionados,
            seleccionarPeluquero, agregarPeluquero, eliminarPeluquero, agregarServicio, eliminarServicio, guardarServicios,
            turnosFijosPeluquero, nuevoFijo, horariosFijosDisponibles, nombreDia, agregarTurnoFijoPeluquero, borrarTurnoFijoPeluquero
        };
    }
};


// --- COMPONENTES DE TIENDA ---
const guardarPedidoClienteLocal = (idPedido) => {
    try {
        const user = JSON.parse(localStorage.getItem('user') || '{}');
        const idNum = Number(idPedido);
        if (!user.id_usuario || !idNum) return;
        const key = `mis_pedidos_ids_${user.id_usuario}`;
        const actuales = JSON.parse(localStorage.getItem(key) || '[]');
        if (!actuales.includes(idNum)) {
            actuales.unshift(idNum);
            localStorage.setItem(key, JSON.stringify(actuales.slice(0, 50)));
        }
    } catch (_) {}
};

const obtenerPedidosClienteLocal = () => {
    try {
        const user = JSON.parse(localStorage.getItem('user') || '{}');
        if (!user.id_usuario) return [];
        const key = `mis_pedidos_ids_${user.id_usuario}`;
        const parsed = JSON.parse(localStorage.getItem(key) || '[]');
        return Array.isArray(parsed) ? parsed.map(Number).filter(Boolean) : [];
    } catch (_) {
        return [];
    }
};

const Tienda = {
    setup() {
        const { ref, onMounted, computed } = Vue;
        const productos = ref([]);
        const carrito = ref([]);
        const mostrarCarrito = ref(false);
        const mostrarTicket = ref(false);
        const ticketData = ref(null);

        // Configuración de pagos (Mercado Pago / Tarjetas)
        const pagosConfig = ref({ mp_habilitado: true, modo: 'demo' });
        const metodoPago = ref('mercadopago');
        const procesandoPago = ref(false);
        const bannerPago = ref(null); // { tipo: 'exito'|'pendiente'|'error', texto: '' }

        // Estado del Checkout Simulado (Modo Demo)
        const mostrarCheckoutDemo = ref(false);
        const pedidoDemo = ref(null);
        const tabDemo = ref('tarjeta'); // 'tarjeta' | 'mercadopago'
        const formTarjetaDemo = ref({
            numero: '4509 9535 6623 4242',
            titular: 'JUAN PEREZ',
            vencimiento: '12/28',
            cvv: '123',
            cuotas: 1
        });
        const procesandoDemo = ref(false);

        const cargarProductos = async () => {
            const res = await api.get(`/tienda/productos?_t=${Date.now()}`);
            productos.value = res.data;
        };

        const cargarConfigPagos = async () => {
            try {
                const res = await api.get(`/tienda/pagos-config?_t=${Date.now()}`);
                if (res.data?.data) {
                    pagosConfig.value = res.data.data;
                    metodoPago.value = pagosConfig.value.mp_habilitado ? 'mercadopago' : 'local';
                }
            } catch (err) {
                pagosConfig.value = { mp_habilitado: false, modo: 'demo' };
                metodoPago.value = 'local';
            }
        };

        const etiquetaPago = (metodo, estado) => {
            if (estado === 'aprobado') {
                return metodo === 'tarjeta' ? 'PAGADO · Tarjeta' : 'PAGADO · Mercado Pago';
            }
            if (estado === 'pendiente') return 'Pago pendiente de confirmación';
            if (estado === 'rechazado') return 'Pago rechazado';
            return 'Paga al retirar en el local';
        };

        const verificarRetornoMercadoPago = async () => {
            const searchParams = new URLSearchParams(window.location.search);
            const hashPart = window.location.hash.includes('?') ? window.location.hash.split('?')[1] : '';
            const hashParams = new URLSearchParams(hashPart);

            const pagoParam = searchParams.get('pago') || hashParams.get('pago');
            const pedidoParam = searchParams.get('pedido') || hashParams.get('pedido');
            const paymentId = searchParams.get('payment_id') || searchParams.get('collection_id') || hashParams.get('payment_id') || '';

            if (!pedidoParam) return;

            try {
                const res = await api.get(`/privado/tienda/pedidos/${pedidoParam}/verificar-pago?payment_id=${encodeURIComponent(paymentId)}`);
                const p = res.data?.pedido;
                if (p) {
                    guardarPedidoClienteLocal(p.id_pedido);
                    if (p.estado_pago === 'aprobado') {
                        ticketData.value = {
                            id_pedido: p.id_pedido,
                            fecha: new Date(p.fecha).toLocaleString(),
                            total: p.total,
                            metodo_pago: p.metodo_pago,
                            estado_pago: p.estado_pago,
                            mp_payment_id: p.mp_payment_id,
                            items: (p.detalles || []).map(d => ({
                                nombre: d.nombre,
                                cantidad: d.cantidad,
                                precio: d.precio_unitario
                            }))
                        };
                        mostrarTicket.value = true;
                        bannerPago.value = { tipo: 'exito', texto: `¡Pago aprobado! Tu pedido #${p.id_pedido} quedó confirmado.` };
                    } else if (p.estado_pago === 'rechazado' || pagoParam === 'rechazado') {
                        bannerPago.value = { tipo: 'error', texto: `El pago del pedido #${p.id_pedido} fue rechazado o cancelado. Podés intentarlo nuevamente.` };
                    } else {
                        bannerPago.value = { tipo: 'pendiente', texto: `Tu pago del pedido #${p.id_pedido} está pendiente de acreditación en Mercado Pago.` };
                    }
                    await cargarProductos();
                }
            } catch (err) {
                if (pagoParam === 'rechazado') {
                    bannerPago.value = { tipo: 'error', texto: 'El pago fue cancelado o rechazado.' };
                }
            } finally {
                // Limpiar parámetros de la URL para evitar re-verificaciones al recargar
                if (window.location.search) {
                    window.history.replaceState({}, document.title, window.location.pathname + '#/tienda');
                }
            }
        };

        onMounted(async () => {
            await Promise.all([cargarProductos(), cargarConfigPagos()]);
            await verificarRetornoMercadoPago();
        });

        const agregarAlCarrito = (prod) => {
            const item = carrito.value.find(i => i.id_producto === prod.id_producto);
            if (item) {
                if (item.cantidad < prod.stock) item.cantidad++;
            } else {
                if (prod.stock > 0) carrito.value.push({ ...prod, cantidad: 1 });
            }
        };

        const quitarDelCarrito = (id) => {
            carrito.value = carrito.value.filter(i => i.id_producto !== id);
        };

        const totalCarrito = computed(() => carrito.value.reduce((acc, i) => acc + (i.precio * i.cantidad), 0));

        const confirmarPedido = async () => {
            if (procesandoPago.value) return;
            procesandoPago.value = true;
            bannerPago.value = null;
            try {
                const items = carrito.value.map(i => ({ id_producto: i.id_producto, cantidad: i.cantidad }));
                const metodoSeleccionado = pagosConfig.value.mp_habilitado ? metodoPago.value : 'local';
                const res = await api.post('/privado/tienda/pedidos', {
                    items,
                    metodo_pago: metodoSeleccionado
                });

                if (metodoSeleccionado === 'local') {
                    guardarPedidoClienteLocal(res.data.id_pedido);
                    ticketData.value = {
                        id_pedido: res.data.id_pedido,
                        fecha: new Date().toLocaleString(),
                        total: res.data.total,
                        metodo_pago: 'local',
                        estado_pago: 'pendiente_local',
                        mp_payment_id: null,
                        items: [...carrito.value]
                    };
                    carrito.value = [];
                    mostrarCarrito.value = false;
                    mostrarTicket.value = true;
                    await cargarProductos();
                } else if (res.data.modo === 'demo') {
                    // Abrir simulador interactivo para demostrarle al cliente
                    pedidoDemo.value = {
                        id_pedido: res.data.id_pedido,
                        total: res.data.total,
                        items: [...carrito.value]
                    };
                    mostrarCarrito.value = false;
                    mostrarCheckoutDemo.value = true;
                } else if (res.data.init_point) {
                    // Redirigir a Mercado Pago Checkout Pro real (Sandbox o Producción)
                    guardarPedidoClienteLocal(res.data.id_pedido);
                    carrito.value = [];
                    window.location.href = res.data.init_point;
                } else {
                    alert('No se recibió un enlace de pago de Mercado Pago.');
                }
            } catch (err) {
                alert(err.response?.data?.error || "Error al procesar el pedido. Puede que no haya stock suficiente.");
                cargarProductos();
            } finally {
                procesandoPago.value = false;
            }
        };

        const finalizarPagoDemo = async (resultado) => {
            if (!pedidoDemo.value || procesandoDemo.value) return;
            procesandoDemo.value = true;
            try {
                const res = await api.post(`/privado/tienda/pedidos/${pedidoDemo.value.id_pedido}/confirmar-demo`, {
                    resultado,
                    submetodo: tabDemo.value
                });
                const p = res.data?.pedido;
                mostrarCheckoutDemo.value = false;

                if (resultado === 'aprobado' && p) {
                    guardarPedidoClienteLocal(p.id_pedido);
                    ticketData.value = {
                        id_pedido: p.id_pedido,
                        fecha: new Date().toLocaleString(),
                        total: p.total,
                        metodo_pago: p.metodo_pago,
                        estado_pago: p.estado_pago,
                        mp_payment_id: p.mp_payment_id,
                        items: [...pedidoDemo.value.items]
                    };
                    carrito.value = [];
                    mostrarTicket.value = true;
                    bannerPago.value = { tipo: 'exito', texto: `¡Pago aprobado (Modo Demo)! Comprobante ${p.mp_payment_id}.` };
                } else {
                    bannerPago.value = { tipo: 'error', texto: `Pago rechazado (simulación) para el pedido #${pedidoDemo.value.id_pedido}. Tu carrito sigue disponible.` };
                }
                pedidoDemo.value = null;
                await cargarProductos();
            } catch (err) {
                alert(err.response?.data?.error || 'Error al procesar el pago simulado.');
            } finally {
                procesandoDemo.value = false;
            }
        };

        return {
            productos, carrito, mostrarCarrito, agregarAlCarrito, quitarDelCarrito,
            totalCarrito, confirmarPedido, mostrarTicket, ticketData, assetUrl,
            pagosConfig, metodoPago, procesandoPago, bannerPago, etiquetaPago,
            mostrarCheckoutDemo, pedidoDemo, tabDemo, formTarjetaDemo, procesandoDemo, finalizarPagoDemo
        };
    },
    template: `
        <div class="text-black">
            <div class="flex flex-col md:flex-row justify-between items-center mb-6 gap-4">
                <div>
                    <h2 class="text-3xl font-bold text-black">Tienda de Insumos</h2>
                    <p v-if="pagosConfig.mp_habilitado" class="text-sm text-blue-600 font-semibold mt-1">
                        &#128179; Aceptamos Mercado Pago, Tarjetas de Débito/Crédito y pago en el local
                    </p>
                </div>
                <div class="flex flex-wrap items-center gap-3">
                    <router-link to="/mis-pedidos" class="bg-white hover:bg-blue-50 text-blue-600 border-2 border-blue-600 px-5 py-2.5 rounded-full font-bold shadow transition-colors flex items-center gap-2">
                        &#127903; Mis Pedidos / Tickets
                    </router-link>
                    <button @click="mostrarCarrito = true" class="bg-blue-600 px-6 py-3 rounded-full font-bold text-white shadow-lg hover:bg-blue-700 transition-colors">
                        &#128722; Ver Carrito ({{ carrito.length }})
                    </button>
                </div>
            </div>

            <!-- Banner resultado de pago -->
            <div v-if="bannerPago" class="mb-6 p-4 rounded-lg border flex justify-between items-center shadow-sm"
                :class="bannerPago.tipo === 'exito' ? 'bg-green-50 border-green-600 text-green-900' : (bannerPago.tipo === 'pendiente' ? 'bg-yellow-50 border-yellow-600 text-yellow-900' : 'bg-red-50 border-red-600 text-red-900')">
                <span class="font-semibold text-sm md:text-base">{{ bannerPago.texto }}</span>
                <button @click="bannerPago = null" class="font-bold text-lg px-2">&times;</button>
            </div>
            
            <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
                <div v-for="prod in productos" :key="prod.id_producto" class="bg-white text-black p-4 rounded-lg shadow-xl hover:border-blue-500 transition-all flex flex-col border border-blue-600/40">
                    <img v-if="prod.imagen_url" :src="assetUrl(prod.imagen_url)" class="h-48 w-full object-cover rounded mb-4">
                    <div v-else class="h-48 w-full bg-gray-100 border border-gray-200 rounded mb-4 flex items-center justify-center text-black/70">Sin imagen</div>
                    
                    <h3 class="font-bold text-lg text-black">{{ prod.nombre }}</h3>
                    <p class="text-xs font-semibold text-blue-600 uppercase tracking-wide">{{ prod.categoria }}</p>
                    <p class="font-black text-2xl text-blue-600 my-2">\${{ prod.precio }}</p>
                    
                    <div class="mt-auto pt-4 border-t border-gray-200">
                        <p class="text-sm font-medium mb-3 text-black">Stock: 
                            <span :class="prod.stock > 0 ? 'bg-green-700 text-white px-2 py-1 rounded' : 'bg-blue-700 text-white px-2 py-1 rounded'">
                                {{ prod.stock > 0 ? prod.stock + ' disp.' : 'Agotado' }}
                            </span>
                        </p>
                        
                        <button @click="agregarAlCarrito(prod)" :disabled="prod.stock == 0" 
                            class="w-full bg-blue-600 text-white font-bold py-2 rounded hover:bg-blue-700 disabled:bg-gray-300 disabled:text-gray-600 disabled:cursor-not-allowed transition-colors">
                            {{ prod.stock > 0 ? 'Agregar al Pedido' : 'Sin Stock' }}
                        </button>
                    </div>
                </div>
            </div>

            <!-- Modal Carrito -->
            <div v-if="mostrarCarrito" class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50 backdrop-blur-sm">
                <div class="bg-white text-black p-6 rounded-xl shadow-2xl max-w-md w-full border-t-4 border-blue-600 border border-gray-200 max-h-[90vh] overflow-y-auto">
                    <div class="flex justify-between items-center mb-6">
                        <h3 class="text-2xl font-black text-black">Tu Pedido</h3>
                        <button @click="mostrarCarrito = false" class="text-black hover:text-blue-600 transition-colors">
                            <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg>
                        </button>
                    </div>
                    <div v-if="carrito.length === 0" class="text-center py-8 text-black">
                        <p class="text-4xl mb-2">&#128722;</p>
                        <p>El carrito está vacío.</p>
                    </div>
                    <div v-else>
                        <div class="max-h-52 overflow-y-auto pr-2 mb-4">
                            <div v-for="item in carrito" :key="item.id_producto" class="flex justify-between items-center border-b border-gray-200 py-3 text-black">
                                <div class="flex-1">
                                    <p class="font-bold text-black">{{ item.nombre }}</p>
                                    <p class="text-sm text-black/80">\${{ item.precio }} x {{ item.cantidad }}</p>
                                </div>
                                <div class="flex items-center gap-3">
                                    <span class="font-bold text-black">\${{ item.precio * item.cantidad }}</span>
                                    <button @click="quitarDelCarrito(item.id_producto)" class="text-white hover:bg-blue-700 p-1.5 bg-blue-600 rounded">
                                        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
                                    </button>
                                </div>
                            </div>
                        </div>

                        <div class="bg-blue-50 border border-blue-600/40 p-4 rounded-lg mt-4">
                            <div class="flex justify-between font-black text-xl text-black">
                                <span>TOTAL:</span>
                                <span class="text-blue-600">\${{ totalCarrito }}</span>
                            </div>
                        </div>

                        <!-- Selector de Medio de Pago -->
                        <div class="mt-5 space-y-2.5">
                            <p class="text-sm font-bold text-black">¿Cómo querés pagar?</p>

                            <label v-if="pagosConfig.mp_habilitado"
                                class="flex items-start gap-3 p-3.5 rounded-lg border-2 cursor-pointer transition-all"
                                :class="metodoPago === 'mercadopago' ? 'border-sky-500 bg-sky-50' : 'border-gray-200 hover:border-sky-300 bg-white'">
                                <input type="radio" value="mercadopago" v-model="metodoPago" class="mt-1 accent-sky-600">
                                <div class="flex-1">
                                    <div class="flex items-center justify-between gap-2">
                                        <span class="font-bold text-black text-sm">Mercado Pago / Tarjeta</span>
                                        <span class="text-[11px] font-bold px-2 py-0.5 rounded-full"
                                            :class="pagosConfig.modo === 'demo' ? 'bg-amber-100 text-amber-800 border border-amber-300' : 'bg-sky-600 text-white'">
                                            {{ pagosConfig.modo === 'demo' ? 'Modo Demo' : 'Pago Seguro' }}
                                        </span>
                                    </div>
                                    <p class="text-xs text-black/75 mt-0.5">Cuenta de Mercado Pago, Visa, Mastercard, débito o crédito.</p>
                                </div>
                            </label>

                            <label class="flex items-start gap-3 p-3.5 rounded-lg border-2 cursor-pointer transition-all"
                                :class="metodoPago === 'local' ? 'border-blue-600 bg-blue-50' : 'border-gray-200 hover:border-blue-300 bg-white'">
                                <input type="radio" value="local" v-model="metodoPago" class="mt-1 accent-blue-600">
                                <div class="flex-1">
                                    <span class="font-bold text-black text-sm">Pagar en el local</span>
                                    <p class="text-xs text-black/75 mt-0.5">Efectivo o transferencia al retirar el pedido por la barbería.</p>
                                </div>
                            </label>
                        </div>

                        <button @click="confirmarPedido" :disabled="procesandoPago"
                            class="w-full font-black py-4 rounded-lg mt-5 shadow-md transition-colors text-base disabled:opacity-60"
                            :class="metodoPago === 'mercadopago' && pagosConfig.mp_habilitado ? 'bg-sky-500 hover:bg-sky-600 text-white' : 'bg-blue-600 hover:bg-blue-700 text-white'">
                            <template v-if="procesandoPago">Procesando...</template>
                            <template v-else-if="metodoPago === 'mercadopago' && pagosConfig.mp_habilitado">
                                &#128179; Pagar con Mercado Pago / Tarjeta
                            </template>
                            <template v-else>
                                Confirmar Pedido (Pago en local)
                            </template>
                        </button>
                    </div>
                </div>
            </div>

            <!-- Modal Checkout Simulado (Modo Demo para mostrar al cliente) -->
            <div v-if="mostrarCheckoutDemo && pedidoDemo" class="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center p-4 z-50 backdrop-blur-sm">
                <div class="bg-white text-black rounded-xl shadow-2xl max-w-md w-full overflow-hidden border border-sky-500">
                    <div class="bg-sky-500 text-white px-6 py-4 flex justify-between items-center">
                        <div>
                            <p class="text-xs uppercase tracking-wider font-bold opacity-90">Checkout Pro · Modo Demo</p>
                            <h3 class="text-xl font-black">Mercado Pago</h3>
                        </div>
                        <button @click="mostrarCheckoutDemo = false" class="text-white hover:opacity-80 text-2xl font-bold leading-none">&times;</button>
                    </div>

                    <div class="bg-amber-50 border-b border-amber-200 px-6 py-2.5 text-xs text-amber-900 font-medium">
                        Simulación sin cobro real. Cuando conectes el Access Token en <strong>Ventas</strong>, este paso abre el checkout oficial de Mercado Pago.
                    </div>

                    <div class="p-6">
                        <div class="flex justify-between items-center bg-gray-50 border border-gray-200 rounded-lg p-3 mb-4">
                            <span class="text-sm font-semibold text-black/80">Pedido #{{ pedidoDemo.id_pedido }}</span>
                            <span class="text-xl font-black text-sky-600">\${{ pedidoDemo.total }}</span>
                        </div>

                        <!-- Tabs Tarjeta vs Cuenta MP -->
                        <div class="grid grid-cols-2 gap-2 mb-4">
                            <button @click="tabDemo = 'tarjeta'" type="button"
                                class="py-2.5 px-3 rounded-lg font-bold text-sm border-2 transition-colors"
                                :class="tabDemo === 'tarjeta' ? 'border-sky-500 bg-sky-50 text-sky-900' : 'border-gray-200 text-black/70 hover:bg-gray-50'">
                                &#128179; Tarjeta
                            </button>
                            <button @click="tabDemo = 'mercadopago'" type="button"
                                class="py-2.5 px-3 rounded-lg font-bold text-sm border-2 transition-colors"
                                :class="tabDemo === 'mercadopago' ? 'border-sky-500 bg-sky-50 text-sky-900' : 'border-gray-200 text-black/70 hover:bg-gray-50'">
                                &#128241; Mercado Pago
                            </button>
                        </div>

                        <div v-if="tabDemo === 'tarjeta'" class="space-y-3 mb-5">
                            <div>
                                <label class="block text-xs font-bold text-black/80 mb-1">Número de tarjeta (Prueba)</label>
                                <input v-model="formTarjetaDemo.numero" type="text" class="w-full border border-gray-300 rounded p-2 text-sm font-mono">
                            </div>
                            <div>
                                <label class="block text-xs font-bold text-black/80 mb-1">Titular</label>
                                <input v-model="formTarjetaDemo.titular" type="text" class="w-full border border-gray-300 rounded p-2 text-sm">
                            </div>
                            <div class="grid grid-cols-2 gap-3">
                                <div>
                                    <label class="block text-xs font-bold text-black/80 mb-1">Vencimiento</label>
                                    <input v-model="formTarjetaDemo.vencimiento" type="text" class="w-full border border-gray-300 rounded p-2 text-sm">
                                </div>
                                <div>
                                    <label class="block text-xs font-bold text-black/80 mb-1">Código seguridad</label>
                                    <input v-model="formTarjetaDemo.cvv" type="text" class="w-full border border-gray-300 rounded p-2 text-sm">
                                </div>
                            </div>
                            <div>
                                <label class="block text-xs font-bold text-black/80 mb-1">Cuotas</label>
                                <select v-model="formTarjetaDemo.cuotas" class="w-full border border-gray-300 rounded p-2 text-sm">
                                    <option :value="1">1 pago de \${{ pedidoDemo.total }} (sin interés)</option>
                                    <option :value="3">3 cuotas de \${{ (pedidoDemo.total / 3).toFixed(2) }}</option>
                                    <option :value="6">6 cuotas de \${{ (pedidoDemo.total / 6).toFixed(2) }}</option>
                                </select>
                            </div>
                        </div>

                        <div v-else class="bg-sky-50 border border-sky-200 rounded-lg p-4 text-center mb-5">
                            <p class="text-3xl mb-2">&#128241;</p>
                            <p class="font-bold text-sky-900">Dinero en cuenta de Mercado Pago</p>
                            <p class="text-xs text-sky-800 mt-1">Al confirmar, el cliente autoriza el pago desde su app de Mercado Pago en segundos.</p>
                        </div>

                        <div class="space-y-2.5">
                            <button @click="finalizarPagoDemo('aprobado')" :disabled="procesandoDemo"
                                class="w-full bg-sky-500 hover:bg-sky-600 text-white font-black py-3 rounded-lg shadow transition-colors disabled:opacity-60">
                                {{ procesandoDemo ? 'Procesando...' : 'Pagar $' + pedidoDemo.total + ' (Aprobar Demo)' }}
                            </button>
                            <button @click="finalizarPagoDemo('rechazado')" :disabled="procesandoDemo"
                                class="w-full bg-white hover:bg-red-50 text-red-700 border border-red-300 font-bold py-2.5 rounded-lg text-sm transition-colors">
                                Simular Pago Rechazado
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            <!-- Modal Ticket -->
            <div v-if="mostrarTicket" class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
                <div class="bg-white text-black p-8 rounded-lg shadow-2xl max-w-sm w-full text-center relative overflow-hidden border border-blue-600">
                    <div class="absolute top-0 left-0 w-full h-3 bg-blue-600"></div>
                    <div class="absolute bottom-0 left-0 w-full h-3 bg-blue-600"></div>
                    
                    <div class="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 border-2"
                        :class="ticketData.estado_pago === 'aprobado' ? 'bg-green-50 border-green-600' : 'bg-blue-50 border-blue-600'">
                        <svg class="w-8 h-8" :class="ticketData.estado_pago === 'aprobado' ? 'text-green-600' : 'text-blue-600'" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path></svg>
                    </div>
                    
                    <h2 class="text-3xl font-black text-black tracking-tight">TICKET DE VENTA</h2>
                    <p class="text-blue-600 mb-3 tracking-widest text-sm uppercase font-bold">La Barbería del Barrio</p>

                    <div class="mb-5">
                        <span class="inline-block px-3 py-1 rounded-full text-xs font-bold"
                            :class="ticketData.estado_pago === 'aprobado' ? 'bg-green-100 text-green-800 border border-green-400' : 'bg-blue-50 text-blue-800 border border-blue-300'">
                            {{ etiquetaPago(ticketData.metodo_pago, ticketData.estado_pago) }}
                        </span>
                    </div>
                    
                    <div class="bg-gray-50 border border-gray-200 rounded p-4 mb-6 text-black">
                        <div class="flex justify-between text-sm text-black mb-2 border-b border-gray-200 pb-2">
                            <span class="font-bold">Ticket #</span>
                            <span>{{ ticketData.id_pedido }}</span>
                        </div>
                        <div class="flex justify-between text-sm text-black" :class="ticketData.mp_payment_id ? 'mb-2 border-b border-gray-200 pb-2' : ''">
                            <span class="font-bold">Fecha</span>
                            <span>{{ ticketData.fecha }}</span>
                        </div>
                        <div v-if="ticketData.mp_payment_id" class="flex justify-between text-xs text-black/80">
                            <span class="font-bold">Comprobante</span>
                            <span class="font-mono">{{ ticketData.mp_payment_id }}</span>
                        </div>
                    </div>
                    
                    <div class="text-left text-sm mb-6 max-h-40 overflow-y-auto text-black">
                        <div v-for="item in ticketData.items" class="flex justify-between mb-2 pb-2 border-b border-gray-200 border-dashed">
                            <span class="font-medium text-black">{{ item.cantidad }}x {{ item.nombre }}</span>
                            <span class="font-bold text-black">\${{ item.precio * item.cantidad }}</span>
                        </div>
                    </div>
                    
                    <div class="flex justify-between items-center font-black text-2xl border-t-2 border-blue-600 pt-4 mb-4 text-black">
                        <span>TOTAL</span>
                        <span class="text-blue-600">\${{ ticketData.total }}</span>
                    </div>

                    <p class="text-xs text-blue-800 bg-blue-50 border border-blue-200 rounded-lg p-2.5 mb-5">
                        Tu ticket queda guardado en <strong>Mis Pedidos</strong> para mostrarlo al retirar en la barbería sin necesidad de sacar captura.
                    </p>
                    
                    <div class="space-y-2.5">
                        <button @click="mostrarTicket = false; $router.push('/mis-pedidos')" class="w-full bg-white hover:bg-blue-50 text-blue-600 border-2 border-blue-600 font-bold py-2.5 rounded-lg transition-colors">
                            &#127903; Ir a Mis Pedidos
                        </button>
                        <button @click="mostrarTicket = false" class="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 rounded-lg transition-colors">
                            Cerrar Ticket
                        </button>
                    </div>
                </div>
            </div>
        </div>
    `
};

const MisPedidos = {
    setup() {
        const { ref, onMounted, computed } = Vue;
        const pedidos = ref([]);
        const cargando = ref(true);
        const ticketActivo = ref(null);

        const cargarMisPedidos = async () => {
            cargando.value = true;
            try {
                const res = await api.get(`/privado/tienda/mis-pedidos?_t=${Date.now()}`);
                pedidos.value = Array.isArray(res.data) ? res.data : [];
            } catch (err) {
                if (err.response?.status === 404) {
                    // Respaldo seguro usando /verificar-pago (validado por JWT en servidor) mientras se actualiza Alwaysdata
                    const idsLocales = obtenerPedidosClienteLocal();
                    const resultados = await Promise.all(
                        idsLocales.map(async (id) => {
                            try {
                                const r = await api.get(`/privado/tienda/pedidos/${id}/verificar-pago?_t=${Date.now()}`);
                                return r.data?.pedido || null;
                            } catch (_) {
                                return null;
                            }
                        })
                    );
                    pedidos.value = resultados
                        .filter(Boolean)
                        .sort((a, b) => Number(a.entregado) - Number(b.entregado) || Number(b.id_pedido) - Number(a.id_pedido));
                } else {
                    console.error('Error al cargar mis pedidos:', err);
                }
            } finally {
                cargando.value = false;
            }
        };

        onMounted(cargarMisPedidos);

        const pedidosPendientes = computed(() =>
            pedidos.value.filter(p => Number(p.entregado) === 0 && p.estado_pago !== 'rechazado')
        );

        const pedidosHistorial = computed(() =>
            pedidos.value.filter(p => Number(p.entregado) === 1 || p.estado_pago === 'rechazado')
        );

        const etiquetaPago = (metodo, estado) => {
            if (estado === 'aprobado') {
                return metodo === 'tarjeta' ? 'PAGADO · Tarjeta' : 'PAGADO · Mercado Pago';
            }
            if (estado === 'pendiente') return 'Pago pendiente de confirmación';
            if (estado === 'rechazado') return 'Pago rechazado';
            return 'Paga al retirar en el local';
        };

        const formatearFecha = (fechaStr) => {
            if (!fechaStr) return '';
            const d = new Date(fechaStr.replace(' ', 'T'));
            return isNaN(d.getTime()) ? fechaStr : d.toLocaleString();
        };

        const abrirTicket = (pedido) => {
            ticketActivo.value = pedido;
        };

        const cerrarTicket = () => {
            ticketActivo.value = null;
        };

        return {
            pedidos, cargando, pedidosPendientes, pedidosHistorial,
            ticketActivo, cargarMisPedidos, etiquetaPago, formatearFecha,
            abrirTicket, cerrarTicket, assetUrl
        };
    },
    template: `
        <div class="text-black max-w-5xl mx-auto">
            <div class="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-4">
                <div>
                    <h2 class="text-3xl font-black text-black">Mis Pedidos y Tickets</h2>
                    <p class="text-sm text-black/75 mt-1">
                        Acá quedan guardados tus pedidos de la tienda. Mostrá el ticket en la barbería para retirar tus productos.
                    </p>
                </div>
                <div class="flex items-center gap-3">
                    <button @click="cargarMisPedidos" class="bg-white hover:bg-blue-50 text-black border border-blue-600/60 px-4 py-2 rounded-lg font-bold text-sm transition-colors">
                        &#128260; Actualizar
                    </button>
                    <router-link to="/tienda" class="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2 rounded-lg font-bold text-sm shadow transition-colors">
                        Ir a la Tienda
                    </router-link>
                </div>
            </div>

            <div v-if="cargando" class="text-center py-12 text-black/70 font-semibold">
                Cargando tus pedidos...
            </div>

            <div v-else-if="pedidos.length === 0" class="bg-white border-2 border-dashed border-blue-600/40 rounded-xl p-10 text-center shadow-sm">
                <p class="text-5xl mb-3">&#127903;</p>
                <h3 class="text-xl font-bold text-black mb-2">Todavía no realizaste pedidos</h3>
                <p class="text-sm text-black/70 mb-5">Cuando compres máquinas, pomadas o cualquier insumo en la tienda, tu ticket de retiro va a aparecer guardado acá.</p>
                <router-link to="/tienda" class="inline-block bg-blue-600 hover:bg-blue-700 text-white px-6 py-3 rounded-lg font-bold shadow transition-colors">
                    Explorar la Tienda
                </router-link>
            </div>

            <div v-else class="space-y-8">
                <!-- Pendientes de retiro -->
                <section v-if="pedidosPendientes.length > 0">
                    <div class="flex items-center gap-2 mb-4">
                        <span class="w-3 h-3 rounded-full bg-blue-600"></span>
                        <h3 class="text-xl font-extrabold text-black">Pendientes de Retiro ({{ pedidosPendientes.length }})</h3>
                    </div>

                    <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
                        <div v-for="p in pedidosPendientes" :key="p.id_pedido"
                            class="bg-white border-2 border-blue-600 rounded-xl p-5 shadow-lg flex flex-col justify-between">
                            <div>
                                <div class="flex justify-between items-start gap-2 border-b border-gray-200 pb-3 mb-3">
                                    <div>
                                        <span class="text-xs font-bold uppercase tracking-wider text-blue-600">Ticket de Retiro</span>
                                        <h4 class="text-2xl font-black text-black">Pedido #{{ p.id_pedido }}</h4>
                                        <p class="text-xs text-black/65 mt-0.5">{{ formatearFecha(p.fecha) }}</p>
                                    </div>
                                    <span class="text-xs font-extrabold px-3 py-1 rounded-full whitespace-nowrap"
                                        :class="p.estado_pago === 'pendiente' ? 'bg-yellow-100 text-yellow-900 border border-yellow-400' : 'bg-amber-100 text-amber-900 border border-amber-400'">
                                        {{ p.estado_pago === 'pendiente' ? 'Pago pendiente' : 'Pendiente de retiro' }}
                                    </span>
                                </div>

                                <div class="mb-3">
                                    <span class="inline-block text-xs font-bold px-2.5 py-1 rounded-full"
                                        :class="p.estado_pago === 'aprobado' ? 'bg-green-100 text-green-800 border border-green-400' : 'bg-blue-50 text-blue-800 border border-blue-300'">
                                        {{ etiquetaPago(p.metodo_pago, p.estado_pago) }}
                                    </span>
                                </div>

                                <ul class="space-y-2 mb-4">
                                    <li v-for="(item, idx) in p.detalles" :key="idx"
                                        class="flex items-center justify-between gap-3 text-sm bg-gray-50 border border-gray-200 rounded-lg px-3 py-2">
                                        <div class="flex items-center gap-2.5 min-w-0">
                                            <img v-if="item.imagen_url" :src="assetUrl(item.imagen_url)" class="w-10 h-10 object-cover rounded border border-gray-300 shrink-0">
                                            <span class="font-semibold text-black truncate">{{ item.cantidad }}x {{ item.nombre }}</span>
                                        </div>
                                        <span class="font-bold text-black whitespace-nowrap">\${{ item.precio_unitario * item.cantidad }}</span>
                                    </li>
                                </ul>
                            </div>

                            <div class="pt-3 border-t border-gray-200 flex items-center justify-between gap-3">
                                <div>
                                    <span class="block text-xs text-black/65 font-semibold">TOTAL</span>
                                    <span class="text-2xl font-black text-blue-600">\${{ p.total }}</span>
                                </div>
                                <button @click="abrirTicket(p)"
                                    class="bg-blue-600 hover:bg-blue-700 text-white font-extrabold px-5 py-3 rounded-lg shadow-md transition-colors flex items-center gap-2">
                                    &#127903; Mostrar Ticket
                                </button>
                            </div>
                        </div>
                    </div>
                </section>

                <!-- Historial (Entregados / Otros) -->
                <section v-if="pedidosHistorial.length > 0">
                    <div class="flex items-center gap-2 mb-4">
                        <span class="w-3 h-3 rounded-full bg-green-600"></span>
                        <h3 class="text-xl font-extrabold text-black">Historial de Pedidos ({{ pedidosHistorial.length }})</h3>
                    </div>

                    <div class="space-y-3">
                        <div v-for="p in pedidosHistorial" :key="p.id_pedido"
                            class="bg-white border border-gray-300 rounded-xl p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div class="space-y-1">
                                <div class="flex flex-wrap items-center gap-2">
                                    <span class="font-black text-lg text-black">Pedido #{{ p.id_pedido }}</span>
                                    <span v-if="Number(p.entregado) === 1" class="bg-green-100 text-green-800 border border-green-400 text-xs font-extrabold px-2.5 py-0.5 rounded-full">
                                        &#x2713; Retirado / Entregado
                                    </span>
                                    <span v-else class="bg-red-100 text-red-800 border border-red-300 text-xs font-extrabold px-2.5 py-0.5 rounded-full">
                                        Pago rechazado
                                    </span>
                                    <span class="text-xs text-black/65">{{ formatearFecha(p.fecha) }}</span>
                                </div>
                                <p class="text-sm text-black/80">
                                    {{ (p.detalles || []).map(d => d.cantidad + 'x ' + d.nombre).join(' · ') }}
                                </p>
                            </div>
                            <div class="flex items-center gap-4 shrink-0">
                                <span class="text-xl font-black text-blue-600">\${{ p.total }}</span>
                                <button v-if="p.estado_pago !== 'rechazado'" @click="abrirTicket(p)"
                                    class="bg-white hover:bg-blue-50 text-blue-600 border border-blue-600 font-bold px-4 py-2 rounded-lg text-sm transition-colors">
                                    Ver Comprobante
                                </button>
                            </div>
                        </div>
                    </div>
                </section>
            </div>

            <!-- Modal Ticket de Retiro -->
            <div v-if="ticketActivo" @click.self="cerrarTicket" class="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center p-4 z-50 backdrop-blur-sm">
                <div class="bg-white text-black p-7 rounded-xl shadow-2xl max-w-sm w-full text-center relative overflow-hidden border-2 border-blue-600 max-h-[92vh] overflow-y-auto">
                    <div class="absolute top-0 left-0 w-full h-3 bg-blue-600"></div>
                    <div class="absolute bottom-0 left-0 w-full h-3 bg-blue-600"></div>

                    <p class="text-xs uppercase tracking-widest font-extrabold text-blue-600 mt-1">La Barbería del Barrio</p>
                    <h2 class="text-2xl font-black text-black tracking-tight mt-0.5">TICKET DE RETIRO</h2>

                    <div class="my-4 py-3 px-4 rounded-xl border-2 border-dashed"
                        :class="Number(ticketActivo.entregado) === 1 ? 'bg-green-50 border-green-500' : 'bg-blue-50 border-blue-600'">
                        <p class="text-xs font-bold uppercase tracking-wider text-black/70">Código de Pedido</p>
                        <p class="text-4xl font-black tracking-wider text-blue-700">#{{ ticketActivo.id_pedido }}</p>
                        <div class="mt-2 flex flex-wrap justify-center gap-1.5">
                            <span v-if="Number(ticketActivo.entregado) === 1" class="inline-block px-3 py-1 rounded-full text-xs font-extrabold bg-green-600 text-white">
                                &#x2713; ENTREGADO
                            </span>
                            <span v-else-if="ticketActivo.estado_pago === 'pendiente'" class="inline-block px-3 py-1 rounded-full text-xs font-extrabold bg-yellow-300 text-black">
                                PAGO PENDIENTE
                            </span>
                            <span v-else class="inline-block px-3 py-1 rounded-full text-xs font-extrabold bg-amber-400 text-black">
                                PENDIENTE DE RETIRO
                            </span>
                            <span class="inline-block px-3 py-1 rounded-full text-xs font-bold"
                                :class="ticketActivo.estado_pago === 'aprobado' ? 'bg-green-100 text-green-800 border border-green-400' : 'bg-white text-blue-800 border border-blue-300'">
                                {{ etiquetaPago(ticketActivo.metodo_pago, ticketActivo.estado_pago) }}
                            </span>
                        </div>
                    </div>

                    <div class="bg-gray-50 border border-gray-200 rounded-lg p-3.5 mb-4 text-black text-sm">
                        <div class="flex justify-between mb-2 border-b border-gray-200 pb-2">
                            <span class="font-bold">Cliente</span>
                            <span class="font-semibold">{{ ticketActivo.cliente }}</span>
                        </div>
                        <div class="flex justify-between" :class="ticketActivo.mp_payment_id ? 'mb-2 border-b border-gray-200 pb-2' : ''">
                            <span class="font-bold">Fecha</span>
                            <span>{{ formatearFecha(ticketActivo.fecha) }}</span>
                        </div>
                        <div v-if="ticketActivo.mp_payment_id" class="flex justify-between text-xs text-black/80">
                            <span class="font-bold">Comprobante</span>
                            <span class="font-mono">{{ ticketActivo.mp_payment_id }}</span>
                        </div>
                    </div>

                    <div class="text-left text-sm mb-4 max-h-44 overflow-y-auto text-black">
                        <div v-for="(item, idx) in ticketActivo.detalles" :key="idx"
                            class="flex justify-between gap-2 mb-2 pb-2 border-b border-gray-200 border-dashed">
                            <span class="font-medium text-black">{{ item.cantidad }}x {{ item.nombre }}</span>
                            <span class="font-bold text-black whitespace-nowrap">\${{ item.precio_unitario * item.cantidad }}</span>
                        </div>
                    </div>

                    <div class="flex justify-between items-center font-black text-2xl border-t-2 border-blue-600 pt-3 mb-4 text-black">
                        <span>TOTAL</span>
                        <span class="text-blue-600">\${{ ticketActivo.total }}</span>
                    </div>

                    <p v-if="Number(ticketActivo.entregado) === 0" class="text-xs text-black/75 bg-gray-100 rounded-lg p-2.5 mb-5">
                        Mostrá esta pantalla en el mostrador de la barbería para retirar tu pedido.
                    </p>

                    <button @click="cerrarTicket" class="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 rounded-lg transition-colors">
                        Cerrar Ticket
                    </button>
                </div>
            </div>
        </div>
    `
};

const AdminProductos = {
    setup() {
        const { ref, onMounted } = Vue;
        const productos = ref([]);
        const form = ref({ nombre: '', categoria: '', precio: 0, stock: 0 });
        const imagenFile = ref(null);

        const cargarProductos = async () => {
            const res = await api.get('/tienda/productos');
            productos.value = res.data;
        };

        onMounted(cargarProductos);

        const onFileChange = (e) => {
            imagenFile.value = e.target.files[0];
        };

        const guardarProducto = async () => {
            try {
                const formData = new FormData();
                formData.append('nombre', form.value.nombre);
                formData.append('categoria', form.value.categoria);
                formData.append('precio', form.value.precio);
                formData.append('stock', form.value.stock);
                if (imagenFile.value) {
                    formData.append('imagen', imagenFile.value);
                }

                await api.post('/privado/tienda/productos', formData);
                form.value = { nombre: '', categoria: '', precio: 0, stock: 0 };
                imagenFile.value = null;
                document.getElementById('fileInput').value = '';
                cargarProductos();
                alert('Producto guardado correctamente');
            } catch (err) {
                alert('Error al guardar: ' + (err.response?.data?.message || err.message));
                console.error(err);
            }
        };

        const eliminarProducto = async (id) => {
            if(confirm('¿Eliminar producto?')) {
                await api.delete(`/privado/tienda/productos/${id}`);
                cargarProductos();
            }
        };

        return { productos, form, guardarProducto, onFileChange, eliminarProducto, assetUrl };
    },
    template: `
        <div class="text-black">
            <h2 class="text-2xl font-bold mb-4 text-black">Gestionar Insumos</h2>
            <div class="bg-white text-black p-6 rounded-lg shadow-xl mb-6 border-t-4 border-blue-600 border border-gray-200">
                <h3 class="font-bold mb-4 text-lg text-black">Agregar Nuevo Producto</h3>
                <form @submit.prevent="guardarProducto" class="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <input v-model="form.nombre" placeholder="Nombre del Producto" required class="border border-blue-600/50 p-3 rounded bg-white text-black focus:ring-2 focus:ring-blue-600 outline-none">
                    <input v-model="form.categoria" placeholder="Categoría (ej. Pomada, Aceite)" required class="border border-blue-600/50 p-3 rounded bg-white text-black focus:ring-2 focus:ring-blue-600 outline-none">
                    <input v-model="form.precio" type="number" step="0.01" placeholder="Precio ($)" required class="border border-blue-600/50 p-3 rounded bg-white text-black focus:ring-2 focus:ring-blue-600 outline-none">
                    <input v-model="form.stock" type="number" placeholder="Unidades en Stock" required class="border border-blue-600/50 p-3 rounded bg-white text-black focus:ring-2 focus:ring-blue-600 outline-none">
                    
                    <div class="md:col-span-2 border-2 border-dashed border-blue-600/60 bg-gray-50 rounded p-4 hover:border-blue-500 transition-colors">
                        <label class="block text-sm font-bold text-black mb-2">Foto del producto (Opcional)</label>
                        <input type="file" id="fileInput" @change="onFileChange" accept="image/*" class="w-full text-black">
                    </div>
                    
                    <button type="submit" class="bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 rounded md:col-span-2 transition-colors shadow-md">
                        Guardar Producto en Catálogo
                    </button>
                </form>
            </div>
            
            <div class="bg-white shadow-xl rounded-lg overflow-x-auto border border-blue-600/40">
                <table class="w-full min-w-[600px] text-left text-black">
                    <thead>
                        <tr class="bg-blue-50 border-b-2 border-blue-600 text-black">
                            <th class="p-4 font-semibold">Producto</th>
                            <th class="p-4 font-semibold text-center">Stock</th>
                            <th class="p-4 font-semibold text-center">Precio</th>
                            <th class="p-4 font-semibold text-right">Acciones</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-if="productos.length === 0">
                            <td colspan="4" class="p-8 text-center text-black">No hay productos cargados en el sistema.</td>
                        </tr>
                        <tr v-for="prod in productos" :key="prod.id_producto" class="border-b border-gray-200 hover:bg-gray-50">
                            <td class="p-4">
                                <div class="flex items-center gap-3">
                                    <div class="w-12 h-12 bg-gray-100 border border-gray-300 rounded overflow-hidden flex-shrink-0">
                                        <img v-if="prod.imagen_url" :src="assetUrl(prod.imagen_url)" class="w-full h-full object-cover">
                                        <span v-else class="w-full h-full flex items-center justify-center text-xs text-black/70">Sin img</span>
                                    </div>
                                    <div>
                                        <p class="font-bold text-black">{{ prod.nombre }}</p>
                                        <p class="text-xs font-semibold text-blue-600 uppercase tracking-wide">{{ prod.categoria }}</p>
                                    </div>
                                </div>
                            </td>
                            <td class="p-4 text-center">
                                <span :class="prod.stock > 0 ? 'bg-green-700 text-white' : 'bg-blue-700 text-white'" class="px-3 py-1 rounded-full text-sm font-bold">
                                    {{ prod.stock }}
                                </span>
                            </td>
                            <td class="p-4 text-center font-bold text-black">\${{ prod.precio }}</td>
                            <td class="p-4 text-right">
                                <button @click="eliminarProducto(prod.id_producto)" class="bg-blue-600 text-white hover:bg-blue-700 px-3 py-1 rounded transition-colors text-sm font-bold">
                                    Eliminar
                                </button>
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>
        </div>
    `
};

const AdminPedidos = {
    setup() {
        const { ref, onMounted } = Vue;
        const pedidos = ref([]);
        const mostrarConfigMp = ref(false);
        const guardandoMp = ref(false);
        const mensajeMp = ref('');
        const exitoMp = ref(false);
        const configMp = ref({
            mp_habilitado: true,
            modo: 'demo',
            access_token: '',
            public_key: '',
            tiene_access_token: false,
            access_token_preview: ''
        });
        
        const cargarPedidos = async () => {
            const res = await api.get(`/privado/tienda/pedidos?_t=${Date.now()}`);
            pedidos.value = res.data;
        };

        const cargarConfigMp = async () => {
            try {
                const res = await api.get(`/privado/config-pagos?_t=${Date.now()}`);
                if (res.data?.data) {
                    configMp.value = {
                        ...configMp.value,
                        ...res.data.data,
                        access_token: ''
                    };
                }
            } catch (err) {}
        };

        const guardarConfigMp = async () => {
            guardandoMp.value = true;
            mensajeMp.value = '';
            exitoMp.value = false;
            try {
                const res = await api.post('/privado/config-pagos', {
                    mp_habilitado: configMp.value.mp_habilitado,
                    modo: configMp.value.modo,
                    access_token: configMp.value.access_token,
                    public_key: configMp.value.public_key
                });
                exitoMp.value = true;
                mensajeMp.value = res.data?.message || 'Configuración de pagos guardada.';
                if (res.data?.data) {
                    configMp.value = { ...configMp.value, ...res.data.data, access_token: '' };
                }
            } catch (err) {
                exitoMp.value = false;
                mensajeMp.value = err.response?.data?.message || 'No se pudo guardar la configuración de Mercado Pago.';
            } finally {
                guardandoMp.value = false;
            }
        };

        const verificarPago = async (idPedido) => {
            try {
                await api.get(`/privado/tienda/pedidos/${idPedido}/verificar-pago`);
                await cargarPedidos();
            } catch (err) {
                alert('No se pudo consultar el estado del pago.');
            }
        };

        const marcarEntregado = async (idPedido) => {
            try {
                await api.put(`/privado/tienda/pedidos/${idPedido}/entregar`);
                pedidos.value = pedidos.value.filter(p => p.id_pedido !== idPedido);
            } catch (err) {
                alert('Error al marcar el pedido como entregado');
            }
        };

        const badgePagoTexto = (p) => {
            if (p.estado_pago === 'aprobado') {
                return p.metodo_pago === 'tarjeta' ? 'Pagado · Tarjeta' : 'Pagado · Mercado Pago';
            }
            if (p.estado_pago === 'pendiente') return 'MP Pendiente';
            if (p.estado_pago === 'rechazado') return 'Pago Rechazado';
            return 'Paga en el local';
        };

        const badgePagoClase = (p) => {
            if (p.estado_pago === 'aprobado') return 'bg-green-100 text-green-800 border border-green-400';
            if (p.estado_pago === 'pendiente') return 'bg-yellow-100 text-yellow-800 border border-yellow-400';
            if (p.estado_pago === 'rechazado') return 'bg-red-100 text-red-800 border border-red-400';
            return 'bg-gray-100 text-gray-800 border border-gray-300';
        };

        onMounted(() => {
            cargarPedidos();
            cargarConfigMp();
        });

        const mostrarTokenMp = ref(false);

        return {
            pedidos, marcarEntregado, verificarPago, badgePagoTexto, badgePagoClase,
            mostrarConfigMp, configMp, guardandoMp, mensajeMp, exitoMp, guardarConfigMp, mostrarTokenMp
        };
    },
    template: `
        <div class="text-black">
            <div class="flex flex-wrap justify-between items-center gap-4 mb-4">
                <h2 class="text-2xl font-bold text-black">Pedidos Realizados</h2>
                <button @click="mostrarConfigMp = !mostrarConfigMp"
                    class="bg-sky-500 hover:bg-sky-600 text-white px-4 py-2 rounded-lg font-bold text-sm shadow transition-colors flex items-center gap-2">
                    <span>&#128179; Configurar Mercado Pago / Tarjetas</span>
                    <span class="text-xs bg-white/20 px-2 py-0.5 rounded uppercase">{{ configMp.modo }}</span>
                </button>
            </div>

            <!-- Panel de Configuración de Mercado Pago -->
            <div v-if="mostrarConfigMp" class="bg-white rounded-xl shadow-lg border-2 border-sky-500/60 p-6 mb-6">
                <div class="flex justify-between items-start mb-4">
                    <div>
                        <h3 class="text-lg font-bold text-black">Integración con Mercado Pago y Tarjetas (Checkout Pro)</h3>
                        <p class="text-xs text-black/75 mt-1">
                            Elegí <strong>Modo Demo</strong> para mostrarle al cliente cómo funciona sin cobrar dinero real, o conectá tu <strong>Access Token</strong> de Mercado Pago Developers para cobrar con Mercado Pago y tarjetas.
                        </p>
                    </div>
                    <button @click="mostrarConfigMp = false" class="text-black/60 hover:text-black font-bold text-xl leading-none">&times;</button>
                </div>

                <div v-if="mensajeMp" class="p-3 rounded-lg mb-4 text-sm font-semibold border"
                    :class="exitoMp ? 'bg-green-50 border-green-500 text-green-900' : 'bg-red-50 border-red-500 text-red-900'">
                    {{ mensajeMp }}
                </div>

                <form @submit.prevent="guardarConfigMp" class="space-y-4">
                    <label class="flex items-center gap-2.5 cursor-pointer">
                        <input type="checkbox" v-model="configMp.mp_habilitado" class="w-4 h-4 accent-sky-600">
                        <span class="font-semibold text-sm text-black">Habilitar pago online (Mercado Pago / Tarjetas) en la Tienda</span>
                    </label>

                    <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <label class="p-3 rounded-lg border-2 cursor-pointer" :class="configMp.modo === 'demo' ? 'border-amber-500 bg-amber-50' : 'border-gray-200'">
                            <input type="radio" value="demo" v-model="configMp.modo" class="mr-2 accent-amber-600">
                            <span class="font-bold text-sm">Modo Demo</span>
                            <p class="text-xs text-black/75 mt-1">Simulador visual de Mercado Pago y tarjeta (sin cuenta).</p>
                        </label>
                        <label class="p-3 rounded-lg border-2 cursor-pointer" :class="configMp.modo === 'sandbox' ? 'border-sky-500 bg-sky-50' : 'border-gray-200'">
                            <input type="radio" value="sandbox" v-model="configMp.modo" class="mr-2 accent-sky-600">
                            <span class="font-bold text-sm">Prueba (Sandbox)</span>
                            <p class="text-xs text-black/75 mt-1">Checkout real con Access Token de prueba (TEST-...).</p>
                        </label>
                        <label class="p-3 rounded-lg border-2 cursor-pointer" :class="configMp.modo === 'produccion' ? 'border-green-600 bg-green-50' : 'border-gray-200'">
                            <input type="radio" value="produccion" v-model="configMp.modo" class="mr-2 accent-green-600">
                            <span class="font-bold text-sm">Producción (Real)</span>
                            <p class="text-xs text-black/75 mt-1">Cobros reales en tu cuenta (APP_USR-...).</p>
                        </label>
                    </div>

                    <div v-if="configMp.modo !== 'demo'" class="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                        <div>
                            <label class="block text-xs font-bold text-black mb-1">
                                Access Token de Mercado Pago
                                <span v-if="configMp.tiene_access_token" class="text-green-700 font-normal">({{ configMp.access_token_preview }})</span>
                            </label>
                            <div class="relative">
                                <input v-model="configMp.access_token" :type="mostrarTokenMp ? 'text' : 'password'"
                                    :placeholder="configMp.tiene_access_token ? 'Dejar vacío para mantener el token actual' : 'Pegá tu TEST-... o APP_USR-...'"
                                    class="w-full border border-sky-500/60 p-2.5 pr-11 rounded text-sm">
                                <button type="button" @click="mostrarTokenMp = !mostrarTokenMp" :title="mostrarTokenMp ? 'Ocultar token' : 'Ver token'" :aria-label="mostrarTokenMp ? 'Ocultar token' : 'Ver token'" class="absolute inset-y-0 right-0 flex items-center px-3 text-gray-500 hover:text-blue-600 focus:outline-none cursor-pointer">
                                    <svg v-if="!mostrarTokenMp" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.8" stroke="currentColor" class="w-5 h-5">
                                        <path stroke-linecap="round" stroke-linejoin="round" d="M2.036 12.322a1.012 1.012 0 0 1 0-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178Z" />
                                        <path stroke-linecap="round" stroke-linejoin="round" d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
                                    </svg>
                                    <svg v-else xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.8" stroke="currentColor" class="w-5 h-5">
                                        <path stroke-linecap="round" stroke-linejoin="round" d="M3.98 8.223A10.477 10.477 0 0 0 1.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.451 10.451 0 0 1 12 4.5c4.756 0 8.773 3.162 10.065 7.498a10.522 10.522 0 0 1-4.293 5.774M6.228 6.228 3 3m3.228 3.228 3.65 3.65m7.894 7.894L21 21m-3.228-3.228-3.65-3.65m0 0a3 3 0 1 0-4.243-4.243m4.242 4.242L9.88 9.88" />
                                    </svg>
                                </button>
                            </div>
                        </div>
                        <div>
                            <label class="block text-xs font-bold text-black mb-1">Public Key (Opcional)</label>
                            <input v-model="configMp.public_key" type="text" placeholder="APP_USR-... o TEST-..."
                                class="w-full border border-gray-300 p-2.5 rounded text-sm">
                        </div>
                    </div>

                    <div class="flex flex-wrap items-center justify-between gap-3 pt-2">
                        <p class="text-xs text-black/70">
                            Las credenciales se obtienen en <strong>mercadopago.com.ar/developers</strong> &rarr; Tus integraciones &rarr; Credenciales.
                        </p>
                        <button type="submit" :disabled="guardandoMp"
                            class="bg-blue-600 hover:bg-blue-700 text-white font-bold px-6 py-2.5 rounded-lg shadow transition-colors text-sm disabled:opacity-60">
                            {{ guardandoMp ? 'Validando y guardando...' : 'Guardar Configuración' }}
                        </button>
                    </div>
                </form>
            </div>

            <div class="bg-white rounded-lg shadow-xl overflow-x-auto border border-blue-600/40">
                <table class="w-full min-w-[820px] text-left text-black">
                    <thead>
                        <tr class="bg-blue-50 border-b-2 border-blue-600 text-black">
                            <th class="p-4 font-semibold whitespace-nowrap">Ticket #</th>
                            <th class="p-4 font-semibold whitespace-nowrap">Cliente</th>
                            <th class="p-4 font-semibold whitespace-nowrap">Fecha</th>
                            <th class="p-4 font-semibold min-w-[220px]">Detalle de Compra</th>
                            <th class="p-4 font-semibold text-center whitespace-nowrap">Pago</th>
                            <th class="p-4 font-semibold text-right whitespace-nowrap">Total</th>
                            <th class="p-4 font-semibold text-center whitespace-nowrap">Acción</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-if="pedidos.length === 0">
                            <td colspan="7" class="p-8 text-center text-black">No hay pedidos pendientes de entrega.</td>
                        </tr>
                        <tr v-for="p in pedidos" :key="p.id_pedido" class="border-b border-gray-200 hover:bg-gray-50">
                            <td class="p-4 font-bold text-blue-600 whitespace-nowrap">#{{ String(p.id_pedido).padStart(4, '0') }}</td>
                            <td class="p-4 font-medium text-black whitespace-nowrap">{{ p.cliente }}</td>
                            <td class="p-4 text-sm text-black/90 whitespace-nowrap">{{ new Date(p.fecha).toLocaleString() }}</td>
                            <td class="p-4 min-w-[220px]">
                                <div class="bg-gray-50 p-3 rounded border border-gray-200 text-sm text-black">
                                    <div v-for="d in p.detalles" class="flex justify-between gap-3 border-b border-gray-200 border-dashed last:border-0 py-1">
                                        <span class="text-black"><strong>{{ d.cantidad }}x</strong> {{ d.nombre }}</span>
                                        <span class="text-blue-600 font-semibold whitespace-nowrap">\${{d.precio_unitario}}</span>
                                    </div>
                                </div>
                            </td>
                            <td class="p-4 text-center whitespace-nowrap">
                                <span class="inline-block px-2.5 py-1 rounded-full text-xs font-bold" :class="badgePagoClase(p)">
                                    {{ badgePagoTexto(p) }}
                                </span>
                                <div v-if="p.mp_payment_id" class="text-[11px] font-mono text-black/60 mt-1">{{ p.mp_payment_id }}</div>
                                <button v-if="p.estado_pago === 'pendiente'" @click="verificarPago(p.id_pedido)"
                                    class="block mx-auto mt-1 text-xs text-sky-600 hover:underline font-semibold">
                                    Verificar pago
                                </button>
                            </td>
                            <td class="p-4 text-right font-black text-lg text-blue-600 whitespace-nowrap">\${{ p.total }}</td>
                            <td class="p-4 text-center whitespace-nowrap">
                                <button @click="marcarEntregado(p.id_pedido)" class="bg-green-600 hover:bg-green-700 text-white px-3.5 py-2 rounded font-bold text-xs shadow transition-colors">
                                    &#x2713; Entregado
                                </button>
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>
        </div>
    `
};

// --- RUTAS (Vue Router) ---

const routes = [
    { path: '/tienda', component: Tienda, meta: { requiresAuth: true } },
    { path: '/mis-pedidos', component: MisPedidos, meta: { requiresAuth: true } },
    { path: '/admin-productos', component: AdminProductos, meta: { requiresAuth: true, requiresAdmin: true } },
    { path: '/admin-pedidos', component: AdminPedidos, meta: { requiresAuth: true, requiresAdmin: true } },

    { path: '/', component: Home, meta: { requiresAuth: true } },
    { path: '/login', component: Login, meta: { guest: true } },
    { path: '/registro', component: Registro, meta: { guest: true } },
    { path: '/reservar', component: Reservar, meta: { requiresAuth: true } },
    { path: '/historial', component: Historial, meta: { requiresAuth: true } },
    { path: '/agenda-admin', component: AgendaAdmin, meta: { requiresAuth: true, requiresAdmin: true } },
    { path: '/gestion-peluqueros', component: GestionPeluqueros, meta: { requiresAuth: true, requiresAdmin: true } }
];

const router = createRouter({
    history: createWebHashHistory(),
    routes
});

// Guard de navegación (Protección de rutas frontend)
router.beforeEach((to, from, next) => {
    const rawToken = localStorage.getItem('jwt_token');
    if (rawToken && !isTokenValid(rawToken)) {
        localStorage.removeItem('jwt_token');
        localStorage.removeItem('user');
        window.dispatchEvent(new Event('auth-change'));
    }
    const isAuthenticated = isTokenValid(localStorage.getItem('jwt_token'));
    const user = JSON.parse(localStorage.getItem('user') || '{}');
    
    if (to.meta.requiresAuth && !isAuthenticated) {
        next('/login');
    } else if (to.meta.guest && isAuthenticated) {
        next('/');
    } else if (to.meta.requiresAdmin && user.id_rol !== 1) {
        alert("Acceso denegado. Se requiere cuenta de Administrador.");
        next('/');
    } else {
        next();
    }
});

// --- INICIALIZACIÓN DE LA APP ---
const app = createApp({
    setup() {
        const { computed } = Vue;
        const isLoggedIn = ref(!!localStorage.getItem('jwt_token'));
        const user = ref(JSON.parse(localStorage.getItem('user') || '{}'));
        const logoUrl = globalLogoUrl;

        // Estado de notificaciones del cliente
        const notificaciones = ref([]);
        const mostrarNotificaciones = ref(false);

        // Estado de la Bandeja de Mails del cliente
        const emailCliente = ref('');
        const correosCliente = ref([]);
        const bandejaMailAbierta = ref(false);

        const correosNoLeidos = computed(() =>
            correosCliente.value.filter(c => Number(c.leido) === 0).length
        );

        const notificacionesNoLeidas = computed(() =>
            notificaciones.value.filter(n => Number(n.leida) === 0).length
        );

        const ultimaNotificacionNoLeida = computed(() =>
            notificaciones.value.find(n => Number(n.leida) === 0) || null
        );

        const cargarCorreosCliente = async () => {
            if (!isLoggedIn.value || user.value.id_rol === 1) {
                correosCliente.value = [];
                return;
            }
            try {
                const res = await api.get(`/privado/mis-correos?_t=${Date.now()}`);
                if (res.data?.email) {
                    emailCliente.value = res.data.email;
                }
                if (Array.isArray(res.data?.data)) {
                    const tieneNuevosNoLeidos = res.data.data.some(c => Number(c.leido) === 0);
                    correosCliente.value = res.data.data;
                    if (tieneNuevosNoLeidos) {
                        bandejaMailAbierta.value = true;
                        await api.put('/privado/mis-correos/leer');
                        correosCliente.value = correosCliente.value.map(c => ({ ...c, leido: 1 }));
                    }
                }
            } catch (err) {
                // Silencioso
            }
        };

        const abrirBandejaMail = async () => {
            bandejaMailAbierta.value = !bandejaMailAbierta.value;
            if (bandejaMailAbierta.value && correosNoLeidos.value > 0) {
                try {
                    await api.put('/privado/mis-correos/leer');
                    correosCliente.value = correosCliente.value.map(c => ({ ...c, leido: 1 }));
                } catch (err) {}
            }
        };

        const formatearHoraMail = (fechaStr) => {
            if (!fechaStr) return '';
            const d = new Date(fechaStr);
            if (isNaN(d.getTime())) return fechaStr;
            return d.toLocaleString([], { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
        };

        const cargarNotificaciones = async () => {
            if (!isLoggedIn.value || user.value.id_rol === 1) {
                notificaciones.value = [];
                return;
            }
            try {
                const res = await api.get(`/privado/notificaciones?_t=${Date.now()}`);
                if (res.data?.data) {
                    notificaciones.value = res.data.data;
                }
            } catch (err) {
                // Silencioso
            }
        };

        const marcarLeidas = async () => {
            try {
                await api.put('/privado/notificaciones/leer');
                notificaciones.value = notificaciones.value.map(n => ({ ...n, leida: 1 }));
            } catch (err) {
                // Silencioso
            }
        };

        const toggleNotificaciones = async () => {
            mostrarNotificaciones.value = !mostrarNotificaciones.value;
            if (mostrarNotificaciones.value && notificacionesNoLeidas.value > 0) {
                await marcarLeidas();
            }
        };

        const cargarLogo = (e) => {
            const file = e.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = async (ev) => {
                logoUrl.value = ev.target.result;
                localStorage.setItem('barberia_del_barrio_logo', ev.target.result);
                try { await api.post('/privado/apariencia', { logo_url: ev.target.result }); } catch (err) {}
            };
            reader.readAsDataURL(file);
        };

        const quitarLogo = async () => {
            logoUrl.value = '';
            localStorage.removeItem('barberia_del_barrio_logo');
            try { await api.post('/privado/apariencia', { logo_url: '' }); } catch (err) {}
        };

        const sincronizarApariencia = async () => {
            try {
                const res = await api.get('/apariencia');
                if (res.data?.logo_url) {
                    logoUrl.value = res.data.logo_url;
                    localStorage.setItem('barberia_del_barrio_logo', res.data.logo_url);
                } else if (logoUrl.value && isLoggedIn.value && user.value.id_rol === 1) {
                    await api.post('/privado/apariencia', { logo_url: logoUrl.value });
                }
            } catch (err) {}
        };

        // Escuchar cambios de login/logout
        window.addEventListener('auth-change', () => {
            isLoggedIn.value = !!localStorage.getItem('jwt_token');
            user.value = JSON.parse(localStorage.getItem('user') || '{}');
            mostrarNotificaciones.value = false;
            cargarNotificaciones();
            cargarCorreosCliente();
            sincronizarApariencia();
        });

        onMounted(() => {
            sincronizarApariencia();
            cargarNotificaciones();
            cargarCorreosCliente();
            setInterval(() => {
                cargarNotificaciones();
                cargarCorreosCliente();
            }, 5000);
        });

        const logout = () => {
            localStorage.removeItem('jwt_token');
            localStorage.removeItem('user');
            notificaciones.value = [];
            correosCliente.value = [];
            mostrarNotificaciones.value = false;
            bandejaMailAbierta.value = false;
            window.dispatchEvent(new Event('auth-change'));
            router.push('/login');
        };

        return {
            isLoggedIn, user, logout, logoUrl, cargarLogo, quitarLogo,
            notificaciones, mostrarNotificaciones, notificacionesNoLeidas,
            ultimaNotificacionNoLeida, toggleNotificaciones, marcarLeidas,
            emailCliente, correosCliente, bandejaMailAbierta, correosNoLeidos,
            abrirBandejaMail, formatearHoraMail
        };
    }
});

app.use(router);
app.mount('#app');
