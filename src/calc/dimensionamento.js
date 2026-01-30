// src/calc/dimensionamento.js
// Dimensionamento por queda de tensão + verificação de ampacidade
// Base: NBR 5410 (método B1) - valores típicos para cobre/PVC 70°C

// Resistividade (Ω·mm²/m) a 20°C (valores padrão de engenharia)
export const RHO = {
    cobre: 0.017241,   // ~ 1/58 MS/m
    aluminio: 0.028264 // ~ 1/35.4 MS/m
  };
  
  // Ampacidade (A) - Método B1 - Cobre - isolação PVC 70°C
  // Tabelas práticas para 2 e 3 condutores carregados (as mais comuns).
  // Observação: se você aplicar fatores (temperatura/agrupamento), faça depois sobre o valor daqui.
  const AMPACIDADE_B1_COBRE = {
    2: {
      1.5: 15.5,
      2.5: 21,
      4: 28,
      6: 36,
      10: 50,
      16: 68,
      25: 89,
      35: 110,
      50: 134,
      70: 171,
      95: 207,
      120: 239,
      150: 273,
      185: 313,
      240: 364
    },
    3: {
      1.5: 14.5,
      2.5: 19.5,
      4: 26,
      6: 34,
      10: 46,
      16: 62,
      25: 80,
      35: 99,
      50: 119,
      70: 151,
      95: 182,
      120: 210,
      150: 240,
      185: 274,
      240: 318
    }
  };
  
  function toNumber(v, fallback = 0) {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  }
  
  function clampPositive(n, fallback = 0) {
    n = toNumber(n, fallback);
    return n > 0 ? n : fallback;
  }
  
  export function getAmpacidadeB1Cobre(secaoMm2, condutoresCarregados = 2) {
    const ncc = condutoresCarregados === 3 ? 3 : 2;
  
    // tenta exato
    const t = AMPACIDADE_B1_COBRE[ncc];
    if (t[secaoMm2] != null) return t[secaoMm2];
  
    // se não existir, retorna o próximo acima (mais conservador na seleção)
    const secoes = Object.keys(t).map(Number).sort((a, b) => a - b);
    const alvo = clampPositive(secaoMm2, 0);
    const acima = secoes.find((s) => s >= alvo);
    if (acima != null) return t[acima];
  
    // maior disponível
    return t[secoes[secoes.length - 1]];
  }
  
  export function calcSecaoPorQuedaTensao({
    sistema,          // 'mono' | 'tri'
    tensaoV,          // ex: 127, 220, 380
    potenciaKw,       // kW
    distanciaM,       // metros (um trecho)
    quedaPercent,     // ex: 4 (para 4%)
    material = 'cobre',
    fp = 1.0
  }) {
    const V = clampPositive(tensaoV, 0);
    const PkW = clampPositive(potenciaKw, 0);
    const L = clampPositive(distanciaM, 0);
    const queda = clampPositive(quedaPercent, 0);
    const cosphi = clampPositive(fp, 1.0);
  
    if (!V || !PkW || !L || !queda) {
      return {
        correnteA: 0,
        deltaV: 0,
        secaoCalculadaMm2: 0
      };
    }
  
    const P = PkW * 1000;
  
    // Corrente
    // mono: I = P/(V*fp)
    // tri:  I = P/(sqrt(3)*V*fp)
    const I =
      sistema === 'tri'
        ? P / (Math.sqrt(3) * V * cosphi)
        : P / (V * cosphi);
  
    // ΔV permitido (em volts)
    const deltaV = V * (queda / 100);
  
    const rho = RHO[material] ?? RHO.cobre;
  
    // Seção por queda de tensão usando resistividade (modelo resistivo)
    // mono: S = (2 * rho * L * I) / ΔV
    // tri:  S = (sqrt(3) * rho * L * I) / ΔV
    const S =
      sistema === 'tri'
        ? (Math.sqrt(3) * rho * L * I) / deltaV
        : (2 * rho * L * I) / deltaV;
  
    return {
      correnteA: I,
      deltaV,
      secaoCalculadaMm2: S
    };
  }
  
  // Opcional: util para escolher a próxima seção comercial acima
  export function proximaSecaoComercial(secaoMm2) {
    const secoes = [1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120, 150, 185, 240];
    const alvo = clampPositive(secaoMm2, 0);
    return secoes.find((s) => s >= alvo) ?? secoes[secoes.length - 1];
  }

  export function secaoMinimaPorAmpacidadeB1Cobre(correnteA, condutoresCarregados = 2) {
    const I = clampPositive(correnteA, 0);
    if (!I) return 0;
  
    const secoes = [1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120, 150, 185, 240];
    for (const s of secoes) {
      const iz = getAmpacidadeB1Cobre(s, condutoresCarregados);
      if (iz >= I) return s;
    }
    return secoes[secoes.length - 1];
  }
  
  export function secaoFinalNBR5410({ secaoPorQuedaMm2, correnteA, condutoresCarregados = 2 }) {
    const sQueda = proximaSecaoComercial(secaoPorQuedaMm2);
    const sAmp = secaoMinimaPorAmpacidadeB1Cobre(correnteA, condutoresCarregados);
    return Math.max(sQueda, sAmp);
  }

  // Série comercial típica (disjuntor termomagnético) - pode ajustar depois
export function proximoDisjuntorComercial(A) {
  const serie = [6, 10, 16, 20, 25, 32, 40, 50, 63, 70, 80, 100, 125, 160, 200, 225, 250];
  const alvo = clampPositive(A, 0);
  return serie.find((x) => x >= alvo) ?? serie[serie.length - 1];
}

// Dimensiona disjuntor seguindo a regra básica NBR 5410: Ib <= In <= Iz
// (Iz aqui vem do método B1 cobre que você já tem)
export function dimensionarDisjuntorNBR5410({
  correnteA,
  secaoFinalMm2,
  condutoresCarregados = 2,
  material = "cobre",
  isolacao = "pvc"   // NOVO
}) {

  const Ib = clampPositive(correnteA, 0);

  // Iz (ampacidade) — só temos cobre por enquanto
  const Iz = (material === "cobre")
  ? ampacidadeB1CobreAprox({
      secaoMm2: secaoFinalMm2,
      condutoresCarregados,
      isolacao
    })
  : 0;

  const In = proximoDisjuntorComercial(Ib);

  // Regras:
  // 1) Ib <= In  (disjuntor não pode ser menor que a corrente de projeto)
  // 2) In <= Iz  (disjuntor não pode ser maior que a capacidade do cabo)
  const atende = (Ib > 0) && (In >= Ib) && (Iz > 0 ? In <= Iz : true);

  return { Ib, In, Iz, atende };
}

// Retorna a seção comercial imediatamente abaixo (1 degrau)
export function secaoComercialAbaixo(secaoMm2) {
  const secoes = [1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120, 150, 185, 240];
  const s = Number(secaoMm2);
  const idx = secoes.indexOf(s);
  if (idx <= 0) return secoes[0];
  return secoes[idx - 1];
}

// Aproximação: XLPE equivale a "1 seção acima" na tabela PVC (ampacidade maior)
// Então, para checar Iz usando sua tabela (PVC), a gente pega a ampacidade do degrau acima.
export function ampacidadeB1CobreAprox({ secaoMm2, condutoresCarregados = 2, isolacao = "pvc" }) {
  if (isolacao === "xlpe") {
    const secaoEquivalentePVC = proximaSecaoComercial(secaoMm2); // degrau acima (equivalente)
    return getAmpacidadeB1Cobre(secaoEquivalentePVC, condutoresCarregados);
  }
  return getAmpacidadeB1Cobre(secaoMm2, condutoresCarregados);
}

// Seção final com aproximação XLPE (1 degrau abaixo do PVC)
export function secaoFinalNBR5410Aprox({
  secaoPorQuedaMm2,
  correnteA,
  condutoresCarregados = 2,
  material = "cobre",
  isolacao = "pvc" // 'pvc' | 'xlpe'
}) {
  // Primeiro calcula como se fosse PVC (base conservadora)
  const sPVC = secaoFinalNBR5410({
    secaoPorQuedaMm2,
    correnteA,
    condutoresCarregados
  });

  // Se não for cobre, mantém como está (por enquanto)
  if (material !== "cobre") return sPVC;

  // Se for XLPE, desce 1 degrau comercial
  return isolacao === "xlpe" ? secaoComercialAbaixo(sPVC) : sPVC;
}


  
  