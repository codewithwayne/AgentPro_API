export type Target = 'direct' | 'partner';
export const num = (v: any) => Number(v) || 0;
export const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/**
 * Commission = agent service charge (KES estimate) + markup + items included in it
 *              (less the referred-candidate discount).
 * "separate" items are billed on their own. "direct" items are paid by the
 * candidate to the third party, so they never enter the books.
 */
/** An empty partner list means every referred candidate gets the discount. */
export function priceJob(job: any, target: Target, partnerId?: any) {
  const serviceCharge = num(job.serviceCharge);
  const markup =
    job.markupType === 'percentage'
      ? r2((serviceCharge * num(job.markupValue)) / 100)
      : num(job.markupValue);

  const items = (job.costComponents || [])
    .filter((c: any) => ['both', target].includes(c.applicableTo || 'both'))
    // old components (no billing) were always counted
    .filter((c: any) => !c.billing || c.isMandatory !== false)
    .map((c: any) => {
      const price = c.isPercentage ? r2((serviceCharge * num(c.amount)) / 100) : num(c.amount);
      return {
        name: c.name as string,
        billing: (c.billing || 'included') as 'included' | 'separate' | 'direct',
        price,
        cost: c.actualCost ?? (c.category === 'agency_revenue' ? 0 : price),
        payeeName: c.payeeName || null,
        refundPolicy: c.refundPolicy || 'non_refundable',
        refundUntilStage: c.refundUntilStage || null,
      };
    })
    .filter((c: any) => c.billing !== 'direct');

  const included = items.filter((i: any) => i.billing === 'included');
  const separate = items.filter((i: any) => i.billing === 'separate');
  const sum = (list: any[], key: string) => list.reduce((s, i) => s + num(i[key]), 0);
  const chosen: string[] = (job.discountPartnerIds || []).map(String);
  // partnerId undefined = general job totals, null = referrer is not a saved partner
  const eligible = !chosen.length || partnerId === undefined || chosen.includes(String(partnerId));
  const discount = target === 'partner' && eligible ? num(job.partnerDiscount) : 0;

  const commission = r2(Math.max(0, serviceCharge + markup + sum(included, 'price') - discount));
  const total = r2(commission + sum(separate, 'price'));
  const cost = r2(serviceCharge + sum(items, 'cost'));

  return { serviceCharge, markup, commission, included, separate, total, cost, profit: r2(total - cost) };
}
