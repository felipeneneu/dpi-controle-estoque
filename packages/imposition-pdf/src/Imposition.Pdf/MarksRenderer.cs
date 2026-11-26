using System.Globalization;
using System.Text;
using Imposition.Core.Geometry;
using Imposition.Pdf.Contracts;
using Imposition.Pdf.Marks;

namespace Imposition.Pdf;

/// <summary>
/// Renderizador vetorial de marcas de corte e registro em formato ISO 32000 PDF.
/// Suporta marcas de corte Kodak Preps (TrimBox & BleedBox) e todas as marcas Mimaki FineCut.
/// </summary>
internal static class MarksRenderer
{
    /// <summary>Fator de conversão mm → pt (ISO 32000: 1pt = 25.4/72 mm).</summary>
    internal const double MmToPt = 72.0 / 25.4;

    /// <summary>
    /// Gera o content stream PDF com as marcas de registro ou corte.
    /// As coordenadas de gradeLeft/Bottom/Right/Top estão em pt.
    /// </summary>
    public static string GenerateContentStream(
        double gradeLeftPt,
        double gradeBottomPt,
        double gradeRightPt,
        double gradeTopPt,
        MarksOptions options,
        out Dictionary<string, string> requiredSpots)
    {
        requiredSpots = new Dictionary<string, string>();

        var spec = MarkSpecs.All.FirstOrDefault(s => s.Type == options.Type)
                   ?? MarkSpecs.All[0];

        var sizePt = (options.SizeMm.HasValue ? options.SizeMm.Value : spec.SizeMm) * MmToPt;
        var offsetPt = (options.OffsetMm.HasValue ? options.OffsetMm.Value : spec.OffsetMm) * MmToPt;
        var strokePt = options.LineWidthPt.HasValue ? options.LineWidthPt.Value : (spec.StrokeMm * MmToPt);

        var bleed = options.Bleed ?? BleedBoxSpec.Zero;
        var bleedTopPt = bleed.TopMm * MmToPt;
        var bleedBottomPt = bleed.BottomMm * MmToPt;
        var bleedLeftPt = bleed.LeftMm * MmToPt;
        var bleedRightPt = bleed.RightMm * MmToPt;

        var trimLeftPt = gradeLeftPt + bleedLeftPt;
        var trimRightPt = gradeRightPt - bleedRightPt;
        var trimBottomPt = gradeBottomPt + bleedBottomPt;
        var trimTopPt = gradeTopPt - bleedTopPt;

        var sb = new StringBuilder();
        sb.AppendLine("q");

        // ── 1. Fundo Branco / RoundFill (Sensor ou Câmera) ──────────────
        if (spec.HasRdgFill || options.AddRoundFill || options.FillAroundRdG)
        {
            var spotName = spec.RdgSpotName;
            var (res, setup) = SpotRegistry.BuildSeparation(spotName, 0, 0, 0, 0);
            requiredSpots[spotName] = res;

            sb.AppendLine(setup);
            double fillBorderPt = spec.RdgBorderMm * MmToPt;
            double fillSizePt = sizePt + fillBorderPt * 2;

            // Retângulos ou faixas de contraste nos 4 cantos
            // Bottom-Left
            sb.AppendLine($"{N(gradeLeftPt - offsetPt - sizePt - fillBorderPt)} {N(gradeBottomPt - offsetPt - sizePt - fillBorderPt)} {N(fillSizePt)} {N(fillSizePt)} re f");
            // Bottom-Right
            sb.AppendLine($"{N(gradeRightPt + offsetPt - sizePt - fillBorderPt)} {N(gradeBottomPt - offsetPt - sizePt - fillBorderPt)} {N(fillSizePt)} {N(fillSizePt)} re f");
            // Top-Left
            sb.AppendLine($"{N(gradeLeftPt - offsetPt - sizePt - fillBorderPt)} {N(gradeTopPt + offsetPt - fillBorderPt)} {N(fillSizePt)} {N(fillSizePt)} re f");
            // Top-Right
            sb.AppendLine($"{N(gradeRightPt + offsetPt - sizePt - fillBorderPt)} {N(gradeTopPt + offsetPt - fillBorderPt)} {N(fillSizePt)} {N(fillSizePt)} re f");
        }

        // ── 2. Configuração de Cor Principal ────────────────────────────
        sb.AppendLine($"{N(strokePt)} w");

        if (spec.SpotName != null)
        {
            var (res, setup) = SpotRegistry.BuildSeparation(spec.SpotName, 0, 0, 0, 1);
            requiredSpots[spec.SpotName] = res;
            sb.AppendLine(setup.TrimEnd());
        }
        else
        {
            sb.AppendLine("0 0 0 1 K\n0 0 0 1 k"); // K100 puro
        }

        // ── 3. Renderização Específica por Tipo de Marca ─────────────────
        switch (options.Type)
        {
            case MarkType.Crop:
                // Preps SmartCropmarks: apontam exatamente para o TrimBox, iniciando fora do BleedBox
                DrawPrepsCropMarks(sb, trimLeftPt, trimRightPt, trimBottomPt, trimTopPt,
                    bleedLeftPt, bleedRightPt, bleedBottomPt, bleedTopPt, offsetPt, sizePt);
                break;

            case MarkType.MimakiInTombo:
                // Tipo 2: cantoneiras L apontando para dentro
                DrawInTombo(sb, gradeLeftPt, gradeRightPt, gradeBottomPt, gradeTopPt, sizePt);
                break;

            case MarkType.MimakiSquareTombo:
                // Zero-Margin: quadrados sólidos nos 4 cantos
                DrawSquareTombo(sb, gradeLeftPt, gradeRightPt, gradeBottomPt, gradeTopPt, sizePt);
                break;

            case MarkType.MimakiGravoTombo:
                // Cruzes de registro (+) de precisão
                DrawGravoTombo(sb, gradeLeftPt, gradeRightPt, gradeBottomPt, gradeTopPt, sizePt);
                break;

            case MarkType.MimakiCameraDot:
                // Fiduciais circulares de câmera
                DrawCameraDots(sb, gradeLeftPt, gradeRightPt, gradeBottomPt, gradeTopPt, sizePt);
                break;

            case MarkType.MimakiFreeTombo:
            case MarkType.MimakiOutTombo:
            case MarkType.MimakiTipo1Plain:
            case MarkType.MimakiTipo1Fcrm:
            case MarkType.MimakiTipo1FcrmRdg:
            default:
                // Tipo 1 tradicional: cantoneiras L com hastes voltadas para fora
                DrawOutTombo(sb, gradeLeftPt, gradeRightPt, gradeBottomPt, gradeTopPt, offsetPt, sizePt);
                break;
        }

        // ── 4. Adicionais Mimaki FineCut ───────────────────────────────
        if (options.AddDirectionMark)
        {
            DrawDirectionMark(sb, gradeLeftPt, gradeTopPt, sizePt);
        }

        if (options.AddFrameCut)
        {
            DrawFrameCut(sb, gradeLeftPt, gradeBottomPt, gradeRightPt - gradeLeftPt, gradeTopPt - gradeBottomPt);
        }

        sb.AppendLine("Q");
        return sb.ToString();
    }

    /// <summary>
    /// Retorna a expansão necessária do MediaBox em cada lado (em mm) para acomodar as marcas e sangria.
    /// </summary>
    public static (double expandWMm, double expandHMm) GetMarksExpansion(MarksOptions? marks)
    {
        if (marks is null) return (0, 0);

        var spec = MarkSpecs.All.FirstOrDefault(s => s.Type == marks.Type)
                   ?? MarkSpecs.All[0];

        double expansionPerSideMm = spec.OffsetMm + spec.SizeMm;

        if (marks.Bleed != null && marks.Bleed.HasBleed)
        {
            expansionPerSideMm += Math.Max(marks.Bleed.TotalWidthMm, marks.Bleed.TotalHeightMm) / 2.0;
        }

        if (spec.HasRdgFill || marks.AddRoundFill || marks.FillAroundRdG)
        {
            expansionPerSideMm += spec.RdgBorderMm;
        }

        return (2 * expansionPerSideMm, 2 * expansionPerSideMm);
    }

    internal static string N(double d)
    {
        if (Math.Abs(d) < 1e-6) return "0";
        var s = d.ToString(CultureInfo.InvariantCulture);
        if (s.Contains('E') || s.Contains('e'))
            return d.ToString("0.################", CultureInfo.InvariantCulture);
        return s;
    }

    // ── Rotinas Geométricas Especializadas ───────────────────────────

    /// <summary>
    /// Marcas de corte Preps SmartCropmarks apontando para o TrimBox, iniciando fora do BleedBox.
    /// </summary>
    private static void DrawPrepsCropMarks(
        StringBuilder sb,
        double tL, double tR, double tB, double tT,
        double bL, double bR, double bB, double bT,
        double offsetPt, double lengthPt)
    {
        // Top-Left: linha horizontal (vai para a esquerda) e vertical (vai para cima)
        AppendLine(sb, tL - bL - offsetPt, tT, tL - bL - offsetPt - lengthPt, tT);
        AppendLine(sb, tL, tT + bT + offsetPt, tL, tT + bT + offsetPt + lengthPt);

        // Top-Right: linha horizontal (vai para a direita) e vertical (vai para cima)
        AppendLine(sb, tR + bR + offsetPt, tT, tR + bR + offsetPt + lengthPt, tT);
        AppendLine(sb, tR, tT + bT + offsetPt, tR, tT + bT + offsetPt + lengthPt);

        // Bottom-Left: linha horizontal (vai para a esquerda) e vertical (vai para baixo)
        AppendLine(sb, tL - bL - offsetPt, tB, tL - bL - offsetPt - lengthPt, tB);
        AppendLine(sb, tL, tB - bB - offsetPt, tL, tB - bB - offsetPt - lengthPt);

        // Bottom-Right: linha horizontal (vai para a direita) e vertical (vai para baixo)
        AppendLine(sb, tR + bR + offsetPt, tB, tR + bR + offsetPt + lengthPt, tB);
        AppendLine(sb, tR, tB - bB - offsetPt, tR, tB - bB - offsetPt - lengthPt);
    }

    /// <summary>Mimaki Tipo 1 (OutTombo): hastes apontam para fora do retângulo.</summary>
    private static void DrawOutTombo(StringBuilder sb, double l, double r, double b, double t, double offsetPt, double size)
    {
        double blX = l - offsetPt;
        double blY = b - offsetPt;
        DrawBottomLeft(sb, blX - size, blY - size, size);

        double brX = r + offsetPt;
        double brY = b - offsetPt;
        DrawBottomRight(sb, brX - size, brY - size, size);

        double tlX = l - offsetPt;
        double tlY = t + offsetPt;
        DrawTopLeft(sb, tlX - size, tlY, size);

        double trX = r + offsetPt;
        double trY = t + offsetPt;
        DrawTopRight(sb, trX - size, trY, size);
    }

    /// <summary>Mimaki Tipo 2 (InTombo): cantoneiras apontam para dentro.</summary>
    private static void DrawInTombo(StringBuilder sb, double l, double r, double b, double t, double size)
    {
        // Top-Left: vértice em (l, t), hastes vão para a direita (l + size) e para baixo (t - size)
        AppendLine(sb, l, t, l + size, t);
        AppendLine(sb, l, t, l, t - size);

        // Top-Right: vértice em (r, t), hastes vão para a esquerda (r - size) e para baixo (t - size)
        AppendLine(sb, r, t, r - size, t);
        AppendLine(sb, r, t, r, t - size);

        // Bottom-Left: vértice em (l, b), hastes vão para a direita (l + size) e para cima (b + size)
        AppendLine(sb, l, b, l + size, b);
        AppendLine(sb, l, b, l, b + size);

        // Bottom-Right: vértice em (r, b), hastes vão para a esquerda (r - size) e para cima (b + size)
        AppendLine(sb, r, b, r - size, b);
        AppendLine(sb, r, b, r, b + size);
    }

    /// <summary>Mimaki SquareTombo (Zero-Margin): blocos quadrados preenchidos nos 4 cantos.</summary>
    private static void DrawSquareTombo(StringBuilder sb, double l, double r, double b, double t, double size)
    {
        sb.AppendLine($"{N(l)} {N(t - size)} {N(size)} {N(size)} re f");
        sb.AppendLine($"{N(r - size)} {N(t - size)} {N(size)} {N(size)} re f");
        sb.AppendLine($"{N(l)} {N(b)} {N(size)} {N(size)} re f");
        sb.AppendLine($"{N(r - size)} {N(b)} {N(size)} {N(size)} re f");
    }

    /// <summary>Mimaki GravoTombo: cruzes de registro (+) nos 4 cantos.</summary>
    private static void DrawGravoTombo(StringBuilder sb, double l, double r, double b, double t, double size)
    {
        double half = size / 2.0;
        // TL
        AppendLine(sb, l - half, t, l + half, t);
        AppendLine(sb, l, t - half, l, t + half);
        // TR
        AppendLine(sb, r - half, t, r + half, t);
        AppendLine(sb, r, t - half, r, t + half);
        // BL
        AppendLine(sb, l - half, b, l + half, b);
        AppendLine(sb, l, b - half, l, b + half);
        // BR
        AppendLine(sb, r - half, b, r + half, b);
        AppendLine(sb, r, b - half, r, b + half);
    }

    /// <summary>Mimaki CameraDot: círculos pretos para câmera CCD.</summary>
    private static void DrawCameraDots(StringBuilder sb, double l, double r, double b, double t, double size)
    {
        double radius = size / 2.0;
        DrawCircle(sb, l, t, radius);
        DrawCircle(sb, r, t, radius);
        DrawCircle(sb, l, b, radius);
        DrawCircle(sb, r, b, radius);
    }

    /// <summary>Desenha um círculo preenchido usando 4 curvas de Bézier cúbicas.</summary>
    private static void DrawCircle(StringBuilder sb, double cx, double cy, double r)
    {
        double c = 0.552284749831 * r;
        sb.AppendLine($"{N(cx + r)} {N(cy)} m");
        sb.AppendLine($"{N(cx + r)} {N(cy + c)} {N(cx + c)} {N(cy + r)} {N(cx)} {N(cy + r)} c");
        sb.AppendLine($"{N(cx - c)} {N(cy + r)} {N(cx - r)} {N(cy + c)} {N(cx - r)} {N(cy)} c");
        sb.AppendLine($"{N(cx - r)} {N(cy - c)} {N(cx - c)} {N(cy - r)} {N(cx)} {N(cy - r)} c");
        sb.AppendLine($"{N(cx + c)} {N(cy - r)} {N(cx + r)} {N(cy - c)} {N(cx + r)} {N(cy)} c");
        sb.AppendLine("f");
    }

    /// <summary>Triângulo de direção de impressão / alimentação de rolo (AddMark).</summary>
    private static void DrawDirectionMark(StringBuilder sb, double l, double t, double size)
    {
        double dSize = size * 0.6;
        double x1 = l - dSize * 1.5;
        double y1 = t;
        double x2 = x1 + dSize;
        double y2 = y1 - dSize / 2.0;
        double x3 = x1;
        double y3 = y1 - dSize;

        sb.AppendLine($"{N(x1)} {N(y1)} m {N(x2)} {N(y2)} l {N(x3)} {N(y3)} l h f");
    }

    /// <summary>Moldura retangular de corte perimetral (MakeFrame).</summary>
    private static void DrawFrameCut(StringBuilder sb, double x, double y, double w, double h)
    {
        sb.AppendLine($"{N(x)} {N(y)} {N(w)} {N(h)} re S");
    }

    internal static void DrawTopLeft(StringBuilder sb, double mx, double my, double size)
    {
        AppendLine(sb, mx, my + size, mx + size, my + size);
        AppendLine(sb, mx, my + size, mx, my);
    }

    internal static void DrawTopRight(StringBuilder sb, double mx, double my, double size)
    {
        AppendLine(sb, mx + size, my + size, mx, my + size);
        AppendLine(sb, mx + size, my + size, mx + size, my);
    }

    internal static void DrawBottomLeft(StringBuilder sb, double mx, double my, double size)
    {
        AppendLine(sb, mx, my, mx + size, my);
        AppendLine(sb, mx, my, mx, my + size);
    }

    internal static void DrawBottomRight(StringBuilder sb, double mx, double my, double size)
    {
        AppendLine(sb, mx + size, my, mx, my);
        AppendLine(sb, mx + size, my, mx + size, my + size);
    }

    internal static void AppendLine(StringBuilder sb, double x1, double y1, double x2, double y2)
    {
        sb.AppendLine($"{N(x1)} {N(y1)} m");
        sb.AppendLine($"{N(x2)} {N(y2)} l");
        sb.AppendLine("S");
    }
}
