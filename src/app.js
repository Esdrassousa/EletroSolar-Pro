import { renderHome } from "./pages/home.js";
import { renderCabos } from "./pages/cabos.js";
import { renderSolar } from "./pages/solar.js";
import { renderPlacas } from "./pages/placas.js";
import { renderPadrao } from "./pages/padrao.js";

const app = document.getElementById("app");

function go(route) {
  location.hash = route;
}

window.go = go;

function router() {
  const route = (location.hash || "#home").replace("#", "");

  if (route === "cabos") return renderCabos(app);
  if (route === "solar") return renderSolar(app);
  if (route === "placas") return renderPlacas(app);
  if (route === "padrao") return renderPadrao(app);

  return renderHome(app);
}

window.addEventListener("hashchange", router);
router();
