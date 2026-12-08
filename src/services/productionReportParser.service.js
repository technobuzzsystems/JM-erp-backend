const path = require('path');
const pdfExtractionService = require('./pdfExtraction.service');
const normalizer = require('./productionReportNormalizer.service');

function pickMatch(text, patterns) {
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) return match;
  }
  return null;
}

function setConfidence(confidence, field, score) {
  if (score == null) return;
  const existing = confidence[field];
  if (existing == null || score > existing) {
    confidence[field] = score;
  }
}

function labeledValue(text, labels, { until = null } = {}) {
  const labelPattern = labels
    .map((label) => label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s*'))
    .join('|');
  const stop = until || '(?=\\n|BuildTime|TradeName|JobNo|JobNum|ClientName|PlateName|PlateNum|MaterialName|Thickness|SheetSize|CuttingSize|NumOfSheet|Utilization|ScrapRate|NestedWeight|WasteWeight|CutLength|CuttingTime|PunchNum|PunchTime|TotalTime|SheetPrice|CuttingPrice|WorkingPrice|PunchPrice|PriceInfo|Total\\b|$)';
  // Stay on the same line so "BuildTime:\\nTradeName:" is not captured as the date.
  const regex = new RegExp(`(?:${labelPattern})[ \\t]*[:\\-]?[ \\t]*([^\\n]+?)[ \\t]*${stop}`, 'i');
  return text.match(regex);
}

function extractHeaderFields(text, report, confidence) {
  const buildTimeBefore = pickMatch(text, [
    /(\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?)\s+BuildTime/i,
    /(\d{4}[-/.]\d{1,2}[-/.]\d{1,2}(?:[ T]\d{1,2}:\d{2}(?::\d{2})?)?)\s+BuildTime/i,
  ]);
  const buildTimeAfter = labeledValue(text, ['BuildTime', 'Build Time']);
  const buildTimeRaw = (buildTimeBefore && buildTimeBefore[1]) || (buildTimeAfter && buildTimeAfter[1]);
  const parsedBuildTime = normalizer.parseReportDate(buildTimeRaw);
  if (parsedBuildTime) {
    report.buildTime = parsedBuildTime.toISOString();
    setConfidence(confidence, 'buildTime', 0.9);
  }

  const tradeName = labeledValue(text, ['TradeName', 'Trade Name']);
  if (tradeName) {
    const value = normalizer.cleanText(tradeName[1]);
    if (value && !/^(JobNum|JobNo|ClientName|PlateName|PlateNum)\b/i.test(value)) {
      report.tradeName = value;
      setConfidence(confidence, 'tradeName', 0.9);
    }
  }

  const jobNo = labeledValue(text, ['JobNo', 'Job No', 'JobNum', 'Job Num']);
  if (jobNo) {
    report.jobNo = normalizer.cleanText(jobNo[1]).split(/\s{2,}/)[0];
    setConfidence(confidence, 'jobNo', 0.9);
  }

  const clientName = labeledValue(text, ['ClientName', 'Client Name']);
  if (clientName) {
    const value = normalizer.cleanText(clientName[1]);
    if (value && !/^(PlateName|PlateNum|MaterialName)\b/i.test(value)) {
      report.clientName = value;
      setConfidence(confidence, 'clientName', 0.9);
    }
  }

  const plateName = labeledValue(text, ['PlateName', 'Plate Name', 'PlateNum', 'Plate Num']);
  if (plateName) {
    report.plateName = normalizer.cleanText(plateName[1]).split(/\s{2,}/)[0];
    setConfidence(confidence, 'plateName', 0.9);
  }
}

function extractDimensionPairs(text, { minLength = 500, minWidth = 500 } = {}) {
  const pairs = [];
  const regex = /(\d+(?:\.\d+)?)\s*[xX*×]\s*(\d+(?:\.\d+)?)/g;
  let match;
  while ((match = regex.exec(text)) !== null) {
    const length = normalizer.parseNumber(match[1]);
    const width = normalizer.parseNumber(match[2]);
    if (length == null || width == null || length < minLength || width < minWidth) {
      continue;
    }
    pairs.push({ length, width });
  }
  return pairs;
}

function selectCuttingSizePair(pairs, sheetSize) {
  const candidates = pairs.filter((pair) => !dimensionPairsEqual(pair, sheetSize));
  if (candidates.length === 0) {
    return null;
  }
  // Table order is SheetSize then CuttingSize. Prefer the first pair that is not the sheet.
  return candidates[0];
}

function dimensionPairsEqual(a, b) {
  if (!a || !b) return false;
  return a.length === b.length && a.width === b.width;
}

/**
 * Table layout: header row lists SheetSize + CuttingSize; values are on the next line
 * with two dimension pairs (sheet first, cutting second).
 */
function tryExtractTableLayoutSizes(text, report, confidence) {
  if (!/SheetSize/i.test(text) || !/CuttingSize/i.test(text)) {
    return false;
  }

  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
  const headerLineIdx = lines.findIndex((line) =>
    /SheetSize/i.test(line) && /CuttingSize/i.test(line)
  );
  if (headerLineIdx < 0) {
    return false;
  }

  const valueLine = lines.slice(headerLineIdx + 1, headerLineIdx + 8).find((line) => {
    if (/SheetSize|CuttingSize|MaterialName|Utilization|BuildTime|PlateName/i.test(line)) {
      return false;
    }
    const pairs = extractDimensionPairs(line, { minLength: 0, minWidth: 0 });
    return pairs.length >= 1 && (/\d+(?:\.\d+)?\s*mm/i.test(line) || pairs.length >= 2 || /0\s*[xX*×]\s*0/i.test(line));
  });

  if (!valueLine) {
    return false;
  }

  const pairs = extractDimensionPairs(valueLine, { minLength: 0, minWidth: 0 });
  if (pairs.length === 0) {
    return false;
  }

  if (pairs.length >= 2) {
    report.material.sheetSize = pairs[0];
    report.material.cuttingSize = pairs[1];
    setConfidence(confidence, 'material.sheetSize', 0.96);
    setConfidence(confidence, 'material.cuttingSize', 0.96);
    return true;
  }

  const sheetPair = pairs.find((pair) => pair.length >= 500 && pair.width >= 500) || pairs[0];
  report.material.sheetSize = sheetPair;
  setConfidence(confidence, 'material.sheetSize', 0.96);

  const cuttingPair = selectCuttingSizePair(pairs, sheetPair);
  if (cuttingPair) {
    report.material.cuttingSize = cuttingPair;
    setConfidence(confidence, 'material.cuttingSize', 0.96);
  }

  return true;
}

/** When CuttingSize regex picks SheetSize by mistake, use the second pair on the value row. */
function reconcileCuttingSizeFromTable(text, report, confidence) {
  const sheet = report.material.sheetSize;
  const cutting = report.material.cuttingSize;
  if (!sheet?.length || !sheet?.width) {
    return;
  }

  const cuttingWrong = !cutting?.length
    || !cutting?.width
    || dimensionPairsEqual(sheet, cutting);

  if (!cuttingWrong) {
    return;
  }

  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
  for (const line of lines) {
    const pairs = extractDimensionPairs(line, { minLength: 10, minWidth: 10 });
    if (pairs.length < 2) {
      continue;
    }

    const firstIsSheet = dimensionPairsEqual(pairs[0], sheet);
    const cuttingPair = selectCuttingSizePair(pairs, sheet);
    if (firstIsSheet && cuttingPair) {
      report.material.cuttingSize = cuttingPair;
      setConfidence(confidence, 'material.cuttingSize', 0.94);
      return;
    }
  }
}

function extractMaterialFields(text, report, confidence) {
  const materialMatch = pickMatch(text, [
    /MaterialName\s*[:\-]?\s*([A-Za-z0-9][A-Za-z0-9\s\-_/]*?)(?=\s*(?:Thickness|SheetSize|CuttingSize|CutLength|PunchNum|\n|$))/i,
  ]);
  if (materialMatch) {
    const value = normalizer.cleanText(materialMatch[1]);
    if (value && !/^(Thickness|SheetSize|CuttingSize|NumOfSheet)$/i.test(value)) {
      // Keep material names as-is (e.g. MS must not become M5)
      report.material.materialName = value.split(/\s{2,}/)[0];
      setConfidence(confidence, 'material.materialName', 0.92);
    }
  }

  if (!report.material.materialName) {
    // Table layout: header row has MaterialName + Thickness; value row starts with the material
    const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
    const headerIdx = lines.findIndex((l) => /MaterialName/i.test(l) && /Thickness/i.test(l));
    if (headerIdx >= 0) {
      const valLine = lines.slice(headerIdx + 1, headerIdx + 5).find((l) =>
        /\d+(?:\.\d+)?\s*mm/i.test(l) && !/MaterialName|BuildTime|PlateNum|JobNum/i.test(l)
      );
      if (valLine) {
        const token = valLine.match(/^([A-Za-z][A-Za-z0-9./_-]*)/);
        if (token && !/^(Thickness|SheetSize|CuttingSize|NumOfSheet|mm)$/i.test(token[1])) {
          report.material.materialName = token[1].toUpperCase();
          setConfidence(confidence, 'material.materialName', 0.92);
        }
      }
    }
  }

  if (!report.material.materialName) {
    const known = pickMatch(text, [/\b(MS|SS\d*|CRCA|AL|GI|HR|CR|BRASS|CU)\b/i]);
    if (known) {
      report.material.materialName = known[1].toUpperCase();
      setConfidence(confidence, 'material.materialName', 0.75);
    }
  }

  // ── New format fallback: material + thickness embedded in the DWG file path printed in the
  // report header, e.g. "D:\path\3 mm ms 23.5x60 jm3112026.dwg"
  // Only used when no labeled MaterialName / known abbreviation was found above.
  if (!report.material.materialName || !report.material.thickness) {
    const dwgPath = pickMatch(text, [/([^\n]+\.dwg)/i]);
    if (dwgPath) {
      const segment = dwgPath[1].split(/[\\/]/).pop() || '';
      if (!report.material.materialName) {
        const matInPath = segment.match(/\b(MS|SS\d*|CRCA|AL|GI|HR|CR|BRASS|CU)\b/i);
        if (matInPath) {
          report.material.materialName = matInPath[1].toUpperCase();
          setConfidence(confidence, 'material.materialName', 0.65);
        }
      }
      if (!report.material.thickness) {
        const thkInPath = segment.match(/\b(\d+(?:\.\d+)?)\s*mm\b/i);
        if (thkInPath) {
          report.material.thickness = normalizer.parseNumber(thkInPath[1]);
          setConfidence(confidence, 'material.thickness', 0.65);
        }
      }
    }
  }

  const thicknessMatch = pickMatch(text, [
    /Thickness\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*mm/i,
    /Thickness[\s\S]{0,30}?(\d+(?:\.\d+)?)\s*mm/i,
    // Generic "Nmm" fallback — cap at 100 mm to avoid matching CutLength/sheet-dimension values
    /(?:^|[\s:])(?<![xX*A-]\s*)(\d+(?:\.\d+)?)\s*mm\b/i,
  ]);
  if (thicknessMatch) {
    const thkVal = normalizer.parseNumber(thicknessMatch[1]);
    // Sanity-check: real sheet metal thickness is 0.3–100 mm; ignore if suspiciously large
    if (thkVal != null && thkVal <= 100) {
      report.material.thickness = thkVal;
      setConfidence(confidence, 'material.thickness', /Thickness/i.test(thicknessMatch[0]) ? 0.95 : 0.8);
    }
  }

  const sheetMatch = pickMatch(text, [
    /SheetSize\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*[xX*×]\s*(\d+(?:\.\d+)?)/i,
    /SheetSize[\s\S]{0,40}?(\d{3,5}(?:\.\d+)?)\s*[xX*×]\s*(\d{3,5}(?:\.\d+)?)/i,
    // "Book Size 404.85 x 200.06mm" format used by some machines
    /Book\s*Size\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*[xX*×]\s*(\d+(?:\.\d+)?)\s*mm/i,
    /Book\s*Size\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*[xX*×]\s*(\d+(?:\.\d+)?)/i,
  ]);
  if (sheetMatch) {
    report.material.sheetSize = {
      length: normalizer.parseNumber(sheetMatch[1]),
      width: normalizer.parseNumber(sheetMatch[2]),
    };
    setConfidence(confidence, 'material.sheetSize', 0.95);
  } else {
    // Fallback: largest mm-scale pair commonly printed as sheet size (e.g. 2500 x 1250)
    const pairs = extractDimensionPairs(text)
      .filter((pair) => pair.length >= 500 && pair.width >= 500);
    if (pairs.length > 0) {
      pairs.sort((a, b) => (b.length * b.width) - (a.length * a.width));
      report.material.sheetSize = pairs[0];
      setConfidence(confidence, 'material.sheetSize', 0.75);
    }
  }

  const cuttingMatch = pickMatch(text, [
    /CuttingSize\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*[xX*×]\s*(\d+(?:\.\d+)?)/i,
    // "Book Size" also serves as cutting size in this machine format
    /Book\s*Size\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*[xX*×]\s*(\d+(?:\.\d+)?)\s*mm/i,
    /Book\s*Size\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*[xX*×]\s*(\d+(?:\.\d+)?)/i,
  ]);
  if (cuttingMatch) {
    report.material.cuttingSize = {
      length: normalizer.parseNumber(cuttingMatch[1]),
      width: normalizer.parseNumber(cuttingMatch[2]),
    };
    setConfidence(confidence, 'material.cuttingSize', 0.9);
  }

  // Table header row: prefer value-line pairs (sheet then cutting)
  tryExtractTableLayoutSizes(text, report, confidence);
  reconcileCuttingSizeFromTable(text, report, confidence);

  const sheetsMatch = pickMatch(text, [
    /NoOfBrds\s*[:\-]?\s*(\d{1,4})\b/i,
    /No\.?\s*of\s*Brds?\s*[:\-]?\s*(\d{1,4})\b/i,
    /NumOfSheet\s*[:\-]?\s*(\d{1,4})\b/i,
    /No\.?\s*Of\s*Sheets?\s*[:\-\/]?\s*(\d{1,4})\b/i,
  ]);
  if (sheetsMatch) {
    report.material.numOfSheet = normalizer.parseInteger(sheetsMatch[1]);
    setConfidence(confidence, 'material.numOfSheet', 0.95);
  } else {
    // Table layout: header on one line, values on the next:
    // MaterialName Thickness SheetSize CuttingSize NumOfSheet
    // SS304 8mm 3000 x 1500 2950.000 x 1450.000 3
    const headerIdx = text.search(/NumOfSheet/i);
    if (headerIdx >= 0) {
      const afterHeader = text.slice(headerIdx);
      const valueLine = afterHeader.split('\n').slice(1, 6).find((line) =>
        /\d+(?:\.\d+)?\s*mm/i.test(line) && /[xX*×]/.test(line)
      );
      if (valueLine) {
        const trailing = valueLine.trim().match(/(\d{1,4})\s*$/);
        const sheets = trailing ? normalizer.parseInteger(trailing[1]) : null;
        if (sheets != null && sheets > 0) {
          report.material.numOfSheet = sheets;
          setConfidence(confidence, 'material.numOfSheet', 0.9);
        }
      }
    }

    if (report.material.numOfSheet == null) {
      const tableRow = pickMatch(text, [
        /\b(?:MS|SS\d*|CRCA|AL|GI|HR|CR|BRASS|CU)[A-Za-z0-9]*\b[^\n]*?\d+(?:\.\d+)?\s*mm\s+\d+(?:\.\d+)?\s*[xX*×]\s*\d+(?:\.\d+)?\s+\d+(?:\.\d+)?\s*[xX*×]\s*\d+(?:\.\d+)?\s+(\d{1,4})\s*$/im,
      ]);
      if (tableRow) {
        const sheets = normalizer.parseInteger(tableRow[1]);
        if (sheets != null && sheets > 0) {
          report.material.numOfSheet = sheets;
          setConfidence(confidence, 'material.numOfSheet', 0.85);
        }
      }
    }
  }
}

function extractProductionFields(text, report, confidence) {
  const utilization = pickMatch(text, [
    /Utilization\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*%?/i,
  ]);
  if (utilization) {
    report.production.utilization = normalizer.parseNumber(utilization[1]);
    setConfidence(confidence, 'production.utilization', 0.9);
  }

  const scrapRate = pickMatch(text, [
    /ScrapRate\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*%?/i,
  ]);
  if (scrapRate) {
    report.production.scrapRate = normalizer.parseNumber(scrapRate[1]);
    setConfidence(confidence, 'production.scrapRate', 0.9);
  }

  const nestedWeight = pickMatch(text, [
    /(?:NestedWeight|WasteWeight)[ \t]*[:\-]?[ \t]*(\d+(?:\.\d+)?)[ \t]*kg/i,
    /NestedWeight[ \t]*[:\-]?[ \t]*(\d+(?:\.\d+)?)/i,
  ]);
  if (nestedWeight) {
    report.production.nestedWeight = normalizer.parseNumber(nestedWeight[1], { decimals: 3 });
    setConfidence(confidence, 'production.nestedWeight', 0.9);
  }

  // ── New format: "CutLength: 75872.22mm" — value printed in millimetres; convert to metres.
  // Check mm first so we don't misread mm as m (which would give 75 km).
  const cutLengthMm = pickMatch(text, [
    /CutLength[^\d]*?(\d+(?:\.\d+)?)\s*mm\b/i,
  ]);
  if (cutLengthMm) {
    const valueInMm = normalizer.parseNumber(cutLengthMm[1], { decimals: 3 });
    if (valueInMm != null) {
      report.production.cutLength = Number((valueInMm / 1000).toFixed(3));
      setConfidence(confidence, 'production.cutLength', 0.96);
    }
  }

  // Standard metres-based patterns (existing machines).
  if (report.production.cutLength == null) {
    const cutLength = pickMatch(text, [
      /CutLength[^\d]*?(\d+(?:\.\d+)?)\s*m\b/i,
      /CutLength[^\d]*?(\d+(?:\.\d+)?)/i,
      // "Cut len.(m)" format used by some machines — e.g. "Cut len.(m)  3.413"
      /Cut\s*len\.\s*\(m\)\s*[:\-]?\s*(\d+(?:\.\d+)?)/i,
      /(\d+\.\d{2,3})\s*m\b/i,
    ]);
    if (cutLength) {
      // Extract printed value only — do not convert or recalculate
      report.production.cutLength = normalizer.parseNumber(cutLength[1], { decimals: 3 });
      setConfidence(confidence, 'production.cutLength', /m\b/i.test(cutLength[0]) ? 0.96 : 0.8);
    }
  }

  // Metrics data row: Util% Scrap% WeightKg CutLength m CuttingTime PunchNum PunchTime TotalTime
  extractMetricsDataRow(text, report, confidence);

  const cuttingTime = pickMatch(text, [
    /CuttingTime\s*[:\-]?\s*(\d{1,2}:\d{2}(?::\d{2})?)/i,
    // "Cut time  00:01:11.932" format used by some machines
    /Cut\s*time\s*[:\-]?\s*(\d{1,2}:\d{2}(?::\d{2})?)/i,
    // ── New format: "CuttingTime: 16min3s" (after normaliser renames "Cut Time")
    /CuttingTime\s*[:\-]?\s*(\d+\s*min\s*\d+(?:\.\d+)?\s*s?)/i,
  ]);
  if (cuttingTime && !report.production.cuttingTime) {
    report.production.cuttingTime = normalizer.parseTimeToken(cuttingTime[1]);
    setConfidence(confidence, 'production.cuttingTime', 0.92);
  }

  const punchTime = pickMatch(text, [
    /PunchTime\s*[:\-]?\s*(\d{1,2}:\d{2}(?::\d{2})?)/i,
    // "Hole time/count  00:00:09.750/13" — hole time is punch time
    /Hole\s*time\/count\s*[:\-]?\s*(\d{1,2}:\d{2}(?::\d{2}(?:\.\d+)?)?)/i,
    // ── New format: "PunchTime: 2min32.6s" (after normaliser renames "Pierce time")
    /PunchTime\s*[:\-]?\s*(\d+\s*min\s*\d+(?:\.\d+)?\s*s?)/i,
  ]);
  if (punchTime && !report.production.punchTime) {
    report.production.punchTime = normalizer.parseTimeToken(punchTime[1]);
    setConfidence(confidence, 'production.punchTime', 0.92);
  }

  const totalTime = pickMatch(text, [
    /TotalTime\s*[:\-]?\s*(\d{1,2}:\d{2}(?::\d{2})?)/i,
    // "Total time  00:01:26.786" format used by some machines
    /Total\s*time\s*[:\-]?\s*(\d{1,2}:\d{2}(?::\d{2})?)/i,
    // ── New format: "TotalTime: 26min48.1s" (after normaliser renames "Estimated Time")
    /TotalTime\s*[:\-]?\s*(\d+\s*min\s*\d+(?:\.\d+)?\s*s?)/i,
  ]);
  if (totalTime && !report.production.totalTime) {
    report.production.totalTime = normalizer.parseTimeToken(totalTime[1]);
    setConfidence(confidence, 'production.totalTime', 0.92);
  }

  extractPunchNum(text, report, confidence);
}

function extractSlashMetricsRow(text, report, confidence) {
  // Machine reports often print "/" for unused Util/Scrap/Weight:
  // / / / 2.750m 00:01:48 40 00:00:20 00:02:08
  const slashRow = pickMatch(text, [
    /(?:\/\s+){1,3}(\d+(?:\.\d+)?)\s*m\s+(\d{1,2}:\d{2}:\d{2})\s+(\S+)\s+(\d{1,2}:\d{2}:\d{2})\s+(\d{1,2}:\d{2}:\d{2})/i,
    /(\d+(?:\.\d+)?)\s*m\s+(\d{1,2}:\d{2}:\d{2})\s+(\S+)\s+(\d{1,2}:\d{2}:\d{2})\s+(\d{1,2}:\d{2}:\d{2})/i,
  ]);
  if (!slashRow) return false;

  if (report.production.cutLength == null) {
    report.production.cutLength = normalizer.parseNumber(slashRow[1], { decimals: 3 });
    setConfidence(confidence, 'production.cutLength', 0.93);
  }
  if (!report.production.cuttingTime) {
    report.production.cuttingTime = normalizer.parseTimeToken(slashRow[2]);
    setConfidence(confidence, 'production.cuttingTime', 0.9);
  }
  const punchToken = slashRow[3];
  if (report.production.punchNum == null && punchToken && !normalizer.isTimeToken(punchToken)) {
    const ocrFixed = normalizer.normalizeNumericOcrToken(punchToken);
    const parsed = normalizer.parseInteger(ocrFixed || punchToken);
    if (parsed != null) {
      report.production.punchNum = parsed;
      setConfidence(confidence, 'production.punchNum', parsed >= 10 ? 0.92 : 0.7);
    }
  }
  if (!report.production.punchTime) {
    report.production.punchTime = normalizer.parseTimeToken(slashRow[4]);
    setConfidence(confidence, 'production.punchTime', 0.9);
  }
  if (!report.production.totalTime) {
    report.production.totalTime = normalizer.parseTimeToken(slashRow[5]);
    setConfidence(confidence, 'production.totalTime', 0.9);
  }
  return true;
}

function extractMetricsDataRow(text, report, confidence) {
  const metrics = pickMatch(text, [
    /(\d+(?:\.\d+)?)\s*%\s+(\d+(?:\.\d+)?)\s*%\s+(\d+(?:\.\d+)?)\s*Kg\s*[|]?\s*(\d+(?:\.\d+)?)\s*m\s+(\d{1,2}:\d{2}:\d{2})\s+(\S+)\s+(\d{1,2}:\d{2}:\d{2})\s+(\d{1,2}:\d{2}:\d{2})/i,
    /(\d+(?:\.\d+)?)\s*%\s+(\d+(?:\.\d+)?)\s*%\s+(\d+(?:\.\d+)?)\s*Kg\s*[|]?\s*(\d+(?:\.\d+)?)\s*m\s+(\d{1,2}:\d{2}:\d{2})\s+(\d{1,2}:\d{2}:\d{2})\s+(\d{1,2}:\d{2}:\d{2})/i,
  ]);
  if (!metrics) {
    extractSlashMetricsRow(text, report, confidence);
    return;
  }

  if (report.production.utilization == null) {
    report.production.utilization = normalizer.parseNumber(metrics[1]);
    setConfidence(confidence, 'production.utilization', 0.85);
  }
  if (report.production.scrapRate == null) {
    report.production.scrapRate = normalizer.parseNumber(metrics[2]);
    setConfidence(confidence, 'production.scrapRate', 0.85);
  }
  if (report.production.nestedWeight == null) {
    report.production.nestedWeight = normalizer.parseNumber(metrics[3], { decimals: 3 });
    setConfidence(confidence, 'production.nestedWeight', 0.85);
  }
  if (report.production.cutLength == null) {
    report.production.cutLength = normalizer.parseNumber(metrics[4], { decimals: 3 });
    setConfidence(confidence, 'production.cutLength', 0.9);
  }
  if (!report.production.cuttingTime) {
    report.production.cuttingTime = normalizer.parseTimeToken(metrics[5]);
    setConfidence(confidence, 'production.cuttingTime', 0.9);
  }

  // Row with PunchNum present between times
  if (metrics.length >= 9) {
    const token = metrics[6];
    if (!normalizer.isTimeToken(token)) {
      const ocrFixed = normalizer.normalizeNumericOcrToken(token);
      const parsed = normalizer.parseInteger(ocrFixed || token);
      if (parsed != null) {
        // Leading-zero / single-digit readings (06, 0b, 6) are often truncated OCR of values like 56
        const weak = parsed < 10 || /^[0oO]/.test(String(token).trim());
        report.production.punchNum = parsed;
        setConfidence(confidence, 'production.punchNum', weak ? 0.5 : (ocrFixed && ocrFixed !== token ? 0.7 : 0.88));
      }
    }
    if (!report.production.punchTime) {
      report.production.punchTime = normalizer.parseTimeToken(metrics[7]);
      setConfidence(confidence, 'production.punchTime', 0.9);
    }
    if (!report.production.totalTime) {
      report.production.totalTime = normalizer.parseTimeToken(metrics[8]);
      setConfidence(confidence, 'production.totalTime', 0.9);
    }
  } else {
    if (!report.production.punchTime) {
      report.production.punchTime = normalizer.parseTimeToken(metrics[6]);
      setConfidence(confidence, 'production.punchTime', 0.85);
    }
    if (!report.production.totalTime) {
      report.production.totalTime = normalizer.parseTimeToken(metrics[7]);
      setConfidence(confidence, 'production.totalTime', 0.85);
    }
  }
}

function extractPunchNum(text, report, confidence) {
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
  let best = report.production.punchNum != null
    ? { value: report.production.punchNum, confidence: confidence['production.punchNum'] || 0.5 }
    : null;

  const consider = (value, score) => {
    if (value == null || value < 0) return;
    if (!best || score > best.confidence || (score === best.confidence && value >= 10 && best.value < 10)) {
      best = { value, confidence: score };
    }
  };

  const holeMatch = text.match(/Hole\s*time\/count\s*[:\-]?\s*[\d:.]+\s*\/\s*(\d+)/i) || text.match(/Hole\s*time[^\d]+[\d:.]+\s*\/\s*(\d+)/i);
  if (holeMatch) {
    const parsed = normalizer.parseInteger(holeMatch[1]);
    if (parsed != null) consider(parsed, 0.95);
  }

  for (const line of lines) {
    const exact = line.match(/^PunchNum\s+(\S+)$/i);
    if (!exact) continue;
    if (normalizer.isTimeToken(exact[1])) continue;
    const ocrFixed = normalizer.normalizeNumericOcrToken(exact[1]);
    const parsed = normalizer.parseInteger(ocrFixed || exact[1]);
    // Cropped digit OCR injects a clean "PunchNum N" line — prefer 2+ digit values highly
    if (parsed != null) {
      const score = (ocrFixed && ocrFixed !== exact[1])
        ? 0.72
        : (parsed >= 10 ? 0.97 : 0.9);
      consider(parsed, score);
    }
  }

  const labeled = pickMatch(text, [
    /PunchNum[^\dOIlS]{0,8}(\d{1,5}|[0-9OIlSbB]{1,5})\b/i,
  ]);
  if (labeled && !normalizer.isTimeToken(labeled[1])) {
    const ocrFixed = normalizer.normalizeNumericOcrToken(labeled[1]);
    const parsed = normalizer.parseInteger(ocrFixed || labeled[1]);
    if (parsed != null) {
      consider(parsed, ocrFixed && ocrFixed !== labeled[1] ? 0.7 : 0.9);
    }
  }

  // Metrics row: CuttingTime PunchNum PunchTime — skip clock tokens
  const betweenTimes = text.matchAll(
    /(\d{1,2}:\d{2}:\d{2})\s+(\S+)\s+(\d{1,2}:\d{2}:\d{2})/g
  );
  for (const match of betweenTimes) {
    const token = match[2];
    if (normalizer.isTimeToken(token)) continue;
    const ocrFixed = normalizer.normalizeNumericOcrToken(token);
    const parsed = normalizer.parseInteger(ocrFixed || token);
    if (parsed != null) {
      // Single-digit between-times readings are often truncated OCR of 56 → 6/06
      consider(parsed, parsed >= 10 ? 0.8 : 0.55);
    }
  }

  if (best) {
    report.production.punchNum = best.value;
    setConfidence(confidence, 'production.punchNum', best.confidence);
  }
}

function extractPriceRow(text, label) {
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
  const labelRegex = new RegExp(label, 'i');

  for (let index = 0; index < lines.length; index += 1) {
    if (!labelRegex.test(lines[index])) continue;

    const blockNumbers = [];
    for (let rowIndex = index; rowIndex <= Math.min(index + 4, lines.length - 1); rowIndex += 1) {
      if (
        rowIndex > index
        && /SheetPrice|CuttingPrice|WorkingPrice|PunchPrice|PriceInfo|^Total\b/i.test(lines[rowIndex])
        && !labelRegex.test(lines[rowIndex])
      ) {
        break;
      }
      const numbers = [...lines[rowIndex].matchAll(/(\d+(?:\.\d+)?)/g)].map((match) => match[1]);
      // Skip the first number if it's part of a repeated label context — keep all printed numbers
      if (rowIndex === index) {
        const afterLabel = lines[rowIndex].replace(labelRegex, '');
        const afterNums = [...afterLabel.matchAll(/(\d+(?:\.\d+)?)/g)].map((match) => match[1]);
        blockNumbers.push(...afterNums);
      } else {
        blockNumbers.push(...numbers);
      }
    }

    if (blockNumbers.length >= 3) {
      return {
        price: normalizer.parseNumber(blockNumbers[0], { decimals: 3 }),
        count: normalizer.parseNumber(blockNumbers[1], { decimals: 3 }),
        totalPrice: normalizer.parseNumber(blockNumbers[2], { decimals: 3 }),
        confidence: 0.9,
      };
    }

    if (blockNumbers.length === 1) {
      return {
        price: normalizer.parseNumber(blockNumbers[0], { decimals: 3 }),
        count: null,
        totalPrice: normalizer.parseNumber(blockNumbers[0], { decimals: 3 }),
        confidence: 0.7,
      };
    }

    if (blockNumbers.length === 2) {
      return {
        price: normalizer.parseNumber(blockNumbers[0], { decimals: 3 }),
        count: normalizer.parseNumber(blockNumbers[1], { decimals: 3 }),
        totalPrice: null,
        confidence: 0.75,
      };
    }
  }

  return null;
}

function extractPricingFields(text, report, confidence) {
  const sheetPrice = extractPriceRow(text, 'SheetPrice');
  if (sheetPrice) {
    report.pricing.sheetPrice = {
      price: sheetPrice.price,
      count: sheetPrice.count,
      totalPrice: sheetPrice.totalPrice,
    };
    setConfidence(confidence, 'pricing.sheetPrice', sheetPrice.confidence);
  }

  const cuttingPrice = extractPriceRow(text, 'CuttingPrice');
  if (cuttingPrice) {
    report.pricing.cuttingPrice = {
      price: cuttingPrice.price,
      count: cuttingPrice.count,
      totalPrice: cuttingPrice.totalPrice,
    };
    setConfidence(confidence, 'pricing.cuttingPrice', cuttingPrice.confidence);
  }

  const workingPrice = extractPriceRow(text, 'WorkingPrice');
  if (workingPrice) {
    report.pricing.workingPrice = {
      price: workingPrice.price,
      count: workingPrice.count,
      totalPrice: workingPrice.totalPrice,
    };
    setConfidence(confidence, 'pricing.workingPrice', workingPrice.confidence);
  }

  const punchPrice = extractPriceRow(text, 'PunchPrice');
  if (punchPrice) {
    report.pricing.punchPrice = {
      price: punchPrice.price,
      count: punchPrice.count,
      totalPrice: punchPrice.totalPrice,
    };
    setConfidence(confidence, 'pricing.punchPrice', punchPrice.confidence);
  }

  // Grand total under PriceInfo — prefer line starting with Total after price section
  const totalMatch = pickMatch(text, [
    /PriceInfo[\s\S]{0,400}?^Total\s+(\d+(?:\.\d+)?)/im,
    /\bTotal\s+(\d+(?:\.\d+)?)\s*$/im,
  ]);
  if (totalMatch) {
    report.pricing.total = normalizer.parseNumber(totalMatch[1], { decimals: 3 });
    setConfidence(confidence, 'pricing.total', 0.85);
  }
}

function isMaxiemWaterjetReport(text) {
  return /MAXIEM\s+Statistics/i.test(text)
    || (/Length\s+of\s+cutting\s*:/i.test(text) && /Pierces\s*:/i.test(text));
}

function mapMaxiemMaterialName(raw) {
  const value = String(raw || '').trim();
  if (!value) return '';
  const lower = value.toLowerCase();
  if (/mild\s*steel|\bms\b/i.test(lower)) return 'MS';
  if (/stainless\s*steel|\bss\b/i.test(lower)) {
    if (/316/i.test(lower)) return 'SS 316';
    return 'SS 304';
  }
  if (/alumin/i.test(lower)) return 'Aluminium';
  if (/copper|\bcu\b/i.test(lower)) return 'Copper';
  if (/brass/i.test(lower)) return 'Brass';
  if (/rubber/i.test(lower)) return 'Rubber';
  if (/\bgi\b|galvaniz/i.test(lower)) return 'GI';
  return value;
}

function decimalMinutesToHms(minutes) {
  const num = Number(minutes);
  if (!Number.isFinite(num) || num < 0) return null;
  const totalSecs = Math.round(num * 60);
  const hrs = Math.floor(totalSecs / 3600);
  const mins = Math.floor((totalSecs % 3600) / 60);
  const secs = totalSecs % 60;
  return [hrs, mins, secs].map((v) => String(v).padStart(2, '0')).join(':');
}

function extractMaxiemWaterjetFields(text, report, confidence) {
  const matMatch = text.match(/^\s*Material\s*:\s*(.+)$/im);
  if (matMatch) {
    const mapped = mapMaxiemMaterialName(matMatch[1]);
    if (mapped) {
      report.material.materialName = mapped;
      setConfidence(confidence, 'material.materialName', 0.95);
    }
  }

  const thkMatch = text.match(/^\s*Thickness\s*:\s*(\d+(?:\.\d+)?)\s*mm\b/im);
  if (thkMatch) {
    report.material.thickness = normalizer.parseNumber(thkMatch[1]);
    setConfidence(confidence, 'material.thickness', 0.96);
  }

  const widthMatch = text.match(/Width\s+of\s+path\s*:\s*(\d+(?:\.\d+)?)/i);
  const heightMatch = text.match(/Height\s+of\s+path\s*:\s*(\d+(?:\.\d+)?)/i);
  if (widthMatch && heightMatch) {
    const len = normalizer.parseNumber(widthMatch[1]);
    const wid = normalizer.parseNumber(heightMatch[1]);
    if (len != null && wid != null && len > 0 && wid > 0) {
      report.material.sheetSize = { length: len, width: wid };
      report.material.cuttingSize = { length: len, width: wid };
      setConfidence(confidence, 'material.sheetSize', 0.95);
      setConfidence(confidence, 'material.cuttingSize', 0.95);
    }
  }

  if (report.material.numOfSheet == null) {
    report.material.numOfSheet = 1;
    setConfidence(confidence, 'material.numOfSheet', 0.85);
  }

  const cutMatch = text.match(/Length\s+of\s+cutting\s*:\s*(\d+(?:\.\d+)?)/i);
  if (cutMatch) {
    const valueInMm = normalizer.parseNumber(cutMatch[1], { decimals: 3 });
    if (valueInMm != null) {
      report.production.cutLength = Number((valueInMm / 1000).toFixed(6));
      setConfidence(confidence, 'production.cutLength', 0.96);
    }
  }

  const piercesMatch = text.match(/^\s*Pierces\s*:\s*(\d+)/im);
  if (piercesMatch) {
    const pierces = normalizer.parseInteger(piercesMatch[1]);
    if (pierces != null) {
      report.production.punchNum = pierces;
      setConfidence(confidence, 'production.punchNum', 0.96);
    }
  }

  const cutTimeMatch = text.match(/Total\s+time\s+spent\s+cutting\s*:\s*(\d+(?:\.\d+)?)\s*min/i);
  if (cutTimeMatch) {
    const formatted = decimalMinutesToHms(cutTimeMatch[1]);
    if (formatted) {
      report.production.cuttingTime = formatted;
      setConfidence(confidence, 'production.cuttingTime', 0.92);
    }
  }

  const totalTimeMatch = text.match(/Time\s+for\s+path\s*:\s*(\d+(?:\.\d+)?)\s*min/i);
  if (totalTimeMatch) {
    const formatted = decimalMinutesToHms(totalTimeMatch[1]);
    if (formatted) {
      report.production.totalTime = formatted;
      setConfidence(confidence, 'production.totalTime', 0.92);
    }
  }

  const dwellMatch = text.match(/Dwell\s+time\s+for\s+stationary\s+pierce\s*:\s*(\d+(?:\.\d+)?)\s*sec/i);
  if (dwellMatch) {
    const formatted = decimalMinutesToHms(Number(dwellMatch[1]) / 60);
    if (formatted) {
      report.production.punchTime = formatted;
      setConfidence(confidence, 'production.punchTime', 0.9);
    }
  }
}

function looksLikeProductionReport(text) {
  return pdfExtractionService.hasMeaningfulProductionReportText(text)
    || isMaxiemWaterjetReport(text)
    || /Production\s*Report/i.test(text)
    || (/CutLength/i.test(text) && /SheetSize/i.test(text))
    || (/\d+(?:\.\d+)?\s*m\b/i.test(text) && /PunchNum/i.test(text))
    // New machine format: "Cut len.(m)" + "Book Size"
    || (/Cut\s*len\.\s*\(m\)/i.test(text) && /Book\s*Size/i.test(text))
    // Fallback: has both a Cut length value and Hole/Piercing info
    || (/Cut\s*len\.\s*\(m\)/i.test(text) && /Hole\s*time/i.test(text))
    // ── New format: "CutLength" (mm value) + "PunchNum" (from "Pierce count" normalisation)
    || (/CutLength/i.test(text) && /PunchNum/i.test(text))
    // ── New format: "CutLength" + "SheetSize" after "Size:" normalisation
    || (/CutLength/i.test(text) && /\d+(?:\.\d+)?\s*mm\b/i.test(text) && /\d+\s*x\s*\d+/i.test(text))
    // ── New format: standalone "Report" title + CutLength in mm
    || (/^\s*Report\s*$/im.test(text) && /CutLength/i.test(text));
}

/**
 * Parse raw extracted text into normalized Production Report JSON.
 * DATA EXTRACTION ONLY — never recalculates printed values.
 */
function parseProductionReportText(text) {
  if (!text || !String(text).trim()) {
    return {
      error: 'No readable text found in production report file.',
      code: 'NO_PRODUCTION_DATA_FOUND',
    };
  }

  const normalized = normalizer.normalizeOcrText(text);
  if (!looksLikeProductionReport(normalized)) {
    return {
      error: 'Uploaded file does not look like a Production Report.',
      code: 'REPORT_FORMAT_NOT_RECOGNIZED',
      rawTextPreview: normalized.slice(0, 1200),
    };
  }

  const report = normalizer.createEmptyReport();
  const confidence = {};

  if (isMaxiemWaterjetReport(normalized)) {
    extractHeaderFields(normalized, report, confidence);
    extractMaxiemWaterjetFields(normalized, report, confidence);
  } else {
    extractHeaderFields(normalized, report, confidence);
    extractMaterialFields(normalized, report, confidence);
    extractProductionFields(normalized, report, confidence);
    extractPricingFields(normalized, report, confidence);
  }

  const missing = normalizer.collectMissingRequired(report);
  const legacy = normalizer.toLegacyFields(report);
  const lowConfidenceFields = normalizer.collectLowConfidenceFields(confidence);

  if (missing.length > 0) {
    return {
      error: `Could not read ${missing.join(', ')} from production report. Confirm values below or upload a clearer PDF export.`,
      code: 'NO_PRODUCTION_DATA_FOUND',
      data: report,
      confidence,
      lowConfidenceFields,
      partial: legacy,
      rawTextPreview: normalized.slice(0, 1200),
    };
  }

  return {
    data: report,
    confidence,
    lowConfidenceFields,
    // Legacy shape for existing sync / cost calculation
    ...legacy,
    rawTextPreview: normalized.slice(0, 1200),
  };
}

async function extractTextFromFile(buffer, filename) {
  const ext = path.extname(String(filename || '')).toLowerCase();
  const kind = pdfExtractionService.sniffBufferKind(buffer);

  if (kind === 'pdf' || (kind === 'unknown' && ext === '.pdf')) {
    return pdfExtractionService.extractTextFromPdf(buffer);
  }

  if (
    ['png', 'jpg', 'webp', 'gif'].includes(kind)
    || ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.tif', '.tiff'].includes(ext)
  ) {
    return pdfExtractionService.extractTextFromImage(buffer);
  }

  const err = new Error(`Unsupported production report file type: ${ext || kind || 'unknown'}`);
  err.code = 'INVALID_FILE_TYPE';
  throw err;
}

async function parseProductionReportFile(buffer, filename) {
  try {
    let extraction = await extractTextFromFile(buffer, filename);
    let parsed = parseProductionReportText(extraction.text);

    const missingRequired = Boolean(parsed.error && parsed.code === 'NO_PRODUCTION_DATA_FOUND');
    const kind = pdfExtractionService.sniffBufferKind(buffer);
    if (missingRequired && kind === 'pdf' && !extraction.usedOcr) {
      extraction = await pdfExtractionService.extractTextFromPdf(buffer, { forceOcr: true });
      parsed = parseProductionReportText(extraction.text);
    }

    return {
      ...parsed,
      parsingMethod: extraction.method,
      rawText: extraction.text,
    };
  } catch (error) {
    return {
      error: error.message || 'Failed to read production report file.',
      code: error.code || 'PDF_EXTRACTION_FAILED',
    };
  }
}

/** @deprecated Kept for sync helpers that expect finalizeParsedFields */
function finalizeParsedFields(text) {
  const parsed = parseProductionReportText(text);
  if (parsed.error && parsed.partial) {
    return parsed.partial;
  }
  if (parsed.error) {
    return {};
  }
  return normalizer.toLegacyFields(parsed.data);
}

module.exports = {
  parseProductionReportText,
  parseProductionReportFile,
  finalizeParsedFields,
  normalizeOcrText: normalizer.normalizeOcrText,
  extractTextFromFile,
};
