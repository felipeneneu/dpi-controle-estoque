# Conceito e Funcionamento: Medidas de Corte em mm para Guilhotina (Módulo Experimental)

> **Escopo:** Documentação técnica do funcionamento atual do módulo experimental de cotas de corte (`Prepress Automation Plugin`).  
> **Arquivos relacionados:** `experimental.jsx`, `experimental.js`, `index.html`

---

## 1. Conceito Operacional (Por que existem essas medidas)

Em guilhotinas programáveis que operam em **milímetros (mm)**, o operador digita a posição do esquadro/batente para cada corte. No fluxo típico em folhas como **330 × 480 mm**:

1. O operador posiciona o papel na guilhotina e frequentemente inicia **dividindo pelo meio / pé** (sentido maior primeiro, depois sentido menor).
2. Ao olhar para as marcas de corte na folha impressa (`Marcas_Corte`), ter o valor numérico em **mm** impresso diretamente ao lado de cada marca evita cálculos manuais de cabeça e reduz erro de refile.

---

## 2. O que o Plugin Faz Hoje (Passo a Passo)

Existem **dois caminhos** no painel **`🧪 Experimental`** que geram as medidas:

### Caminho A: `🧪 Impor Experimental` (`expDrawGuillotineCotasOnly`)
1. Executa a imposição com máscara de recorte por borda (estilo Preps) e opcionalmente Frente/Verso.
2. Chama `drawPrepsSmartMarks(plan, stdOpt)` — o **mesmo motor de marcas do plugin padrão** — gerando as marcas na camada `Marcas_Corte`.
3. Se **"Mostrar medidas em mm nas marcas de corte"** estiver marcado **e** o tipo de marca for `preps_sample_group` ou `preps_cropmarks` com `Apenas cortes externos` (`outsideOnly = true`):
   - Remove apenas textos anteriores com `name === "EXP_COTA_MM"` na camada `Marcas_Corte`.
   - Agrupa as coordenadas únicas de corte vertical (`xCutMap`) e horizontal (`yCutMap`) a partir do `TrimBox` de cada pose (com arredondamento de 0.1 pt para deduplicar cortes compartilhados).
   - Calcula as distâncias até as bordas da prancheta ativa (`originX`, `originY`, `sheetWMm`, `sheetHMm`) e insere os textos.

### Caminho B: `📐 Só Add Medidas` (`addGuillotineCotasToExistingMarks`)
1. Não impõe nem redesenha nenhuma marca.
2. Lê os segmentos retos (`pathPoints.length === 2`) já existentes na camada `Marcas_Corte`:
   - Se `dx < 0.2 pt` e `dy > 2.0 pt` → identifica como **marca vertical (em pé)**.
   - Se `dy < 0.2 pt` e `dx > 2.0 pt` → identifica como **marca horizontal (deitada)**.
3. Remove textos anteriores `EXP_COTA_MM` e adiciona os novos valores ao lado de cada linha encontrada.

> **Limitação atual conhecida do Caminho B:** Como ele lê todas as linhas de 2 pontos em `Marcas_Corte`, se o modo usado foi marcas nos 4 cantos internos (`outsideOnly = false`), ou se houver linhas de `ColorBar`/`Slugline` dentro de `Marcas_Corte`, pode gerar cotas repetidas. No fluxo padrão (`outsideOnly = true`), lê apenas as marcas externas.

---

## 3. Como as Medidas São Calculadas

Todas as distâncias são medidas **a partir das bordas da prancheta (folha)** usando `mm2pt = 72.0 / 25.4`:

| Tipo de Marca | Variáveis Calculadas | Fórmula |
|---|---|---|
| **Vertical (em pé — `cutX`)** | `distLeft` (borda esquerda até a marca)<br>`distRight` (borda direita até a marca) | `distLeft = (cutX - originX) / mm2pt`<br>`distRight = sheetWMm - distLeft` |
| **Horizontal (deitada — `cutY`)** | `distTop` (borda superior até a marca)<br>`distBottom` (borda inferior/pé até a marca) | `distTop = (originY - cutY) / mm2pt`<br>`distBottom = sheetHMm - distTop` |

### Seletor "Referência da Cota (Esquadro)" (`expCotaRef`)
| Opção no Painel | Valor exibido na marca vertical | Valor exibido na marca horizontal |
|---|---|---|
| `base_left` *(padrão)* | `distLeft.toFixed(1)` (ex.: `165.0`) | `distBottom.toFixed(1)` (ex.: `240.0`) |
| `top_right` | `distRight.toFixed(1)` | `distTop.toFixed(1)` |
| `both` | `distLeft / distRight` (ex.: `165.0/165.0`) | `distBottom / distTop` (ex.: `240.0/240.0`) |

---

## 4. Como o Texto é Adicionado na Prancheta

Todos os textos são criados como `PointText` na camada `Marcas_Corte`, com:
- **Nome do item:** `EXP_COTA_MM` (permite limpar/atualizar sem apagar as marcas de corte).
- **Fonte:** `ArialMT` (fallback para fonte padrão do Illustrator caso indisponível), tamanho **`4.8 pt`**, cor **`[Registration]`** (CMYK 100/100/100/100).
- **Orientação e posição:**
  - **Marca vertical (em pé):** texto a **`0°`** (horizontal), posicionado **`1.8 pt` à direita** da linha da marca, centralizado verticalmente na altura da marca (`lengthPt`).
  - **Marca horizontal (deitada):** texto a **`90°`** (em pé), posicionado **`1.5 pt` acima** da linha da marca, centralizado horizontalmente no comprimento da marca (`lengthPt`).

```text
Marca Vertical (Topo)          Marca Horizontal (Esquerda)
       |                                  240.0  (texto 90° acima)
       |  165.0  (texto 0° ao lado)    ───────────
       |
```

---

## 5. Pontos para Observar e Melhorar nos Primeiros Testes

Ao testar as primeiras folhas na máquina, vale validar principalmente:

1. **Referência real após o primeiro corte (corte pelo meio):**
   - No primeiro corte (ex.: dividir `480 mm` em `240.0 mm`), a medida a partir da borda original da folha bate direto.
   - Após dividir a folha ao meio, a segunda metade passa a ter como nova referência a linha recém-cortada (`240.0 mm`) — hoje o plugin mostra a cota em relação à **folha inteira** (`sheetWMm × sheetHMm`), não uma sequência de "corte 1 → corte 2 → corte 3" após o corte do meio.
2. **Legibilidade e colisão na margem:**
   - Verificar na impressão se `4.8 pt` fica legível para o operador na guilhotina e se não encosta na barra de cores (`ColorBar`) ou na `Slugline` quando a margem da folha é pequena.
3. **Lado preferencial na folha (Esquadro da guilhotina):**
   - Confirmar se mostrar apenas no **Topo + Esquerda** (ou **Base + Direita**) evita poluição visual ou se manter nos 4 lados (Topo/Base e Esq/Dir) ajuda quando a folha é girada na mesa.
4. **Frente e Verso:**
   - Na folha de **Verso**, validar se o operador precisa das medidas impressas ou se corta olhando apenas as medidas da **Frente**.
