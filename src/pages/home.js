export function renderHome(app) {
  app.innerHTML = `
    <div class="top">
      <h1 class="title">Engenharia Solar</h1>
      <span class="badge">Menu</span>
    </div>

    <div class="card">
      <div class="grid">
        <div class="bigbtn" onclick="go('#cabos')">
          <div class="h">⚡ Dimensionar Cabos</div>
          <div class="p">Queda de tensão + ampacidade (NBR 5410)</div>
        </div>

        <div class="bigbtn" onclick="go('#solar')">
          <div class="h">☀️ Calcular Geração Solar</div>
          <div class="p">Estimativa de kWh/mês</div>
        </div>

        <!-- NOVO MÓDULO -->
        <div class="bigbtn" onclick="go('#padrao')">
          <div class="h">🏗️ Disjuntor do Padrão</div>
          <div class="p">Concessionária + norma técnica</div>
        </div>
      </div>
    </div>

    <div class="footer">Versão inicial — em construção 🚀</div>
  `;
}
