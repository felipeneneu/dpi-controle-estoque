namespace Imposition.Core.Geometry;

/// <summary>
/// Arranjo de páginas adicionais no grid e na dobra (Lay out additional pages) no modelo Kodak Preps 9.
/// Define como as poses adjacentes e páginas do caderno se orientam relativamente.
/// </summary>
public enum AdditionalPagesLayout
{
    /// <summary>Todas as páginas mantêm a orientação da página de referência sem inversão.</summary>
    NoChange = 0,

    /// <summary>Cabeça com Cabeça: páginas opostas viram as cabeças uma para a outra nos gutters (padrão de dobra e calendários).</summary>
    HeadToHead = 1,

    /// <summary>Pé com Pé: pés das páginas se encontram nos gutters internos.</summary>
    FootToFoot = 2,

    /// <summary>Cabeça com Pé: fluxo uniforme contínuo na mesma direção.</summary>
    HeadToFoot = 3,

    /// <summary>Pé com Cabeça: alternância inversa ao fluxo padrão.</summary>
    FootToHead = 4,
}
