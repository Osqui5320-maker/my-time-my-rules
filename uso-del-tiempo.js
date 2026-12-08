const seccionUsoTiempo = document.getElementById("uso-del-tiempo");

if (seccionUsoTiempo) {
    const selectorDia = seccionUsoTiempo.querySelector("#dia-uso-tiempo");
    const celdasHoras = seccionUsoTiempo.querySelectorAll("tbody td");
    const celdasResumen = seccionUsoTiempo.querySelectorAll("tfoot td");
    const etiquetaSaldo = seccionUsoTiempo.querySelector("tfoot tr:last-child th");
    const enlaceFinUsoTiempo = seccionUsoTiempo.querySelector(".volver-ejercicios");

    const claveRegistro = "horario-claro-uso-del-tiempo";
    const claveCompletado = "uso-del-tiempo-completo";
    const camposHoras = [];

    const formatoHoras = new Intl.NumberFormat("es-MX", {
        maximumFractionDigits: 2
    });

    function leerRegistro() {
        return JSON.parse(localStorage.getItem(claveRegistro) || "{}");
    }

    function guardarDia() {
        const registro = leerRegistro();

        registro[selectorDia.value] = camposHoras.map(function (campo) {
            return campo.value;
        });

        localStorage.setItem(claveRegistro, JSON.stringify(registro));
    }

    function cargarDia() {
        const registro = leerRegistro();
        const horasDelDia = registro[selectorDia.value] || [];

        camposHoras.forEach(function (campo, indice) {
            campo.value = horasDelDia[indice] ?? "";
        });

        actualizarResumen();
    }

    function calcularTotal() {
        let total = 0;

        for (const campo of camposHoras) {
            if (!campo.validity.valid) return null;

            if (campo.value !== "") {
                total += campo.valueAsNumber;
            }
        }

        return total;
    }

    function puedeCompletarDia(total) {
        if (total === null || total <= 0) return false;

        // Evita que la suma de decimales, por ejemplo 23.1 + 0.9,
        // supere las 24 horas únicamente por precisión numérica.
        return total <= 24 + 1e-12;
    }

    function actualizarResumen() {
        const total = calcularTotal();

        enlaceFinUsoTiempo.textContent = puedeCompletarDia(total)
            ? "Completar y volver al inicio"
            : "← Volver al inicio";

        if (total === null) {
            celdasResumen[0].textContent = "—";
            celdasResumen[1].textContent = "—";
            etiquetaSaldo.textContent = "Horas sin registrar";
            return;
        }

        const excedeElDia = total > 24 + 1e-12;
        const saldo = Math.abs(24 - total);

        celdasResumen[0].textContent = formatoHoras.format(total) + " h";
        celdasResumen[1].textContent = formatoHoras.format(saldo) + " h";
        etiquetaSaldo.textContent = excedeElDia
            ? "Horas por encima de 24"
            : "Horas sin registrar";
    }

    for (const celda of celdasHoras) {
        const campo = document.createElement("input");
        const categoria = celda.previousElementSibling.textContent.trim();

        campo.type = "number";
        campo.min = "0";
        campo.max = "24";
        campo.step = "any";
        campo.inputMode = "decimal";
        campo.style.width = "5rem";
        campo.setAttribute("aria-label", "Horas de " + categoria);

        celda.replaceChildren(campo);
        camposHoras.push(campo);

        campo.addEventListener("input", function () {
            actualizarResumen();

            if (camposHoras.every(function (entrada) {
                return entrada.validity.valid;
            })) {
                guardarDia();
            }
        });

        campo.addEventListener("change", function () {
            campo.reportValidity();
        });
    }

    selectorDia.addEventListener("change", cargarDia);

    enlaceFinUsoTiempo.addEventListener("click", function () {
        if (puedeCompletarDia(calcularTotal())) {
            guardarDia();
            localStorage.setItem(claveCompletado, "si");
        }
    });

    window.addEventListener("pageshow", cargarDia);
    cargarDia();
}