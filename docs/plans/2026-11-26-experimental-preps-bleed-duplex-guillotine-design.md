# Design: Módulo Experimental — Sangria Seletiva (Preps Clip), Frente/Verso (2 Pranchetas) e Cotas de Guilhotina (mm)

> **Data:** 2026-11-26  
> **Status:** Aprovado pelo usuário  
> **Escopo:** `Prepress Automation Plugin/plugin/com.graficaos.imposer/`  
> **Princípio de Isolamento:** O fluxo atual (`main.js`, `jsx/impose.jsx`, `jsx/marks.jsx`) permanece intacto. Todas as novas funcionalidades residem em uma aba/seção experimental (`experimental.js` + `jsx/experimental.jsx`).

---

## 1. Contexto e Motivação

Baseado na investigação dos binários do **Kodak Preps 9** (`PrepsEngine.dll`, `PrepsPrinergyDLL.dll`, `Preps9.exe`) e no fluxo real de guilhotina do operador:

1. **Sangria Seletiva + Corte Seco (`ContentBleedLimit*` + `/p_doPageClipping`):**
   - No Preps 9, cada página possui 4 limites independentes de sangria (`Top`, `Bottom`, `Left`, `Right`) e um passo de recorte (`/p_doPageClipping` / `CLIPPAGES`).
   - Quando peças encostam com `Gap = 0` (corte seco no meio) e a arte original possui sangria nos 4 lados, o recorte precisa suprimir a sangria nas bordas internas de contato e manter a sangria nas extremidades externas (ex.: topo e base).
2. **Imposição Frente e Verso (2 Pranchetas):**
   - Documentos com **Prancheta 1 = Frente** e **Prancheta 2 = Verso** precisam gerar duas pranchetas impostas (Frente e Verso) com espelhamento de registro (Giro Lateral / Tumble Horizontal ou Vertical) e espelhamento correspondente de sangria assimétrica (`Esq ↔ Dir` no giro horizontal, `Sup ↔ Inf` no giro vertical).
3. **Cotas de Guilhotina em mm nas Marcas `Sample Group`:**
   - Na guilhotina programável (em mm), o operador inicia o corte pelo meio/pé da folha (ex.: `330 × 480 mm`) e digita a medida de cada marca de corte.
   - Cada marca de corte externa (`xCut` e `yCut`) exibe a cota exata em **mm** a partir da borda da folha (Base/Topo e Esquerda/Direita), posicionada fora do `BleedBox` para não invadir a arte.

---

## 2. Arquitetura (Abordagem A — Módulo Experimental Isolado)

```text
Prepress Automation Plugin/plugin/com.graficaos.imposer/
├── index.html            (Adiciona aba/seção recolhível "🧪 Experimental (v2)" + <script src="experimental.js">)
├── main.js               (Intacto)
├── experimental.js       (Lógica UI/CSInterface exclusiva da aba Experimental)
└── jsx/
    ├── impose.jsx        (Intacto)
    ├── marks.jsx         (Intacto)
    └── experimental.jsx  (Clipping Mask por borda, Frente/Verso 2 pranchetas, Cotas mm nas marcas)
```

---

## 3. Especificação Técnica dos 3 Recursos

### 3.1. Sangria Seletiva com Clipping Mask (Estilo Preps)
- Para cada pose `(col, row)` na grade `(cols × rows)`:
  - Se **"Zerar sangria interna (corte seco)"** estiver marcado e `GapX === 0`:
    - `bleedLeft = (col === 0) ? opt.bleedLeftMm : 0`
    - `bleedRight = (col === cols - 1) ? opt.bleedRightMm : 0`
  - Se `GapY === 0`:
    - `bleedTop = (row === 0) ? opt.bleedTopMm : 0`
    - `bleedBottom = (row === rows - 1) ? opt.bleedBottomMm : 0`
  - Se `Gap > 0` ou o checkbox estiver desmarcado, usa os 4 valores informados (`Sup`, `Inf`, `Esq`, `Dir`) diretamente.
- **Aplicação no Illustrator:**
  - Cada cópia posicionada é envolvida com um `PathItem.rectangle` no retângulo exato `[TrimBox.Left - bleedLeft, TrimBox.Top + bleedTop, TrimW + bleedLeft + bleedRight, TrimH + bleedTop + bleedBottom]` com `clipping = true` dentro de um `GroupItem` com `clipped = true`.

### 3.2. Imposição Frente e Verso (2 Pranchetas)
- Lê **Prancheta 0 (Frente)** e **Prancheta 1 (Verso)** do documento ativo (capturando os itens visíveis dentro dos bounds de cada prancheta, ignorando camadas técnicas).
- Calcula a grade centralizada (ou com margem) na folha de saída (`sheetW × sheetH`).
- Cria/atualiza 2 pranchetas de saída:
  - **Prancheta Frente:** posições `(xMm, yMm)` padrão.
  - **Prancheta Verso:**
    - **Giro Lateral (Horizontal — padrão):** `xVerso = sheetW - xFrente - cellW`, `yVerso = yFrente`, trocando `bleedLeft ↔ bleedRight` no clipping.
    - **Giro Cabeçalho (Vertical):** `xVerso = xFrente`, `yVerso = sheetH - yFrente - cellH`, trocando `bleedTop ↔ bleedBottom` no clipping.
- Gera marcas `Sample Group` independentes para Frente e Verso (com indicação `FRENTE` / `VERSO` na Slugline).

### 3.3. Cotas em mm para Guilhotina nas Marcas `Sample Group`
- Em cada linha única de corte horizontal (`yCut`) e vertical (`xCut`):
  - **Horizontal (`yCut`):** distância até a borda inferior (`Base: XXX.X`) e/ou superior (`Topo: XXX.X`) da folha, conforme seletor de referência (`base`, `topo`, `ambos`).
  - **Vertical (`xCut`):** distância até a borda esquerda (`Esq: XXX.X`) e/ou direita (`Dir: XXX.X`).
- Renderizado via `TextFrame` (`5.5 pt`, cor `Registration`) na camada `Marcas_Corte`, fora do `BleedBox` (`offset + length + 2pt`).

---

## 4. Critérios de Aceitação
1. Fluxo original do plugin (`Impor` / `Só calcular` fora da aba Experimental) continua idêntico e sem alterações.
2. No modo Experimental, impor grade `2×2` com `Gap = 0` e sangria `Sup=3, Inf=3, Esq=0, Dir=0` (ou "Zerar sangria interna") gera peças com máscara de recorte rente ao TrimBox no meio e sangrando apenas nas extremidades externas.
3. Documento com 2 pranchetas (Frente e Verso) gera 2 pranchetas impostas alinhadas para registro frente-verso.
4. Marcas `Sample Group` experimentais exibem as cotas em `mm` com 1 casa decimal ao lado das marcas de corte.
