# Especificação Técnica Clean-Room: Kodak Preps SmartMarks e Padrões Paramétricos

## 1. Visão Geral do Subsistema SmartMarks

O subsistema **SmartMarks** do Kodak Preps é um motor de posicionamento dinâmico e paramétrico de marcas gráficas (marcas de corte, registro, dobras, barras de cor, sluglines e identificadores de teia).
Diferente de marcas fixas estáticas, as SmartMarks recalculam sua posição, orientação e repetição em resposta a qualquer alteração de prancheta, dimensões de página ou quantidade de páginas no caderno.

---

## 2. Estrutura do Formato de Arquivo `.smk`

Os arquivos `.smk` utilizam um formato textual delimitado por bloco `%SSiSmartMarkStart:` e `%SSiSmartMarkEnd:`:

```text
%SSiSmartMarkStart: <major_version> <minor_version>
name: |<NomeDaMarca>|
text: |<TextoOuCaminhoEpsComVariaveis>|
dupflags: <flags_inteiras>
sigstart: <numero_assinatura_inicio>
sigmod: <intervalo_modulo_assinatura>
colortype: <0=Registro, 1=Customizado>
color1: <Cyan %>
color2: <Magenta %>
color3: <Yellow %>
color4: <Black %>
rotation: <AnguloEmGraus>
smartoffsetx: <OffsetX_Em_Pontos>
smartoffsety: <OffsetY_Em_Pontos>
refentity: <ID_Entidade_Referencia>
refanchor: <Ponto_Ancoragem_Referencia>
markanchor: <Ponto_Ancoragem_Marca>
section: <Secao>
width: <Largura_pt>
height: <Altura_pt>
outsideonly: <true/false>
origingroup: |<GrupoOrigem>|
smartoffsetb: <OffsetX_Verso> <OffsetY_Verso>
refentityb: <ID_Referencia_Verso>
refanchorb: <Ancoragem_Verso>
%SSiSmartMarkEnd:
```

---

## 3. Matriz de Pontos de Ancoragem (Anchors)

Tanto a entidade de referência (`refanchor`) quanto a própria marca (`markanchor`) utilizam a seguinte matriz numérica de 9 pontos (baseada no retângulo envolvente / BoundingBox):

| Código | Ponto de Ancoragem | Descrição |
|:---:|:---:|---|
| **0** | Centro Geral | Centro geométrico $(W/2, H/2)$ |
| **1** | Topo Centro | Meio do topo $(W/2, H)$ |
| **2** | Topo Esquerdo | Canto superior esquerdo $(0, H)$ |
| **3** | Topo Direito | Canto superior direito $(W, H)$ |
| **4** | Meio Esquerdo | Centro lateral esquerdo $(0, H/2)$ |
| **5** | Meio Direito | Centro lateral direito $(W, H/2)$ |
| **6** | Base Centro | Meio da base $(W/2, 0)$ |
| **7** | Base Esquerda | Canto inferior esquerdo $(0, 0)$ |
| **8** | Base Direita | Canto inferior direito $(W, 0)$ |

---

## 4. Tipos de Entidade de Referência (`refentity`)

A posição da SmartMark é calculada em relação a um objeto pai:
- **`2`**: Margem externa da imposição / limites da folha de corte (*Imposition Outer Bounds*).
- **`7`**: Margem do papel / chapa de impressão (*Press Sheet Margin*).
- **`13`**: Canaleta entre páginas (*Gutter* - horizontal ou vertical).
- **`15`**: TrimBox individual da página cortada (*Page Trimbox*).

---

## 5. Variáveis Dinâmicas de Slugline e Texto

O campo `text:` suporta substituição de variáveis em tempo de execução:
- `$sig`: Número do caderno / assinatura atual (ex: `1`, `2`, `3`).
- `$side`: Lado da folha (`A` / `B`, ou `Front` / `Back`).
- `$color`: Nome do canal / separação de cor (ex: `Cyan`, `Magenta`, `Yellow`, `Black`, `PANTONE 185 C`, `CutContour`).
- `$date`: Data corrente no formato configurado (ex: `03/11/2026`).
- `$time`: Hora corrente de saída do RIP (ex: `10:15:30`).
- `$job`: Nome ou código da ordem de produção / trabalho.
- `$sheet`: Identificador da chapa / folha.
- `$web`: Número da bobina / teia (para impressoras rotativas).

---

## 6. Pipeline de Renderização em Rust (Base VectorCraft)

O repositório `Clone-Preps` possui duas crates essenciais que encaixam diretamente nessa arquitetura:
1. `vectorcraft-eps`: Capaz de interpretar e renderizar arquivos EPS existentes em `Marks/` (ex: `colorbar.eps`, `fillcirc.eps`, `barcode.eps`).
2. `vectorcraft-pdf`: Responsável por compor os elementos vetoriais em streams nativos de PDF com operadores `/Do` (Form XObject), preservando fontes e canais sem conversão destrutiva.

```rust
// Parser Rust para SmartMarks (.smk)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SmartMark {
    pub name: String,
    pub content: SmartMarkContent, // Text com variáveis ou EPS
    pub ref_entity: ReferenceEntity,
    pub ref_anchor: AnchorPoint,
    pub mark_anchor: AnchorPoint,
    pub offset_x_pt: f64,
    pub offset_y_pt: f64,
    pub rotation_deg: f64,
    pub color: MarkColor,
    pub outside_only: bool,
}

pub enum SmartMarkContent {
    SluglineText(String),
    EpsFile(PathBuf),
    PdfFile(PathBuf),
    DynamicGeometry(GeometryType), // Ex: CropMark, FoldMark, Barcode
}
```
