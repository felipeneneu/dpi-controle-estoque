# Design Doc — GraficaOS Artboard Sheet Imposer Plugin

**Data:** 2026-11-19  
**Status:** Aprovado  
**Objetivo:** Criar um novo plugin independente para Adobe Illustrator que realiza imposição automática de N pranchetas (ex.: 400 rótulos numerados) em chapas de tamanho definido, gerando um novo arquivo `.AI` no Illustrator com pranchetas de saída nomeadas por data e dimensões, preservando a hierarquia de camadas (Arte, Faca/CutContour, Branco, Verniz) e a ordem sequencial contínua da numeração, incorporando a ergonomia da ferramenta de layout de imposição do CorelDRAW (grade $H \times V$, ordenação sequencial e clonada).

---

## 1. Contexto e Decisão de Plataforma

O monorepo **GraficaOS** já conta com:
- `packages/imposition-core`: motor geométrico puro em C# (.NET 10), sem IO, determinístico, com validação `double.IsFinite` (regra R-013) e tolerância explícita.
- `Prepress Automation Plugin`: plugin CEP existente com COM bridge (`GraficaOS.Engine`).

Para manter total isolamento e segurança operacional, foi decidido **criar um novo plugin separado**:
- **Pasta:** `Artboard Imposer Plugin/`
- **ID da Extensão CEP:** `com.graficaos.artboardimposer`
- **Nome no Menu:** `Window > Extensions > GraficaOS — Imposição de Pranchetas`
- **Saída:** Novo documento `.AI` aberto no próprio Illustrator com uma prancheta para cada chapa e todos os vetores vivos e camadas preservadas.

---

## 2. Inspiração da Mecânica do CorelDRAW 2022

A ferramenta de Layout de Imposição da Visualização de Impressão do CorelDRAW fornece a referência operacional:
1. **Grade Explícita ($H \times V$):**
   - Configuração de páginas horizontais ($H$) e verticais ($V$) por chapa (ex.: 16 H × 25 V = 400 peças por chapa).
   - Suporte a cálculo automático de melhor grade (com ou sem rotação de 90°) ou inserção manual pelo operador.
2. **Dois Modos de Distribuição:**
   - **Ordenação Automática Sequencial:** pranchetas de origem $1, 2, \dots, N$ distribuídas da esquerda para a direita e de cima para baixo, garantindo continuidade numérica por chapa.
   - **Ordenação Automática Clonada:** repetição da prancheta selecionada em toda a grade da chapa (Step & Repeat).
3. **Controle de Espaçamento e Marcas:**
   - Espaçamento entre colunas/fileiras ($gutter$) uniforme ou zerado (corte conjunto).
   - Marcas de corte geradas nos cruzamentos e limites das pranchetas.

---

## 3. Arquitetura da Solução

```
┌─────────────────────────────────────────────────────────────┐
│                       Adobe Illustrator                     │
│                                                             │
│  ┌───────────────────────┐         evalScript               │
│  │   Painel CEP (HTML5)  │ ─────────────────────────┐       │
│  │   main.js / styles    │ ◄─────────────────────┐  │       │
│  └───────────────────────┘                       │  │       │
│                                                  │  │       │
│  ┌────────────────────────────────────────────┐  │  │       │
│  │       ExtendScript Engine (impose.jsx)     │ ◄┘  │       │
│  │ - Lê artboards do documento ativo          │     │       │
│  │ - Invoca cálculo de grade                  │     │       │
│  │ - Cria novo documento .AI (CMYK)           │     │       │
│  │ - Clona estrutura de camadas               │     │       │
│  │ - Duplica vetores por prancheta/camada     │     │       │
│  │ - Gera marcas de corte e renomeia chapas   │ ────┘       │
│  └──────────────────────┬─────────────────────┘             │
└─────────────────────────┼───────────────────────────────────┘
                          │ ActiveXObject (COM) ou JSON Call
                          ▼
            ┌───────────────────────────┐
            │   GraficaOS.Engine (C#)   │
            │   .NET 10 COM / Native    │
            └─────────────┬─────────────┘
                          │
                          ▼
            ┌───────────────────────────┐
            │      Imposition.Core      │
            │  (Cálculo puro de grade)  │
            └───────────────────────────┘
```

---

## 4. Algoritmo de Cálculo e Grade

### 4.1 Entradas
- $w, h$: largura e altura da prancheta de origem (mm). Sangria já desenhada dentro da prancheta.
- $N$: quantidade total de pranchetas de origem.
- $W, H$: largura e altura da chapa (mm).
- $M_L, M_T, M_R, M_B$: margens / pinça (mm).
- $gutter$: espaçamento horizontal e vertical entre peças (mm).
- $allow\_rotation$: booleano indicando se giro de 90° é permitido.
- $mode$: `sequential` ou `cloned`.
- $manual\_grid$: opcional $\{ cols, rows \}$ definido pelo operador.

### 4.2 Resolução da Grade
- Área útil: $U_w = W - M_L - M_R$, $U_h = H - M_T - M_B$.
- Se $manual\_grid$ não informado:
  - Sem rotação: $C_0 = \lfloor(U_w + gutter) / (w + gutter)\rfloor$, $R_0 = \lfloor(U_h + gutter) / (h + gutter)\rfloor$, $Cap_0 = C_0 \times R_0$.
  - Com rotação 90°: $C_{90} = \lfloor(U_w + gutter) / (h + gutter)\rfloor$, $R_{90} = \lfloor(U_h + gutter) / (w + gutter)\rfloor$, $Cap_{90} = C_{90} \times R_{90}$.
  - Escolha pelo maior $Cap$, desempate pelo menor desperdício de área.
- Total de chapas:
  - Modo sequencial: $TotalChapas = \lceil N / Cap \rceil$.
  - Modo clonado: $TotalChapas = 1$ (ou definido pelo operador).
- Centralização: O bloco de repetição $(Cols \times slot_w - gutter)$ é centralizado na área útil da chapa.

---

## 5. Fluxo de Execução no ExtendScript

1. **Leitura e Validação:**
   - Verifica se há documento ativo no Illustrator.
   - Lê dimensões da prancheta ativa e quantidade de pranchetas $N$.
   - Verifica se o modo de cor do documento é CMYK (obrigatório, regra R-020).
2. **Criação do Documento Destino:**
   - Cria novo documento CMYK no Illustrator.
   - Espelha todas as camadas do documento original (mesmos nomes, visibilidade e ordem: ex. Arte, Faca, CutContour, Branco, Verniz).
   - Cria uma camada de acabamento bloqueada para marcas (`GraficaOS_Marcas`).
3. **Criação das Pranchetas de Chapa:**
   - Cria pranchetas com dimensões $(W \times H)$.
   - Aplica nomeação via template: `{date}_{sheet_w}x{sheet_h}mm_S{index:02}` (ex.: `20261119_330x480mm_S01`).
4. **Duplicação com Fidelidade por Camada:**
   - Para cada slot $(chapa, col, row)$:
     - Identifica a prancheta de origem correspondente.
     - Coleta os `pageItems` contidos na prancheta de origem agrupados por camada.
     - Duplica para a mesma camada no documento de destino.
     - Aplica a rotação de 90° (em torno do centro) e translação para a coordenada calculada do slot.
5. **Geração de Marcas de Corte:**
   - Desenha marcas nos cruzamentos dos slots e limites das peças na camada `GraficaOS_Marcas` usando a cor de registro (`[Registration]`).
6. **Otimizações para Desempenho (400 pranchetas):**
   - `app.userInteractionLevel = UserInteractionLevel.DONTDISPLAYALERTS`.
   - Evita chamadas redundantes de renderização na interface durante o processamento.
   - Desbloqueia camadas e itens temporariamente para permitir a duplicação sem lançar exceções de trava.

---

## 6. Critérios de Aceite

1. **Novo Plugin Isolado:** O código reside integralmente em `Artboard Imposer Plugin/`, sem alterar os arquivos do `Prepress Automation Plugin/`.
2. **Grade Flexível:** Permite cálculo automático de melhor aproveitamento e ajuste manual de grade $H \times V$ (estilo CorelDRAW).
3. **Distribuição Sequencial e Clonada:**
   - Em 400 pranchetas sequenciais, preserva a ordem contínua ($1 \dots 400$) da esquerda para a direita, de cima para baixo.
   - Em modo clonado, repete a arte selecionada na grade da chapa.
4. **Preservação de Camadas:** As camadas `Faca`, `CutContour`, `Branco`, `Verniz` e `Arte` mantêm-se estritamente separadas e nomeadas no documento de saída.
5. **Nomeação das Chapas:** Cada prancheta de saída segue o padrão `AAAAMMDD_LxA mm_Snn`.
6. **Integridade de Cores:** Modo de cor CMYK estrito, sem conversões para RGB (regra R-020).
