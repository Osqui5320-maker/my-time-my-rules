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
    botonTerminar.textContent = recorridoCompleto()
      ? "Guardar cambios del día"
      : "Terminar registro";

    etiquetaSaldo.textContent = exceso
      ? "Horas por encima de 24"
      : "Horas sin registrar";

    if (estado.camposValidos) {
      totalHoras.textContent = formatoHoras.format(estado.total) + " h";
      saldoHoras.textContent =
        formatoHoras.format(Math.abs(24 - estado.total)) + " h";
    } else {
      totalHoras.textContent = "—";
      saldoHoras.textContent = "—";
    }

    if (!estado.camposValidos) {
      aviso.textContent = "Ingresa entre 0 y 24 horas en cada actividad.";
    } else if (exceso) {
      aviso.textContent =
        "¡Ups, Pantera! El día tiene 24 horas. Revisa las horas antes de terminar.";
    } else {
      aviso.textContent = "";
    }

    return estado;
  }

  function cargarDia() {
    let horas = leerRegistro()[selectorDia.value] || [];

    // La tabla anterior tenía dos filas de Deportes y dos de Varios.
    // Al abrir un registro antiguo, juntamos las horas de cada categoría.
    if (horas.length === 13 && camposHoras.length === 11) {
      const sumarFilas = (a, b) => {
        if (a === "" && b === "") return "";
        return String(Number(a || 0) + Number(b || 0));
      };

      horas = [
        ...horas.slice(0, 8),
        sumarFilas(horas[8], horas[10]),
        sumarFilas(horas[9], horas[11]),
        horas[12]
      ];
    }

    camposHoras.forEach((campo, indice) => {
      campo.value = horas[indice] ?? "";
    });

    actualizarPantalla();
  }

  // Crear una casilla en la columna «Horas» de cada categoría.
  for (const fila of seccion.querySelectorAll("tbody tr")) {
    const categoria = fila.querySelector("th").textContent.trim();
    const celda = fila.querySelector("td");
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

  window.addEventListener("pageshow", cargarDia);
  cargarDia();
})();
