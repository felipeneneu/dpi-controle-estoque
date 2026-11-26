namespace Imposition.Pdf.Marks;

/// <summary>
/// Nomes oficiais de cores Spot utilizados pelo plugin Mimaki FineCut (extraídos do MimakiFineCutAI24.aip).
/// ISO 32000 / PDF Separation ColorSpaces.
/// </summary>
public static class MimakiSpots
{
    /// <summary>Corpo das marcas de corte e registro principais (L-shape e Square) em spot preto puro.</summary>
    public const string MainMark = "MimakiFCRM";

    /// <summary>Fundo de contraste branco para sensor de corte óptico (Round Fill).</summary>
    public const string RoundFill = "MimakiFCRMRnd";

    /// <summary>Fundo de contraste cinza para detecção em mídias especiais.</summary>
    public const string RoundFillGray = "MimakiFCRMRndGry";

    /// <summary>Marca indicadora de sentido de alimentação / direção de impressão (AddMark / Direction Mark).</summary>
    public const string DirectionMark = "MimakiFCRMDir";

    /// <summary>Marcas intermediárias de correção de tração ao longo do comprimento (Mid-Revise Tombo).</summary>
    public const string MidRevise = "MimakiFCMidRM";

    /// <summary>Fiducial circular de câmera tipo A (Gravo Camera Out).</summary>
    public const string CameraDotA = "MimakiFCCirARM";

    /// <summary>Fiducial circular de câmera tipo A interno (Gravo Camera In).</summary>
    public const string CameraDotAIn = "MimakiFCCirAInRM";

    /// <summary>Fiducial circular tipo B para roteadores/CNC (Gravo Out).</summary>
    public const string CameraDotB = "MimakiFCCirBRM";

    /// <summary>Fiducial circular tipo B interno (Gravo In).</summary>
    public const string CameraDotBIn = "MimakiFCCirBInRM";

    /// <summary>Cruz de retículo / mira de alinhamento fino.</summary>
    public const string CrossLine = "MimakiFCCrsRM";

    /// <summary>Marca de registro livre (Free Tombo).</summary>
    public const string FreeMark = "MimakiFCFreRM";

    /// <summary>Marca de registro livre de origem (First Free Register Mark).</summary>
    public const string FreeOrigin = "MimakiFCFreOrgRM";

    /// <summary>Tinta branca UV padrão Mimaki / Roland (RDG_WHITE).</summary>
    public const string WhiteInk = "RDG_WHITE";
}
