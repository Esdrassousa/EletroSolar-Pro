// src/pages/solar.js
import { HSP_CAPITAIS } from "../data/capitais_hsp.js";

const MESES = ["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"];
const DIAS  = [31,28,31,30,31,30,31,31,30,31,30,31];

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function formatKwh(n) {
  return Math.round(n).toLocaleString("pt-BR");
}

function normalizeTxt(s) {
  return (s ?? "")
    .toString()
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, ""); // remove acentos
}

// Cache em memória: UF -> objeto do JSON daquele estado
const UF_CACHE = new Map();
// Cache de lista normalizada: UF -> array de { raw, norm }
const UF_CITY_INDEX = new Map();

async function carregarEstadoUF(uf) {
  if (UF_CACHE.has(uf)) return UF_CACHE.get(uf);

  // Espera que você tenha renomeado os arquivos para /irr/UF.json
  const url = `./irr/${uf}.json`;
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`Não consegui carregar ${url} (HTTP ${resp.status}).`);

  const data = await resp.json();
  UF_CACHE.set(uf, data);

  // monta índice de busca rápido
  const idx = Object.keys(data).map((raw) => ({ raw, norm: normalizeTxt(raw) }));
  UF_CITY_INDEX.set(uf, idx);

  return data;
}

function filtrarCidades(uf, termo, limite = 30) {
  const idx = UF_CITY_INDEX.get(uf) || [];
  const t = normalizeTxt(termo);

  if (!t) return idx.slice(0, limite).map(x => x.raw);

  const out = [];
  for (const item of idx) {
    if (item.norm.includes(t)) out.push(item.raw);
    if (out.length >= limite) break;
  }
  return out;
}

// ===== NOVO: overload + sugestão de eficiência =====
function calcOverloadPct(kwpPlacas, kwInversor) {
  if (!kwInversor || kwInversor <= 0) return null;
  return ((kwpPlacas - kwInversor) / kwInversor) * 100;
}

function sugestaoEficienciaPorOverload(overPct) {
  if (overPct === null) return null;
  if (overPct <= 35) return 80;
  return 75; // ✅ acima de 35% (inclui >50%) sugerir 75%
}

export function renderSolar(app) {
  app.innerHTML = `
    <div class="top">
      <h1 class="title">Geração Solar</h1>
      <button class="badge" onclick="go('#home')">⬅ Voltar</button>
    </div>

    <div class="card">
      <div class="group">
        <label>Fonte da irradiação (HSP)</label>
        <select id="modoHsp">
          <option value="capitais" selected>Capitais (base do app)</option>
          <option value="interior">Interior (UF + Cidade) — JSON sob demanda</option>
          <option value="media">Inserir média anual (repete nos 12 meses)</option>
          <option value="manual">Inserir mês a mês (mais preciso)</option>
        </select>
      </div>

      <!-- Capitais -->
      <div id="blocoCapitais" style="margin-top:12px;">
        <div class="group">
          <label>UF</label>
          <select id="ufCap">
            <option value="" selected>Selecione</option>
          </select>
        </div>

        <div class="group">
          <label>Capital</label>
          <select id="capital" disabled>
            <option value="">Selecione a UF primeiro</option>
          </select>
        </div>
      </div>

      <!-- Interior -->
      <div id="blocoInterior" style="display:none; margin-top:12px;">
        <div class="group">
          <label>UF</label>
          <select id="ufInt">
            <option value="" selected>Selecione</option>
          </select>
        </div>

        <div class="group">
          <label>Cidade</label>
          <input id="cidade" type="text" placeholder="Digite para buscar..." list="listaCidades" autocomplete="off" autocapitalize="off" spellcheck="false"disabled />
          <datalist id="listaCidades"></datalist>
          <small id="statusUF" style="opacity:.75; display:block; margin-top:6px;"></small>
        </div>
      </div>

      <!-- Média -->
      <div id="blocoMedia" style="display:none; margin-top:12px;">
        <div class="group">
          <label>HSP média (kWh/m²/dia)</label>
          <input id="hspMedia" type="number" placeholder="Ex: 5.7" />
          <small style="opacity:.75; display:block; margin-top:6px;">
            Ex.: Ouricuri com média 5,7 → o app usa 5,7 em todos os meses.
          </small>
        </div>
      </div>

      <!-- Manual -->
      <div id="blocoManual" style="display:none; margin-top:12px;">
        <div class="group">
          <label>HSP mês a mês (kWh/m²/dia)</label>
          <div id="gridMeses" style="display:grid; grid-template-columns: repeat(3, 1fr); gap:10px; margin-top:10px;"></div>
        </div>
      </div>

      <hr style="opacity:.15; margin:14px 0;">

      <div class="group">
        <label>Número de placas</label>
        <input id="nPlacas" type="number" placeholder="Ex: 10" />
      </div>

      <div class="group">
        <label>Potência de cada placa (W)</label>
        <input id="wPlaca" type="number" placeholder="Ex: 550" />
      </div>

      <!-- ✅ NOVO: Potência do inversor -->
      <div class="group">
        <label>Potência do inversor (kW)</label>
        <input id="kwInv" type="number" step="0.01" placeholder="Ex: 5" />
        <small style="opacity:.75; display:block; margin-top:6px;">
          Usado para verificar overload: (kWp placas − kW inversor) / kW inversor.
        </small>
      </div>

      <div class="group">
        <label>Eficiência do sistema (%)</label>
        <input id="ef" type="number" value="75" />
        <small id="efHint" style="opacity:.75; display:block; margin-top:6px;">
          Sugerido: 75% (perdas típicas). Faixa comum: 75% a 80%.
        </small>
      </div>

      <button class="btn" id="btnCalc">Calcular</button>
    </div>

    <div class="card resultado" id="resultado">Preencha os dados para calcular.</div>
  `;

  const modoEl = app.querySelector("#modoHsp");

  const blocoCapitais = app.querySelector("#blocoCapitais");
  const blocoInterior = app.querySelector("#blocoInterior");
  const blocoMedia    = app.querySelector("#blocoMedia");
  const blocoManual   = app.querySelector("#blocoManual");

  // capitais
  const ufCapEl = app.querySelector("#ufCap");
  const capEl   = app.querySelector("#capital");

  // interior
  const ufIntEl     = app.querySelector("#ufInt");
  const cidadeEl    = app.querySelector("#cidade");
  const listaEl     = app.querySelector("#listaCidades");
  const statusUFEl  = app.querySelector("#statusUF");

  // manual/media
  const hspMediaEl = app.querySelector("#hspMedia");
  const gridMeses  = app.querySelector("#gridMeses");

  // dados do sistema
  const nPlacasEl = app.querySelector("#nPlacas");
  const wPlacaEl  = app.querySelector("#wPlaca");
  const kwInvEl   = app.querySelector("#kwInv");     // ✅ novo
  const efEl      = app.querySelector("#ef");
  const efHintEl  = app.querySelector("#efHint");
  const resEl     = app.querySelector("#resultado");

  // Inputs mês a mês
  const idsMeses = [];
  MESES.forEach((m, i) => {
    const id = `hsp_${i}`;
    idsMeses.push(id);
    gridMeses.innerHTML += `
      <div>
        <label style="display:block; margin-bottom:6px; opacity:.8;">${m}</label>
        <input id="${id}" type="number" placeholder="Ex: 5.6" />
      </div>
    `;
  });

  // Preenche UFs (usar as siglas do HSP_CAPITAIS)
  const ufs = Object.keys(HSP_CAPITAIS).sort();
  ufCapEl.innerHTML += ufs.map(uf => `<option value="${uf}">${uf}</option>`).join("");
  ufIntEl.innerHTML += ufs.map(uf => `<option value="${uf}">${uf}</option>`).join("");

  // Capitais: atualiza select de capitais
  function atualizarCapitais() {
    const uf = ufCapEl.value;
    capEl.innerHTML = "";

    if (!uf) {
      capEl.disabled = true;
      capEl.innerHTML = `<option value="">Selecione a UF primeiro</option>`;
      return;
    }

    capEl.disabled = false;
    const capitais = Object.keys(HSP_CAPITAIS[uf] || {}).sort();
    capEl.innerHTML =
      `<option value="" selected>Selecione</option>` +
      capitais.map(c => `<option value="${c}">${c}</option>`).join("");
  }
  ufCapEl.addEventListener("change", atualizarCapitais);
  atualizarCapitais();

  // Interior: carrega JSON do estado sob demanda
  async function selecionarUFInterior() {
  const uf = ufIntEl.value;

  // 🔥 limpa tudo ao trocar de UF
  listaEl.innerHTML = "";
  cidadeEl.value = "";
  cidadeEl.disabled = true;
  statusUFEl.textContent = "";

  if (!uf) return;

  statusUFEl.textContent = "Carregando cidades do estado...";

  try {
    // carrega JSON do estado (ou cache)
    await carregarEstadoUF(uf);

    cidadeEl.disabled = false;
    statusUFEl.textContent = "Digite o nome da cidade para buscar.";

    // ✅ popula apenas cidades da UF atual
    const sugestoes = filtrarCidades(uf, "", 30);

    listaEl.innerHTML = sugestoes
      .map(c => `<option value="${c}"></option>`)
      .join("");

  } catch (e) {
    listaEl.innerHTML = "";
    statusUFEl.textContent = `Erro ao carregar cidades: ${e.message}`;
  }
}

  ufIntEl.addEventListener("change", () => { selecionarUFInterior(); });

  // Busca rápida (atualiza datalist conforme digita)
  let tmr = null;
  cidadeEl.addEventListener("input", () => {
  clearTimeout(tmr);

  const uf = ufIntEl.value;
  if (!uf) return;

  tmr = setTimeout(() => {
    const sugestoes = filtrarCidades(uf, cidadeEl.value, 30);

    listaEl.innerHTML = sugestoes
      .map(c => `<option value="${c}"></option>`)
      .join("");
  }, 120);
});

  function trocarModo() {
    const modo = modoEl.value;
    blocoCapitais.style.display = (modo === "capitais") ? "block" : "none";
    blocoInterior.style.display = (modo === "interior") ? "block" : "none";
    blocoMedia.style.display    = (modo === "media") ? "block" : "none";
    blocoManual.style.display   = (modo === "manual") ? "block" : "none";
  }
  modoEl.addEventListener("change", trocarModo);
  trocarModo();

  async function obterHsp12() {
    const modo = modoEl.value;

    if (modo === "capitais") {
      const uf = ufCapEl.value;
      const capital = capEl.value;
      if (!uf) return { ok: false, msg: "Selecione a UF." };
      if (!capital) return { ok: false, msg: "Selecione a capital." };

      const hsp12 = HSP_CAPITAIS?.[uf]?.[capital];
      if (!hsp12 || hsp12.length !== 12) return { ok: false, msg: "HSP da capital não encontrada." };
      return { ok: true, hsp12, localLabel: `${capital} - ${uf}` };
    }

    if (modo === "interior") {
      const uf = ufIntEl.value;
      const cidadeDigitada = (cidadeEl.value || "").trim();
      if (!uf) return { ok: false, msg: "Selecione a UF do interior." };
      if (!cidadeDigitada) return { ok: false, msg: "Digite a cidade (interior)." };

      const data = await carregarEstadoUF(uf);

      let cidadeKey = Object.prototype.hasOwnProperty.call(data, cidadeDigitada) ? cidadeDigitada : null;

      if (!cidadeKey) {
        const alvo = normalizeTxt(cidadeDigitada);
        const idx = UF_CITY_INDEX.get(uf) || [];
        const achou = idx.find(x => x.norm === alvo) || idx.find(x => x.norm.includes(alvo));
        if (achou) cidadeKey = achou.raw;
      }

      if (!cidadeKey) return { ok: false, msg: "Cidade não encontrada nesse estado. Tente digitar diferente." };

      const reg = data[cidadeKey];
      const hsp12 = reg?.mensal;
      if (!hsp12 || hsp12.length !== 12) return { ok: false, msg: "Registro de HSP inválido para a cidade." };

      return { ok: true, hsp12, localLabel: `${cidadeKey} - ${uf}` };
    }

    if (modo === "media") {
      const h = num(hspMediaEl.value);
      if (!h || h <= 0) return { ok: false, msg: "Informe a HSP média (ex: 5,7)." };
      return { ok: true, hsp12: Array(12).fill(h), localLabel: `HSP média: ${h.toFixed(2)} kWh/m²/dia` };
    }

    // manual
    const hsp12 = idsMeses.map((id) => num(app.querySelector(`#${id}`).value));
    const faltando = hsp12.some((v) => !v || v <= 0);
    if (faltando) return { ok: false, msg: "Preencha a HSP de todos os meses (Jan..Dez)." };
    return { ok: true, hsp12, localLabel: "HSP manual (mês a mês)" };
  }

  // ✅ novo: sugere eficiência ao digitar placas/inversor
  function atualizarSugestaoEficiencia() {
    const nPlacas = num(nPlacasEl.value);
    const wPlaca = num(wPlacaEl.value);
    const kwInv = num(kwInvEl.value);

    const kwp = (nPlacas * wPlaca) / 1000;
    const overPct = calcOverloadPct(kwp, kwInv);

    // só sugere se tiver inversor e placas
    if (!kwInv || kwInv <= 0 || !kwp || kwp <= 0 || overPct === null) {
      efHintEl.textContent = "Sugerido: 75% (perdas típicas). Faixa comum: 75% a 80%.";
      return;
    }

    const sug = sugestaoEficienciaPorOverload(overPct);

    if (sug) {
      efEl.value = String(sug);
      efHintEl.textContent = `Sugestão automática: ${sug}% (overload ${overPct.toFixed(1)}%).`;
      return;
    }

    // acima de 50%: não força, só informa
    // acima de 50%: sugere 75% e alerta
      efHintEl.textContent = `Sugestão automática: 75% (overload ${overPct.toFixed(1)}%). Atenção: acima de 50%, verifique datasheet do inversor.`;

  }

  // listeners para sugestão automática
  nPlacasEl.addEventListener("input", atualizarSugestaoEficiencia);
  wPlacaEl.addEventListener("input", atualizarSugestaoEficiencia);
  kwInvEl.addEventListener("input", atualizarSugestaoEficiencia);

  app.querySelector("#btnCalc").addEventListener("click", async () => {
    const nPlacas = num(nPlacasEl.value);
    const wPlaca = num(wPlacaEl.value);
    const kwInv = num(kwInvEl.value); // ✅ novo
    const eficienciaPct = num(efEl.value);

    if (!nPlacas || nPlacas <= 0) return (resEl.innerText = "Informe o número de placas.");
    if (!wPlaca || wPlaca <= 0) return (resEl.innerText = "Informe a potência de cada placa (W).");

    // inversor é opcional, mas se preenchido tem que ser válido
    if (kwInvEl.value && (!kwInv || kwInv <= 0)) {
      return (resEl.innerText = "Informe a potência do inversor (kW) com um valor válido (ou deixe em branco).");
    }

    if (!eficienciaPct || eficienciaPct <= 0 || eficienciaPct > 100) {
      return (resEl.innerText = "Informe a eficiência do sistema (%) (ex: 75).");
    }

    let hspRes;
    try {
      hspRes = await obterHsp12();
    } catch (e) {
      return (resEl.innerText = `Erro ao obter HSP: ${e.message}`);
    }

    if (!hspRes.ok) return (resEl.innerText = hspRes.msg);

    const { hsp12, localLabel } = hspRes;

    const kwp = (nPlacas * wPlaca) / 1000;
    const pr = eficienciaPct / 100;

    // overload
    const overPct = calcOverloadPct(kwp, kwInv);
    const overTexto =
      overPct === null
        ? null
        : `${overPct.toFixed(1)}%`;

    const kwhMes = hsp12.map((hsp, i) => kwp * hsp * DIAS[i] * pr);
    const totalAnual = kwhMes.reduce((a, b) => a + b, 0);

    let txt = "";
    txt += `Fonte HSP: ${localLabel}\n`;
    txt += `Potência instalada: ${kwp.toFixed(2)} kWp (${nPlacas} × ${wPlaca} W)\n`;

    if (kwInv && kwInv > 0) {
      txt += `Potência do inversor: ${kwInv.toFixed(2)} kW\n`;
      txt += `Overload (kWp/kW): ${overTexto}\n`;

      if (overPct !== null && overPct > 50) {
        txt += `\n⚠️ ATENÇÃO: Overload acima de 50% (${overPct.toFixed(1)}%).\n`;
        txt += `Consulte o datasheet do inversor e valide com um engenheiro eletricista.\n`;
      }
    }

    txt += `Eficiência do sistema: ${eficienciaPct.toFixed(0)}% (PR=${pr.toFixed(2)})\n\n`;

    txt += `Geração estimada por mês:\n`;
    for (let i = 0; i < 12; i++) {
      txt += `${MESES[i]}: ${formatKwh(kwhMes[i])} kWh\n`;
    }

    txt += `\nTotal anual: ${formatKwh(totalAnual)} kWh`;
    txt += `\nMédia mensal: ${formatKwh(totalAnual / 12)} kWh`;

    resEl.innerText = txt;
  });
}
