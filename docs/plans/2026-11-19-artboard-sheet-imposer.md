# Artboard Sheet Imposer Plugin Implementation Plan

> **For Antigravity:** REQUIRED WORKFLOW: Use `.agent/workflows/execute-plan.md` to execute this plan in single-flow mode.

**Goal:** Criar um novo plugin independente para Adobe Illustrator (`Artboard Imposer Plugin` / `com.graficaos.artboardimposer`) que automatiza a imposição de $N$ pranchetas (ex.: 400 rótulos numerados) em chapas de tamanho definido, gerando um novo arquivo `.AI` no Illustrator com pranchetas de saída nomeadas por data e dimensões, preservando rigorosamente as camadas originais (`Arte`, `Faca`/`CutContour`, `Branco`, `Verniz`) e a ordem sequencial contínua da numeração, com controles de grade inspirados no CorelDRAW 2022.

**Architecture:** Painel CEP (HTML5/CSS/JavaScript) integrado ao Adobe Illustrator via ExtendScript (`artboard_imposer.jsx`). A lógica matemática de grade e aproveitamento é implementada com cálculo determinístico de precisão (compatível com `Imposition.Core`, regra R-013 e regras de tolerância explícita). O ExtendScript orquestra a criação do novo documento CMYK (regra R-020), o espelhamento de camadas, a duplicação dos vetores por prancheta/camada e a adição de marcas de corte.

**Tech Stack:** Adobe CEP 9+ (HTML5, Vanilla JS, CSS3), ExtendScript (ES3 para Adobe Illustrator CC 2019+), C# .NET 10 (`Imposition.Core` geometry contracts), PowerShell (script de deploy e registro CEP).

---

### Task 1: Motor de Cálculo de Grade para Pranchetas em Chapa (C# & JS Contract)

**Files:**
- Create: `packages/imposition-core/src/Imposition.Core/Geometry/ArtboardSheetPlanner.cs`
- Test: `packages/imposition-core/tests/Imposition.Core.Tests/ArtboardSheetPlannerTests.cs`

**Step 1: Escrever os testes unitários da grade com caso golden (400 rótulos)**

```csharp
using FluentAssertions;
using Imposition.Core.Geometry;
using Xunit;

namespace Imposition.Core.Tests;

public class ArtboardSheetPlannerTests
{
    [Fact]
    public void Plan_GoldenExample_400Labels_ShouldProduce6Sheets_WithRotation()
    {
        // 400 pranchetas de 50x30 mm em chapa 330x480 mm, margem 10 mm, espaço 3 mm
        var planner = new ArtboardSheetPlanner();
        var request = new ArtboardSheetRequest(
            ArtboardWidthMm: 50.0,
            ArtboardHeightMm: 30.0,
            TotalArtboards: 400,
            SheetWidthMm: 330.0,
            SheetHeightMm: 480.0,
            MarginLeftMm: 10.0,
            MarginTopMm: 10.0,
            MarginRightMm: 10.0,
            MarginBottomMm: 10.0,
            GutterMm: 3.0,
            AllowRotation: true,
            DistributionMode: ArtboardDistributionMode.Sequential
        );

        var plan = planner.CalculatePlan(request);

        plan.Should().NotBeNull();
        plan.TotalSheets.Should().Be(6);
        plan.Rotated90.Should().BeTrue();
        plan.Cols.Should().Be(9);
        plan.Rows.Should().Be(8);
        plan.CapacityPerSheet.Should().Be(72);
        
        // As 5 primeiras chapas devem ter 72 peças, a 6ª deve ter 40 peças
        plan.Sheets[0].Slots.Count.Should().Be(72);
        plan.Sheets[4].Slots.Count.Should().Be(72);
        plan.Sheets[5].Slots.Count.Should().Be(40);
        
        // Sequencial contínuo
        plan.Sheets[0].Slots.First().SourceArtboardIndex.Should().Be(1);
        plan.Sheets[0].Slots.Last().SourceArtboardIndex.Should().Be(72);
        plan.Sheets[5].Slots.Last().SourceArtboardIndex.Should().Be(400);
    }

    [Fact]
    public void Plan_InvalidDimensions_ThrowsArgumentException_RespectingR013()
    {
        var planner = new ArtboardSheetPlanner();
        var request = new ArtboardSheetRequest(
            ArtboardWidthMm: double.NaN,
            ArtboardHeightMm: 30.0,
            TotalArtboards: 10,
            SheetWidthMm: 330.0,
            SheetHeightMm: 480.0,
            MarginLeftMm: 10.0,
            MarginTopMm: 10.0,
            MarginRightMm: 10.0,
            MarginBottomMm: 10.0,
            GutterMm: 0.0,
            AllowRotation: false,
            DistributionMode: ArtboardDistributionMode.Sequential
        );

        var act = () => planner.CalculatePlan(request);
        act.Should().Throw<ArgumentException>();
    }
}
```

**Step 2: Executar teste e validar falha**
Run: `dotnet test packages/imposition.slnx --filter "FullyQualifiedName~ArtboardSheetPlannerTests"`  
Expected: Falha de compilação por tipos não existentes.

**Step 3: Implementar `ArtboardSheetPlanner.cs`**
Implementar validação estrita `!double.IsFinite(x) || x <= 0` (regra R-013), cálculo da grade com e sem 90°, centralização com tolerância explícita e mapeamento sequencial 1..N e clonado.

**Step 4: Executar testes e validar aprovação**
Run: `dotnet test packages/imposition.slnx --filter "FullyQualifiedName~ArtboardSheetPlannerTests"`  
Expected: PASS com 0 warnings (TreatWarningsAsErrors=true).

**Step 5: Commit**
```bash
git add packages/imposition-core/
git commit -m "feat(imposition-core): add ArtboardSheetPlanner with R-013 validation"
```

---

### Task 2: Estrutura do Novo Plugin CEP (`Artboard Imposer Plugin`)

**Files:**
- Create: `Artboard Imposer Plugin/plugin/com.graficaos.artboardimposer/CSXS/manifest.xml`
- Create: `Artboard Imposer Plugin/plugin/com.graficaos.artboardimposer/.debug`
- Create: `Artboard Imposer Plugin/plugin/com.graficaos.artboardimposer/lib/CSInterface.js`
- Create: `Artboard Imposer Plugin/plugin/com.graficaos.artboardimposer/icons/logo.svg`

**Step 1: Criar o manifesto CEP com ID e nome exclusivos**
Definir `com.graficaos.artboardimposer`, versão `1.0.0`, título `GraficaOS — Imposição de Pranchetas`, compatibilidade com Illustrator 23.0 até 30.9.

**Step 2: Criar `.debug` para habilitar depuração Chrome DevTools**
Porta 8092 configurada para o host `ILST`.

**Step 3: Incluir `CSInterface.js` e ícone SVG**
Copiar a biblioteca oficial `CSInterface.js` e criar o ícone vetorial da ferramenta.

**Step 4: Commit**
```bash
git add "Artboard Imposer Plugin/plugin/com.graficaos.artboardimposer/CSXS" "Artboard Imposer Plugin/plugin/com.graficaos.artboardimposer/lib"
git commit -m "feat(artboard-imposer): scaffold CEP plugin manifest and configuration"
```

---

### Task 3: Interface do Painel CEP com Controles de Grade Inspirados no CorelDRAW

**Files:**
- Create: `Artboard Imposer Plugin/plugin/com.graficaos.artboardimposer/index.html`
- Create: `Artboard Imposer Plugin/plugin/com.graficaos.artboardimposer/styles.css`
- Create: `Artboard Imposer Plugin/plugin/com.graficaos.artboardimposer/main.js`

**Step 1: Criar `index.html` com layout de alta produtividade**
- Presets de Chapa: 330×480 mm (Konica), 320×450 mm (SRA3), Personalizado.
- Margens de pinça: Superior, Inferior, Esquerda, Direita.
- Grade CorelDRAW ($H \times V$):
  - Modo: Automático (Melhor Ajuste) ou Manual ($H$ e $V$ editáveis).
  - Espaçamento ($gutter$) com checkbox "Espaços iguais".
  - Checkbox "Permitir rotação de 90°".
- Modo de Distribuição:
  - Sequencial (1..N contínuo por chapa).
  - Clonado (Step & Repeat da prancheta selecionada).
- Acabamento:
  - Checkbox "Marcas de corte nos cruzamentos".
  - Template de nome da prancheta: `{date}_{sheet_w}x{sheet_h}mm_S{index:02}`.
- Botão "Impor em Novo Documento .AI" e barra de progresso com contador.

**Step 2: Criar `styles.css` com tema profissional escuro nativo do Illustrator**
Tokens de interface limpos, sem bordas roxas (regra visual), layout responsivo para painel lateral de 300px a 600px.

**Step 3: Criar `main.js` com comunicação bidirecional CEP ↔ ExtendScript**
- Evento de carregamento para ler pranchetas do arquivo atual (`getArtboardCount()`, `getArtboardDimensions()`).
- Atualização dinâmica em tempo real da contagem de chapas estimadas.
- Validação no clique de imposição com barra de status.

**Step 4: Commit**
```bash
git add "Artboard Imposer Plugin/plugin/com.graficaos.artboardimposer/index.html" "Artboard Imposer Plugin/plugin/com.graficaos.artboardimposer/styles.css" "Artboard Imposer Plugin/plugin/com.graficaos.artboardimposer/main.js"
git commit -m "feat(artboard-imposer): create Corel-inspired imposition UI panel"
```

---

### Task 4: Motor de Automação ExtendScript (`artboard_imposer.jsx`)

**Files:**
- Create: `Artboard Imposer Plugin/plugin/com.graficaos.artboardimposer/jsx/artboard_imposer.jsx`

**Step 1: Implementar funções de introspecção do documento aberto**
- `getActiveDocInfo()`: retorna quantidade de pranchetas $N$, dimensões em mm da prancheta ativa, modo de cor (CMYK).
- Validação se o documento está em CMYK (regra R-020).

**Step 2: Implementar algoritmo puro de cálculo de grade em ExtendScript**
- Cálculo determinístico de linhas, colunas, rotação 90°, centralização e slots de cada chapa.

**Step 3: Implementar criação do novo documento e clonagem de camadas**
- Criação de novo documento `.AI` com perfil CMYK.
- Espelhamento exato de todas as camadas originais (`doc.layers.add()`) preservando nomes e hierarquia (`Arte`, `Faca`, `CutContour`, `Branco`, etc.).
- Criação das pranchetas de chapa $(W \times H)$ nomeadas conforme template e data local (`YYYYMMDD_LxA mm_Snn`).

**Step 4: Implementar transferência de vetores por prancheta e camada**
- Iteração das pranchetas de origem $1..N$.
- Coleta de itens geométricos pertencentes a cada prancheta agrupados por camada.
- Duplicação para a prancheta de chapa e camada correspondentes com rotação e translação.
- Criação de camada `GraficaOS_Marcas` com marcas de corte nos cruzamentos.

**Step 5: Otimizações de desempenho para 400 pranchetas**
- `app.userInteractionLevel = UserInteractionLevel.DONTDISPLAYALERTS`.
- Desbloqueio temporário e restauração de travas de camadas.

**Step 6: Commit**
```bash
git add "Artboard Imposer Plugin/plugin/com.graficaos.artboardimposer/jsx/artboard_imposer.jsx"
git commit -m "feat(artboard-imposer): implement layer-aware artboard imposition in ExtendScript"
```

---

### Task 5: Script de Deploy Automático e Verificação

**Files:**
- Create: `Artboard Imposer Plugin/deploy.ps1`
- Create: `Artboard Imposer Plugin/README.md`

**Step 1: Criar `deploy.ps1` com auto-elevação e registro CEP**
- Ativação da chave do registro do Windows `PlayerDebugMode = 1` para CEP 9, 10, 11 e 12.
- Cópia do plugin para `%APPDATA%\Adobe\CEP\extensions\com.graficaos.artboardimposer` e `C:\Program Files\Common Files\Adobe\CEP\extensions\com.graficaos.artboardimposer`.

**Step 2: Criar `README.md` com instruções completas de uso**
- Guia passo a passo para o operador: como abrir a extensão no Illustrator, selecionar a chapa, definir grade ou auto-ajuste e gerar o novo `.AI`.

**Step 3: Testar execução do deploy via PowerShell**
Run: `powershell -ExecutionPolicy Bypass -File "Artboard Imposer Plugin\deploy.ps1"`  
Expected: Deploy realizado com sucesso para as pastas CEP do sistema.

**Step 4: Commit**
```bash
git add "Artboard Imposer Plugin/deploy.ps1" "Artboard Imposer Plugin/README.md"
git commit -m "feat(artboard-imposer): add deployment script and documentation"
```
