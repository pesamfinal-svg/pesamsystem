import { adminDb } from '@/lib/firebase/admin';

export interface EquipmentCatalogItem {
  id: string;
  source: 'INVENTORY' | 'VEHICLE';
  label: string;
  name: string;
  code: string | null;
  category: string | null;
  on_this_site: boolean;
}

export async function loadEquipmentCatalog(siteId?: string | null): Promise<EquipmentCatalogItem[]> {
  const cleanSiteId = (siteId || '').trim();

  const [invSnap, vehSnap] = await Promise.all([
    adminDb.collection('inventory').get(),
    adminDb.collection('vehicles').get(),
  ]);

  const inventoryItems: EquipmentCatalogItem[] = [];
  for (const doc of invSnap.docs) {
    const data = doc.data() as Record<string, unknown>;
    const type = typeof data.type === 'string' ? data.type : '';
    const invNo = typeof data.inventoryNumber === 'string' ? data.inventoryNumber.trim() : '';
    // Prefer UNIQUE machines/tools; skip BULK consumables unless they have an explicit inventoryNumber
    if (type && type !== 'UNIQUE') continue;
    if (!type && !invNo) continue;

    const name = typeof data.name === 'string' ? data.name.trim() : '';
    if (!name) continue;

    const category = typeof data.category === 'string' ? data.category.trim() : null;
    const allocations =
      data.allocations && typeof data.allocations === 'object'
        ? (data.allocations as Record<string, unknown>)
        : {};
    const siteQty = cleanSiteId ? Number(allocations[cleanSiteId] || 0) : 0;
    const onThisSite = Number.isFinite(siteQty) && siteQty > 0;

    inventoryItems.push({
      id: doc.id,
      source: 'INVENTORY',
      name,
      code: invNo || null,
      category,
      label: invNo ? `${name} (${invNo})` : name,
      on_this_site: onThisSite,
    });
  }

  const vehicleItems: EquipmentCatalogItem[] = [];
  for (const doc of vehSnap.docs) {
    const data = doc.data() as Record<string, unknown>;
    const brand = typeof data.brand === 'string' ? data.brand.trim() : '';
    const model = typeof data.model === 'string' ? data.model.trim() : '';
    const registration = typeof data.registration === 'string' ? data.registration.trim() : '';

    const name = [brand, model].filter(Boolean).join(' ').trim() || 'Pojazd';
    vehicleItems.push({
      id: doc.id,
      source: 'VEHICLE',
      name,
      code: registration || null,
      category: 'Pojazd / Flota',
      label: registration ? `${name} (${registration})` : name,
      on_this_site: false,
    });
  }

  const onSite = inventoryItems
    .filter(i => i.on_this_site)
    .sort((a, b) => a.label.localeCompare(b.label, 'pl'));
  const vehiclesSorted = vehicleItems.sort((a, b) => a.label.localeCompare(b.label, 'pl'));
  const offSite = inventoryItems
    .filter(i => !i.on_this_site)
    .sort((a, b) => a.label.localeCompare(b.label, 'pl'));

  return [...onSite, ...vehiclesSorted, ...offSite];
}

/**
 * Condenses the catalog for AI prompts:
 * - Keeps all equipment currently on the selected site + all vehicles.
 * - Deduplicates off-site inventory by normalized machine name/model to save tokens.
 */
export function buildEquipmentCatalogPromptContext(items: EquipmentCatalogItem[]): string {
  if (!items || items.length === 0) {
    return '(brak danych katalogu sprzętu)';
  }

  const onSite = items.filter(i => i.source === 'INVENTORY' && i.on_this_site);
  const vehicles = items.filter(i => i.source === 'VEHICLE');
  const offSite = items.filter(i => i.source === 'INVENTORY' && !i.on_this_site);

  const seenOffSiteNames = new Set<string>();
  const uniqueOffSite: EquipmentCatalogItem[] = [];
  for (const item of offSite) {
    const key = item.name.toLowerCase().replace(/\s+/g, ' ').trim();
    if (!key || seenOffSiteNames.has(key)) continue;
    seenOffSiteNames.add(key);
    uniqueOffSite.push(item);
  }

  const lines: string[] = [];
  for (const i of onSite) {
    lines.push(`- id="${i.id}" | "${i.label}"${i.category ? ` [${i.category}]` : ''} [NA TEJ BUDOWIE]`);
  }
  for (const v of vehicles) {
    lines.push(`- id="${v.id}" | "${v.label}" [POJAZD]`);
  }
  for (const o of uniqueOffSite.slice(0, 60)) {
    lines.push(`- id="${o.id}" | "${o.name}"${o.category ? ` [${o.category}]` : ''} [INNY SPRZĘT PESAM]`);
  }

  return lines.join('\n');
}
