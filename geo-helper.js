// geo-helper.js - Módulo reutilizable de geolocalización en Vanilla JS
// Toda la asincronía se construye con new Promise() y se consume con .then()/.catch().
// No usa async/await ni librerías externas.

// Umbral (en metros) que separa una lectura "GPS de alta precisión" de una aproximada.
const UMBRAL_PRECISION_ALTA_M = 30;

/**
 * Traduce los códigos numéricos nativos de GeolocationPositionError
 * a mensajes claros para el usuario.
 */
function traducirErrorGeolocalizacion(error) {
  switch (error.code) {
    case 1: // error.PERMISSION_DENIED
      return 'Permiso de ubicación denegado. Puedes ingresar tu zona manualmente.';
    case 2: // error.POSITION_UNAVAILABLE
      return 'No fue posible determinar tu ubicación (señal GPS o Wi-Fi no disponible).';
    case 3: // error.TIMEOUT
      return 'Se agotó el tiempo de espera intentando obtener las coordenadas.';
    default:
      return 'Ocurrió un error inesperado al consultar la ubicación.';
  }
}

/**
 * Lectura única de la posición actual, envuelta en una Promesa.
 * Siempre resuelve con la misma estructura normalizada:
 * { latitud, longitud, precisionMetros, altitud, velocidad, rumbo, timestamp, calidad }
 * Rechaza con un Error cuyo .message ya viene traducido y con .codigo (0-3).
 */
function obtenerUbicacionActual(opcionesPersonalizadas) {
  const opciones = Object.assign(
    {
      enableHighAccuracy: true,
      timeout: 8000,
      maximumAge: 30000 // Acepta una lectura reciente de hasta 30 segundos
    },
    opcionesPersonalizadas
  );

  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      const err = new Error('Este navegador no soporta la API de Geolocalización.');
      err.codigo = 0;
      reject(err);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (posicion) => {
        const c = posicion.coords;
        const precision = Math.round(c.accuracy);
        resolve({
          latitud: c.latitude,
          longitud: c.longitude,
          precisionMetros: precision,
          altitud: c.altitude,   // null en equipos sin GNSS
          velocidad: c.speed,    // null si no hay movimiento / sin GNSS
          rumbo: c.heading,      // null si no hay movimiento / sin GNSS
          timestamp: posicion.timestamp,
          calidad: clasificarPrecision(precision),
          opcionesUsadas: opciones
        });
      },
      (error) => {
        const err = new Error(traducirErrorGeolocalizacion(error));
        err.codigo = error.code;
        reject(err);
      },
      opciones
    );
  });
}

/**
 * Consulta la Permissions API para conocer el estado previo del permiso.
 * Resuelve con 'granted', 'denied' o 'prompt'. Si la API no existe o falla,
 * resuelve 'prompt' para no bloquear el flujo.
 */
function consultarEstadoPermisoGeo() {
  if (!('permissions' in navigator) || !navigator.permissions.query) {
    return Promise.resolve('prompt');
  }

  return navigator.permissions.query({ name: 'geolocation' })
    .then((resultado) => resultado.state) // 'granted', 'denied' o 'prompt'
    .catch(() => 'prompt');
}

/**
 * Permite reaccionar cuando el usuario cambia el permiso desde los ajustes
 * del navegador sin recargar la página. Devuelve una Promesa que resuelve
 * true si se pudo registrar el observador.
 */
function observarCambiosPermisoGeo(callback) {
  if (!('permissions' in navigator) || !navigator.permissions.query) {
    return Promise.resolve(false);
  }

  return navigator.permissions.query({ name: 'geolocation' })
    .then((resultado) => {
      resultado.onchange = () => callback(resultado.state);
      return true;
    })
    .catch(() => false);
}

/**
 * Diagnóstico de precisión a partir de coords.accuracy (metros).
 */
function clasificarPrecision(precisionMetros) {
  if (precisionMetros < UMBRAL_PRECISION_ALTA_M) {
    return {
      nivel: 'alta',
      etiqueta: 'Precisión GPS Alta',
      detalle: 'Margen menor a ' + UMBRAL_PRECISION_ALTA_M + ' m: probablemente chip GPS/GNSS.'
    };
  }
  if (precisionMetros <= 1000) {
    return {
      nivel: 'aproximada',
      etiqueta: 'Ubicación Aproximada (Wi-Fi / IP)',
      detalle: 'Margen de ' + precisionMetros + ' m: triangulación Wi-Fi, celular o GPS en interiores.'
    };
  }
  return {
    nivel: 'baja',
    etiqueta: 'Ubicación Aproximada (Wi-Fi / IP)',
    detalle: 'Margen mayor a 1 km: probablemente basada sólo en dirección IP.'
  };
}
