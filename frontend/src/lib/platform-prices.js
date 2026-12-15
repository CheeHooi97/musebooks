function hasNumericPrice(item) {
  return typeof item?.priceMinor === "number" && Number.isFinite(item.priceMinor);
}

function compareByPrice(a, b) {
  const aPriced = hasNumericPrice(a);
  const bPriced = hasNumericPrice(b);
  if (aPriced && bPriced) return a.priceMinor - b.priceMinor;
  if (aPriced !== bPriced) return aPriced ? -1 : 1;
  return 0;
}

export function platformGroups(items, options = {}) {
  const sortByPrice = Boolean(options?.sortByPrice);
  const groups = new Map();
  for (const item of items) {
    const key = item.source.id;
    if (!groups.has(key)) groups.set(key, { source: item.source, items: [] });
    groups.get(key).items.push(item);
  }
  const values = [...groups.values()];
  if (sortByPrice) {
    for (const group of values) {
      group.items.sort(compareByPrice);
    }
    const pricedCurrencies = new Set(
      items.filter(item => hasNumericPrice(item) && item.currency).map(item => item.currency),
    );
    const singleCurrency = pricedCurrencies.size === 1;
    return values.sort((a, b) => {
      if (singleCurrency) {
        const cmp = compareByPrice(a.items[0], b.items[0]);
        if (cmp !== 0) return cmp;
      }
      return a.source.name.localeCompare(b.source.name);
    });
  }
  return values.sort((a, b) => a.source.name.localeCompare(b.source.name));
}

export function editionPriceSummary(listings = []) {
  const retail = listings.filter(item => item.priceCategory?.endsWith("retail") && item.status !== "ended");
  const activeMarketplace = listings.filter(item => !item.priceCategory?.endsWith("retail") && item.status === "active");
  const sold = listings.filter(item => item.priceCategory === "marketplace_sold" && item.status === "completed");
  const previous = listings.filter(item => item.status === "ended" || (item.status === "unknown" && !item.priceCategory?.endsWith("retail")));

  const activeOffers = [...retail, ...activeMarketplace];
  const historyOffers = [...sold, ...previous];
  const platformCount = new Set(activeOffers.map(item => item.source?.id).filter(Boolean)).size;

  const pricedActive = activeOffers.filter(item => hasNumericPrice(item) && Boolean(item.currency));
  const activeCurrencies = new Set(pricedActive.map(item => item.currency));
  let lowestActive;
  if (activeCurrencies.size === 1 && pricedActive.length > 0) {
    lowestActive = pricedActive.reduce((best, item) => (item.priceMinor < best.priceMinor ? item : best), pricedActive[0]);
  }

  const pricedSold = sold.filter(item => hasNumericPrice(item) && Boolean(item.currency));
  let latestSold;
  if (pricedSold.length > 0) {
    latestSold = [...pricedSold].sort((a, b) => {
      if (a.observedAt && b.observedAt) return b.observedAt.localeCompare(a.observedAt);
      if (a.observedAt !== b.observedAt) return a.observedAt ? -1 : 1;
      return 0;
    })[0];
  }

  return {
    retail,
    activeMarketplace,
    sold,
    previous,
    activeOffers,
    historyOffers,
    platformCount,
    lowestActive,
    latestSold,
  };
}
