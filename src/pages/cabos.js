import {
  calcSecaoPorQuedaTensao,
  proximaSecaoComercial,
  secaoMinimaPorAmpacidadeB1Cobre,
  secaoFinalNBR5410,
  dimensionarDisjuntorNBR5410,
  secaoComercialAbaixo
} from "../calc/dimensionamento.js";

export function renderCabos(app) {
  app.innerHTML = `

  
      <div class="top">
        <h1 class="title">Cabos — NBR 5410</h1>
        <button class="badge" onclick="go('#home')">⬅ Voltar</button>
      </div>
  
      <div class="card">
        <div class="group">
          <label>Sistema</label>
          <select id="sistema">
            <option value="" selected>Selecione</option>
            <option value="mono">Monofásico</option>
            <option value="tri">Trifásico</option>
          </select>
        </div>
  
        <div class="group">
          <label>Tensão</label>
          <select id="tensao" disabled>
            <option value="">Selecione o sistema primeiro</option>
          </select>
        </div>
  
        <div class="group">
          <label>Material</label>
          <select id="material">
            <option value="cobre">Cobre</option>
            <option value="aluminio">Alumínio</option>
          </select>
        </div>
  
        <div class="group">
          <label>Distância (m)</label>
          <input id="distancia" type="number" placeholder="Ex: 60" />
        </div>
  
        <div class="group">
          <label>Potência do inversor (kW)</label>
          <input id="potencia" type="number" placeholder="Ex: 60" />
        </div>
  
        <div class="group">
          <label>Queda de tensão (%)</label>
          <input id="queda" type="number" value="4" placeholder="sugerido 4%" />
        </div>

        
  
        <button class="btn" id="btnCalc">Calcular</button>
      </div>
  
      <div class="card resultado" id="resultado">Preencha os dados para calcular.</div>
    `;

  const sistemaEl = app.querySelector("#sistema");
  const tensaoEl = app.querySelector("#tensao");
  const materialEl = app.querySelector("#material");
  const distanciaEl = app.querySelector("#distancia");
  const potenciaEl = app.querySelector("#potencia");
  const quedaEl = app.querySelector("#queda");
  const resultadoEl = app.querySelector("#resultado");
  const btn = app.querySelector("#btnCalc");

  function atualizarTensoes() {
    const sistema = sistemaEl.value;
    tensaoEl.innerHTML = "";

    if (!sistema) {
      tensaoEl.disabled = true;
      tensaoEl.innerHTML = `<option value="">Selecione o sistema primeiro</option>`;
      return;
    }

    tensaoEl.disabled = false;

    if (sistema === "mono") {
      tensaoEl.innerHTML += `<option value="127">127 V</option>`;
      tensaoEl.innerHTML += `<option value="220">220 V</option>`;
    } else {
      // Atenção: aqui o value é a tensão de linha usada no cálculo (V)
      tensaoEl.innerHTML += `<option value="220">127/220 V</option>`;
      tensaoEl.innerHTML += `<option value="380">220/380 V</option>`;
    }

    // Mantém primeira opção selecionada por padrão
    tensaoEl.value = tensaoEl.options[0].value;
  }

  sistemaEl.addEventListener("change", atualizarTensoes);
  atualizarTensoes();

  btn.addEventListener("click", () => {
    const sistema = sistemaEl.value;
    const tensaoV = Number(tensaoEl.value);
    const material = materialEl.value;
    const distanciaM = Number(distanciaEl.value);
    const potenciaKw = Number(potenciaEl.value);
    const quedaPercent = Number(quedaEl.value);

    if (!sistema) return (resultadoEl.innerText = "Selecione o sistema.");
    if (!tensaoV) return (resultadoEl.innerText = "Selecione a tensão.");
    if (!distanciaM || distanciaM <= 0) return (resultadoEl.innerText = "Informe a distância (m).");
    if (!potenciaKw || potenciaKw <= 0) return (resultadoEl.innerText = "Informe a potência (kW).");
    if (!quedaPercent || quedaPercent <= 0) return (resultadoEl.innerText = "Informe a queda (%).");

    // Condutores carregados (prático):
    // mono: fase + neutro => 2
    // tri: 3 fases => 3
    const condutoresCarregados = sistema === "tri" ? 3 : 2;

    const { correnteA, deltaV, secaoCalculadaMm2 } = calcSecaoPorQuedaTensao({
      sistema,
      tensaoV,
      potenciaKw,
      distanciaM,
      quedaPercent,
      material,
      fp: 1.0
    });

    const secaoQuedaCalc = secaoCalculadaMm2;
    const secaoQuedaComercial = proximaSecaoComercial(secaoQuedaCalc);

    // Ampacidade só implementada para cobre (B1)
    const secaoAmp = material === "cobre"
      ? secaoMinimaPorAmpacidadeB1Cobre(correnteA, condutoresCarregados)
      : 0;

    const secaoFinal = material === "cobre"
    
      ? secaoFinalNBR5410({
        secaoPorQuedaMm2: secaoQuedaCalc,
        correnteA,
        condutoresCarregados
      })
      : secaoQuedaComercial;
      const secaoXLPE = secaoComercialAbaixo(secaoFinal);

    const disj = dimensionarDisjuntorNBR5410({
      correnteA,
      secaoFinalMm2: secaoFinal,
      condutoresCarregados,
      material
    });


    resultadoEl.innerText =
  `Corrente do inversor: ${correnteA.toFixed(2)} A\n` +
  `ΔV permitido: ${deltaV.toFixed(2)} V (${quedaPercent.toFixed(2)}%)\n\n` +
  `Seção calculada (queda): ${secaoQuedaCalc.toFixed(2)} mm²\n` +
  `Seção comercial (queda): ${secaoQuedaComercial} mm²\n` +
  `Seção mínima por ampacidade (B1 cobre): ${secaoAmp ? `${secaoAmp} mm²` : "—"}\n\n` +
  `Seção final (PVC): ${secaoFinal} mm²\n` +
  `Seção equivalente (XLPE): ${secaoXLPE} mm²\n\n` +
  `Disjuntor (NBR 5410): ${disj.In} A\n` +
  `Checagem: Ib=${disj.Ib.toFixed(2)} A | Iz=${disj.Iz ? disj.Iz.toFixed(1) : "—"} A\n` +
  `${disj.atende ? "✅ Ib ≤ In ≤ Iz (ok)" : "⚠️ Não atende Ib ≤ In ≤ Iz"}`;


  });
}
