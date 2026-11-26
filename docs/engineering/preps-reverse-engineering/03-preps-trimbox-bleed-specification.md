# Especificação Técnica: Engenharia Reversa Kodak Preps 9 — TrimBox, BleedBox e Diagnóstico do Plugin de Imposição

> **Data de Registro:** 13/11/2026  
> **Status:** Aprovado para Implementação Futura  
> **Escopo:** `Prepress Automation Plugin` (Illustrator CEP), `sidecars/IllustratorImposerCLI`, `sidecars/AutoImposerCLI`, `packages/imposition-pdf`  
> **Referência Externa:** Kodak Preps 9 (`C:\Program Files (x86)\Kodak\Preps 9`), ISO 32000-1 (PDF), ISO 15930 (PDF/X), CIP4/JDF Stripping Specification  

---

## 1. Resumo Executivo

O objetivo desta investigação foi identificar a causa-raiz de falhas geométricas na manipulação de **sangria (BleedBox)** e **marcas de corte (TrimBox)** no plugin de pré-impressão do GraficaOS (`Prepress Automation Plugin` no Adobe Illustrator e sidecars C#), contrapondo o comportamento atual às regras matemáticas canônicas observadas no **Kodak Preps 9**.

A causa-raiz foi identificada em 3 níveis:
1. **No Plugin (JavaScript / ExtendScript):** Subtração dupla e ambígua da sangria sobre a medida nominal, fazendo o corte final diminuir em vez de sangrar para fora.
2. **Nos Motores CLI C#:** Leitura exclusiva de `MediaBox`, ignorando `TrimBox` de arquivos PDF importados.
3. **No Pipeline QDF (PDF):** Omissão dos dicionários `/TrimBox` e `/BleedBox` na folha de imposição final gerada.

---

## 2. A Engenharia Reversa do Kodak Preps 9

A análise dos contratos em `PrepsPrinergyDLL.h`, templates PostScript `.tpl` e SmartMarks `.smk` do Kodak Preps 9 consolida 5 pilares matemáticos:

```mermaid
classDiagram
    class PrepsPageGeometry {
        +MediaBox: Formato total da folha gráfica ou arte bruta
        +BleedBox: Limite externo da arte sangrada
        +TrimBox: Dimensão nominal cortada do produto
        +ArtBox: Área útil interna de segurança de textos
    }
    class PrepsSmartMarks {
        +AnchorPoint: Coordenada do TrimBox
        +StartOffset: Bleed + MarkOffset
        +DrawDirection: Para fora do produto
    }
    PrepsPageGeometry --> PrepsSmartMarks : "Alinhamento com TrimBox"
```

### 2.1. O TrimBox é a Âncora Soberana (Dimensão Nominal Primária)
- No Kodak Preps, a medida que o operador define como tamanho da peça é **sempre o corte acabado (TrimBox)**.
- Exemplo: Um cartão de visitas é formalmente cadastrado como $90{,}00 \times 50{,}00\text{ mm}$.
- O motor de imposição usa essa dimensão para calcular:
  - Capacidade da chapa (*Best Grid* / *N-up*);
  - Posição das lâminas de corte da guilhotina;
  - Posicionamento das marcas de refile.

### 2.2. A Sangria (Bleed) é Aditiva e Externa
A sangria **nunca subtrai** área do produto. Ela expande a área impressa para além dos limites do corte:
$$\text{BleedBox.Left} = \text{TrimBox.Left} - \text{Bleed.Left}$$
$$\text{BleedBox.Right} = \text{TrimBox.Right} + \text{Bleed.Right}$$
$$\text{BleedBox.Bottom} = \text{TrimBox.Bottom} - \text{Bleed.Bottom}$$
$$\text{BleedBox.Top} = \text{TrimBox.Top} + \text{Bleed.Top}$$

- Dimensão do cartão com sangria de $3\text{ mm}$: $96{,}00 \times 56{,}00\text{ mm}$.
- Área útil do produto acabado cortado: rigorosamente $90{,}00 \times 50{,}00\text{ mm}$.

### 2.3. Cálculo do Passo da Grade (*Step & Repeat*)
O deslocamento entre poses adjacentes ($\text{Step}$) depende da política de corte:
- **Corte Separado ($\text{Gutter} / \text{Canaleta} > 0$):**
  $$\text{StepX} = \text{TrimWidth} + \text{GutterX}$$
  $$\text{StepY} = \text{TrimHeight} + \text{GutterY}$$
- **Corte Seco / Faca Compartilhada ($\text{Gutter} = 0$):**
  $$\text{StepX} = \text{TrimWidth}$$
  $$\text{StepY} = \text{TrimHeight}$$
  *Regra Preps de Contato:* Quando poses adjacentes se tocam ($\text{Gutter} = 0$), a sangria no lado de contato é suprimida ou recortada exatamente na linha de corte do TrimBox, impedindo invasão de tinta sobre o trabalho vizinho.

### 2.4. Posicionamento de Marcas Preps SmartCropMarks
As marcas de corte Preps possuem duas regras rígidas:
1. **Alinhamento do Eixo:** A linha da marca fica colinear à borda do **TrimBox** (indica onde a lâmina desce).
2. **Início do Traço:** A linha da marca começa **fora do BleedBox** com um afastamento adicional ($\text{Offset}$):
   $$\text{Início da Marca (Top)} = \text{TrimBox.Top} + \text{Bleed.Top} + \text{Offset}$$
   $$\text{Fim da Marca (Top)} = \text{Início da Marca} + \text{Comprimento}$$
   *Benefício Gráfico:* A marca nunca invade o sangrado e nunca mancha a borda do papel após o refile.

### 2.5. Resolução Hierárquica de Caixas de PDF (ISO 32000)
Ao importar um PDF, o Preps adota a precedência internacional:
1. `/TrimBox` (se presente, define o corte final).
2. `/CropBox` (área de visualização recortada).
3. `/BleedBox` (se presente sem TrimBox, infere TrimBox subtraindo a sangria do trabalho).
4. `/MediaBox` (formato bruto físico da página).

---

## 3. Diagnóstico Detalhado do Bug no Nosso Plugin

### 3.1. Subtração Dupla da Sangria no `main.js`
No arquivo `Prepress Automation Plugin/plugin/com.graficaos.imposer/main.js` (linhas 463-473):
```javascript
const trimW = Math.max(0, w - (left + right));
const trimH = Math.max(0, h - (top + bot));
```
- **O que acontece:** Quando o operador clica em **Obter Prancheta** (que no Illustrator já representa o TrimBox de $90 \times 50\text{ mm}$), o plugin insere `artW = 90` e `artH = 50`.
- Em seguida, a função `updateTrimBoxSummary` e o gerador de marcas deduzem $6\text{ mm}$ de sangria, recalculando o TrimBox como **$84 \times 44\text{ mm}$**.
- **Resultado:** As marcas de corte são desenhadas $3\text{ mm}$ para dentro do produto, decepando textos e informações úteis.

### 3.2. Descompasso ao Capturar Seleção com Sangria
- Quando o operador seleciona um vetor que já possui o fundo sangrado ($96 \times 56\text{ mm}$), a função `getItemVisibleBounds` do `impose.jsx` retorna $96 \times 56\text{ mm}$.
- O passo da grade ($\text{stepX}$) era calculado somando $96\text{ mm} + \text{Gap}$. Se o operador desejava um espaçamento de $3\text{ mm}$ entre produtos acabados, a distância real entre os cortes virava $9\text{ mm}$.

### 3.3. Falta de Caixas de Página no PDF de Saída
No `packages/imposition-pdf/src/Imposition.Pdf/QdfPipeline.cs` (linha 175):
```csharp
sb.AppendLine($"  /MediaBox [0 0 {N(sheetW)} {N(sheetH)}]");
```
O objeto `/Type /Page` é gerado contendo unicamente `/MediaBox`. Sem `/TrimBox` e `/BleedBox`, softwares de RIP (Harlequin, Prinergy, Fiery) e plotters com leitura ótica de marcas (Mimaki, Roland, Graphtec) consideram a chapa inteira como sendo o trabalho, perdendo a referência automatizada de refile.

---

## 4. Matriz Comparativa: Preps 9 vs. Plugin Atual vs. Correção

| Requisito de Pré-Impressão | Kodak Preps 9 | Plugin Atual (Com Defeito) | Comportamento Corrigido |
|---|---|---|---|
| **Definição de Medida Nominal** | TrimBox ($90 \times 50$) | Ambíguo (ora Bruto, ora Líquido) | TrimBox explícito com toggle visual |
| **Aplicação de Sangria** | Aditiva ($+3\text{ mm}$ por lado) | Subtrativa (diminui o TrimBox) | Aditiva ($+3\text{ mm}$ para fora) |
| **Posição das Marcas de Corte** | No TrimBox, afastadas do Bleed | Falso TrimBox ($84 \times 44$) | Alinhadas no TrimBox nominal |
| **Passo da Grade (Step)** | $\text{TrimBox} + \text{Canaleta}$ | $\text{BoundingBox} + \text{Gap}$ | $\text{TrimBox} + \text{Canaleta}$ |
| **Corte Seco ($\text{Gap} = 0$)** | Máscara/clip na linha de corte | Sobreposição descontrolada | Clipping automático no TrimBox |
| **PDF Final (ISO 32000)** | Media, Bleed, Trim e ArtBox | Apenas MediaBox | MediaBox, BleedBox e TrimBox |

---

## 5. Roteiro de Implementação (Roadmap para Retomada)

### Etapa 1: Painel do Plugin (`main.js` e `index.html`)
1. Inserir seletor de modo de entrada:
   - `[ (•) Tamanho é Corte Final (TrimBox) ]` *(Padrão Preps)*
   - `[ ( ) Tamanho é Arte com Sangria (BleedBox) ]`
2. No clique de **Obter Prancheta**, marcar automaticamente modo **TrimBox**.
3. Atualizar o cálculo de `trimBoxVal` para:
   $$\text{Se modo TrimBox:} \quad \text{TrimBox} = \text{Arte}; \quad \text{BleedBox} = \text{Arte} + 2 \times \text{Sangria}$$
   $$\text{Se modo BleedBox:} \quad \text{BleedBox} = \text{Arte}; \quad \text{TrimBox} = \text{Arte} - 2 \times \text{Sangria}$$

### Etapa 2: Script ExtendScript (`impose.jsx`)
1. Ajustar `drawCropMarksPreps` para receber `trimW` e `trimH` nominais independentemente do tamanho do grupo vetorial.
2. Em `applyPlacementsToActiveDoc`, calcular o deslocamento das poses considerando a grade de **TrimBoxes**.
3. Caso `gap === 0`, aplicar máscara de recorte retangular em cada pose delimitando o produto ao seu respectivo TrimBox.

### Etapa 3: Sidecars e Motores C# (`IllustratorImposerCLI` e `AutoImposerCLI`)
1. Implementar método `ReadPdfPageBoxes(pdfPath)` lendo `/TrimBox` e `/BleedBox` antes de recorrer a `/MediaBox`.
2. Repassar `PieceWidth` como sendo a largura do `/TrimBox`, calculando a margem de sangria separadamente.

### Etapa 4: Emissão ISO 32000 (`imposition-pdf`)
1. Em `QdfPipeline.cs`, ao montar o dicionário da página de imposição:
   ```csharp
   sb.AppendLine($"  /MediaBox [0 0 {N(sheetW)} {N(sheetH)}]");
   sb.AppendLine($"  /BleedBox [{N(bleedX1)} {N(bleedY1)} {N(bleedX2)} {N(bleedY2)}]");
   sb.AppendLine($"  /TrimBox [{N(trimX1)} {N(trimY1)} {N(trimX2)} {N(trimY2)}]");
   ```

---

## 6. Procedimento de Validação Cruzada (Regra R-021)

Ao retomar e aplicar a implementação:
1. **Teste Automatizado:**
   ```powershell
   dotnet test packages/imposition-pdf/tests/Imposition.Pdf.Tests/Imposition.Pdf.Tests.csproj
   dotnet test sidecars/IllustratorImposerCLI/tests/IllustratorImposerCLI.Tests/
   ```
2. **Validação Cruzada em Visualizador Externo (Acrobat Pro / PitStop):**
   - Abrir o PDF gerado em Ferramentas -> Produção Gráfica -> Definir Caixas de Página.
   - Confirmar:
     - Linha Verde (`TrimBox`): exatamente nas medidas nominais do trabalho.
     - Linha Azul (`BleedBox`): contendo a sangria configurada ($3\text{ mm}$ maior por borda).
     - Linha Preta (`MediaBox`): abrangendo a folha e as marcas de corte externas.
