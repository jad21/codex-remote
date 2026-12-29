// Objetivo: ofrecer un cierre explícito de la sesión recordada del navegador.
(() => {
  "use strict";

  const mount = (documentRef, fetchRef, locationRef) => {
    const sidebar = documentRef.getElementById("sidebar-content");
    if (!sidebar || documentRef.getElementById("codex-web-auth-logout")) return null;
    const button = documentRef.createElement("button");
    button.id = "codex-web-auth-logout";
    button.type = "button";
    button.setAttribute("aria-label", "Cerrar sesión de Codex Web en este dispositivo");
    button.className = "sidebar-logout";
    // El icono acompaña el texto sin duplicar el nombre accesible.
    const icon = documentRef.createElementNS("http://www.w3.org/2000/svg", "svg");
    icon.setAttribute("viewBox", "0 0 24 24");
    icon.setAttribute("aria-hidden", "true");
    icon.setAttribute("focusable", "false");
    const path = documentRef.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", "M10 17v2H5V5h5v2M14 8l4 4-4 4m4-4H9");
    icon.append(path);
    const label = documentRef.createElement("span");
    label.textContent = "Cerrar sesión";
    button.append(icon, label);
    button.addEventListener("click", async () => {
      button.disabled = true;
      try {
        const response = await fetchRef("/auth/logout", { method: "POST", credentials: "same-origin" });
        if (!response.ok) throw new Error("logout failed");
        locationRef.replace("/");
      } catch {
        button.disabled = false;
        label.textContent = "No se pudo cerrar sesión";
      }
    });
    sidebar.append(button);
    return button;
  };

  if (typeof document !== "undefined" && typeof fetch === "function") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", () => mount(document, fetch.bind(window), window.location), { once: true });
    } else {
      mount(document, fetch.bind(window), window.location);
    }
  }

  if (typeof module !== "undefined") module.exports = { mount };
})();
