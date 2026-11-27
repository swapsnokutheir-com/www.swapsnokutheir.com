import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SIZE_GUIDE_PROFILES,
  buildMergedProfileRows,
  cmToInches,
  findRecommendedSize,
  formatMeasurementValue,
  getCellDisplayValue,
  inchesToCm,
  resolveSizeGuideCategory,
} from '../src/data/sizeGuides.ts';

test('unit conversions inches <-> cm handle single values and ranges cleanly', () => {
  assert.equal(inchesToCm(40), 101.6);
  assert.equal(cmToInches(101.6), 40);
  assert.equal(formatMeasurementValue('38', 'in', 'cm'), '96.5');
  assert.equal(formatMeasurementValue('104-110', 'cm', 'in'), '40.9–43.3');
  assert.equal(formatMeasurementValue('25.4', 'cm', 'in'), '10');
});

test('category resolution maps all storefront categories accurately', () => {
  assert.equal(resolveSizeGuideCategory("Men's T-shirts", 'men'), 'tops');
  assert.equal(resolveSizeGuideCategory('Shirts', 'men'), 'tops');
  assert.equal(resolveSizeGuideCategory('Jackets', 'men'), 'outerwear');
  assert.equal(resolveSizeGuideCategory('Hoodies', 'men'), 'outerwear');
  assert.equal(resolveSizeGuideCategory('Traditional wear', 'men'), 'traditional');
  assert.equal(resolveSizeGuideCategory('Trousers', 'men'), 'bottoms');
  assert.equal(resolveSizeGuideCategory('Chinos', 'men'), 'bottoms');
  assert.equal(resolveSizeGuideCategory('Jeans', 'men'), 'bottoms');
  assert.equal(resolveSizeGuideCategory("Men's accessories", 'men'), 'accessories');
  assert.equal(resolveSizeGuideCategory('Shoes and lifestyle products', 'men'), 'footwear');
  assert.equal(resolveSizeGuideCategory('Signature Editions', 'women'), 'women');
  assert.equal(resolveSizeGuideCategory('Junior Heritage', 'kids'), 'kids');
});

test('DB chart merging preserves international columns and respects SKU values for matching categories', () => {
  const topsProfile = SIZE_GUIDE_PROFILES.tops;
  const dbRows = buildMergedProfileRows(topsProfile, true, {
    unit: 'inches',
    rows: [{ size: 'M', chest: '41', length: '28.5', shoulder: '18' }],
  });
  assert.equal(dbRows.length, 1);
  assert.equal(dbRows[0].values.chest, '41');
  assert.equal(dbRows[0].values.intl, 'US 38 · EU 48');

  // Accessories and Kids intentionally retain genuine category-specific specs instead of reused DB templates
  const beltRows = buildMergedProfileRows(SIZE_GUIDE_PROFILES.accessories, true, {
    unit: 'inches',
    rows: [{ size: '30', waist: '30', inseam: '30.5', thigh: '23' }],
  });
  assert.equal(beltRows[0].values.centerHole, '32');
  assert.equal(beltRows[0].values.pantWaist, '30');
});

test('footwear and tops cell display & fit finder recommend accurate sizes', () => {
  const shoeProfile = SIZE_GUIDE_PROFILES.footwear;
  const footCol = shoeProfile.columns.find((c) => c.key === 'foot_cm')!;
  assert.equal(getCellDisplayValue(footCol, shoeProfile.rows[0], 'cm'), '25.4');
  assert.equal(getCellDisplayValue(footCol, shoeProfile.rows[0], 'in'), '10');

  const shoeMatch = findRecommendedSize(shoeProfile, shoeProfile.rows, 26.7, 'cm');
  assert.equal(shoeMatch?.recommendedSize, '42 (UK 8)');

  const topsProfile = SIZE_GUIDE_PROFILES.tops;
  const chestMatch = findRecommendedSize(topsProfile, topsProfile.rows, 106.7, 'cm');
  assert.equal(chestMatch?.recommendedSize, 'L');
});
