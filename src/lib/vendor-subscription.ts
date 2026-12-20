export interface VendorSubscriptionInfo {
  hasSubscription: boolean;
  status: 'subscribed' | 'without_subscription' | 'expired' | 'trial';
  label: string;
  planName: string;
  amount: number;
  expiry: string;
}

const FREE_PLAN_KEYWORDS = new Set([
  '',
  'free',
  'none',
  'no plan',
  'no subscription',
  'without subscription',
  'free plan',
  'free tier',
  'n/a',
  'na',
]);

export function resolveVendorSubscription(vendor: Record<string, any> | null | undefined): VendorSubscriptionInfo {
  if (!vendor) {
    return {
      hasSubscription: false,
      status: 'without_subscription',
      label: 'Without Subscription',
      planName: 'Free / No Subscription',
      amount: 0,
      expiry: '',
    };
  }

  const rawPlan = String(vendor.subscriptionPlan || vendor.planName || '').trim();
  const normalizedPlanLower = rawPlan.toLowerCase();
  const rawStatus = String(vendor.subscriptionStatus || '').trim().toLowerCase();
  const amount = Number(vendor.subscriptionAmount || 0);
  const safeAmount = Number.isFinite(amount) && amount > 0 ? amount : 0;
  const expiry = String(vendor.subscriptionExpiry || '').trim();

  let hasSub = false;
  if (typeof vendor.hasSubscription === 'boolean') {
    hasSub = vendor.hasSubscription;
  } else if (rawStatus === 'subscribed' || rawStatus === 'active' || rawStatus === 'paid' || rawStatus === 'trial') {
    hasSub = true;
  } else if (rawStatus === 'without_subscription' || rawStatus === 'free' || rawStatus === 'expired') {
    hasSub = false;
  } else if (safeAmount > 0) {
    hasSub = true;
  } else if (rawPlan && !FREE_PLAN_KEYWORDS.has(normalizedPlanLower)) {
    hasSub = true;
  }

  let status: VendorSubscriptionInfo['status'] = hasSub ? 'subscribed' : 'without_subscription';
  if (rawStatus === 'expired') status = 'expired';
  else if (rawStatus === 'trial') status = 'trial';
  else if (rawStatus === 'subscribed' || hasSub) status = 'subscribed';

  const label =
    status === 'subscribed'
      ? 'With Subscription'
      : status === 'trial'
      ? 'Trial Subscription'
      : status === 'expired'
      ? 'Subscription Expired'
      : 'Without Subscription';

  return {
    hasSubscription: hasSub,
    status,
    label,
    planName: rawPlan || (hasSub ? 'Subscribed Plan' : 'Free / No Subscription'),
    amount: safeAmount,
    expiry,
  };
}
