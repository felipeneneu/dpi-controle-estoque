namespace Imposition.Core.Geometry;

/// <summary>
/// Orientação da página de referência (Reference Page) no modelo Kodak Preps 9.
/// Representa a rotação da cabeça da página em graus.
/// </summary>
public enum ReferenceOrientation
{
    /// <summary>Cabeça voltada para o topo (0° / Normal).</summary>
    HeadUp = 0,

    /// <summary>Cabeça voltada para a direita (90° no sentido horário).</summary>
    HeadRight = 90,

    /// <summary>Cabeça voltada para baixo (180° / Invertida).</summary>
    HeadDown = 180,

    /// <summary>Cabeça voltada para a esquerda (270° no sentido horário / 90° anti-horário).</summary>
    HeadLeft = 270,

    /// <summary>Mantém a orientação nativa do documento fonte sem alteração.</summary>
    NoChange = -1,
}
