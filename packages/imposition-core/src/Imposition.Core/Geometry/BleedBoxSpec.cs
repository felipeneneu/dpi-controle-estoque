namespace Imposition.Core.Geometry;

/// <summary>
/// Especificação de sangria (Bleed) nos 4 lados/cantos.
/// Medidas em milímetros (mm). Validação com IsFinite (Regra R-013).
/// </summary>
public sealed record BleedBoxSpec
{
    public double TopMm { get; init; }
    public double BottomMm { get; init; }
    public double LeftMm { get; init; }
    public double RightMm { get; init; }

    public BleedBoxSpec(double topMm = 0.0, double bottomMm = 0.0, double leftMm = 0.0, double rightMm = 0.0)
    {
        Validate(topMm, nameof(topMm));
        Validate(bottomMm, nameof(bottomMm));
        Validate(leftMm, nameof(leftMm));
        Validate(rightMm, nameof(rightMm));

        TopMm = Math.Max(0.0, topMm);
        BottomMm = Math.Max(0.0, bottomMm);
        LeftMm = Math.Max(0.0, leftMm);
        RightMm = Math.Max(0.0, rightMm);
    }

    /// <summary>Cria sangria simétrica com o mesmo valor nos 4 lados.</summary>
    public static BleedBoxSpec Uniform(double bleedMm) => new(bleedMm, bleedMm, bleedMm, bleedMm);

    /// <summary>Sem sangria (0mm em todos os lados).</summary>
    public static readonly BleedBoxSpec Zero = new(0.0, 0.0, 0.0, 0.0);

    public bool HasBleed => TopMm > 0.0 || BottomMm > 0.0 || LeftMm > 0.0 || RightMm > 0.0;

    public double TotalWidthMm => LeftMm + RightMm;

    public double TotalHeightMm => TopMm + BottomMm;

    private static void Validate(double value, string name)
    {
        if (!double.IsFinite(value) || value < 0.0)
        {
            throw new ArgumentOutOfRangeException(name, value, "O valor de sangria deve ser finito e maior ou igual a zero.");
        }
    }
}
