# Especificação Técnica Clean-Room: Kodak Preps 9 — Arquitetura e Contratos de Imposição

## 1. Contexto e Objetivo

Este documento define formalmente a arquitetura de dados, contratos de interfaces e regras matemáticas observadas no **Kodak Preps 9** (`C:\Program Files (x86)\Kodak\Preps 9`).
Esta especificação foi obtida via **Engenharia Reversa Limpa (Clean-Room)** através da análise de arquivos de definição (`.tpl`, `.smk`), cabeçalhos de SDK (`PrepsPrinergyDLL.h`), e catálogos internacionais CIP4/JDF. O objetivo é subsidiar a implementação autônoma em **Rust** sobre a fundação do **VectorCraft** (`Clone-Preps`).

---

## 2. Sistema de Coordenadas e Geometria Básica

1. **Unidade Fundamental**: Pontos tipográficos PostScript/PDF:
   $$1 \text{ pt} = \frac{1}{72} \text{ pol} = \frac{25.4}{72} \text{ mm} \approx 0.35277778 \text{ mm}$$
   - Conversão mm para pt: $\text{pt} = \text{mm} \times \frac{72.0}{25.4}$
   - Conversão pt para mm: $\text{mm} = \text{pt} \times \frac{25.4}{72.0}$
   - Exemplo A4: $210 \times 297 \text{ mm} \rightarrow 595.27557 \times 841.88971 \text{ pt}$.

2. **Origem do Espaço de Imposição**:
   - Canto inferior esquerdo $(0, 0)$ da chapa/folha de impressão (*Press Sheet*).
   - Eixo $+X$: para a direita (largura da folha).
   - Eixo $+Y$: para cima (altura da folha / avanço).

3. **Caixas de Delimitação (ISO 32000 / PDF)**:
   - `MediaBox`: Dimensão total da folha gráfica ou formato bruto da página.
   - `BleedBox`: Limite externo da sangria (área impressa que ultrapassa o corte).
   - `TrimBox`: Tamanho final cortado do produto impresso.
   - `ArtBox`: Área de segurança / conteúdo útil (afastamento de texto da borda).

---

## 3. Modelo de Assinaturas e Imposição (Folding Patterns)

### 3.1 Padrões Internacionais CIP4 / JDF
O Kodak Preps mapeia diretamente seus padrões de dobra para o **CIP4 Fold Catalog**:
- `JDF-F4-2`: Caderno de 4 páginas (1 dobra simples).
- `JDF-F8-7`: Caderno de 8 páginas (2 dobras perpendiculares).
- `JDF-F16-6`: Caderno de 16 páginas (3 dobras).
- `JDF-F32-1`: Caderno de 32 páginas (4 dobras / rotativa comercial).

### 3.2 Gramática `%SSi` em Templates Preps (`.tpl`)
Os arquivos `.tpl` são estruturados com anotações de comentários PostScript estruturados:

| Tag PostScript | Parâmetros Principais | Descrição |
|---|---|---|
| `%SSiLayout:` | Nome, dimensões padrão, flags | Declaração do layout e orientação global |
| `%SSiPressSheet:` | Largura, Altura, Pinça (Gripper), Margens, Tipo | Dimensão da folha de impressão física e pinça da máquina |
| `%SSiSignature:` | Nome do caderno, Total de Páginas, Lados (1 ou 2), Teia (Web) | Bloco de imposição (ex: `16 page SW` = 16 páginas Sheetwise) |
| `%SSiFoldingPattern:` | ID, Fórmula de dobra (`u1/2 + u1/2`), Código CIP4 JDF | Algoritmo de sequenciamento de páginas e dobras |
| `%SSiPrshPage:` | $X, Y, W, H$, Orientação, PágFrente, PágVerso, Sangrias ($E, D, T, B$), Matriz | Instância de cada página posicionada na folha |

### 3.3 Estrutura de Sangria e Lombada
Na dobra de cadernos (*Saddle Stitch* ou *Perfect Bound*), a sangria interna (junto à dobra/lombada) é anulada ou reduzida:
- Páginas pares na esquerda: sangria direita = `0.0 pt` (lombada).
- Páginas ímpares na direita: sangria esquerda = `0.0 pt` (lombada).
- Sangrias externas: padrão de $9.0 \text{ pt} = 3.175 \text{ mm}$ ($1/8''$).

---

## 4. Contratos de API Expostos (`PrepsPrinergyDLL.h`)

O subsistema de automação headless do Preps opera através das seguintes interfaces C/C++ fundamentais:

```c
// Controle de Ciclo de Vida da Engine
EXPNETTYPE void preps_version(int &major, int &minor, int &patch, int &build);
EXPNETTYPE bool start_preps(ProgressCallBack callback);
EXPNETTYPE bool quit_preps(const char *reserved);

// Carga de Perfis de Dispositivo e Jobs
EXPNETTYPE bool load_profile(const wchar_t *profileHome, const wchar_t *profileName);
EXPNETTYPE bool load_job(const wchar_t *filename);
EXPNETTYPE bool close_job(const char *reserved);

// Interoperabilidade JDF / PJTF
EXPNETTYPE int  determine_jdf_part_count(const wchar_t *jdfFilename);
EXPNETTYPE int  determine_jdf_page_count(const wchar_t *jdfFilename);
EXPNETTYPE int  convert_jdf_to_job(const wchar_t *jdfFilename, const wchar_t *jobFilename, int partNumber, int prepsWorkflow);
EXPNETTYPE int  convert_pjtf_to_jdf(const wchar_t *pjtfFilename, const wchar_t *jdfFilename);

// Configuração de Saída de Impressão
EXPNETTYPE bool set_output_file(const wchar_t *fileName);
EXPNETTYPE bool set_device(const char *deviceName);
EXPNETTYPE bool set_printrange(const char *sigRange, const int sides, const char* webRange);
EXPNETTYPE bool set_sendto(const int outputType);
EXPNETTYPE bool print_job(const char *command);

// Inspeção de Press Runs e Preflight
EXPNETTYPE int  get_jdfparthandle(const wchar_t* jdfFilename, int partNo);
EXPNETTYPE void dispose_jdfparthandle(int jdfpartHandle);
EXPNETTYPE int  get_jdfpart_pressrun_count(int jdfPartHandle);
EXPNETTYPE int  get_jdfpart_pressrun(int jdfpartHandle, int pressRunIndex);
EXPNETTYPE int  get_jdfpressrun_preflight(int jdfpressrunHandle);
```

---

## 5. Mapeamento Equivalente para o Modelo Rust (`PrepsCraft`)

```rust
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum BindingStyle {
    SaddleStitch,   // Grampo canoa
    PerfectBound,   // Lombada quadrada
    SectionSewn,    // Costurado
    FlatSheet,      // Folha avulsa / N-up
}

#[derive(Debug, Clone, PartialEq)]
pub struct PageMarginsPt {
    pub left: f64,
    pub right: f64,
    pub top: f64,
    pub bottom: f64,
}

#[derive(Debug, Clone, PartialEq)]
pub struct ImposedPage {
    pub page_index_front: usize,
    pub page_index_back: usize,
    pub x_pt: f64,
    pub y_pt: f64,
    pub width_pt: f64,
    pub height_pt: f64,
    pub orientation_deg: f64,
    pub bleed_pt: PageMarginsPt,
    pub creep_offset_pt: f64,
}

#[derive(Debug, Clone, PartialEq)]
pub struct ImpositionSignature {
    pub name: String,
    pub jdf_folding_pattern: String, // ex: "JDF-F16-6"
    pub sheet_width_pt: f64,
    pub sheet_height_pt: f64,
    pub gripper_margin_pt: f64,
    pub pages: Vec<ImposedPage>,
    pub marks: Vec<SmartMarkDefinition>,
}
```
