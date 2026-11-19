namespace Imposition.Core.Geometry;

public enum ArtboardDistributionMode
{
    /// <summary>
    /// Distribui as pranchetas sequencialmente (1..N) da esquerda para a direita e de cima para baixo.
    /// Mantém faixas contínuas de numeração por chapa.
    /// </summary>
    Sequential,

    /// <summary>
    /// Clona/repete a prancheta de origem em todos os quadros da chapa (estilo Step & Repeat / CorelDRAW).
    /// </summary>
    Cloned,
}

public record ArtboardSheetRequest(
    double ArtboardWidthMm,
    double ArtboardHeightMm,
    int TotalArtboards,
    double SheetWidthMm,
    double SheetHeightMm,
    double MarginLeftMm,
    double MarginTopMm,
    double MarginRightMm,
    double MarginBottomMm,
    double GutterMm,
    bool AllowRotation = true,
    ArtboardDistributionMode DistributionMode = ArtboardDistributionMode.Sequential,
    (int Cols, int Rows)? ManualGrid = null,
    string? NameTemplate = null
);

public record ArtboardSlot(
    int SheetIndex,
    int SlotIndex,
    int SourceArtboardIndex,
    int Col,
    int Row,
    double X,
    double Y,
    double Width,
    double Height,
    bool Rotated90
);

public record ArtboardSheetInfo(
    int SheetIndex,
    string SheetName,
    IReadOnlyList<ArtboardSlot> Slots,
    double UsableWidthMm,
    double UsableHeightMm,
    double UtilizationPercentage
);

public record ArtboardSheetPlan(
    int TotalSheets,
    int TotalPieces,
    int Cols,
    int Rows,
    int CapacityPerSheet,
    bool Rotated90,
    double SlotWidthMm,
    double SlotHeightMm,
    double GridWidthMm,
    double GridHeightMm,
    double OffsetXMm,
    double OffsetYMm,
    IReadOnlyList<ArtboardSheetInfo> Sheets
);

/// <summary>
/// Motor geométrico puro (sem IO) para cálculo de imposição de pranchetas em chapas.
/// Respeita R-013 (validação IsFinite), R-020 (CMYK context) e regras 1-9 do imposition-core.
/// </summary>
public sealed class ArtboardSheetPlanner
{
    private const double ToleranceMm = 0.1;

    public ArtboardSheetPlan CalculatePlan(ArtboardSheetRequest request)
    {
        ValidateRequest(request);

        double usableW = request.SheetWidthMm - request.MarginLeftMm - request.MarginRightMm;
        double usableH = request.SheetHeightMm - request.MarginTopMm - request.MarginBottomMm;

        if (usableW <= 0 || usableH <= 0)
        {
            throw new ArgumentException($"Área útil da chapa inválida ({usableW:F2}x{usableH:F2} mm) após descontar margens.");
        }

        int cols;
        int rows;
        bool rotated;
        double slotW;
        double slotH;

        if (request.ManualGrid.HasValue)
        {
            cols = request.ManualGrid.Value.Cols;
            rows = request.ManualGrid.Value.Rows;
            if (cols <= 0 || rows <= 0)
            {
                throw new ArgumentException("Grade manual deve ter colunas e linhas maiores que zero.");
            }

            // Testa orientação padrão
            double reqW0 = (cols * request.ArtboardWidthMm) + ((cols - 1) * request.GutterMm);
            double reqH0 = (rows * request.ArtboardHeightMm) + ((rows - 1) * request.GutterMm);

            if (reqW0 <= usableW + ToleranceMm && reqH0 <= usableH + ToleranceMm)
            {
                rotated = false;
                slotW = request.ArtboardWidthMm;
                slotH = request.ArtboardHeightMm;
            }
            else if (request.AllowRotation)
            {
                double reqW90 = (cols * request.ArtboardHeightMm) + ((cols - 1) * request.GutterMm);
                double reqH90 = (rows * request.ArtboardWidthMm) + ((rows - 1) * request.GutterMm);
                if (reqW90 <= usableW + ToleranceMm && reqH90 <= usableH + ToleranceMm)
                {
                    rotated = true;
                    slotW = request.ArtboardHeightMm;
                    slotH = request.ArtboardWidthMm;
                }
                else
                {
                    throw new ArgumentException($"A grade manual solicitada ({cols}x{rows}) excede a área útil da chapa.");
                }
            }
            else
            {
                throw new ArgumentException($"A grade manual solicitada ({cols}x{rows}) excede a área útil da chapa.");
            }
        }
        else
        {
            // Opção 0: sem rotação
            int cols0 = CalculateCount(usableW, request.ArtboardWidthMm, request.GutterMm);
            int rows0 = CalculateCount(usableH, request.ArtboardHeightMm, request.GutterMm);
            int cap0 = cols0 * rows0;

            // Opção 90: com rotação
            int cols90 = 0;
            int rows90 = 0;
            int cap90 = 0;

            if (request.AllowRotation)
            {
                cols90 = CalculateCount(usableW, request.ArtboardHeightMm, request.GutterMm);
                rows90 = CalculateCount(usableH, request.ArtboardWidthMm, request.GutterMm);
                cap90 = cols90 * rows90;
            }

            if (cap0 <= 0 && cap90 <= 0)
            {
                throw new ArgumentException("A prancheta de origem é maior que a área útil disponível na chapa.");
            }

            if (cap90 > cap0)
            {
                rotated = true;
                cols = cols90;
                rows = rows90;
                slotW = request.ArtboardHeightMm;
                slotH = request.ArtboardWidthMm;
            }
            else if (cap0 > cap90)
            {
                rotated = false;
                cols = cols0;
                rows = rows0;
                slotW = request.ArtboardWidthMm;
                slotH = request.ArtboardHeightMm;
            }
            else
            {
                // Empate de capacidade: critério de desempate por menor desperdício de área
                double waste0 = (usableW * usableH) - (cap0 * request.ArtboardWidthMm * request.ArtboardHeightMm);
                double waste90 = (usableW * usableH) - (cap90 * request.ArtboardWidthMm * request.ArtboardHeightMm);

                if (waste90 < waste0 && request.AllowRotation)
                {
                    rotated = true;
                    cols = cols90;
                    rows = rows90;
                    slotW = request.ArtboardHeightMm;
                    slotH = request.ArtboardWidthMm;
                }
                else
                {
                    rotated = false;
                    cols = cols0;
                    rows = rows0;
                    slotW = request.ArtboardWidthMm;
                    slotH = request.ArtboardHeightMm;
                }
            }
        }

        int capacityPerSheet = cols * rows;
        double gridW = (cols * slotW) + ((cols - 1) * request.GutterMm);
        double gridH = (rows * slotH) + ((rows - 1) * request.GutterMm);

        // Centralização do bloco na área útil da chapa
        double offsetXMm = request.MarginLeftMm + Math.Max(0.0, (usableW - gridW) / 2.0);
        double offsetYMm = request.MarginTopMm + Math.Max(0.0, (usableH - gridH) / 2.0);

        int totalSheets;
        if (request.DistributionMode == ArtboardDistributionMode.Cloned)
        {
            totalSheets = 1;
        }
        else
        {
            totalSheets = (int)Math.Ceiling((double)request.TotalArtboards / capacityPerSheet);
        }

        var sheets = new List<ArtboardSheetInfo>(totalSheets);
        int currentArtboard = 1;
        string datePrefix = DateTime.Now.ToString("yyyyMMdd");

        for (int s = 1; s <= totalSheets; s++)
        {
            var slots = new List<ArtboardSlot>(capacityPerSheet);
            int slotIdx = 1;

            for (int r = 0; r < rows; r++)
            {
                for (int c = 0; c < cols; c++)
                {
                    if (request.DistributionMode == ArtboardDistributionMode.Sequential && currentArtboard > request.TotalArtboards)
                    {
                        break;
                    }

                    int artboardIndex = (request.DistributionMode == ArtboardDistributionMode.Cloned)
                        ? 1
                        : currentArtboard;

                    double x = offsetXMm + c * (slotW + request.GutterMm);
                    double y = offsetYMm + r * (slotH + request.GutterMm);

                    slots.Add(new ArtboardSlot(
                        SheetIndex: s,
                        SlotIndex: slotIdx++,
                        SourceArtboardIndex: artboardIndex,
                        Col: c,
                        Row: r,
                        X: x,
                        Y: y,
                        Width: slotW,
                        Height: slotH,
                        Rotated90: rotated
                    ));

                    if (request.DistributionMode == ArtboardDistributionMode.Sequential)
                    {
                        currentArtboard++;
                    }
                }

                if (request.DistributionMode == ArtboardDistributionMode.Sequential && currentArtboard > request.TotalArtboards)
                {
                    break;
                }
            }

            string sheetName = FormatSheetName(request.NameTemplate, datePrefix, request.SheetWidthMm, request.SheetHeightMm, s);
            double usedArea = slots.Count * (request.ArtboardWidthMm * request.ArtboardHeightMm);
            double sheetUsableArea = usableW * usableH;
            double utilPct = sheetUsableArea > 0 ? (usedArea / sheetUsableArea) * 100.0 : 0.0;

            sheets.Add(new ArtboardSheetInfo(
                SheetIndex: s,
                SheetName: sheetName,
                Slots: slots,
                UsableWidthMm: usableW,
                UsableHeightMm: usableH,
                UtilizationPercentage: utilPct
            ));
        }

        return new ArtboardSheetPlan(
            TotalSheets: totalSheets,
            TotalPieces: request.DistributionMode == ArtboardDistributionMode.Cloned ? capacityPerSheet : request.TotalArtboards,
            Cols: cols,
            Rows: rows,
            CapacityPerSheet: capacityPerSheet,
            Rotated90: rotated,
            SlotWidthMm: slotW,
            SlotHeightMm: slotH,
            GridWidthMm: gridW,
            GridHeightMm: gridH,
            OffsetXMm: offsetXMm,
            OffsetYMm: offsetYMm,
            Sheets: sheets
        );
    }

    private static int CalculateCount(double usableDimension, double pieceDimension, double gutter)
    {
        if (usableDimension + ToleranceMm < pieceDimension)
        {
            return 0;
        }

        // Tolerância explícita antes do floor (Regra 8 do imposition-core)
        double countExact = (usableDimension + gutter + ToleranceMm) / (pieceDimension + gutter);
        return Math.Max(0, (int)Math.Floor(countExact));
    }

    private static void ValidateRequest(ArtboardSheetRequest request)
    {
        // Regra R-013: validação de double sempre com IsFinite
        if (!double.IsFinite(request.ArtboardWidthMm) || request.ArtboardWidthMm <= 0)
            throw new ArgumentException("Largura da prancheta deve ser um número finito positivo.", nameof(request.ArtboardWidthMm));

        if (!double.IsFinite(request.ArtboardHeightMm) || request.ArtboardHeightMm <= 0)
            throw new ArgumentException("Altura da prancheta deve ser um número finito positivo.", nameof(request.ArtboardHeightMm));

        if (!double.IsFinite(request.SheetWidthMm) || request.SheetWidthMm <= 0)
            throw new ArgumentException("Largura da chapa deve ser um número finito positivo.", nameof(request.SheetWidthMm));

        if (!double.IsFinite(request.SheetHeightMm) || request.SheetHeightMm <= 0)
            throw new ArgumentException("Altura da chapa deve ser um número finito positivo.", nameof(request.SheetHeightMm));

        if (!double.IsFinite(request.MarginLeftMm) || request.MarginLeftMm < 0)
            throw new ArgumentException("Margem esquerda não pode ser negativa.", nameof(request.MarginLeftMm));

        if (!double.IsFinite(request.MarginTopMm) || request.MarginTopMm < 0)
            throw new ArgumentException("Margem superior não pode ser negativa.", nameof(request.MarginTopMm));

        if (!double.IsFinite(request.MarginRightMm) || request.MarginRightMm < 0)
            throw new ArgumentException("Margem direita não pode ser negativa.", nameof(request.MarginRightMm));

        if (!double.IsFinite(request.MarginBottomMm) || request.MarginBottomMm < 0)
            throw new ArgumentException("Margem inferior não pode ser negativa.", nameof(request.MarginBottomMm));

        if (!double.IsFinite(request.GutterMm) || request.GutterMm < 0)
            throw new ArgumentException("Espaçamento (gutter) não pode ser negativo.", nameof(request.GutterMm));

        if (request.TotalArtboards <= 0)
            throw new ArgumentException("Total de pranchetas deve ser maior que zero.", nameof(request.TotalArtboards));
    }

    private static string FormatSheetName(string? template, string dateStr, double sheetW, double sheetH, int sheetIndex)
    {
        string pattern = string.IsNullOrWhiteSpace(template)
            ? "{date}_{sheet_w}x{sheet_h}mm_S{index:02}"
            : template;

        return pattern
            .Replace("{date}", dateStr)
            .Replace("{sheet_w}", ((int)Math.Round(sheetW)).ToString())
            .Replace("{sheet_h}", ((int)Math.Round(sheetH)).ToString())
            .Replace("{unit}", "mm")
            .Replace("{index:02}", sheetIndex.ToString("D2"))
            .Replace("{index}", sheetIndex.ToString());
    }
}
