import { usePreferences } from "../lib/preferences";
import { editionListings, formatPrice as nativePrice, priceBasisLabel } from "../lib/price-policy";
import { editionPriceSummary, platformGroups } from "../lib/platform-prices";
import { useEffect, useId, useState } from "react";

export default function EditionPrices({ edition, publicationType }) {
  const { t } = usePreferences();
  const headingId = useId();
  const tabIdPrefix = useId();
  const listings = editionListings(edition);
  const {
    retail,
    activeMarketplace,
    sold,
    previous,
    activeOffers,
    historyOffers,
    platformCount,
    lowestActive,
    latestSold,
  } = editionPriceSummary(listings);

  const defaultTab = activeOffers.length > 0 ? "available" : "history";
  const [activeTab, setActiveTab] = useState(defaultTab);
  useEffect(() => {
    setActiveTab(activeOffers.length > 0 ? "available" : "history");
  }, [edition.id, activeOffers.length]);

  const hasBothTabs = activeOffers.length > 0 && historyOffers.length > 0;
  const resolvedTab = hasBothTabs ? activeTab : defaultTab;

  const availableSections = [
    { title: "Retail prices", items: retail, sortByPrice: true },
    { title: "Active marketplace offers", items: activeMarketplace, sortByPrice: true },
  ];
  const historySections = [
    { title: "Confirmed sold prices", items: sold, sortByPrice: false },
    { title: "Previous offers", items: previous, sortByPrice: false },
  ];
  const visibleSections = (resolvedTab === "available" ? availableSections : historySections).filter(section => section.items.length > 0);

  return <section className="platform-comparison" aria-labelledby={headingId}>
    <header className="comparison-heading">
      <h2 id={headingId}>{t("Prices by platform")}</h2>
      <p>{edition.editionLabel} · {t(publicationType === "magazine_issue" ? edition.format === "digital" ? "Digital magazine issue" : "Print magazine issue" : edition.format === "digital" ? "Digital edition" : "Physical book")}</p>
    </header>
    {listings.length > 0 && <dl className="comparison-summary">
      {activeOffers.length > 0 && <div>
        <dt>{t("Available now")}</dt>
        <dd>{activeOffers.length} {t(activeOffers.length === 1 ? "active offer" : "active offers")} · {platformCount} {t(platformCount === 1 ? "platform" : "platforms")}</dd>
      </div>}
      {lowestActive && <div>
        <dt>{t("Lowest active")}</dt>
        <dd><strong>{nativePrice(lowestActive.priceMinor, lowestActive.currency)}</strong>{lowestActive.source?.name ? ` · ${lowestActive.source.name}` : ""}</dd>
      </div>}
      {latestSold && <div>
        <dt>{t("Last sold")}</dt>
        <dd><strong>{nativePrice(latestSold.priceMinor, latestSold.currency)}</strong>{latestSold.observedAt ? ` · ${latestSold.observedAt}` : ""}</dd>
      </div>}
    </dl>}
    {hasBothTabs && <div className="comparison-tabs" role="tablist" aria-label={t("Prices by platform")}>
      <button
        type="button"
        role="tab"
        id={`${tabIdPrefix}-available`}
        aria-selected={resolvedTab === "available"}
        aria-controls={`${tabIdPrefix}-panel`}
        className={`comparison-tab${resolvedTab === "available" ? " is-active" : ""}`}
        onClick={() => setActiveTab("available")}
      >
        <span>{t("Available now")}</span>
        <span className="comparison-tab__count">{activeOffers.length}</span>
      </button>
      <button
        type="button"
        role="tab"
        id={`${tabIdPrefix}-history`}
        aria-selected={resolvedTab === "history"}
        aria-controls={`${tabIdPrefix}-panel`}
        className={`comparison-tab${resolvedTab === "history" ? " is-active" : ""}`}
        onClick={() => setActiveTab("history")}
      >
        <span>{t("Price history")}</span>
        <span className="comparison-tab__count">{historyOffers.length}</span>
      </button>
    </div>}
    <p className="comparison-note">{t("Original currencies. Availability and prices reflect the last recorded observation.")}</p>
    {!listings.length && <p className="comparison-empty" role="status">{t("No platform offers recorded for this edition.")}</p>}
    {visibleSections.length > 0 && <div
      className="comparison-panel"
      id={hasBothTabs ? `${tabIdPrefix}-panel` : undefined}
      role={hasBothTabs ? "tabpanel" : undefined}
      aria-labelledby={hasBothTabs ? `${tabIdPrefix}-${resolvedTab}` : undefined}
    >
      {visibleSections.map(section => <section className="comparison-section" key={section.title}>
        <h3>{t(section.title)}</h3>
        {platformGroups(section.items, { sortByPrice: section.sortByPrice }).map(group => <div className="platform-group" key={group.source.id}>
          <header><h4>{group.source.name}</h4><span>{group.source.region} · {group.items.length} {t(group.items.length === 1 ? "offer" : "offers")}</span></header>
          <div className="platform-offers">{group.items.map(item => <div className="platform-offer" key={item.id}>
            <div className="offer-context"><strong>{item.condition || t("Condition not recorded")}</strong><span>{t(item.status === "completed" ? "Completed sale" : item.status === "ended" ? "Unavailable" : item.status === "active" ? "Available at last check" : "Availability unknown")}{item.sellerLocation && ` · ${item.sellerLocation}`}</span><small>{item.shippingText || t("Shipping and taxes not recorded")}</small>{item.digitalAccess && <small>{item.digitalAccess}</small>}</div>
            <div className="offer-amount">{(item.priceComponents?.length ? item.priceComponents : [{ basis: item.priceBasis, priceMinor: item.priceMinor, currency: item.currency }]).map((price, index) => <div className="offer-price-component" key={`${price.basis || "primary"}-${index}`}><strong>{price.priceMinor === undefined || !price.currency ? t("Price unavailable") : nativePrice(price.priceMinor, price.currency)}</strong><span>{t(price.basis ? priceBasisLabel(price.basis) : item.priceType === "digital" || item.priceCategory === "digital_retail" ? "Digital retail price" : item.priceCategory === "physical_retail" ? "Physical retail price" : item.priceType === "auction_current" ? "Current bid" : item.status === "completed" ? "Sold price" : "Asking price")}</span>{price.condition && <small>{price.condition}</small>}</div>)}<time dateTime={item.observedAt}>{item.observedAt ? `${t("Observed")}: ${item.observedAt}` : t("Date not recorded")}</time></div>
            {item.url && <a className="offer-link" href={item.url} target="_blank" rel="noreferrer" data-external-link aria-label={`${t("View source")}: ${group.source.name}, ${item.title}`}>{t("View source")}<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M14 5h5v5M19 5 9 15M19 13v6H5V5h6" /></svg></a>}
          </div>)}</div>
        </div>)}
      </section>)}
    </div>}
  </section>;
}
