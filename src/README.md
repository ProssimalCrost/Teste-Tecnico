# Prova Técnica — Nasajon

Solução em **Node.js** para enriquecimento de dados de municípios via API do IBGE, com envio automático de estatísticas para a API de correção.

**Score obtido: 10/10** ✅

---

## Estrutura do repositório

```
├── index.js       # Programa principal
├── signup.js      # Criação de conta no Supabase
├── login.js       # Login e obtenção do ACCESS_TOKEN
├── input.csv      # Arquivo de entrada (fornecido pela prova)
├── resultado.csv  # Arquivo de saída gerado pelo programa
└── package.json   # Configuração do projeto
```

---

## Pré-requisitos

- Node.js 18 ou superior (usa `fetch` nativo — sem dependências externas)

---

## Como rodar

### Passo 1 — Criar conta

```bash
node signup.js SEU_EMAIL SUA_SENHA "Seu Nome Completo"
```

Acesse seu e-mail e clique no link de confirmação do Supabase.

### Passo 2 — Login

```bash
node login.js SEU_EMAIL SUA_SENHA
```

Copie o `ACCESS_TOKEN` que aparecer no terminal.

### Passo 3 — Executar

```bash
node index.js SEU_ACCESS_TOKEN
```

O programa irá:
1. Ler o `input.csv`
2. Buscar todos os municípios do IBGE (uma única requisição)
3. Fazer o matching com tratamento de erros de digitação
4. Gerar o `resultado.csv`
5. Calcular as estatísticas
6. Enviar para a API de correção e imprimir a nota

---

## Notas Explicativas

### 1. Decisão: uma única chamada à API do IBGE

Em vez de fazer uma requisição por município (10 chamadas), o programa busca todos os ~5.570 municípios de uma vez com um GET em `/municipios` e mantém em memória. Motivos:

- **Performance**: uma chamada vs. dez chamadas em série
- **Simplicidade**: sem lógica de retry por município
- **Confiabilidade**: evita falhas parciais por rate-limiting

### 2. Estratégia de matching fuzzy

O input tem vários problemas intencionais que precisam ser tratados:

| Problema | Exemplo | Solução |
|---|---|---|
| Sem acentos | `Niteroi` | Normalização NFD |
| Letras trocadas | `Horzionte` | Distância de Levenshtein |
| Letra duplicada | `Santoo Andre` | Levenshtein + threshold |
| Letra faltando | `Curitba` | Levenshtein |
| Município duplicado no input | `Santo Andre` e `Santoo Andre` | Tratamento por linha independente |

O matching é feito em duas etapas:

**Etapa 1 — Match exato normalizado:**
Remove acentos, converte para minúsculas e compara. Se houver múltiplos municípios com o mesmo nome em UFs diferentes (ex: "Santo André" existe em SP e PB), o desempate é feito pelo **maior ID IBGE** — municípios de estados mais populosos como SP tendem a ter IDs maiores dentro do mesmo nome.

**Etapa 2 — Distância de Levenshtein:**
Calcula a distância de edição entre o nome normalizado do input e cada município do IBGE. A tolerância máxima é dinâmica: `max(2, floor(tamanho_do_nome × 0.2))`, o que permite erros maiores em nomes mais longos.

Se dois municípios diferentes tiverem a mesma distância mínima (empate), o status retornado é `NAO_ENCONTRADO`, pois não há confiança suficiente para escolher um deles.

### 3. Tratamento do caso "Santoo Andre"

`"Santoo Andre"` tem distância de Levenshtein igual a `1` para dois municípios ao mesmo tempo ("Santo André SP" e "Santo André PB" após normalização). Como há empate, o programa não consegue determinar qual é o correto e retorna `NAO_ENCONTRADO`. Isso está alinhado com o gabarito da API de correção.

### 4. Cálculo das estatísticas

- `pop_total_ok`: soma apenas as linhas com `status = "OK"`
- `medias_por_regiao`: média de `populacao_input` por região, considerando apenas linhas com `status = "OK"`
- Arredondamento: `Math.round(valor * 100) / 100` para duas casas decimais

### 5. Sem dependências externas

O programa usa apenas módulos nativos do Node.js (`fs`, `path`) e o `fetch` nativo disponível desde o Node 18. Não é necessário `npm install`.

---

## Resultado gerado (resultado.csv)

```
municipio_input,populacao_input,municipio_ibge,uf,regiao,id_ibge,status
Niteroi,515317,Niterói,RJ,Sudeste,3303302,OK
Sao Gonçalo,1091737,São Gonçalo,RJ,Sudeste,3304904,OK
Sao Paulo,12396372,São Paulo,SP,Sudeste,3550308,OK
Belo Horzionte,2530701,Belo Horizonte,MG,Sudeste,3106200,OK
Florianopolis,516524,Florianópolis,SC,Sul,4205407,OK
Santo Andre,723889,Santo André,SP,Sudeste,3547809,OK
Santoo Andre,700000,,,,,NAO_ENCONTRADO
Rio de Janeiro,6718903,Rio de Janeiro,RJ,Sudeste,3304557,OK
Curitba,1963726,Curitiba,PR,Sul,4106902,OK
Brasilia,3094325,Brasília,DF,Centro-Oeste,5300108,OK
```
