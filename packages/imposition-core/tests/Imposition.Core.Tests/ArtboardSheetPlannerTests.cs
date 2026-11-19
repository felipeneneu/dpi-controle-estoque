using FluentAssertions;
using Imposition.Core.Geometry;
using Xunit;

namespace Imposition.Core.Tests;

public class ArtboardSheetPlannerTests
{
    [Fact]
    public void Plan_GoldenExample_400Labels_ShouldProduce6Sheets_WithRotation()
    {
        // 400 pranchetas de 50x30 mm em chapa 330x480 mm, margem 10 mm, espaço 3 mm
        var planner = new ArtboardSheetPlanner();
        var request = new ArtboardSheetRequest(
            ArtboardWidthMm: 50.0,
            ArtboardHeightMm: 30.0,
            TotalArtboards: 400,
            SheetWidthMm: 330.0,
            SheetHeightMm: 480.0,
            MarginLeftMm: 10.0,
            MarginTopMm: 10.0,
            MarginRightMm: 10.0,
            MarginBottomMm: 10.0,
            GutterMm: 3.0,
            AllowRotation: true,
            DistributionMode: ArtboardDistributionMode.Sequential
        );

        var plan = planner.CalculatePlan(request);

        plan.Should().NotBeNull();
        plan.TotalSheets.Should().Be(6);
        plan.Rotated90.Should().BeTrue();
        plan.Cols.Should().Be(9);
        plan.Rows.Should().Be(8);
        plan.CapacityPerSheet.Should().Be(72);

        // As 5 primeiras chapas devem ter 72 peças, a 6ª deve ter 40 peças
        plan.Sheets[0].Slots.Count.Should().Be(72);
        plan.Sheets[4].Slots.Count.Should().Be(72);
        plan.Sheets[5].Slots.Count.Should().Be(40);

        // Sequencial contínuo
        plan.Sheets[0].Slots.First().SourceArtboardIndex.Should().Be(1);
        plan.Sheets[0].Slots.Last().SourceArtboardIndex.Should().Be(72);
        plan.Sheets[5].Slots.Last().SourceArtboardIndex.Should().Be(400);

        // Nomenclatura das pranchetas
        plan.Sheets[0].SheetName.Should().Contain("_330x480mm_S01");
        plan.Sheets[5].SheetName.Should().Contain("_330x480mm_S06");
    }

    [Fact]
    public void Plan_ClonedMode_ShouldFillSingleSheet_WithFirstArtboard()
    {
        var planner = new ArtboardSheetPlanner();
        var request = new ArtboardSheetRequest(
            ArtboardWidthMm: 50.0,
            ArtboardHeightMm: 30.0,
            TotalArtboards: 1,
            SheetWidthMm: 330.0,
            SheetHeightMm: 480.0,
            MarginLeftMm: 10.0,
            MarginTopMm: 10.0,
            MarginRightMm: 10.0,
            MarginBottomMm: 10.0,
            GutterMm: 3.0,
            AllowRotation: true,
            DistributionMode: ArtboardDistributionMode.Cloned
        );

        var plan = planner.CalculatePlan(request);

        plan.TotalSheets.Should().Be(1);
        plan.Sheets[0].Slots.Count.Should().Be(72);
        plan.Sheets[0].Slots.All(s => s.SourceArtboardIndex == 1).Should().BeTrue();
    }

    [Fact]
    public void Plan_ManualGrid_ShouldRespectExactColsAndRows()
    {
        var planner = new ArtboardSheetPlanner();
        var request = new ArtboardSheetRequest(
            ArtboardWidthMm: 50.0,
            ArtboardHeightMm: 30.0,
            TotalArtboards: 50,
            SheetWidthMm: 330.0,
            SheetHeightMm: 480.0,
            MarginLeftMm: 10.0,
            MarginTopMm: 10.0,
            MarginRightMm: 10.0,
            MarginBottomMm: 10.0,
            GutterMm: 3.0,
            AllowRotation: true,
            DistributionMode: ArtboardDistributionMode.Sequential,
            ManualGrid: (Cols: 5, Rows: 10)
        );

        var plan = planner.CalculatePlan(request);

        plan.Cols.Should().Be(5);
        plan.Rows.Should().Be(10);
        plan.CapacityPerSheet.Should().Be(50);
        plan.TotalSheets.Should().Be(1);
    }

    [Fact]
    public void Plan_InvalidDimensions_ThrowsArgumentException_RespectingR013()
    {
        var planner = new ArtboardSheetPlanner();
        var request = new ArtboardSheetRequest(
            ArtboardWidthMm: double.NaN,
            ArtboardHeightMm: 30.0,
            TotalArtboards: 10,
            SheetWidthMm: 330.0,
            SheetHeightMm: 480.0,
            MarginLeftMm: 10.0,
            MarginTopMm: 10.0,
            MarginRightMm: 10.0,
            MarginBottomMm: 10.0,
            GutterMm: 0.0,
            AllowRotation: false,
            DistributionMode: ArtboardDistributionMode.Sequential
        );

        var act = () => planner.CalculatePlan(request);
        act.Should().Throw<ArgumentException>()
            .WithMessage("*número finito positivo*");
    }
}
