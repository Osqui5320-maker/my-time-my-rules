(() => {
  const barra = document.querySelector(".tabs");
  if (!barra) return;

  // Guardamos el destino original para poder reactivar cada enlace.
  const enlaces = Array.from(barra.querySelectorAll("a.tab[href]")).map(enlace => ({
    enlace,
    destino: enlace.getAttribute("href")
  }));

  function actualizarNavegacion() {
    const usoCompleto =
      localStorage.getItem("uso-del-tiempo-completo") === "si";

    const encuestaCompleta =
      localStorage.getItem("encuesta-completa") === "si";

    const matrizCompleta =
      localStorage.getItem("prioridades-completo") === "si";

    const puedeVerPerfil = usoCompleto && encuestaCompleta;
    const puedeUsarCalendario = puedeVerPerfil && matrizCompleta;

    function motivoDeBloqueo(pagina, seccion = "") {
      if (pagina === "perfil.html") {
        // Esta es la primera actividad y debe abrir desde Inicio.
        if (seccion === "#uso-del-tiempo") return "";

        if (!usoCompleto) return "Primero completa Uso del tiempo.";
        if (!encuestaCompleta) return "Primero completa la encuesta.";
      }

      if (pagina === "calendario.html" || pagina === "agregar.html") {
        if (!puedeUsarCalendario) {
          return "Completa Uso del tiempo, la encuesta y la matriz para abrir esta sección.";
        }
      }

      return "";
    }

    // Aplicar la misma regla si el alumno abre un enlace directo.
    const paginaActual = location.pathname.split("/").pop() || "index.html";
    if (motivoDeBloqueo(paginaActual, location.hash)) {
      location.replace("index.html");
      return;
    }

    for (const { enlace, destino } of enlaces) {
      const url = new URL(destino, location.href);
      const pagina = url.pathname.split("/").pop();
      const motivo = motivoDeBloqueo(pagina, url.hash);

      if (motivo) {
        enlace.removeAttribute("href");
        enlace.setAttribute("aria-disabled", "true");
        enlace.setAttribute("role", "link");
        enlace.title = motivo;
      } else {
        enlace.setAttribute("href", destino);
        enlace.removeAttribute("aria-disabled");
        enlace.removeAttribute("role");
        enlace.removeAttribute("title");
      }
    }
  }

  actualizarNavegacion();

  // Actualizar al volver atrás, cambiar de sección o avanzar en otra pestaña.
  window.addEventListener("pageshow", actualizarNavegacion);
  window.addEventListener("hashchange", actualizarNavegacion);
  window.addEventListener("storage", actualizarNavegacion);

  // La confirmación de la encuesta ocurre en Inicio sin recargar la página.
  // Este evento llega al documento después de que el botón guarda el avance.
  document.addEventListener("click", evento => {
    if (evento.target.closest("#confirmar-encuesta")) {
      actualizarNavegacion();
    }
  });
})();