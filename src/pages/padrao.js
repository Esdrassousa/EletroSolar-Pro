// src/pages/padrao.js

const CONCESSIONARIAS = [
  //{ id: "equatorial_ma", nome: "Equatorial Maranhão (MA)", estado: "MA" },
  { id: "enel_ce", nome: "Enel Ceará (CE)", estado: "CE" },
  { id: "neo_cosern", nome: "Neoenergia Cosern (RN)", estado: "RN" },
 /*  { id: "neo_coelba", nome: "Neoenergia Coelba (BA)", estado: "BA" },
  
  { id: "neo_pernambuco", nome: "Neoenergia Pernambuco (PE)", estado: "PE" },
  { id: "neo_piaui", nome: "Neoenergia Piauí (PI)", estado: "PI" },
  { id: "edp_es", nome: "EDP Espírito Santo (ES)", estado: "ES" }, */
];

// ================== TENSÕES ==================

const TENSOES_BASE = {
  monofasico: ["127/220", "220"],
  bifasico: ["127/220", "220"],
  trifasico: ["127/220", "220/380"],
};

const TENSOES_POR_CONCESSIONARIA = {
  enel_ce: {
    monofasico: ["220"],
    // se quiser, ajuste depois conforme sua definição de bifásico
    bifasico:[],
    trifasico: ["220/380"],
  },

  neo_cosern: {
    monofasico: ["220"],
    bifasico:[],     // se no seu app "bifásico" é 2 fases 220V
    trifasico: ["220/380"],
  },
};

// ================== JSON ==================

const DB_PADRAO = {};

const DB_PATHS = {
  enel_ce: "/public/padrao/enel_ce_disjuntor_rede_aerea_kva.json",
  //neo_coelba: "/public/padrao/neo_coelba_disjuntor_rede_aerea_kva.json",
  neo_cosern: "/public/padrao/neo_cosern_disjuntor_rede_aerea_kva.json",
  /* neo_pernambuco: "/public/padrao/neo_pernambuco_disjuntor_rede_aerea_kva.json",
  neo_piaui: "/public/padrao/neo_piaui_disjuntor_rede_aerea_kva.json",
  equatorial_ma: "/public/padrao/equatorial_ma_disjuntor_rede_aerea_kva.json",
  edp_es: "/public/padrao/edp_es_disjuntor_rede_aerea_kva.json", */
};

async function getDB(id) {
  const path = DB_PATHS[id];
  if (!path) return null;
  if (DB_PADRAO[id]) return DB_PADRAO[id];

  try {
    const res = await fetch(path, { cache: "no-store" });
    if (!res.ok) return null;

    const json = await res.json();
    DB_PADRAO[id] = json;
    return json;
  } catch {
    return null;
  }
}

// ================== MOTOR ==================


function mapTipoLigacaoParaJSON(tipoLigacao) {
  const mapa = {
    monofasico: "monofasica",
    bifasico: "bifasica",
    trifasico: "trifasica",
  };
  return mapa[tipoLigacao] || null;
}

/**
 * Aceita 2 formatos:
 * 1) NOVO (padrão Enel que queremos):
 *    db.monofasica.dados = [{ disjuntor, kva }]
 *
 * 2) ANTIGO (o que você colou):
 *    db.opcoes.monofasica = [{ disjuntor_a, kva }]
 */
function pegarListaOpcoes(db, tipoJSON) {
  // tenta várias estruturas possíveis

  // 1) padrão novo: db.monofasica.dados
  const a = db?.[tipoJSON]?.dados;
  if (Array.isArray(a)) return a;

  // 2) padrão antigo Enel: db.opcoes.monofasica
  const b = db?.opcoes?.[tipoJSON];
  if (Array.isArray(b)) return b;

  // 3) algumas versões: db.opcoes.monofasico (sem "a")
  const b2 = db?.opcoes?.[tipoJSON.replace("asica", "asico")];
  if (Array.isArray(b2)) return b2;

  // 4) algumas versões: db[tipoJSON] direto como array
  const c = db?.[tipoJSON];
  if (Array.isArray(c)) return c;

  // 5) algumas versões: db[tipoLigacao] sem "a" (monofasico etc)
  const c2 = db?.[tipoJSON.replace("asica", "asico")];
  if (Array.isArray(c2)) return c2;

  // 6) fallback: procurar em qualquer lugar que pareça lista
  // (opcoes pode estar aninhado)
  const tentativas = [
    db?.tabela?.[tipoJSON],
    db?.tabelas?.[tipoJSON],
    db?.rede_aerea?.[tipoJSON],
    db?.redeAerea?.[tipoJSON],
    db?.opcoes?.rede_aerea?.[tipoJSON],
    db?.opcoes?.redeAerea?.[tipoJSON],
  ];

  for (const t of tentativas) {
    if (Array.isArray(t)) return t;
    if (Array.isArray(t?.dados)) return t.dados;
  }

  return [];
}


function normalizarOpcoes(rawList) {
  return (rawList || [])
    .map((o) => {
      const disj =
        o?.disjuntor ??
        o?.disjuntor_a ??
        o?.disjuntorA ??
        o?.disjuntor_amp ??
        o?.amp ??
        o?.a;

      const kva =
        o?.kva ??
        o?.kVA ??
        o?.potencia_kva ??
        o?.potenciaKva ??
        o?.potencia ??
        o?.potencia_disponibilizada;

      return {
        disjuntor: Number(disj),
        kva: Number(kva),
      };
    })
    .filter(
      (o) =>
        Number.isFinite(o.disjuntor) &&
        o.disjuntor > 0 &&
        Number.isFinite(o.kva) &&
        o.kva > 0
    );
}


function obterFonte(db) {
  // Novo
  if (typeof db?.fonte === "string" && db.fonte.trim()) return db.fonte.trim();

  // Antigo
  const meta = db?.meta;
  const partes = [];
  if (meta?.concessionaria) partes.push(meta.concessionaria);
  if (meta?.documento) partes.push(meta.documento);
  if (meta?.tabela) partes.push(meta.tabela);
  return partes.length ? partes.join(" • ") : "Tabela da concessionária";
}

async function calcularDisjuntorPadrao({ concessionariaId, tipoLigacao, valorKva }) {
  const kva = Number(valorKva);

  if (!Number.isFinite(kva) || kva <= 0) {
    return { ok: false, msg: "Informe um valor válido em kVA." };
  }

  const db = await getDB(concessionariaId);
  if (!db) {
    return {
      ok: false,
      msg: `Falha ao carregar o JSON da concessionária (${concessionariaId}).`,
    };
  }

  const tipoJSON = mapTipoLigacaoParaJSON(tipoLigacao);
  if (!tipoJSON) return { ok: false, msg: "Tipo de ligação inválido." };

  const raw = pegarListaOpcoes(db, tipoJSON);
  const opcoes = normalizarOpcoes(raw);

  if (!opcoes.length) {
    return { ok: false, msg: "Tabela não encontrada (ou vazia) para esse tipo de ligação." };
  }

  const ordenada = opcoes.slice().sort((a, b) => a.kva - b.kva);
  const escolha = ordenada.find((o) => kva <= o.kva);

  if (!escolha) {
    const max = ordenada[ordenada.length - 1]?.kva;
    return { ok: false, msg: `Potência acima do limite desta tabela. Máximo: ${max} kVA.` };
  }

  return {
    ok: true,
    disjuntorA: escolha.disjuntor,
    nota: `${obterFonte(db)} • até ${escolha.kva} kVA`,
  };
}


// ================== CIDADES ==================

async function carregarCidadesPorUF(uf) {
  try {
    // se estiver em public/irr/UF.json, o caminho correto é /irr/UF.json
    const res = await fetch(`/irr/${uf}.json`, { cache: "no-store" });
    if (!res.ok) return [];

    const data = await res.json();

    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.cidades)) return data.cidades;
    if (data && typeof data === "object") return Object.keys(data);

    return [];
  } catch {
    return [];
  }
}

// ================== UI ==================

export function renderPadrao(root) {
  root.innerHTML = `
    <div class="page">
      <div class="topbar">
        <div class="title">Disjuntor do Padrão</div>
        <button class="btn ghost" onclick="go('home')">Voltar</button>
      </div>

      <div class="card">
        <div class="card-title">Selecione a concessionária</div>

        <div class="grid">
          <label class="field">
            <span>Concessionária</span>
            <select id="concessionaria">
              ${CONCESSIONARIAS.map(
                (c) => `<option value="${c.id}" data-uf="${c.estado}">${c.nome}</option>`
              ).join("")}
            </select>
          </label>

          <label class="field">
            <span>Estado (UF)</span>
            <input id="uf" type="text" />
          </label>

          <label class="field">
            <span>Cidade (opcional)</span>
            <select id="cidade"></select>
          </label>
        </div>

        <hr class="sep" />

        <div class="card-title">Dados elétricos</div>

        <div class="grid">
          <label class="field">
            <span>Tipo de ligação</span>
            <select id="tipo">
              <option value="monofasico">Monofásico</option>
              <option value="bifasico">Bifásico</option>
              <option value="trifasico">Trifásico</option>
            </select>
          </label>

          <label class="field">
            <span>Tensão</span>
            <select id="tensao"></select>
          </label>

          <label class="field">
            <span>Potência disponibilizada (kVA)</span>
            <input id="kva" type="number" step="0.01" />
          </label>
        </div>

        <div class="actions">
          <button class="btn" id="btnCalcular">Calcular</button>
          <button class="btn ghost" id="btnLimpar">Limpar</button>
        </div>

        <div id="resultado" class="result hidden"></div>
      </div>
    </div>
  `;

  const elConc = root.querySelector("#concessionaria");
  const elUF = root.querySelector("#uf");
  const elCidade = root.querySelector("#cidade");
  const elTipo = root.querySelector("#tipo");
  const elTensao = root.querySelector("#tensao");
  const elKva = root.querySelector("#kva");
  const elResultado = root.querySelector("#resultado");

  function setResultado(html, ok = true) {
    elResultado.classList.remove("hidden");
    elResultado.classList.toggle("ok", ok);
    elResultado.classList.toggle("bad", !ok);
    elResultado.innerHTML = html;
  }

  function limpar() {
    elResultado.classList.add("hidden");
    elResultado.innerHTML = "";
  }

  function tensoes() {
    const tipo = elTipo.value;
    const conc = elConc.value;

    const override = TENSOES_POR_CONCESSIONARIA[conc];
    const lista = override?.[tipo] || TENSOES_BASE[tipo];

    const valorAtual = elTensao.value;
    elTensao.innerHTML = lista.map((t) => `<option value="${t}">${t}</option>`).join("");

    // tenta manter a seleção anterior se existir
    if (lista.includes(valorAtual)) elTensao.value = valorAtual;
  }

  async function syncUF() {
    const opt = elConc.selectedOptions[0];
    const uf = opt?.dataset?.uf || "";
    elUF.value = uf;

    tensoes();
    limpar();

    elCidade.innerHTML = `<option value="">Selecione…</option>`;
  }

  async function calcular() {
    limpar();

    const out = await calcularDisjuntorPadrao({
      concessionariaId: elConc.value,
      tipoLigacao: elTipo.value,
      valorKva: elKva.value,
    });

    if (!out.ok) {
      setResultado(out.msg, false);
      return;
    }

    setResultado(`
      <div class="kicker">Resultado</div>
      <div class="big">${out.disjuntorA} A</div>
      <div class="muted">${out.nota}</div>
    `);
  }

  root.querySelector("#btnCalcular").onclick = calcular;
  root.querySelector("#btnLimpar").onclick = () => {
    elKva.value = "";
    limpar();
  };

  elConc.onchange = syncUF;
  elTipo.onchange = () => {
    tensoes();
    limpar();
  };

  tensoes();
  syncUF();
}
