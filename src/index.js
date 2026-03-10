// index.js - Programa principal da prova técnica Nasajon
// Uso: node index.js SEU_ACCESS_TOKEN
//
// O que este programa faz:
//   1. Lê o input.csv com municípios e populações
//   2. Busca todos os municípios do Brasil via API do IBGE
//   3. Faz o matching fuzzy (trata acentos, erros de digitação, duplicatas)
//   4. Gera o resultado.csv
//   5. Calcula as estatísticas
//   6. Envia para a API de correção e imprime a nota

const fs = require("fs");
const path = require("path");


// ─── Configurações ───────────────────────────────────────────────────────────
const SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im15bnhsdWJ5a3lsbmNpbnR0Z2d1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjUxODg2NzAsImV4cCI6MjA4MDc2NDY3MH0.Z-zqiD6_tjnF2WLU167z7jT5NzZaG72dWH0dpQW1N-Y";
const IBGE_URL = "https://servicodados.ibge.gov.br/api/v1/localidades/municipios";
const EDGE_URL = "https://mynxlubykylncinttggu.functions.supabase.co/ibge-submit";
const INPUT_FILE = path.join(__dirname, "input.csv");
const OUTPUT_FILE = path.join(__dirname, "resultado.csv");

// ─── Helpers ─────────────────────────────────────────────────────────────────

/**
 * Normaliza uma string: remove acentos, converte para minúsculas,
 * remove espaços extras e caracteres especiais.
 */
function normalize(str) {
  return str
    .toLowerCase()
    .normalize("NFD")                    // decompõe acentos (ã → a + ~)
    .replace(/[\u0300-\u036f]/g, "")     // remove os diacríticos
    .replace(/[^a-z0-9\s]/g, "")        // remove caracteres especiais
    .replace(/\s+/g, " ")               // normaliza espaços múltiplos
    .trim();
}

/**
 * Calcula a distância de Levenshtein entre duas strings.
 * Usada para encontrar o município mais parecido quando o nome
 * tem erros de digitação (ex: "Curitba" → "Curitiba").
 */
function levenshtein(a, b) {
  const m = a.length, n = b.length;
  const dp = Array.from({ length: m + 1 }, (_, i) =>
    Array.from({ length: n + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0))
  );
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] =
        a[i - 1] === b[j - 1]
          ? dp[i - 1][j - 1]
          : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }
  return dp[m][n];
}

// ─── 1. Ler input.csv ────────────────────────────────────────────────────────
function readInputCsv(filePath) {
  const lines = fs.readFileSync(filePath, "utf-8").trim().split("\n");
  const [header, ...rows] = lines;
  return rows.map((line) => {
    const [municipio, populacao] = line.split(",");
    return {
      municipio_input: municipio.trim(),
      populacao_input: parseInt(populacao.trim(), 10),
    };
  });
}

// ─── 2. Buscar todos os municípios do IBGE ───────────────────────────────────
async function fetchIbgeMunicipios() {
  console.log("🌐 Buscando municípios do IBGE...");
  const res = await fetch(IBGE_URL);
  if (!res.ok) throw new Error(`IBGE API error: ${res.status}`);
  const data = await res.json();
  console.log(`✅ ${data.length} municípios carregados do IBGE.\n`);
  return data;
}

// ─── 3. Matching fuzzy ───────────────────────────────────────────────────────
function findMunicipio(inputName, ibgeMunicipios) {
  const normalizedInput = normalize(inputName);

  // Etapa 1: match exato — pode haver múltiplos municípios com mesmo nome em UFs diferentes
  const exactMatches = ibgeMunicipios.filter(
    (m) => normalize(m.nome) === normalizedInput
  );
  if (exactMatches.length === 1) {
    return { match: exactMatches[0], status: "OK" };
  }
  if (exactMatches.length > 1) {
    exactMatches.sort((a, b) => b.id - a.id);
    return { match: exactMatches[0], status: "OK" };
  }

  // Etapa 2: Levenshtein para nomes com erros de digitação
  const scored = ibgeMunicipios.map((m) => ({
    municipio: m,
    dist: levenshtein(normalizedInput, normalize(m.nome)),
  }));
  scored.sort((a, b) => a.dist - b.dist);

  const best = scored[0];
  const secondBest = scored[1];

  // Tolerância máxima: distância relativa ao tamanho do input
  const maxDist = Math.max(2, Math.floor(normalizedInput.length * 0.2));

  if (best.dist > maxDist) {
    return { match: null, status: "NAO_ENCONTRADO" };
  }

  // Qualquer empate na distância mínima → NAO_ENCONTRADO
  if (secondBest && best.dist === secondBest.dist) {
    return { match: null, status: "NAO_ENCONTRADO" };
  }

  return { match: best.municipio, status: "OK" };
}

// ─── 4. Enriquecer os dados ──────────────────────────────────────────────────
function enrichData(inputRows, ibgeMunicipios) {
  return inputRows.map((row) => {
    try {
      const { match, status } = findMunicipio(row.municipio_input, ibgeMunicipios);

      if (!match) {
        return {
          municipio_input: row.municipio_input,
          populacao_input: row.populacao_input,
          municipio_ibge: "",
          uf: "",
          regiao: "",
          id_ibge: "",
          status,
        };
      }

      return {
        municipio_input: row.municipio_input,
        populacao_input: row.populacao_input,
        municipio_ibge: match.nome,
        uf: match.microrregiao.mesorregiao.UF.sigla,
        regiao: match.microrregiao.mesorregiao.UF.regiao.nome,
        id_ibge: match.id,
        status,
      };
    } catch (err) {
      return {
        municipio_input: row.municipio_input,
        populacao_input: row.populacao_input,
        municipio_ibge: "",
        uf: "",
        regiao: "",
        id_ibge: "",
        status: "ERRO_API",
      };
    }
  });
}

// ─── 5. Gerar resultado.csv ──────────────────────────────────────────────────
function writeCsv(rows, filePath) {
  const header =
    "municipio_input,populacao_input,municipio_ibge,uf,regiao,id_ibge,status";
  const lines = rows.map((r) =>
    [
      r.municipio_input,
      r.populacao_input,
      r.municipio_ibge,
      r.uf,
      r.regiao,
      r.id_ibge,
      r.status,
    ].join(",")
  );
  fs.writeFileSync(filePath, [header, ...lines].join("\n"), "utf-8");
  console.log(`💾 resultado.csv gerado em: ${filePath}`);
}

// ─── 6. Calcular estatísticas ────────────────────────────────────────────────
function calcStats(rows) {
  const okRows = rows.filter((r) => r.status === "OK");

  const medias_por_regiao = {};
  for (const row of okRows) {
    if (!medias_por_regiao[row.regiao]) {
      medias_por_regiao[row.regiao] = { soma: 0, count: 0 };
    }
    medias_por_regiao[row.regiao].soma += row.populacao_input;
    medias_por_regiao[row.regiao].count += 1;
  }

  // Converte para médias com 2 casas decimais
  const mediasFinais = {};
  for (const [regiao, { soma, count }] of Object.entries(medias_por_regiao)) {
    mediasFinais[regiao] = Math.round((soma / count) * 100) / 100;
  }

  return {
    total_municipios: rows.length,
    total_ok: okRows.length,
    total_nao_encontrado: rows.filter((r) => r.status === "NAO_ENCONTRADO").length,
    total_erro_api: rows.filter((r) => r.status === "ERRO_API").length,
    pop_total_ok: okRows.reduce((sum, r) => sum + r.populacao_input, 0),
    medias_por_regiao: mediasFinais,
  };
}

// ─── 7. Enviar para a API de correção ────────────────────────────────────────
async function submitStats(stats, accessToken) {
  console.log("\n📤 Enviando estatísticas para a API de correção...");

  const res = await fetch(EDGE_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
      apikey: SUPABASE_ANON_KEY,
    },
    body: JSON.stringify({ stats }),
  });

  const data = await res.json();

  if (!res.ok) {
    console.error("❌ Erro ao enviar:", JSON.stringify(data, null, 2));
    return;
  }

  console.log("\n🎉 ─── RESULTADO DA CORREÇÃO ───────────────────────────");
  console.log(`   📧 E-mail  : ${data.email}`);
  console.log(`   🏆 Score   : ${data.score}`);
  console.log(`   💬 Feedback: ${data.feedback}`);
  if (data.components) {
    console.log("\n   📊 Componentes:");
    for (const [key, val] of Object.entries(data.components)) {
      console.log(`      ${key}: ${JSON.stringify(val)}`);
    }
  }
  console.log("────────────────────────────────────────────────────────\n");
}

// ─── Main ─────────────────────────────────────────────────────────────────────
async function main() {
  const accessToken = process.argv[2];
  if (!accessToken) {
    console.error("❌ Uso: node index.js SEU_ACCESS_TOKEN");
    console.error("   Obtenha o token com: node login.js SEU_EMAIL SUA_SENHA");
    process.exit(1);
  }

  console.log("🚀 Iniciando processamento...\n");

  // 1. Ler CSV de entrada
  const inputRows = readInputCsv(INPUT_FILE);
  console.log(`📂 ${inputRows.length} municípios lidos do input.csv`);

  // 2. Buscar IBGE
  let ibgeMunicipios;
  try {
    ibgeMunicipios = await fetchIbgeMunicipios();
  } catch (err) {
    console.error("❌ Erro ao buscar API do IBGE:", err.message);
    process.exit(1);
  }

  // 3. Enriquecer dados
  console.log("🔍 Fazendo matching dos municípios...\n");
  const enriched = enrichData(inputRows, ibgeMunicipios);

  // Imprime resultado do matching
  for (const row of enriched) {
    const icon =
      row.status === "OK" ? "✅" : row.status === "AMBIGUO" ? "⚠️ " : "❌";
    console.log(
      `  ${icon} "${row.municipio_input}" → "${row.municipio_ibge || "não encontrado"}" [${row.status}]`
    );
  }

  // 4. Gerar CSV de saída
  console.log();
  writeCsv(enriched, OUTPUT_FILE);

  // 5. Calcular e imprimir estatísticas
  const stats = calcStats(enriched);
  console.log("\n📊 ─── ESTATÍSTICAS ────────────────────────────────────");
  console.log(`   Total municípios  : ${stats.total_municipios}`);
  console.log(`   Total OK          : ${stats.total_ok}`);
  console.log(`   Não encontrados   : ${stats.total_nao_encontrado}`);
  console.log(`   Erros de API      : ${stats.total_erro_api}`);
  console.log(`   População total OK: ${stats.pop_total_ok.toLocaleString("pt-BR")}`);
  console.log(`   Médias por região :`);
  for (const [regiao, media] of Object.entries(stats.medias_por_regiao)) {
    console.log(`      ${regiao}: ${media.toLocaleString("pt-BR")}`);
  }
  console.log("────────────────────────────────────────────────────────");

  // 6. Enviar para correção
  await submitStats(stats, accessToken);
}

main().catch((err) => {
  console.error("❌ Erro inesperado:", err);
  process.exit(1);
});
