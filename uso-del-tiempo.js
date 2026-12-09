(() => {
  const seccion = document.getElementById("uso-del-tiempo");
  if (!seccion) return;

  const selectorDia = document.getElementById("dia-uso-tiempo");
  const totalHoras = document.getElementById("total-horas");
  const saldoHoras = document.getElementById("saldo-horas");
  const etiquetaSaldo = document.getElementById("etiqueta-saldo-horas");
  const aviso = document.getElementById("aviso-horas");
  const botonTerminar = document.getElementById("terminar-registro-horas");
  const reflexion = document.getElementById("reflexion-registro-horas");
  const tituloReflexion = document.getElementById("titulo-reflexion-horas");

  const claveRegistro = "horario-claro-uso-del-tiempo";
  const formatoHoras = new Intl.NumberFormat("es-MX", {
    maximumFractionDigits: 2
  });

  const camposHoras = [];

  function leerRegistro() {
    return JSON.parse(localStorage.getItem(claveRegistro) || "{}");
  }

  function guardarDia() {
    const registro = leerRegistro();
    registro[selectorDia.value] = camposHoras.map(campo => campo.value);
    localStorage.setItem(claveRegistro, JSON.stringify(registro));
  }

  function resumirDia() {
    let total = 0;
    let camposValidos = true;

    for (const campo of camposHoras) {
      if (!campo.validity.valid) camposValidos = false;
      if (Number.isFinite(campo.valueAsNumber)) {
        total += campo.valueAsNumber;
      }
    }

    // Evita que la suma de horas decimales muestre un exceso por redondeo.
    total = Math.round(total * 1000000) / 1000000;

    return {
      total,
      camposValidos,
      puedeTerminar: camposValidos && total > 0 && total <= 24
    };
  }

  function actualizarPantalla() {
    const estado = resumirDia();
    const exceso = estado.total > 24;

    reflexion.hidden = true;
    botonTerminar.hidden = false;
    botonTerminar.disabled = !estado.puedeTerminar;

    etiquetaSaldo.textContent = exceso
      ? "Horas por encima de 24"
      : "Horas sin registrar";

    if (estado.camposValidos) {
      totalHoras.textContent = formatoHoras.format(estado.total) + " h";
      saldoHoras.textContent = formatoHoras.format(Math.abs(24 - estado.total)) + " h";
    } else {
      totalHoras.textContent = "—";
      saldoHoras.textContent = "—";
    }

    if (exceso) {
      aviso.textContent =
        "¡Ups, Pantera! El día tiene 24 horas. Revisa las horas de tus actividades antes de terminar.";
    } else if (!estado.camposValidos) {
      aviso.textContent = "Ingresa una cantidad entre 0 y 24 horas en cada actividad.";
    } else {
      aviso.textContent = "";
    }

    return estado;
  }

  function cargarDia() {
    const horasDelDia = leerRegistro()[selectorDia.value] || [];

    camposHoras.forEach((campo, indice) => {
      campo.value = horasDelDia[indice] ?? "";
    });

    actualizarPantalla();
  }

  for (const celda of seccion.querySelectorAll("tbody td")) {
    const categoria = celda.previousElementSibling.textContent.trim();
    const campo = document.createElement("input");

    campo.type = "number";
    campo.min = "0";
    campo.max = "24";
    campo.step = "any";
    campo.inputMode = "decimal";
    campo.style.width = "5rem";
    campo.setAttribute("aria-label", "Horas de " + categoria);

    celda.replaceChildren(campo);
    camposHoras.push(campo);

    campo.addEventListener("input", () => {
      const estado = actualizarPantalla();
      if (estado.camposValidos) guardarDia();
    });

    campo.addEventListener("change", () => {
      campo.reportValidity();
    });
  }

  selectorDia.addEventListener("change", cargarDia);

  botonTerminar.addEventListener("click", () => {
  if (!resumirDia().puedeTerminar) {
    actualizarPantalla();
    return;
  }

  guardarDia();

  if (recorridoCompleto()) {
    const dia = selectorDia.selectedOptions[0].textContent;
    aviso.textContent = `Guardaste los cambios del día: ${dia}.`;
    return;
  }

  localStorage.setItem("uso-del-tiempo-completo", "si");
  aviso.textContent = "";
  botonTerminar.hidden = true;
  reflexion.hidden = false;
  tituloReflexion.focus();
});

    guardarDia();
    localStorage.setItem("uso-del-tiempo-completo", "si");

    aviso.textContent = "";
    botonTerminar.hidden = true;
    reflexion.hidden = false;
    tituloReflexion.focus();
  });

  window.addEventListener("pageshow", cargarDia);
  cargarDia();
})();
