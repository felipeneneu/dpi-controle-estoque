namespace Imposition.Pdf.Marks;

/// <summary>
/// Especificação de uma marca de registro/corte.
/// StrokeMm: espessura do traço em mm (convertido para pt no renderer).
/// </summary>
public sealed record MarkSpec(
    string Name,
    MarkType Type,
    double SizeMm,
    double OffsetMm,
    double StrokeMm,
    bool HasRdgFill = false,
    string? SpotName = null,
    string RdgSpotName = "RDG_WHITE",
    double RdgBorderMm = 2.0);

public static class MarkSpecs
{
    public const double MimakiDefaultSizeMm = 20.0;
    public const double MimakiDefaultStrokeMm = 1.0;

    public static readonly MarkSpec[] All = new[]
    {
        // Mimaki FineCut Marks
        new MarkSpec("mimaki-out-tombo", MarkType.MimakiOutTombo,
                     SizeMm: 20, OffsetMm: 3, StrokeMm: 1.0,
                     SpotName: MimakiSpots.MainMark,
                     RdgSpotName: MimakiSpots.RoundFill),
        new MarkSpec("mimaki-in-tombo", MarkType.MimakiInTombo,
                     SizeMm: 20, OffsetMm: 3, StrokeMm: 1.0,
                     SpotName: MimakiSpots.MainMark,
                     RdgSpotName: MimakiSpots.RoundFill),
        new MarkSpec("mimaki-square-tombo", MarkType.MimakiSquareTombo,
                     SizeMm: 10, OffsetMm: 0, StrokeMm: 1.0,
                     SpotName: MimakiSpots.MainMark,
                     RdgSpotName: MimakiSpots.RoundFill),
        new MarkSpec("mimaki-gravo-tombo", MarkType.MimakiGravoTombo,
                     SizeMm: 5, OffsetMm: 3, StrokeMm: 0.5,
                     SpotName: MimakiSpots.CameraDotB,
                     RdgSpotName: MimakiSpots.RoundFill),
        new MarkSpec("mimaki-camera-dot", MarkType.MimakiCameraDot,
                     SizeMm: 5, OffsetMm: 3, StrokeMm: 0.5,
                     SpotName: MimakiSpots.CameraDotA,
                     RdgSpotName: MimakiSpots.RoundFill),
        new MarkSpec("mimaki-free-tombo", MarkType.MimakiFreeTombo,
                     SizeMm: 10, OffsetMm: 0, StrokeMm: 1.0,
                     SpotName: MimakiSpots.FreeMark,
                     RdgSpotName: MimakiSpots.RoundFill),

        // Legacy / Compatibilidade existente
        new MarkSpec("mimaki-tipo1-plain", MarkType.MimakiTipo1Plain,
                     SizeMm: 20, OffsetMm: 3, StrokeMm: 1.0),
        new MarkSpec("mimaki-fcrm", MarkType.MimakiTipo1Fcrm,
                     SizeMm: 20, OffsetMm: 3, StrokeMm: 1.0,
                     SpotName: MimakiSpots.MainMark),
        new MarkSpec("mimaki-fcrm-rdg", MarkType.MimakiTipo1FcrmRdg,
                     SizeMm: 20, OffsetMm: 3, StrokeMm: 1.0,
                     HasRdgFill: true, SpotName: MimakiSpots.MainMark,
                     RdgSpotName: MimakiSpots.RoundFill),

        // Gráfica Rápida / Preps SmartCropmarks
        new MarkSpec("crop-3mm", MarkType.Crop,
                     SizeMm: 6.35, OffsetMm: 3.175, StrokeMm: 0.088),
    };
}
