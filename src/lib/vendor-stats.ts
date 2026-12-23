export interface VendorStatsSummary {
  totalShops: number;
  pendingCount: number;
  verifiedCount: number;
  rejectedCount: number;
  externalVendorsCount: number;
  externalWebsitesCount: number;
  externalWebsiteNames: string[];
}

export function isVendorVerifiedStatus(status?: string): boolean {
  const s = String(status || '').trim().toUpperCase();
  return s === 'VERIFIED' || s === 'APPROVED' || s === 'ACTIVE';
}

export function isVendorRejectedStatus(status?: string): boolean {
  return String(status || '').trim().toUpperCase() === 'REJECTED';
}

export function normalizeWebsiteHost(raw?: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();
  if (lower === 'direct' || lower === 'direct portal') return '';
  try {
    const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const host = new URL(withProto).hostname.replace(/^www\./i, '').toLowerCase();
    return host || '';
  } catch {
    return trimmed
      .replace(/^https?:\/\//i, '')
      .replace(/^www\./i, '')
      .split('/')[0]
      .trim()
      .toLowerCase();
  }
}

/**
 * Merges full `vendors` docs with lightweight `workers/{uid}/referred_vendors` rows
 * without double-counting the same externalVendorId / vendor_id.
 */
export function mergeAgentVendors(fullVendors: any[] = [], referredRows: any[] = []): any[] {
  const seenKeys = new Set<string>();
  const merged: any[] = [];

  for (const v of fullVendors || []) {
    if (!v) continue;
    const extId = String(v.externalVendorId || '').trim().toLowerCase();
    const idKey = String(v.id || '').trim().toLowerCase();
    if (extId) seenKeys.add(extId);
    if (idKey) seenKeys.add(idKey);
    if (idKey.startsWith('ext_')) seenKeys.add(idKey.slice(4));
    merged.push(v);
  }

  for (const r of referredRows || []) {
    if (!r) continue;
    const rawVid = String(r.vendor_id || r.id || '').trim().toLowerCase();
    if (rawVid && (seenKeys.has(rawVid) || seenKeys.has(`ext_${rawVid}`))) {
      continue;
    }
    if (rawVid) seenKeys.add(rawVid);
    merged.push({
      id: r.vendor_id || r.id,
      externalVendorId: r.vendor_id || r.id,
      name: r.business_name || r.vendor_name || 'External Vendor',
      shopName: r.business_name || r.vendor_name || 'External Vendor',
      ownerName: r.vendor_name || r.business_name || 'Vendor',
      mobile: r.phone || '',
      referredByCode: r.referral_id || '',
      sourceWebsite: r.sourceWebsite || 'External Website',
      syncedFromExternal: true,
      hasSubscription: r.hasSubscription,
      subscriptionStatus: r.subscriptionStatus,
      subscriptionPlan: r.subscriptionPlan,
      subscriptionAmount: r.subscriptionAmount,
      status: String(r.status || '').toLowerCase() === 'verified' ? 'Verified' : 'Pending',
      createdAt: r.joinedAt || r.timestamp || r.updatedAt || '',
    });
  }

  return merged;
}

export function computeVendorStats(vendors: any[] = []): VendorStatsSummary {
  const list = vendors || [];
  let verifiedCount = 0;
  let pendingCount = 0;
  let rejectedCount = 0;
  let externalVendorsCount = 0;
  const siteSet = new Set<string>();

  for (const v of list) {
    if (!v) continue;
    if (isVendorVerifiedStatus(v.status)) {
      verifiedCount += 1;
    } else if (isVendorRejectedStatus(v.status)) {
      rejectedCount += 1;
    } else {
      pendingCount += 1;
    }

    const host = normalizeWebsiteHost(v.sourceWebsite);
    if (v.syncedFromExternal || Boolean(host)) {
      externalVendorsCount += 1;
      siteSet.add(host || 'external-website');
    }
  }

  const externalWebsiteNames = Array.from(siteSet);

  return {
    totalShops: list.length,
    pendingCount,
    verifiedCount,
    rejectedCount,
    externalVendorsCount,
    externalWebsitesCount: externalWebsiteNames.length,
    externalWebsiteNames,
  };
}
