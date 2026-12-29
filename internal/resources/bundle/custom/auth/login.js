// Objetivo: intercambiar el código del QR y manejar entrada manual de seis dígitos.
(() => {
  "use strict";

  const mount = (documentRef, locationRef, historyRef, protocolClient) => {
    const fields = [...documentRef.querySelectorAll(".digits input")];
    const form = documentRef.querySelector("#access-form");
    const error = documentRef.querySelector("#error");
    if (fields.length !== 6 || !form || !error) return null;

    const put = (value) => {
      const digits = (String(value).match(/[0-9]/g) || []).join("").slice(0, 6);
      fields.forEach((field, index) => { field.value = digits[index] || ""; });
      fields[Math.min(digits.length, 5)].focus();
    };

    fields.forEach((field, index) => {
      field.addEventListener("input", () => {
        field.value = field.value.replace(/[^0-9]/g, "").slice(-1);
        if (field.value && index < fields.length - 1) fields[index + 1].focus();
      });
      field.addEventListener("keydown", (event) => {
        if (event.key === "Backspace" && !field.value && index > 0) fields[index - 1].focus();
        if (event.key === "ArrowLeft" && index > 0) fields[index - 1].focus();
        if (event.key === "ArrowRight" && index < fields.length - 1) fields[index + 1].focus();
      });
      field.addEventListener("paste", (event) => {
        event.preventDefault();
        put(event.clipboardData.getData("text"));
      });
    });

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const code = fields.map((field) => field.value).join("");
      if (!/^[0-9]{6}$/.test(code)) {
        error.textContent = "Ingresa los seis dígitos.";
        return;
      }
      try {
        if (!protocolClient || typeof protocolClient.bridgeFetch !== "function") throw new Error("No se pudo preparar el protocolo de acceso.");
        const response = await protocolClient.bridgeFetch("/auth/session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ code }),
        });
        if (!response.ok) throw new Error(response.status === 429 ? "Demasiados intentos. Espera antes de probar otra vez." : "Código incorrecto.");
        locationRef.replace("/");
      } catch (reason) {
        error.textContent = reason.message;
      }
    });

    const code = new URLSearchParams(locationRef.hash.slice(1)).get("code");
    if (code) {
      historyRef.replaceState(null, "", locationRef.pathname + locationRef.search);
      put(code);
      form.requestSubmit();
    } else {
      fields[0].focus();
    }
    return { fields, put };
  };

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", () => mount(document, window.location, window.history, window.CodexWebProtocolClient), { once: true });
    } else {
      mount(document, window.location, window.history, window.CodexWebProtocolClient);
    }
  }

  if (typeof module !== "undefined") module.exports = { mount };
})();
