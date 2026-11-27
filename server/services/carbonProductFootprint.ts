/**
 * Product carbon footprint — CBAM readiness / ISO 14067 lite.
 *
 * Calcula la huella de carbono por unidad funcional de un producto a partir
 * de product_footprint_items (materiales, electricidad, proceso, transporte).
 *
 * Reglas de honestidad:
 *  - Ítems no eléctricos EXIGEN factor snapshot (emission_factor_kg_co2e_per_unit
 *    + source + methodology) — sin factor no se puede declarar el ítem.
 *  - Ítems 'electricity': el location-based se calcula SIEMPRE con el factor
 *    de red regional vigente (misma fuente que el Scope 2 del inventario).
 *    El market-based usa el factor declarado en el ítem (instrumento
 *    contractual tipo REC); si no hay factor declarado, market = location
 *    y se reporta methodology 'no_contractual_instruments_declared'.
 *  - Nunca se declara "CBAM-compliant": el output es un inventario por
 *    unidad funcional con metodología explícita; la declaración aduanera
 *    es responsabilidad del declarant.
 */

import { supabaseAdmin } from './supabaseClient.js';
import { getEmissionFactor } from './emissionFactors.js';
import { countryToRegion } from './carbonOrgReport.js';

const CBAM_CATEGORIES = new Set([
  'cement',
  'steel',
  'aluminium',
  'fertilisers',
  'electricity',
  'hydrogen',
  'other',
]);

const ITEM_TYPES = new Set(['material', 'electricity', 'process', 'transport', 'other']);
const SCOPE_CLASSES = new Set(['direct', 'indirect_electricity', 'precursor', 'other']);

// Unidades funcionales expresables en toneladas (para embedded emissions/t)
const MASS_TO_TONNE: Record<string, number> = {
  kg: 0.001,
  g: 0.000001,
  t: 1,
  tonne: 1,
  ton: 1,
};

export async function createProductDefinition(
  orgId: string,
  input: {
    name: string;
    sku?: string;
    functional_unit?: string;
    cbam_goods_category?: string;
    country_of_production?: string;
    declared_output_quantity?: number;
    declared_output_unit?: string;
    notes?: string;
  },
  userId: string
) {
  if (!input.name || typeof input.name !== 'string' || input.name.trim().length === 0) {
    throw new Error('INVALID_NAME');
  }
  if (input.cbam_goods_category && !CBAM_CATEGORIES.has(input.cbam_goods_category)) {
    throw new Error('INVALID_CBAM_CATEGORY');
  }
  const { data, error } = await supabaseAdmin
    .from('product_definitions')
    .insert({
      organization_id: orgId,
      name: input.name.trim(),
      sku: input.sku || null,
      functional_unit: input.functional_unit || 'unit',
      cbam_goods_category: input.cbam_goods_category || null,
      country_of_production: input.country_of_production || null,
      declared_output_quantity:
        input.declared_output_quantity != null ? Number(input.declared_output_quantity) : null,
      declared_output_unit: input.declared_output_unit || null,
      notes: input.notes || null,
      created_by: userId,
    })
    .select()
    .single();
  if (error) throw new Error(`PRODUCT_INSERT_FAILED: ${error.message}`);
  return data;
}

export async function listProductDefinitions(orgId: string) {
  const { data, error } = await supabaseAdmin
    .from('product_definitions')
    .select('*')
    .eq('organization_id', orgId)
    .order('created_at', { ascending: false });
  if (error) throw new Error(`PRODUCT_LIST_FAILED: ${error.message}`);
  return data || [];
}

export async function getProductDefinition(orgId: string, productId: string) {
  const { data, error } = await supabaseAdmin
    .from('product_definitions')
    .select('*')
    .eq('id', productId)
    .eq('organization_id', orgId)
    .maybeSingle();
  if (error) throw new Error(`PRODUCT_LOOKUP_FAILED: ${error.message}`);
  return data;
}

export async function addFootprintItem(
  orgId: string,
  productId: string,
  input: {
    item_type: string;
    scope_class?: string;
    description: string;
    quantity_per_functional_unit: number;
    unit: string;
    emission_factor_kg_co2e_per_unit?: number;
    factor_source?: string;
    factor_methodology?: string;
    notes?: string;
  },
  userId: string
) {
  const product = await getProductDefinition(orgId, productId);
  if (!product) throw new Error('PRODUCT_NOT_FOUND');

  if (!ITEM_TYPES.has(input.item_type)) throw new Error('INVALID_ITEM_TYPE');
  const scopeClass = input.scope_class || 'other';
  if (!SCOPE_CLASSES.has(scopeClass)) throw new Error('INVALID_SCOPE_CLASS');
  if (!input.description || typeof input.description !== 'string') {
    throw new Error('INVALID_DESCRIPTION');
  }
  if (!Number.isFinite(Number(input.quantity_per_functional_unit))) {
    throw new Error('INVALID_QUANTITY');
  }

  const isElectricity = input.item_type === 'electricity';
  // Ítems no eléctricos: el factor es obligatorio (no hay fallback live).
  // Electricidad: el factor declarado es OPCIONAL — si existe se usa como
  // market-based (instrumento contractual); location-based siempre usa la
  // red regional vigente.
  if (!isElectricity) {
    if (
      input.emission_factor_kg_co2e_per_unit == null ||
      !Number.isFinite(Number(input.emission_factor_kg_co2e_per_unit))
    ) {
      throw new Error('FACTOR_REQUIRED_FOR_NON_ELECTRICITY_ITEM');
    }
    if (!input.factor_source) throw new Error('FACTOR_SOURCE_REQUIRED');
  }

  const { data, error } = await supabaseAdmin
    .from('product_footprint_items')
    .insert({
      product_id: productId,
      organization_id: orgId,
      item_type: input.item_type,
      scope_class: isElectricity ? 'indirect_electricity' : scopeClass,
      description: input.description.trim(),
      quantity_per_functional_unit: Number(input.quantity_per_functional_unit),
      unit: input.unit,
      emission_factor_kg_co2e_per_unit:
        input.emission_factor_kg_co2e_per_unit != null
          ? Number(input.emission_factor_kg_co2e_per_unit)
          : null,
      factor_source: input.factor_source || null,
      factor_methodology: input.factor_methodology || null,
      notes: input.notes || null,
      created_by: userId,
    })
    .select()
    .single();
  if (error) throw new Error(`ITEM_INSERT_FAILED: ${error.message}`);
  return data;
}

export async function listFootprintItems(orgId: string, productId: string) {
  const product = await getProductDefinition(orgId, productId);
  if (!product) throw new Error('PRODUCT_NOT_FOUND');
  const { data, error } = await supabaseAdmin
    .from('product_footprint_items')
    .select('*')
    .eq('product_id', productId)
    .eq('organization_id', orgId)
    .order('created_at', { ascending: true });
  if (error) throw new Error(`ITEM_LIST_FAILED: ${error.message}`);
  return data || [];
}

// ─── Cálculo del footprint ───────────────────────────────────────────────────

export async function buildProductFootprint(orgId: string, productId: string) {
  const product = await getProductDefinition(orgId, productId);
  if (!product) return null;

  const items = await listFootprintItems(orgId, productId);

  const region = countryToRegion(
    (await supabaseAdmin.from('organizations').select('country').eq('id', orgId).maybeSingle()).data
      ?.country
  );
  const grid = await getEmissionFactor(region);

  let locationKg = 0;
  let marketKg = 0;
  const byScopeClass: Record<string, { location_kg: number; market_kg: number }> = {};
  const byItemType: Record<string, { location_kg: number; market_kg: number }> = {};
  const itemRows: any[] = [];
  let electricityKwh = 0;
  let electricityWithContractualFactor = 0;

  for (const item of items as any[]) {
    const qty = Number(item.quantity_per_functional_unit);
    const isElectricity = item.item_type === 'electricity' && item.unit === 'kwh';

    let locFactor: number;
    let mktFactor: number;
    let methodology: string;

    if (isElectricity) {
      electricityKwh += qty;
      locFactor = grid.factor_kg_co2e_per_kwh;
      if (item.emission_factor_kg_co2e_per_unit != null) {
        // Factor declarado en el ítem = factor contractual market-based
        // (p.ej. 0 si la electricidad está cubierta por RECs vigentes).
        mktFactor = Number(item.emission_factor_kg_co2e_per_unit);
        electricityWithContractualFactor++;
        methodology = item.factor_methodology || 'contractual_instrument_declared';
      } else {
        mktFactor = locFactor;
        methodology = 'no_contractual_instruments_declared';
      }
    } else {
      locFactor = Number(item.emission_factor_kg_co2e_per_unit);
      mktFactor = locFactor;
      methodology = item.factor_methodology || 'declared_factor';
    }

    const locItemKg = qty * locFactor;
    const mktItemKg = qty * mktFactor;
    locationKg += locItemKg;
    marketKg += mktItemKg;

    for (const [bucket, key] of [
      [byScopeClass, item.scope_class],
      [byItemType, item.item_type],
    ] as const) {
      bucket[key] = bucket[key] || { location_kg: 0, market_kg: 0 };
      bucket[key].location_kg += locItemKg;
      bucket[key].market_kg += mktItemKg;
    }

    itemRows.push({
      id: item.id,
      item_type: item.item_type,
      scope_class: item.scope_class,
      description: item.description,
      quantity_per_functional_unit: qty,
      unit: item.unit,
      factor_location_kg_co2e_per_unit: locFactor,
      factor_market_kg_co2e_per_unit: mktFactor,
      factor_source: isElectricity ? grid.source : item.factor_source,
      methodology,
      co2e_location_kg: locItemKg,
      co2e_market_kg: mktItemKg,
    });
  }

  const fu = product.functional_unit || 'unit';
  const fuTonnes = MASS_TO_TONNE[fu.toLowerCase()];

  return {
    product: {
      id: product.id,
      name: product.name,
      sku: product.sku,
      functional_unit: fu,
      cbam_goods_category: product.cbam_goods_category,
      country_of_production: product.country_of_production,
      declared_output: product.declared_output_quantity
        ? {
            quantity: Number(product.declared_output_quantity),
            unit: product.declared_output_unit,
          }
        : null,
    },
    grid_region: region,
    grid_factor_source: grid.source,
    items_count: items.length,
    emissions_kg_co2e_per_functional_unit: {
      location_based: locationKg,
      market_based: marketKg,
      unit: `kg_co2e_per_${fu}`,
    },
    embedded_emissions_kg_co2e_per_tonne:
      fuTonnes != null
        ? { location_based: locationKg / fuTonnes, market_based: marketKg / fuTonnes }
        : null,
    breakdown: {
      by_scope_class: byScopeClass,
      by_item_type: byItemType,
    },
    electricity: {
      kwh_per_functional_unit: electricityKwh,
      items_with_contractual_factor: electricityWithContractualFactor,
      note:
        electricityKwh > 0 &&
        electricityWithContractualFactor <
          items.filter((i: any) => i.item_type === 'electricity' && i.unit === 'kwh').length
          ? 'Parte de la electricidad no declara instrumento contractual: market-based = location-based para esos ítems.'
          : undefined,
    },
    items: itemRows,
    data_quality: {
      methodology:
        'ISO 14067 lite — inventario por unidad funcional con factores snapshot; no es verificación third-party ni declaración CBAM.',
      verified: false,
      attestation_endpoint: `/api/carbon/org/${orgId}/products/${productId}/attest`,
    },
    generated_at: new Date().toISOString(),
  };
}
