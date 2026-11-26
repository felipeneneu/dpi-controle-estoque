namespace Imposition.Pdf.Marks;

public enum MarkType
{
    /// <summary>Mimaki Tipo 1: cantoneiras em L externas (hastes apontam para fora da arte).</summary>
    MimakiOutTombo,

    /// <summary>Mimaki Tipo 2: cantoneiras em L internas (hastes apontam para dentro, economizando margem de mídia).</summary>
    MimakiInTombo,

    /// <summary>Mimaki Zero-Margin: blocos quadrados sólidos nos 4 cantos para mesas de corte plano (séries CF2, CF3, CFX).</summary>
    MimakiSquareTombo,

    /// <summary>Mimaki Gravo: cruzes de registro (+) de 5mm para routers, CNC e gravadoras.</summary>
    MimakiGravoTombo,

    /// <summary>Mimaki Câmera: fiduciais circulares pretos para sistemas com câmera CCD digital.</summary>
    MimakiCameraDot,

    /// <summary>Mimaki Free: marcas de registro livres de posicionamento arbitrário.</summary>
    MimakiFreeTombo,

    /// <summary>L-shape preta pura CMYK (sem spot) — compatibilidade.</summary>
    MimakiTipo1Plain,

    /// <summary>L-shape pintada com spot /MimakiFCRM — compatibilidade.</summary>
    MimakiTipo1Fcrm,

    /// <summary>FCRM + fundo /RDG_WHITE (papel escuro/transparente) — compatibilidade.</summary>
    MimakiTipo1FcrmRdg,

    /// <summary>Marcas de corte Preps SmartCropmarks (apontam milimetricamente para o TrimBox).</summary>
    Crop,

    /// <summary>Marca customizada injetada de um PDF externo.</summary>
    CustomPdf,
}
