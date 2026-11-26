using Imposition.Core.Geometry;
using Imposition.Pdf.Marks;

namespace Imposition.Pdf.Contracts;

public enum RoundFillType
{
    Sensor = 1,
    Camera = 2
}

/// <summary>
/// Opções completas de marcas de corte e registro (compatível com Kodak Preps e Mimaki FineCut).
/// </summary>
public sealed record MarksOptions(
    MarkType Type = MarkType.Crop,
    double? SizeMm = null,
    double? OffsetMm = null,
    double? LineWidthPt = null,
    string LayerName = "MARCAS",
    bool FillAroundRdG = false,
    string? CustomMarkFile = null,
    BleedBoxSpec? Bleed = null,
    bool AddDirectionMark = false,
    bool AddRoundFill = false,
    RoundFillType RoundFill = RoundFillType.Sensor,
    bool AddFrameCut = false,
    int IntermediateCount = 0,
    double IntermediateStepMm = 0.0);
