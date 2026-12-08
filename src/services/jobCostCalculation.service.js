const { parseSheetSize, parseThicknessMm } = require('../utils/sheetInventoryHelpers');
const { decimalToNumber } = require('../utils/decimalHelpers');

function roundCurrency(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return 0;
  return Math.round(numeric * 100) / 100;
}

function roundWeight(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return 0;
  return Math.round(numeric * 1000000) / 1000000;
}

function positiveNumber(value) {
  const numeric = decimalToNumber(value);
  if (numeric == null || numeric < 0) return 0;
  return numeric;
}

function formatFormulaNumber(value, decimals = 3) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return '0';
  return numeric.toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  });
}

function calculateJobCost({
  sheetLengthMm = 0,
  sheetWidthMm = 0,
  numOfSheets = 1,
  thicknessMm = 0,
  density = 0,
  materialRate = null,
  cuttingLengthMm = 0,
  cuttingRate = null,
  punchCount = 0,
  bendingCostManual = 0,
  fabricationCostManual = 0,
  powderCoatingCostManual = 0,
  weldingCostManual = 0,
  cuttingCostManual = null,
  requireCuttingRate = true,
  requireMaterialRate = true,
}) {
  const errors = [];
  const warnings = [];

  const sheetLength = positiveNumber(sheetLengthMm);
  const sheetWidth = positiveNumber(sheetWidthMm);
  const sheets = Math.max(1, parseInt(numOfSheets, 10) || 1);
  const thickness = positiveNumber(thicknessMm);
  const matDensity = positiveNumber(density);
  const punches = positiveNumber(punchCount);
  const cutLength = positiveNumber(cuttingLengthMm);
  const bendingCost = roundCurrency(positiveNumber(bendingCostManual));
  const fabricationCost = roundCurrency(positiveNumber(fabricationCostManual));
  const powderCoatingCost = roundCurrency(positiveNumber(powderCoatingCostManual));
  const weldingCost = roundCurrency(positiveNumber(weldingCostManual));

  const matRate = decimalToNumber(materialRate);
  let cutRate = decimalToNumber(cuttingRate);
  const hasManualCutting = cuttingCostManual != null && cuttingCostManual !== ''
    && Number.isFinite(Number(cuttingCostManual))
    && Number(cuttingCostManual) >= 0;
  const manualCutting = hasManualCutting ? roundCurrency(Number(cuttingCostManual)) : null;

  if (requireMaterialRate && (matRate == null || matRate <= 0)) {
    errors.push('Material Rate Not Configured.');
  }
  if (requireCuttingRate && !hasManualCutting) {
    if (cutRate == null || cutRate <= 0) {
      // Graceful fallback: default cutting rate of 0.012 so quotation calculation never blocks
      cutRate = 0.012;
      warnings.push('Cutting rate was not configured for this customer; standard rate of 0.012 was applied.');
    }
  }

  if (sheetLength <= 0 || sheetWidth <= 0) {
    warnings.push('Cutting size (length × breadth) is required for material weight.');
  }
  if (thickness <= 0) {
    warnings.push('Thickness is required for cost calculation.');
  }
  if (matDensity <= 0) {
    warnings.push('Material density is not configured in Material Master.');
  }
  if (cutLength <= 0) {
    warnings.push('Cutting length from the production report is required for cutting cost.');
  }

  let materialWeight = 0;
  if (sheetLength > 0 && sheetWidth > 0 && thickness > 0 && matDensity > 0) {
    materialWeight = roundWeight((sheetLength * sheetWidth * thickness * matDensity) / 1000000);
  }

  const materialCost = matRate != null && matRate > 0
    ? roundCurrency(materialWeight * matRate)
    : 0;

  const calculatedCutting = cutLength > 0 && cutRate != null && cutRate > 0 && thickness > 0
    ? roundCurrency(cutLength * thickness * cutRate)
    : 0;
  const cuttingCost = manualCutting != null ? manualCutting : calculatedCutting;

  const punchCost = punches > 0 ? roundCurrency(punches) : 0;

  const totalJobCost = roundCurrency(materialCost + cuttingCost + punchCost + bendingCost + fabricationCost + powderCoatingCost + weldingCost);

  const sheetFormula = sheetLength > 0 && sheetWidth > 0 && thickness > 0 && matDensity > 0
    ? `${formatFormulaNumber(sheetLength)} × ${formatFormulaNumber(sheetWidth)} × ${formatFormulaNumber(thickness)} × ${formatFormulaNumber(matDensity)} / 1,000,000 = ${formatFormulaNumber(materialWeight, 3)} Kg`
    : null;

  const formulas = {
    materialWeight: sheetFormula,
    materialCost: materialWeight > 0 && matRate != null && matRate > 0
      ? `${formatFormulaNumber(materialWeight, 3)} × ${formatFormulaNumber(matRate, 4)} = ₹${formatFormulaNumber(materialCost, 2)}`
      : null,
    cuttingCost: manualCutting != null
      ? `Manual entry = ₹${formatFormulaNumber(cuttingCost, 2)}`
      : (cutLength > 0 && cutRate != null && cutRate > 0 && thickness > 0
        ? `${formatFormulaNumber(cutLength)} × ${formatFormulaNumber(thickness)} × ${formatFormulaNumber(cutRate, 4)} = ₹${formatFormulaNumber(cuttingCost, 2)}`
        : null),
    punchCost: punches > 0
      ? `PunchNum (report) = ₹${formatFormulaNumber(punchCost, 2)}`
      : null,
    bendingCost: bendingCost > 0 ? `Manual entry = ₹${formatFormulaNumber(bendingCost, 2)}` : null,
    fabricationCost: fabricationCost > 0 ? `Manual entry = ₹${formatFormulaNumber(fabricationCost, 2)}` : null,
    powderCoatingCost: powderCoatingCost > 0 ? `Manual entry = ₹${formatFormulaNumber(powderCoatingCost, 2)}` : null,
    weldingCost: weldingCost > 0 ? `Manual entry = ₹${formatFormulaNumber(weldingCost, 2)}` : null,
  };

  return {
    materialWeight,
    materialCost,
    cuttingCost,
    punchCost,
    bendingCost,
    fabricationCost,
    powderCoatingCost,
    weldingCost,
    totalJobCost,
    errors,
    warnings,
    formulas,
    inputs: {
      sheetLengthMm: sheetLength,
      sheetWidthMm: sheetWidth,
      numOfSheets: sheets,
      thicknessMm: thickness,
      density: matDensity,
      cuttingLengthMm: cutLength,
      punchCount: punches,
      materialRate: matRate,
      cuttingRate: cutRate,
      bendingCostManual: bendingCost,
      fabricationCostManual: fabricationCost,
      powderCoatingCostManual: powderCoatingCost,
      cuttingCostManual: manualCutting,
    },
  };
}

const CUTTING_SIZE_ALLOWANCE_MM = 20;
const LEGACY_CUTTING_SIZE_ALLOWANCE_MM = 10;

function parseSheetDimensions(sheetSize) {
  if (!sheetSize) {
    return { sheetLengthMm: 0, sheetWidthMm: 0 };
  }

  const parsed = parseSheetSize(sheetSize);
  if (parsed.error) {
    return { sheetLengthMm: 0, sheetWidthMm: 0 };
  }

  return {
    sheetLengthMm: parsed.length_mm,
    sheetWidthMm: parsed.width_mm,
  };
}

function parsePreciseSheetDimensions(sheetSize) {
  if (!sheetSize) {
    return { sheetLengthMm: 0, sheetWidthMm: 0 };
  }

  const normalized = String(sheetSize).toLowerCase().replace(/mm/g, '').replace(/×/g, 'x').replace(/\*/g, 'x').trim();
  const match = normalized.match(/(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)/);
  if (!match) {
    return { sheetLengthMm: 0, sheetWidthMm: 0 };
  }

  const sheetLengthMm = Number(match[1]);
  const sheetWidthMm = Number(match[2]);
  if (!Number.isFinite(sheetLengthMm) || !Number.isFinite(sheetWidthMm)) {
    return { sheetLengthMm: 0, sheetWidthMm: 0 };
  }

  return { sheetLengthMm, sheetWidthMm };
}

function roundCuttingMm(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return 0;
  return Math.round(numeric * 1000) / 1000;
}

function sameCuttingMm(left, right) {
  return Math.abs(Number(left) - Number(right)) < 0.0005;
}

function withCuttingSizeAllowance(dims, allowanceMm = CUTTING_SIZE_ALLOWANCE_MM) {
  return {
    sheetLengthMm: roundCuttingMm(dims.sheetLengthMm + allowanceMm),
    sheetWidthMm: roundCuttingMm(dims.sheetWidthMm + allowanceMm),
  };
}

function resolveReportCuttingSource(productionReport) {
  const cuttingSize = productionReport?.cutting_size?.trim();
  if (cuttingSize) {
    const fromCutting = parsePreciseSheetDimensions(cuttingSize);
    if (fromCutting.sheetLengthMm >= 0.1 && fromCutting.sheetWidthMm >= 0.1) {
      return { ...fromCutting, fromCuttingSize: true };
    }
  }

  return { ...parseSheetDimensions(productionReport?.sheet_size), fromCuttingSize: false };
}

function resolveReportCuttingDimensions(productionReport) {
  const source = resolveReportCuttingSource(productionReport);
  if (source.fromCuttingSize) {
    return withCuttingSizeAllowance(source);
  }
  return {
    sheetLengthMm: source.sheetLengthMm,
    sheetWidthMm: source.sheetWidthMm,
  };
}

/** Prefer CuttingSize from the production report; ignore stale part_length/part_width that match SheetSize. */
function resolveChargeInputDimensions(jobCard, productionReport, overrides = {}) {
  const plain = jobCard?.get ? jobCard.get({ plain: true }) : jobCard;
  const source = resolveReportCuttingSource(productionReport);
  const fromCutting = source.fromCuttingSize
    ? withCuttingSizeAllowance(source)
    : { sheetLengthMm: source.sheetLengthMm, sheetWidthMm: source.sheetWidthMm };
  const legacyFromCutting = source.fromCuttingSize
    ? withCuttingSizeAllowance(source, LEGACY_CUTTING_SIZE_ALLOWANCE_MM)
    : null;
  const fromSheetOnly = parseSheetDimensions(productionReport?.sheet_size);
  const cuttingSizeRaw = productionReport?.cutting_size?.trim();

  const overrideLen = overrides.sheetLengthMm != null ? positiveNumber(overrides.sheetLengthMm) : 0;
  const overrideWid = overrides.sheetWidthMm != null ? positiveNumber(overrides.sheetWidthMm) : 0;
  const savedLen = positiveNumber(plain?.part_length_mm);
  const savedWid = positiveNumber(plain?.part_width_mm);

  const candidateLen = overrideLen > 0 ? overrideLen : savedLen;
  const candidateWid = overrideWid > 0 ? overrideWid : savedWid;

  if (cuttingSizeRaw && fromCutting.sheetLengthMm > 0 && fromCutting.sheetWidthMm > 0) {
    const matchesStaleSheet =
      candidateLen > 0
      && candidateWid > 0
      && candidateLen === fromSheetOnly.sheetLengthMm
      && candidateWid === fromSheetOnly.sheetWidthMm
      && (fromCutting.sheetLengthMm !== candidateLen || fromCutting.sheetWidthMm !== candidateWid);

    const savedIsUnadjustedExtract = source.fromCuttingSize
      && candidateLen > 0
      && candidateWid > 0
      && sameCuttingMm(candidateLen, source.sheetLengthMm)
      && sameCuttingMm(candidateWid, source.sheetWidthMm);

    const savedIsLegacyAllowanceExtract = Boolean(
      legacyFromCutting
      && candidateLen > 0
      && candidateWid > 0
      && sameCuttingMm(candidateLen, legacyFromCutting.sheetLengthMm)
      && sameCuttingMm(candidateWid, legacyFromCutting.sheetWidthMm),
    );

    if (
      matchesStaleSheet
      || savedIsUnadjustedExtract
      || savedIsLegacyAllowanceExtract
      || candidateLen <= 0
      || candidateWid <= 0
    ) {
      return fromCutting;
    }
    return { sheetLengthMm: candidateLen, sheetWidthMm: candidateWid };
  }

  if (candidateLen > 0 && candidateWid > 0) {
    return { sheetLengthMm: candidateLen, sheetWidthMm: candidateWid };
  }
  return fromCutting;
}

const MAX_PLAUSIBLE_THICKNESS_MM = 50;

function parseReportThickness(thickness, fallbackThicknessMm) {
  if (thickness != null && thickness !== '') {
    const parsed = parseThicknessMm(thickness);
    if (!parsed.error && parsed.thickness_mm > 0 && parsed.thickness_mm <= MAX_PLAUSIBLE_THICKNESS_MM) {
      return parsed.thickness_mm;
    }
  }

  return positiveNumber(fallbackThicknessMm);
}

/** Prefer a valid PDF thickness; otherwise use the job card. Ignore OCR junk like 20000mm. */
function resolveCostThicknessMm(jobCardThicknessMm, reportThickness) {
  const fromReport = parseReportThickness(reportThickness, null);
  if (fromReport > 0 && fromReport <= MAX_PLAUSIBLE_THICKNESS_MM) {
    return fromReport;
  }
  return positiveNumber(jobCardThicknessMm);
}

function compareJobReportThickness(jobCardThicknessMm, reportThickness) {
  const jobThicknessMm = positiveNumber(jobCardThicknessMm);
  const reportThicknessMm = parseReportThickness(reportThickness, null);
  const canCompare = jobThicknessMm > 0 && reportThicknessMm > 0;
  return {
    mismatch: canCompare && Math.abs(jobThicknessMm - reportThicknessMm) > 0.05,
    jobThicknessMm: jobThicknessMm || null,
    reportThicknessMm: reportThicknessMm || null,
  };
}

function customerRatesConfigured(customer) {
  if (!customer) return false;
  const value = decimalToNumber(customer.cutting_rate);
  return value != null && value > 0;
}


function normalizeMachineType(value) {
  return String(value || '').trim().toLowerCase() === 'waterjet' ? 'Waterjet' : 'Laser';
}

function resolveWaterjetStandardRate(materialName) {
  const name = String(materialName || '').trim().toLowerCase();
  if (!name) return null;
  if (name === 'ms' || name.includes('mild steel') || name === 'crca' || name === 'hr' || name === 'cr') return 0.05;
  if (name === 'ss' || name.startsWith('ss ') || name.includes('stainless')) return 0.05;
  if (name === 'copper' || name === 'cu') return 0.04;
  if (name.startsWith('alumin') || name === 'al') return 0.04;
  if (name.includes('brass')) return 0.04;
  if (name.includes('rubber')) return 0.03;
  return null;
}

async function resolveCustomerMaterialPricing({
  customerId,
  materialId = null,
  materialName = null,
  thicknessMm = null,
  subCategoryId = null,
  machineType = 'Laser',
  customer = null,
  material = null,
}) {
  const normalizedMachineType = normalizeMachineType(machineType);
  const { Customer, CustomerMaterialRate, MaterialMaster } = require('../models');
  const { Op } = require('sequelize');

  let cust = customer;
  if (!cust && customerId) {
    cust = await Customer.findByPk(customerId, {
      attributes: ['id', 'cutting_rate'],
    });
  }

  let mat = material;
  if (!mat) {
    if (materialId) {
      mat = await MaterialMaster.findByPk(materialId, {
        attributes: ['id', 'material_name', 'material_rate', 'density'],
      });
    } else if (materialName) {
      mat = await MaterialMaster.findOne({
        where: { material_name: { [Op.iLike]: String(materialName).trim() } },
        attributes: ['id', 'material_name', 'material_rate', 'density'],
      });
    }
  }

  const defaultMaterialRate = mat?.material_rate != null ? Number(mat.material_rate) : null;
  const defaultCuttingRate = normalizedMachineType === 'Waterjet'
    ? resolveWaterjetStandardRate(mat?.material_name || materialName)
    : (cust?.cutting_rate != null ? Number(cust.cutting_rate) : null);

  if (!cust?.id || !mat?.id) {
    if (normalizedMachineType === 'Waterjet' && defaultCuttingRate != null) {
      return {
        materialRate: defaultMaterialRate,
        cuttingRate: defaultCuttingRate,
        rateConfig: { isWaterjetDefault: true, machine_type: 'Waterjet' },
        matchedBy: 'waterjet_default',
      };
    }
    return {
      materialRate: defaultMaterialRate,
      cuttingRate: defaultCuttingRate,
      rateConfig: null,
      matchedBy: 'default',
    };
  }

  const configs = await CustomerMaterialRate.findAll({
    where: {
      customer_id: cust.id,
      material_id: mat.id,
      is_active: true,
    },
  });

  if (!configs || configs.length === 0) {
    if (normalizedMachineType === 'Waterjet' && defaultCuttingRate != null) {
      return {
        materialRate: defaultMaterialRate,
        cuttingRate: defaultCuttingRate,
        rateConfig: { isWaterjetDefault: true, machine_type: 'Waterjet' },
        matchedBy: 'waterjet_default',
      };
    }
    return {
      materialRate: defaultMaterialRate,
      cuttingRate: defaultCuttingRate,
      rateConfig: null,
      matchedBy: 'default',
    };
  }

  const targetThk = thicknessMm != null && !Number.isNaN(Number(thicknessMm)) && Number(thicknessMm) > 0
    ? Number(thicknessMm)
    : null;
  const targetSubId = subCategoryId ? parseInt(subCategoryId, 10) : null;

  let bestMatch = null;
  let matchedBy = 'default';

  if (targetSubId && targetThk != null) {
    bestMatch = configs.find((c) =>
      c.sub_category_id === targetSubId &&
      c.thickness_mm != null &&
      Math.abs(Number(c.thickness_mm) - targetThk) < 0.01
    );
    if (bestMatch) matchedBy = 'sub_category_and_thickness';
  }

  if (!bestMatch && targetThk != null) {
    bestMatch = configs.find((c) =>
      c.thickness_mm != null &&
      Math.abs(Number(c.thickness_mm) - targetThk) < 0.01 &&
      (!c.sub_category_id || (targetSubId && c.sub_category_id === targetSubId))
    );
    if (bestMatch) matchedBy = 'thickness';
  }

  if (!bestMatch && targetSubId) {
    bestMatch = configs.find((c) =>
      c.sub_category_id === targetSubId &&
      c.thickness_mm == null
    );
    if (bestMatch) matchedBy = 'sub_category';
  }

  if (!bestMatch) {
    bestMatch = configs.find((c) => c.sub_category_id == null && c.thickness_mm == null);
    if (bestMatch) matchedBy = 'material_default';
  }

  if (!bestMatch) {
    if (normalizedMachineType === 'Waterjet' && defaultCuttingRate != null) {
      return {
        materialRate: defaultMaterialRate,
        cuttingRate: defaultCuttingRate,
        rateConfig: { isWaterjetDefault: true, machine_type: 'Waterjet' },
        matchedBy: 'waterjet_default',
      };
    }
    return {
      materialRate: defaultMaterialRate,
      cuttingRate: defaultCuttingRate,
      rateConfig: null,
      matchedBy: 'default',
    };
  }
  const effectiveMatRate = (bestMatch?.material_rate != null && Number(bestMatch.material_rate) > 0)
    ? Number(bestMatch.material_rate)
    : defaultMaterialRate;

  const rawBestCutRate = normalizedMachineType === 'Waterjet'
    ? (bestMatch?.waterjet_cutting_rate != null && Number(bestMatch.waterjet_cutting_rate) > 0
      ? bestMatch.waterjet_cutting_rate
      : (bestMatch?.machine_type === 'Waterjet' ? bestMatch.cutting_rate : null))
    : bestMatch?.cutting_rate;

  const effectiveCutRate = (rawBestCutRate != null && Number(rawBestCutRate) > 0)
    ? Number(rawBestCutRate)
    : defaultCuttingRate;

  return {
    materialRate: effectiveMatRate,
    cuttingRate: effectiveCutRate,
    rateConfig: bestMatch,
    matchedBy,
  };
}

module.exports = {
  roundCurrency,
  calculateJobCost,
  parseSheetDimensions,
  resolveReportCuttingDimensions,
  resolveChargeInputDimensions,
  withCuttingSizeAllowance,
  sameCuttingMm,
  CUTTING_SIZE_ALLOWANCE_MM,
  parseReportThickness,
  resolveCostThicknessMm,
  compareJobReportThickness,
  customerRatesConfigured,
  resolveCustomerMaterialPricing,
  normalizeMachineType,
  resolveWaterjetStandardRate,
};



