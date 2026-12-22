// Recarga la página una vez si, justo tras publicar una versión nueva, el
// navegador no consigue cargar los archivos de la web (pantalla en blanco).
// Pasa cuando la página que tiene el navegador apunta a archivos de la
// versión anterior, que ya no existen. Va en un archivo aparte (y no dentro
// de index.html) porque la política de seguridad no deja ejecutar scripts
// escritos en el propio HTML. Tiene que cargarse ANTES que la web.
(function () {
  var CLAVE = 'arrantza-recarga-archivos';
  var ESPERA_MS = 30000; // como mucho una recarga cada 30 s: nunca en bucle

  function recargarUnaVez() {
    try {
      var ultima = Number(sessionStorage.getItem(CLAVE) || 0);
      if (Date.now() - ultima < ESPERA_MS) return;
      sessionStorage.setItem(CLAVE, String(Date.now()));
    } catch (e) {
      return; // sin sessionStorage no hay forma de evitar el bucle: no recargar
    }
    window.location.reload();
  }

  // Fallo al cargar el JS o el CSS principal de la web.
  window.addEventListener(
    'error',
    function (evento) {
      var el = evento.target;
      if (!el || el === window) return;
      var url = el.tagName === 'SCRIPT' ? el.src : el.tagName === 'LINK' ? el.href : '';
      if (url && url.indexOf('/assets/') !== -1) recargarUnaVez();
    },
    true,
  );

  // Fallo al precargar un trozo de la web cargado bajo demanda (aviso de Vite).
  window.addEventListener('vite:preloadError', function (evento) {
    evento.preventDefault();
    recargarUnaVez();
  });
})();
