const selectorDia = document.getElementById("dia-uso-tiempo");
const celdasHoras = document.querySelectorAll("#uso-del-tiempo tbody td");
const celdasResumen = document.querySelectorAll("#uso-del-tiempo tfoot td");
const etiquetaSaldo = document.querySelector("#uso-del-tiempo tfoot tr:last-child th");
const formatoHoras = new Intl.NumberFormat("es-MX", {
    maximumFractionDigits: 2
});

const camposHoras = [];
const claveRegistro = "horario-claro-uso-del-tiempo";
const registro = JSON.parse(localStorage.getItem(claveRegistro) || "{}");

for (const celda of celdasHoras) {
    const campo = document.createElement("input");
    campo.type = "number";
    campo.min = "0";
    campo.max = "24";
    campo.step = "any";
    campo.inputMode = "decimal";
    campo.style.width = "5rem";
    campo.setAttribute("aria-label", "Horas de " + celda.previousElementSibling.textContent);

    celda.replaceChildren(campo);
    camposHoras.push(campo);

    campo.addEventListener("input", function () {
        actualizarResumen();

        if (camposHoras.every(function (campo) {
            return campo.validity.valid;
        })) {
            guardarDia();
        }
    });

    campo.addEventListener("change", function () {
        campo.reportValidity();
    });
}

function cargarDia() {
    const horasDelDia = registro[selectorDia.value] || [];

    camposHoras.forEach(function (campo, indice) {
        campo.value = horasDelDia[indice] ?? "";
    });

    actualizarResumen();
}

function guardarDia() {
    registro[selectorDia.value] = camposHoras.map(function (campo) {
        return campo.value;
    });

    localStorage.setItem(claveRegistro, JSON.stringify(registro));
}

function actualizarResumen() {
    let total = 0;

    for (const campo of camposHoras) {
        if (!campo.validity.valid) {
            celdasResumen[0].textContent = "—";
            celdasResumen[1].textContent = "—";
            etiquetaSaldo.textContent = "Horas sin registrar";
            return;
        }

        total += Number(campo.value);
    }

    total = Math.round(total * 100) / 100;
    const diferencia = 24 - total;

    celdasResumen[0].textContent = formatoHoras.format(total) + " h";
    etiquetaSaldo.textContent = diferencia < 0
        ? "Horas por encima de 24"
        : "Horas sin registrar";
    celdasResumen[1].textContent = formatoHoras.format(Math.abs(diferencia)) + " h";
}

selectorDia.addEventListener("change", cargarDia);
cargarDia();

const seccionUsoTiempo = document.getElementById("uso-del-tiempo");
const enlaceFinUsoTiempo = seccionUsoTiempo?.querySelector(".volver-ejercicios");

if (enlaceFinUsoTiempo) {
    function puedeCompletarUsoTiempo() {
        const campos = seccionUsoTiempo.querySelectorAll('tbody input[type="number"]');
        let totalHoras = 0;

        for (const campo of campos) {
            if (!campo.validity.valid) return false;
            if (campo.value !== "") totalHoras += campo.valueAsNumber;
        }

        return totalHoras > 0 && totalHoras <= 24;
    }

    function actualizarEnlaceUsoTiempo() {
        enlaceFinUsoTiempo.textContent = puedeCompletarUsoTiempo()
            ? "Completar y volver al inicio"
            : "← Volver al inicio";
    }

    seccionUsoTiempo.addEventListener("input", actualizarEnlaceUsoTiempo);
    seccionUsoTiempo.addEventListener("change", actualizarEnlaceUsoTiempo);
    window.addEventListener("pageshow", actualizarEnlaceUsoTiempo);

    enlaceFinUsoTiempo.addEventListener("click", function () {
        if (puedeCompletarUsoTiempo()) {
            localStorage.setItem("uso-del-tiempo-completo", "si");
        }
    });

    actualizarEnlaceUsoTiempo();
}