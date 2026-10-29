const { MaterialMaster, MaterialSubCategory, JobCard, JobCardSubCategory } = require('../models');
const { Op } = require('sequelize');
const { sequelize } = require('../config/database');
const { validateMaterial, parsePositiveNumber } = require('../validations/material.validation');
const { generateSequentialCode } = require('../utils/codeHelpers');
const { isValidPositiveInteger } = require('../validations/customer.validation');

const SUB_CATEGORY_INCLUDE = {
  model: MaterialSubCategory,
  as: 'sub_categories',
  required: false,
  separate: true,
  order: [['name', 'ASC']],
};

function formatSubCategory(row) {
  const plain = row.get ? row.get({ plain: true }) : row;
  return {
    id: plain.id,
    material_id: plain.material_id,
    name: plain.name,
    is_active: plain.is_active !== false,
  };
}

function formatMaterial(row) {
  if (!row) return null;
  const plain = row.get ? row.get({ plain: true }) : row;
  return {
    ...plain,
    sub_categories: (plain.sub_categories || []).map(formatSubCategory),
  };
}

function normalizeSubCategoryInputs(raw) {
  const list = Array.isArray(raw) ? raw : [];
  const seen = new Set();
  const normalized = [];

  for (const item of list) {
    const name = String(item?.name || '').trim();
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) {
      throw new Error(`Duplicate sub-category "${name}"`);
    }
    seen.add(key);
    normalized.push({
      id: item?.id != null && item.id !== '' ? parseInt(item.id, 10) : null,
      name,
    });
  }

  return normalized;
}

async function syncSubCategories(material, incoming, { transaction } = {}) {
  const desired = normalizeSubCategoryInputs(incoming);
  const existing = await MaterialSubCategory.findAll({
    where: { material_id: material.id },
    transaction,
  });

  const existingById = new Map(existing.map((row) => [row.id, row]));
  const keepIds = new Set();

  for (const item of desired) {
    if (item.id) {
      const row = existingById.get(item.id);
      if (!row || row.material_id !== material.id) {
        throw new Error('Invalid sub-category for this material');
      }
      const clash = existing.find(
        (other) => other.id !== row.id && other.name.toLowerCase() === item.name.toLowerCase()
      );
      if (clash) {
        throw new Error(`Duplicate sub-category "${item.name}"`);
      }
      await row.update({ name: item.name, is_active: true }, { transaction });
      keepIds.add(row.id);
      continue;
    }

    const match = existing.find((row) => row.name.toLowerCase() === item.name.toLowerCase());
    if (match) {
      await match.update({ name: item.name, is_active: true }, { transaction });
      keepIds.add(match.id);
      continue;
    }

    const created = await MaterialSubCategory.create({
      material_id: material.id,
      name: item.name,
      is_active: true,
    }, { transaction });
    keepIds.add(created.id);
  }

  const removed = existing.filter((row) => !keepIds.has(row.id));
  for (const row of removed) {
    const inUseLegacy = await JobCard.count({
      where: { sub_material_id: row.id },
      transaction,
    });
    const inUseMulti = await JobCardSubCategory.count({
      where: { sub_category_id: row.id },
      transaction,
    });
    const inUse = inUseLegacy + inUseMulti;
    if (inUse > 0) {
      await row.update({ is_active: false }, { transaction });
    } else {
      await row.destroy({ transaction });
    }
  }
}

async function list({ search, page = 1, limit = 25 }) {
  const offset = (page - 1) * limit;
  const where = {};

  if (search) {
    where[Op.or] = [
      { material_name: { [Op.iLike]: `%${search}%` } },
      { material_code: { [Op.iLike]: `%${search}%` } },
    ];
  }

  const { count, rows } = await MaterialMaster.findAndCountAll({
    where,
    include: [SUB_CATEGORY_INCLUDE],
    limit: parseInt(limit, 10),
    offset: parseInt(offset, 10),
    order: [['material_name', 'ASC']],
    distinct: true,
  });

  return {
    total: count,
    page: parseInt(page, 10),
    limit: parseInt(limit, 10),
    materials: rows.map(formatMaterial),
  };
}

async function getById(id) {
  if (!isValidPositiveInteger(id)) {
    throw new Error('A valid material ID is required');
  }
  const material = await MaterialMaster.findByPk(parseInt(id, 10), {
    include: [SUB_CATEGORY_INCLUDE],
  });
  return formatMaterial(material);
}

async function create(data) {
  const errors = validateMaterial(data);
  if (errors.length > 0) {
    throw new Error(errors.join(', '));
  }

  const rateValue = (data.material_rate !== undefined && data.material_rate !== null && data.material_rate !== '')
    ? parsePositiveNumber(data.material_rate, 'Material rate').value
    : null;
  const density = parsePositiveNumber(data.density, 'Density');

  return sequelize.transaction(async (transaction) => {
    const material = await MaterialMaster.create({
      material_code: await generateSequentialCode(MaterialMaster, 'material_code', 'MAT'),
      material_name: data.material_name.trim(),
      material_rate: rateValue,
      density: density.value,
    }, { transaction });

    if (data.sub_categories !== undefined) {
      await syncSubCategories(material, data.sub_categories, { transaction });
    }

    await material.reload({ include: [SUB_CATEGORY_INCLUDE], transaction });
    return formatMaterial(material);
  });
}

async function update(id, data) {
  if (!isValidPositiveInteger(id)) {
    throw new Error('A valid material ID is required');
  }
  const material = await MaterialMaster.findByPk(parseInt(id, 10));
  if (!material) {
    return null;
  }

  const errors = validateMaterial(data, true);
  if (errors.length > 0) {
    throw new Error(errors.join(', '));
  }

  const updates = {};
  if (data.material_name !== undefined) updates.material_name = data.material_name.trim();
  if (data.material_rate !== undefined) {
    if (data.material_rate !== null && data.material_rate !== '') {
      const rate = parsePositiveNumber(data.material_rate, 'Material rate');
      if (rate.error) throw new Error(rate.error);
      updates.material_rate = rate.value;
    } else {
      updates.material_rate = null;
    }
  }
  if (data.density !== undefined) {
    const density = parsePositiveNumber(data.density, 'Density');
    if (density.error) throw new Error(density.error);
    updates.density = density.value;
  }

  return sequelize.transaction(async (transaction) => {
    await material.update(updates, { transaction });
    if (data.sub_categories !== undefined) {
      await syncSubCategories(material, data.sub_categories, { transaction });
    }
    await material.reload({ include: [SUB_CATEGORY_INCLUDE], transaction });
    return formatMaterial(material);
  });
}

async function deleteById(id) {
  if (!isValidPositiveInteger(id)) {
    throw new Error('A valid material ID is required');
  }
  const material = await MaterialMaster.findByPk(parseInt(id, 10));
  if (!material) {
    return null;
  }
  await material.destroy();
  return material;
}

module.exports = {
  list,
  getById,
  create,
  update,
  deleteById,
};
