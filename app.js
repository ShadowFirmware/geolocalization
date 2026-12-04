// app.js - Lógica de UI, patrón de Pre-Permiso y consumo de geo-helper.js
// Sin async/await: toda la asincronía se consume con .then() / .catch().

(function () {
  'use strict';

  // ---------- Referencias al DOM ----------
  const $ = (id) => document.getElementById(id);

  const ui = {
    estadoPermiso: $('estado-permiso'),
    estadoRed: $('estado-red'),
    avisoPlataforma: $('aviso-plataforma'),
    chkAltaPrecision: $('chk-alta-precision'),
    btnAdjuntar: $('btn-adjuntar'),
    tarjetaPrepermiso: $('tarjeta-prepermiso'),
    btnConfirmar: $('btn-confirmar-ubicacion'),
    btnPrefieroManual: $('btn-prefiero-manual'),
    tarjetaCargando: $('tarjeta-cargando'),
    textoCargando: $('texto-cargando'),
    mensajeError: $('mensaje-error'),
    tarjetaResultado: $('tarjeta-resultado'),
    insignia: $('insignia-precision'),
    detallePrecision: $('detalle-precision'),
    resLat: $('res-lat'),
    resLon: $('res-lon'),
    resPrecision: $('res-precision'),
    resAltitud: $('res-altitud'),
    resHora: $('res-hora'),
    tarjetaInstalar: $('tarjeta-instalar'),
    textoInstalar: $('texto-instalar'),
    btnInstalar: $('btn-instalar'),
    barraRelleno: $('barra-relleno'),
    enlaceMapa: $('enlace-mapa'),
    tarjetaManual: $('tarjeta-manual'),
    instruccionesReactivar: $('instrucciones-reactivar'),
    selectZona: $('select-zona'),
    campoDireccion: $('campo-direccion'),
    btnUsarZona: $('btn-usar-zona'),
    btnReintentar: $('btn-reintentar'),
    resumenUbicacion: $('resumen-ubicacion'),
    btnEnviar: $('btn-enviar'),
    salidaPaquete: $('salida-paquete'),
    btnSucursales: $('btn-sucursales'),
    listaSucursales: $('lista-sucursales'),
    form: $('form-reporte')
  };

  // Ubicación adjunta actualmente al reporte (GPS o manual)
  let ubicacionAdjunta = null;

  // ---------- Detección de plataforma (sólo para mensajes de ayuda) ----------
  const ua = navigator.userAgent || '';
  const esIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const esAndroid = /Android/i.test(ua);
  const esMovil = esIOS || esAndroid;
  const esStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

  // ---------- Helpers de UI ----------
  function mostrar(el) { el.hidden = false; }
  function ocultar(el) { el.hidden = true; }

  function mostrarCargando(texto) {
    ui.textoCargando.textContent = texto || 'Obteniendo coordenadas…';
    mostrar(ui.tarjetaCargando);
    ui.btnAdjuntar.disabled = true;
    ui.btnConfirmar.disabled = true;
    ui.btnReintentar.disabled = true;
  }

  function ocultarCargando() {
    ocultar(ui.tarjetaCargando);
    ui.btnAdjuntar.disabled = false;
    ui.btnConfirmar.disabled = false;
    ui.btnReintentar.disabled = false;
  }

  function mostrarMensajeError(mensaje) {
    ui.mensajeError.textContent = mensaje;
    mostrar(ui.mensajeError);
  }

  function limpiarError() {
    ui.mensajeError.textContent = '';
    ocultar(ui.mensajeError);
  }

  function actualizarEstadoPermisoUI(estado) {
    const textos = {
      granted: 'concedido ✅',
      denied: 'bloqueado ⛔',
      prompt: 'sin decidir (se preguntará)'
    };
    ui.estadoPermiso.textContent = textos[estado] || estado;
    ui.estadoPermiso.className = 'estado-' + estado;
  }

  function instruccionesParaReactivar() {
    if (esIOS && esStandalone) {
      return 'Reactiva el permiso en Ajustes › Privacidad y seguridad › Localización. Recuerda: la PWA instalada en inicio tiene permisos separados de Safari.';
    }
    if (esIOS) {
      return 'En Safari toca el ícono "aA" de la barra de direcciones › Configuración del sitio web › Ubicación › Permitir. También revisa Ajustes › Privacidad › Localización › Sitios web de Safari.';
    }
    if (esAndroid) {
      return 'En Chrome toca el candado 🔒 junto a la URL › Permisos › Ubicación › Permitir. Verifica también que la ubicación del teléfono esté activada.';
    }
    return 'Haz clic en el candado 🔒 junto a la URL › Configuración del sitio › Ubicación › Permitir, y recarga la página.';
  }

  function habilitarSelectorManualZona(mostrarInstrucciones) {
    if (mostrarInstrucciones) {
      ui.instruccionesReactivar.textContent = instruccionesParaReactivar();
      mostrar(ui.instruccionesReactivar);
    } else {
      ocultar(ui.instruccionesReactivar);
    }
    mostrar(ui.tarjetaManual);
    ui.tarjetaManual.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function formatearCoordenada(valor) {
    return valor.toFixed(6) + '°';
  }

  function renderizarResultadoUbicacion(ubicacion) {
    const calidad = ubicacion.calidad;

    ui.insignia.textContent = calidad.etiqueta + ' · ±' + ubicacion.precisionMetros + ' m';
    ui.insignia.className = 'insignia insignia-' + calidad.nivel;
    ui.detallePrecision.textContent = calidad.detalle;

    ui.resLat.textContent = formatearCoordenada(ubicacion.latitud);
    ui.resLon.textContent = formatearCoordenada(ubicacion.longitud);
    ui.resPrecision.textContent = '±' + ubicacion.precisionMetros.toLocaleString('es-MX') + ' m';
    ui.resAltitud.textContent = ubicacion.altitud === null ? 'null (sin GNSS)' : Math.round(ubicacion.altitud) + ' m';
    ui.resHora.textContent = new Date(ubicacion.timestamp).toLocaleString('es-MX');

    // Barra: escala logarítmica de 1 m (lleno) a 10 km (vacío)
    const p = Math.max(1, ubicacion.precisionMetros);
    const porcentaje = Math.max(4, Math.min(100, 100 - (Math.log10(p) / 4) * 100));
    ui.barraRelleno.style.width = porcentaje + '%';
    ui.barraRelleno.className = 'relleno-' + calidad.nivel;

    const lat = ubicacion.latitud.toFixed(6);
    const lon = ubicacion.longitud.toFixed(6);
    ui.enlaceMapa.href = 'https://www.openstreetmap.org/?mlat=' + lat + '&mlon=' + lon + '#map=17/' + lat + '/' + lon;

    mostrar(ui.tarjetaResultado);
    ui.tarjetaResultado.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function adjuntarAlReporte(ubicacion) {
    ubicacionAdjunta = ubicacion;
    ui.btnEnviar.disabled = false;
    if (ubicacion.tipo === 'manual') {
      ui.resumenUbicacion.textContent = 'Ubicación manual adjunta: ' + ubicacion.zonaTexto +
        (ubicacion.direccion ? ' — ' + ubicacion.direccion : '');
    } else {
      ui.resumenUbicacion.textContent = 'Coordenadas adjuntas: ' + ubicacion.latitud.toFixed(5) + ', ' +
        ubicacion.longitud.toFixed(5) + ' (±' + ubicacion.precisionMetros + ' m)';
    }
  }

  function leerOpcionesUI() {
    return {
      enableHighAccuracy: ui.chkAltaPrecision.checked,
      timeout: 10000,
      maximumAge: 0 // lectura fresca para comparar accuracy en la defensa
    };
  }

  // ---------- Lectura real (siempre disparada por un clic) ----------
  function solicitarUbicacionReal() {
    limpiarError();
    ocultar(ui.tarjetaPrepermiso);
    mostrarCargando(ui.chkAltaPrecision.checked
      ? 'Obteniendo coordenadas de alta precisión…'
      : 'Obteniendo ubicación aproximada…');

    return obtenerUbicacionActual(leerOpcionesUI())
      .then((ubicacion) => {
        ubicacion.tipo = 'gps';
        renderizarResultadoUbicacion(ubicacion);
        adjuntarAlReporte(ubicacion);
        ocultar(ui.tarjetaManual);
        return ubicacion;
      })
      .catch((error) => {
        console.warn('[Geo] Fallback activado:', error.message);
        let mensaje = error.message;
        if (error.codigo === 3 && ui.chkAltaPrecision.checked && !esMovil) {
          mensaje += ' En laptops sin GPS prueba desactivar "alta precisión".';
        }
        mostrarMensajeError(mensaje);
        habilitarSelectorManualZona(error.codigo === 1); // Plan B sin bloquear al usuario
        return consultarEstadoPermisoGeo().then(actualizarEstadoPermisoUI);
      })
      .then(ocultarCargando, ocultarCargando);
  }

  // ---------- Flujo de Pre-Permiso ----------
  function manejarClickAdjuntar() {
    limpiarError();

    consultarEstadoPermisoGeo().then((estado) => {
      actualizarEstadoPermisoUI(estado);

      if (estado === 'granted') {
        // Ya concedido: lectura directa
        solicitarUbicacionReal();
      } else if (estado === 'denied') {
        // Bloqueado: JS no puede reabrir el diálogo -> Plan B directo
        ocultar(ui.tarjetaPrepermiso);
        mostrarMensajeError('El permiso de ubicación está bloqueado para este sitio.');
        habilitarSelectorManualZona(true);
      } else {
        // 'prompt': explicamos antes de lanzar el diálogo nativo
        mostrar(ui.tarjetaPrepermiso);
        ui.tarjetaPrepermiso.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        ui.btnConfirmar.focus();
      }
    });
  }

  // ---------- Plan B: zona manual ----------
  function usarZonaManual() {
    const valor = ui.selectZona.value;
    const direccion = ui.campoDireccion.value.trim();

    if (!valor) {
      mostrarMensajeError('Selecciona una zona para continuar.');
      ui.selectZona.focus();
      return;
    }
    if (valor === 'otra' && !direccion) {
      mostrarMensajeError('Escribe tu dirección o referencia para la opción "Otra".');
      ui.campoDireccion.focus();
      return;
    }

    limpiarError();
    const textoZona = ui.selectZona.options[ui.selectZona.selectedIndex].text;
    adjuntarAlReporte({
      tipo: 'manual',
      zona: valor,
      zonaTexto: textoZona,
      direccion: direccion,
      timestamp: Date.now()
    });
  }

  // ---------- Consumidor 1: enviar reporte ----------
  function enviarReporte() {
    const datosFormulario = {
      titulo: ui.form.titulo.value.trim() || '(sin título)',
      descripcion: ui.form.descripcion.value.trim()
    };

    const copiaUbicacion = Object.assign({}, ubicacionAdjunta);
    delete copiaUbicacion.opcionesUsadas;

    const paqueteCompleto = Object.assign({}, datosFormulario, {
      ubicacion: copiaUbicacion,
      enviadoEn: new Date().toISOString()
    });

    console.log('Paquete listo para enviar o encolar en IndexedDB:', paqueteCompleto);
    ui.salidaPaquete.textContent = JSON.stringify(paqueteCompleto, null, 2);
    mostrar(ui.salidaPaquete);
  }

  // ---------- Consumidor 2: sucursales cercanas (reutiliza el helper) ----------
  const SUCURSALES = [
    { nombre: 'UTEZ · Emiliano Zapata', lat: 18.8506, lon: -99.2007 },
    { nombre: 'Cuernavaca Centro', lat: 18.9218, lon: -99.2341 },
    { nombre: 'Jiutepec', lat: 18.8813, lon: -99.1775 },
    { nombre: 'Cuautla', lat: 18.8121, lon: -98.9548 },
    { nombre: 'CDMX · Zócalo', lat: 19.4326, lon: -99.1332 }
  ];

  function distanciaKm(lat1, lon1, lat2, lon2) {
    const R = 6371;
    const rad = (g) => g * Math.PI / 180;
    const dLat = rad(lat2 - lat1);
    const dLon = rad(lon2 - lon1);
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function buscarSucursalesCercanas() {
    ui.listaSucursales.innerHTML = '<li class="muted">Buscando…</li>';
    ui.btnSucursales.disabled = true;

    return obtenerUbicacionActual({ enableHighAccuracy: false, maximumAge: 60000 })
      .then((ubicacion) => {
        console.log('Filtrando sucursales cerca de ' + ubicacion.latitud + ', ' + ubicacion.longitud);
        const ordenadas = SUCURSALES
          .map((s) => Object.assign({}, s, { km: distanciaKm(ubicacion.latitud, ubicacion.longitud, s.lat, s.lon) }))
          .sort((a, b) => a.km - b.km);

        ui.listaSucursales.innerHTML = '';
        ordenadas.forEach((s) => {
          const li = document.createElement('li');
          li.textContent = s.nombre + ' — ' + s.km.toFixed(1) + ' km';
          ui.listaSucursales.appendChild(li);
        });
      })
      .catch((error) => {
        ui.listaSucursales.innerHTML = '';
        const li = document.createElement('li');
        li.className = 'muted';
        li.textContent = error.message;
        ui.listaSucursales.appendChild(li);
      })
      .then(() => { ui.btnSucursales.disabled = false; });
  }

  // ---------- Avisos por plataforma ----------
  function mostrarAvisoPlataforma() {
    if (esIOS) {
      ui.avisoPlataforma.textContent = esStandalone
        ? 'iOS (PWA instalada): los permisos son independientes de Safari.'
        : 'iOS / Safari: la ubicación sólo se solicita tras tu toque en el botón.';
    } else if (esAndroid) {
      ui.avisoPlataforma.textContent = 'Android: puedes elegir ubicación Precisa o Aproximada en el diálogo del sistema.';
    } else {
      ui.avisoPlataforma.textContent = 'Escritorio: sin chip GPS se usa Wi-Fi o IP. Si hay TIMEOUT, desactiva alta precisión.';
    }
  }

  function actualizarEstadoRed() {
    ui.estadoRed.textContent = navigator.onLine ? 'en línea' : 'sin conexión';
    ui.estadoRed.className = navigator.onLine ? '' : 'offline';
  }

  // ---------- Eventos ----------
  ui.btnAdjuntar.addEventListener('click', manejarClickAdjuntar);
  ui.btnConfirmar.addEventListener('click', solicitarUbicacionReal); // gesto directo (iOS)
  ui.btnReintentar.addEventListener('click', solicitarUbicacionReal);
  ui.btnPrefieroManual.addEventListener('click', () => {
    ocultar(ui.tarjetaPrepermiso);
    habilitarSelectorManualZona(false);
  });
  ui.btnUsarZona.addEventListener('click', usarZonaManual);
  ui.btnEnviar.addEventListener('click', enviarReporte);
  ui.btnSucursales.addEventListener('click', buscarSucursalesCercanas);
  window.addEventListener('online', actualizarEstadoRed);
  window.addEventListener('offline', actualizarEstadoRed);

  // ---------- Inicio (sin solicitar ubicación automáticamente) ----------
  document.addEventListener('DOMContentLoaded', () => {
    mostrarAvisoPlataforma();
    actualizarEstadoRed();
    consultarEstadoPermisoGeo().then(actualizarEstadoPermisoUI);
    observarCambiosPermisoGeo(actualizarEstadoPermisoUI);

    if (!esMovil) {
      // En escritorio, iniciar con baja precisión reduce TIMEOUTs
      ui.chkAltaPrecision.checked = false;
    }
  });

  // ---------- Instalación de la PWA ----------
  let eventoInstalacion = null;

  function instruccionesInstalacionManual() {
    if (esIOS) {
      return 'En iPhone: toca el botón Compartir ⎋ de Safari y elige "Agregar a pantalla de inicio".';
    }
    if (esAndroid) {
      return 'Abre el menú ⋮ de Chrome y elige "Instalar app" o "Agregar a pantalla principal".';
    }
    return 'Usa el ícono de instalar (⊕ / 🖥️) al final de la barra de direcciones, o el menú ⋮ › "Transmitir, guardar y compartir" › "Instalar página como app".';
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    // Chrome / Edge / Android: guardamos el evento para lanzarlo desde nuestro botón
    e.preventDefault();
    eventoInstalacion = e;
    ui.textoInstalar.textContent = 'Agrégala a tu pantalla de inicio para usarla como aplicación, incluso sin conexión.';
    mostrar(ui.tarjetaInstalar);
  });

  ui.btnInstalar.addEventListener('click', () => {
    if (!eventoInstalacion) {
      // El navegador no ofreció el diálogo automático (Safari, Firefox,
      // heurística de Chrome o app ya instalada): damos instrucciones.
      ui.textoInstalar.textContent = instruccionesInstalacionManual();
      return;
    }
    eventoInstalacion.prompt();
    eventoInstalacion.userChoice
      .then((eleccion) => {
        console.log('[PWA] Instalación:', eleccion.outcome);
        eventoInstalacion = null;
        ocultar(ui.tarjetaInstalar);
      });
  });

  window.addEventListener('appinstalled', () => {
    eventoInstalacion = null;
    ocultar(ui.tarjetaInstalar);
  });

  if (!esStandalone) {
    // La tarjeta siempre está visible fuera de la app instalada
    if (esIOS) {
      // Safari no dispara beforeinstallprompt: instrucciones manuales directas
      ui.textoInstalar.textContent = instruccionesInstalacionManual();
      ocultar(ui.btnInstalar);
    }
    mostrar(ui.tarjetaInstalar);
  }

  // ---------- Registro del Service Worker ----------
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
        .then((reg) => console.log('[SW] Registrado con alcance:', reg.scope))
        .catch((err) => console.error('[SW] Error al registrar:', err));
    });

    // Cuando un SW nuevo toma el control, recargamos una vez para mostrar la versión nueva
    const habiaControlador = !!navigator.serviceWorker.controller;
    let recargando = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!habiaControlador || recargando) return;
      recargando = true;
      window.location.reload();
    });
  }
})();
