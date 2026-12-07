import { jsPDF } from 'jspdf';
import PptxGenJS from 'pptxgenjs';
import type {
  PitchDeckOutput,
  ProjectVersion,
  StartupProjectDetail,
} from '../../shared/types';

export function sanitizeExternalUrl(url?: string): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function safeSlug(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'startup-project'
  );
}

export async function exportPitchDeckPptx(
  deck: PitchDeckOutput,
  startupName: string,
): Promise<void> {
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.author = 'Autonomous AI Startup Builder';
  pptx.title = deck.deckTitle;

  const charcoal = '1C1917';
  const mutedStone = '57534E';
  const raniPink = 'BE185D';
  const marigold = 'CA8A04';
  const leafGreen = '15803D';
  const ivoryCanvas = 'FAF9F5';
  const warmCream = 'FEFCE8';

  for (const slide of deck.slides) {
    const s = pptx.addSlide();
    const isCover = slide.slideNumber === 1;
    s.background = { color: isCover ? warmCream : ivoryCanvas };

    // 3-tone Indian silk top accent strip (marigold, rani pink, leaf green)
    s.addShape(pptx.ShapeType.rect, {
      x: 0,
      y: 0,
      w: 4.45,
      h: 0.08,
      fill: { color: marigold },
    });
    s.addShape(pptx.ShapeType.rect, {
      x: 4.45,
      y: 0,
      w: 4.45,
      h: 0.08,
      fill: { color: raniPink },
    });
    s.addShape(pptx.ShapeType.rect, {
      x: 8.9,
      y: 0,
      w: 4.45,
      h: 0.08,
      fill: { color: leafGreen },
    });

    s.addText(
      `${String(slide.slideNumber).padStart(2, '0')} / ${deck.slides.length}  ·  ${startupName}`,
      {
        x: 0.7,
        y: 0.35,
        w: 8,
        h: 0.3,
        fontFace: 'Arial',
        fontSize: 10,
        color: mutedStone,
      },
    );

    s.addText(slide.title, {
      x: 0.7,
      y: isCover ? 1.45 : 0.75,
      w: 11.8,
      h: 0.7,
      fontFace: 'Arial',
      fontSize: isCover ? 36 : 26,
      bold: true,
      color: charcoal,
    });

    s.addText(slide.subtitle, {
      x: 0.7,
      y: isCover ? 2.2 : 1.38,
      w: 11.4,
      h: 0.5,
      fontFace: 'Arial',
      fontSize: isCover ? 18 : 14,
      color: mutedStone,
    });

    s.addText(slide.keyMessage, {
      x: 0.7,
      y: isCover ? 2.95 : 2.05,
      w: slide.metricHighlight ? 7.6 : 11.6,
      h: 0.7,
      fontFace: 'Arial',
      fontSize: 14,
      bold: true,
      color: raniPink,
    });

    const bulletItems = slide.bullets.map((b) => ({
      text: b,
      options: {
        bullet: true,
        paraSpaceAfter: 10,
        fontSize: 13,
        color: '292524',
      },
    }));

    if (bulletItems.length > 0) {
      s.addText(bulletItems, {
        x: 0.7,
        y: isCover ? 3.8 : 2.85,
        w: slide.metricHighlight ? 7.6 : 11.6,
        h: 3.4,
        fontFace: 'Arial',
        valign: 'top',
      });
    }

    if (slide.metricHighlight) {
      s.addShape(pptx.ShapeType.roundRect, {
        x: 8.8,
        y: 2.1,
        w: 3.8,
        h: 2.5,
        fill: { color: 'FFFFFF' },
        line: { color: 'E7E5E0', pt: 1 },
      });

      s.addText(slide.metricHighlight.label, {
        x: 9.05,
        y: 2.35,
        w: 3.3,
        h: 0.4,
        fontFace: 'Arial',
        fontSize: 11,
        color: mutedStone,
      });

      s.addText(slide.metricHighlight.value, {
        x: 9.05,
        y: 2.85,
        w: 3.3,
        h: 0.9,
        fontFace: 'Arial',
        fontSize: 22,
        bold: true,
        color: raniPink,
      });

      s.addText(`Data basis: ${slide.metricHighlight.basis}`, {
        x: 9.05,
        y: 4.0,
        w: 3.3,
        h: 0.35,
        fontFace: 'Arial',
        fontSize: 10,
        color: leafGreen,
      });
    }

    s.addText(`${deck.fundingStage} · ${deck.targetRaiseAmount}`, {
      x: 0.7,
      y: 6.95,
      w: 11.8,
      h: 0.3,
      fontFace: 'Arial',
      fontSize: 9,
      color: '78716C',
    });

    if (slide.speakerNotes) {
      s.addNotes(slide.speakerNotes);
    }
  }

  await pptx.writeFile({ fileName: `${safeSlug(startupName)}-pitch-deck.pptx` });
}

export function exportPitchDeckPdf(deck: PitchDeckOutput, startupName: string): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: [960, 540] });

  deck.slides.forEach((slide, index) => {
    if (index > 0) doc.addPage([960, 540], 'landscape');

    const isCover = slide.slideNumber === 1;
    // Warm cream for cover, crisp ivory for content slides
    doc.setFillColor(isCover ? 254 : 250, isCover ? 252 : 249, isCover ? 232 : 245);
    doc.rect(0, 0, 960, 540, 'F');

    // 3-tone Indian silk top strip: Marigold, Rani Pink, Leaf Green
    doc.setFillColor(202, 138, 4);
    doc.rect(0, 0, 320, 6, 'F');
    doc.setFillColor(190, 24, 93);
    doc.rect(320, 0, 320, 6, 'F');
    doc.setFillColor(21, 128, 61);
    doc.rect(640, 0, 320, 6, 'F');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(120, 113, 108);
    doc.text(
      `${String(slide.slideNumber).padStart(2, '0')} / ${deck.slides.length}   ·   ${startupName}`,
      48,
      40,
    );

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(isCover ? 32 : 24);
    doc.setTextColor(28, 25, 23);
    doc.text(slide.title, 48, isCover ? 118 : 82);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(14);
    doc.setTextColor(87, 83, 78);
    const subLines = doc.splitTextToSize(slide.subtitle, 860);
    doc.text(subLines, 48, isCover ? 150 : 108);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(190, 24, 93);
    const maxMainW = slide.metricHighlight ? 560 : 860;
    const msgLines = doc.splitTextToSize(slide.keyMessage, maxMainW);
    doc.text(msgLines, 48, isCover ? 200 : 152);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(12);
    doc.setTextColor(41, 37, 36);
    let y = isCover ? 255 : 208;
    for (const bullet of slide.bullets) {
      const wrapped = doc.splitTextToSize(`•  ${bullet}`, maxMainW);
      doc.text(wrapped, 48, y);
      y += wrapped.length * 18 + 10;
    }

    if (slide.metricHighlight) {
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(231, 229, 224);
      doc.roundedRect(640, 150, 272, 180, 8, 8, 'FD');

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.setTextColor(120, 113, 108);
      doc.text(slide.metricHighlight.label, 660, 182);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(22);
      doc.setTextColor(190, 24, 93);
      const valLines = doc.splitTextToSize(slide.metricHighlight.value, 232);
      doc.text(valLines, 660, 224);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(21, 128, 61);
      doc.text(`Data basis: ${slide.metricHighlight.basis}`, 660, 306);
    }

    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9);
    doc.setTextColor(120, 113, 108);
    const noteLines = doc.splitTextToSize(`Speaker Notes: ${slide.speakerNotes}`, 860);
    doc.text(noteLines.slice(0, 2), 48, 492);
  });

  doc.save(`${safeSlug(startupName)}-pitch-deck.pdf`);
}

export function exportFullStartupReportPdf(
  project: StartupProjectDetail,
  version: ProjectVersion,
): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 48;
  const maxW = pageWidth - margin * 2;
  let y = 56;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 52) {
      doc.addPage();
      y = 56;
    }
  };

  const addHeading = (text: string) => {
    ensureSpace(34);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.setTextColor(28, 25, 23);
    doc.text(text, margin, y);
    y += 10;
    doc.setDrawColor(231, 229, 224);
    doc.line(margin, y, pageWidth - margin, y);
    y += 16;
  };

  const addParagraph = (label: string, body: string) => {
    if (!body) return;
    ensureSpace(32);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(87, 83, 78);
    doc.text(label, margin, y);
    y += 14;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(41, 37, 36);
    const lines = doc.splitTextToSize(body, maxW);
    for (const line of lines) {
      ensureSpace(14);
      doc.text(line, margin, y);
      y += 13;
    }
    y += 8;
  };

  // Top silk strip
  doc.setFillColor(202, 138, 4);
  doc.rect(0, 0, pageWidth / 3, 5, 'F');
  doc.setFillColor(190, 24, 93);
  doc.rect(pageWidth / 3, 0, pageWidth / 3, 5, 'F');
  doc.setFillColor(21, 128, 61);
  doc.rect((pageWidth / 3) * 2, 0, pageWidth / 3, 5, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(190, 24, 93);
  doc.text(project.title, margin, y);
  y += 22;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(120, 113, 108);
  doc.text(
    `Version v${version.versionNumber} · ${project.targetIndustry} · ${project.geographicMarket} · ${project.budgetTier}`,
    margin,
    y,
  );
  y += 26;

  addParagraph('Raw Startup Idea', project.rawIdea);

  const s = version.state;
  if (s.idea_expansion) {
    addHeading('1. Idea Expansion');
    addParagraph('Tagline', s.idea_expansion.tagline);
    addParagraph('Problem Statement', s.idea_expansion.problemStatement);
    addParagraph(
      'Proposed Solution',
      s.idea_expansion.proposedSolution || s.idea_expansion.valueProposition,
    );
  }

  if (s.market_research) {
    addHeading('2. Market Research');
    addParagraph('Overview', s.market_research.overview);
    addParagraph('Market Size & Growth', s.market_research.marketSizeAndGrowth?.summary || '');
    if (s.market_research.verifiedSources.length > 0) {
      addParagraph(
        'Verified Web Sources',
        s.market_research.verifiedSources
          .map(
            (src) =>
              `- ${src.title}: ${src.url} (Retrieved ${new Date(src.retrievedAt).toLocaleDateString()})`,
          )
          .join('\n'),
      );
    }
  }

  if (s.competitor_analysis) {
    addHeading('3. Competitor Analysis');
    addParagraph('Landscape Summary', s.competitor_analysis.landscapeSummary);
    addParagraph(
      'Competitors',
      s.competitor_analysis.competitors
        .map((c) => `- ${c.name} (${c.category}) | Pricing (${c.pricingBasis}): ${c.pricingModel}`)
        .join('\n'),
    );
  }

  if (s.feasibility_analysis) {
    addHeading('4. Business Feasibility');
    addParagraph('Methodology Disclosure', s.feasibility_analysis.methodologyDisclaimer);
    addParagraph(
      'Verdict & Financials (AI Estimates)',
      `${s.feasibility_analysis.overallVerdict} — Est. MVP Cost: $${s.feasibility_analysis.financial.estimatedMvpCostUsd.toLocaleString()} · Monthly OpEx: $${s.feasibility_analysis.financial.monthlyOpExUsd.toLocaleString()} · Break-even Month: M${s.feasibility_analysis.financial.breakEvenAssumptions.estimatedBreakEvenMonth}`,
    );
  }

  if (s.mvp_architecture) {
    addHeading('5. MVP Architecture');
    addParagraph('Architecture Summary', s.mvp_architecture.architectureSummary);
    addParagraph(
      'Recommended Stack',
      s.mvp_architecture.techStack.map((t) => `- ${t.layer}: ${t.technology}`).join('\n'),
    );
  }

  if (s.mvp_prototyping?.productOverview) {
    addHeading('6. MVP Blueprint');
    addParagraph('Product Overview', s.mvp_prototyping.productOverview.mission);
    addParagraph(
      'Estimated Timeline',
      `${s.mvp_prototyping.estimatedTimeline.totalWeeks} weeks · Team: ${s.mvp_prototyping.estimatedTimeline.recommendedTeam}`,
    );
    addParagraph('Deployment Strategy', s.mvp_prototyping.deploymentStrategy.hostingPlatform);
  }

  if (s.investor_feedback) {
    addHeading('7. Investor Evaluation');
    addParagraph(
      `Verdict (${s.investor_feedback.investorPersona.name})`,
      `${s.investor_feedback.investmentVerdict} — ${s.investor_feedback.readinessSummary}`,
    );
  }

  doc.save(`${safeSlug(project.title)}-v${version.versionNumber}-intelligence-report.pdf`);
}

export function exportFullStartupJson(
  project: StartupProjectDetail,
  version: ProjectVersion,
): void {
  const payload = {
    project: {
      id: project.id,
      title: project.title,
      rawIdea: project.rawIdea,
      targetIndustry: project.targetIndustry,
      targetAudience: project.targetAudience,
      geographicMarket: project.geographicMarket,
      businessModel: project.businessModel,
      budgetTier: project.budgetTier,
      preferredTechStack: project.preferredTechStack,
    },
    version,
    exportedAt: new Date().toISOString(),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  });
  triggerBlobDownload(blob, `${safeSlug(project.title)}-v${version.versionNumber}.json`);
}
