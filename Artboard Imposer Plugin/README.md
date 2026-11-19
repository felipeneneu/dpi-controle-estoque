# GraficaOS Artboard Imposer Plugin — Extensão para Adobe Illustrator

Extensão CEP independente para Adobe Illustrator CC que automatiza a imposição de $N$ pranchetas (ex.: 400 rótulos numerados) em chapas de tamanho definido, gerando um novo arquivo `.AI` no Illustrator com pranchetas de saída nomeadas por data e dimensões, preservando a hierarquia de camadas nativas (`Arte`, `Faca`/`CutContour`, `Branco`, `Verniz`) e a ordem sequencial contínua da numeração.

---

## Recursos Principais

1. **Ergonomia Inspirada no CorelDRAW 2022:**
   - **Grade $H \times V$:** Páginas Horizontais e Páginas Verticais por chapa.
   - **Modo Automático:** Calcula a melhor combinação de linhas e colunas (com ou sem giro de 90°) para maximizar o aproveitamento da área útil da folha.
   - **Modo Manual:** Permite ao operador digitar exatamente quantas páginas quer na horizontal e na vertical (ex.: 16 H × 25 V = 400 por chapa).
2. **Dois Modos de Distribuição:**
   - **Sequencial (1..N):** Distribui as pranchetas $1, 2, \dots, N$ da esquerda para a direita e de cima para baixo. Mantém a sequência contínua de rótulos numerados por chapa (S01, S02...).
   - **Clonado (Step & Repeat):** Preenche a chapa inteira repetindo a prancheta ativa selecionada.
3. **Novo Arquivo .AI Nativo:**
   - Cria um novo documento no próprio Illustrator em modo **CMYK estrito** (regra R-020).
   - Pranchetas de chapa criadas com as dimensões configuradas e nomeadas automaticamente conforme o template `{date}_{sheet_w}x{sheet_h}mm_S{index:02}` (ex.: `20261119_330x480mm_S01`).
   - O documento original permanece 100% inalterado.
4. **Preservação Total de Camadas:**
   - Não achata os vetores. Todas as camadas (`Arte`, `Faca`, `CutContour`, `Branco`, `Verniz`) são preservadas com seus nomes e atributos.
5. **Marcas de Corte Automáticas:**
   - Desenha marcas nos cruzamentos e limites das pranchetas em camada dedicada `GraficaOS_Marcas` usando a cor de registro `[Registration]`.

---

## Como Instalar

Execute o script de deploy no PowerShell:

```powershell
cd "Artboard Imposer Plugin"
powershell -ExecutionPolicy Bypass -File deploy.ps1
```

O script copiará a extensão para `%APPDATA%\Adobe\CEP\extensions\com.graficaos.artboardimposer` e habilitará o `PlayerDebugMode` no registro do Windows.

---

## Como Usar no Illustrator

1. Abra o arquivo com as pranchetas no Adobe Illustrator (ex.: 400 rótulos numerados).
2. Vá no menu: **Janela > Extensões > GraficaOS — Imposição de Pranchetas**.
3. O painel detectará automaticamente a quantidade e as dimensões das pranchetas de origem.
4. Escolha o preset de chapa (ex.: 330 × 480 mm) ou digite as medidas personalizadas e margens de pinça.
5. Selecione o modo de grade (Automático ou Manual H × V) e o modo de distribuição (Sequencial ou Clonado).
6. Clique em **"Impor em Novo Documento .AI"**.
7. O Illustrator gerará e abrirá o novo arquivo `.AI` contendo as chapas perfeitamente impostas e nomeadas.
