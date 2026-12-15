import { useEffect, useMemo, useState } from "react";
import SeoHead from "../components/SeoHead";
import Icon from "../components/Icon";
import EditionPrices from "../components/EditionPrices";
import BookCard, { BookCover } from "../components/BookCard";
import { Breadcrumb, LoadState, SectionHeading } from "../components/Page";
import { usePreferences } from "../lib/preferences";
import { useCollection } from "../lib/collection";
import { isMobileApp, showCatalogImages } from "../lib/platform";
import { formatCatalogDate, publicationDate, storeReleaseDate } from "../lib/seo";
import { bookAnswers, bookFactSummary } from "../lib/book-answers";
import { editionListings, priceLabel, primaryListing } from "../lib/price-policy";
import { bookPeople, bookTitle, editionFormatLabel, getBook, isMagazine, publicationTypeLabel, useResource } from "../lib/catalog";

function bootstrapBook(slug) {
  try { const book = JSON.parse(document.getElementById("musebooks-bootstrap")?.textContent || "{}").book; return book?.slug === slug ? book : undefined; }
  catch { return undefined; }
}

function RelatedBooks({ title, path, href, currentId, id }) {
  const { t } = usePreferences();
  const related = useResource(path);
  const items = related.state === "live" ? related.data.items.filter(book => book.id !== currentId).slice(0, 4) : [];
  if (!items.length) return null;
  return <section className="detail-section" aria-labelledby={id}>
    <SectionHeading id={id} title={title} action={t("View all")} href={href} />
    <div className="book-grid book-grid--row">{items.map(book => <BookCard key={book.id} book={book} />)}</div>
  </section>;
}

function useShare(book) {
  const [state, setState] = useState("idle");
  const share = async () => {
    const siteOrigin = isMobileApp ? import.meta.env.VITE_SITE_URL || "https://musebooks.my" : window.location.origin;
    const url = new URL(`/books/${encodeURIComponent(book.slug)}`, siteOrigin).toString();
    try {
      if (isMobileApp) { const { Share } = await import("@capacitor/share"); await Share.share({ title: bookTitle(book), text: book.originalTitle, url, dialogTitle: `Share this ${publicationTypeLabel(book).toLowerCase()}` }); setState("shared"); }
      else if (navigator.share) { await navigator.share({ title: bookTitle(book), url }); setState("shared"); }
      else if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(url); setState("copied"); }
      else return;
      window.setTimeout(() => setState("idle"), 1800);
    } catch (error) { if (!(error instanceof Error && error.name === "AbortError")) setState("idle"); }
  };
  return [state, share];
}

function GalleryLightbox({ gallery, index, onClose, onSelect, editionLabel, t }) {
  useEffect(() => {
    if (index === null) return;
    const onKeyDown = (event) => {
      if (event.key === "Escape") onClose();
      else if (event.key === "ArrowLeft" && gallery.length > 1) onSelect((index - 1 + gallery.length) % gallery.length);
      else if (event.key === "ArrowRight" && gallery.length > 1) onSelect((index + 1) % gallery.length);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [index, gallery.length, onClose, onSelect]);

  if (index === null || !gallery[index]) return null;
  const asset = gallery[index];
  return <div className="lightbox-backdrop" role="presentation" onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="lightbox-dialog" role="dialog" aria-modal="true" aria-label={t("Preview images")}>
      <div className="lightbox-top">
        <span className="lightbox-count">{index + 1} / {gallery.length}</span>
        <button type="button" className="lightbox-close" onClick={onClose} aria-label={t("Close")}><Icon name="close" size={20} /></button>
      </div>
      <div className="lightbox-stage">
        {gallery.length > 1 && <button type="button" className="lightbox-nav lightbox-nav--prev" onClick={() => onSelect((index - 1 + gallery.length) % gallery.length)} aria-label={t("Previous image")}><Icon name="back" size={20} /></button>}
        <img src={asset.storageUrl} alt={`${editionLabel} — ${asset.attribution} product image`} />
        {gallery.length > 1 && <button type="button" className="lightbox-nav lightbox-nav--next" onClick={() => onSelect((index + 1) % gallery.length)} aria-label={t("Next image")}><Icon name="arrow" size={20} /></button>}
      </div>
      <div className="lightbox-caption">
        <span>{asset.attribution}</span>
        {asset.sourceUrl && <a className="text-link" href={asset.sourceUrl} target="_blank" rel="noreferrer" data-external-link>{t("View source")} ↗</a>}
      </div>
    </div>
  </div>;
}

function Detail({ book, editionId, setEditionId }) {
  const { t, formatPrice } = usePreferences();
  const { isSaved, toggleSaved } = useCollection();
  const [shareState, share] = useShare(book);
  const [lightboxIndex, setLightboxIndex] = useState(null);
  // Without an explicit choice, lead with the first edition that has a recorded price.
  const edition = book.editions.find(item => item.id === editionId) || book.editions.find(item => primaryListing(item)) || book.editions[0];
  const listing = primaryListing(edition, "");
  const editionOfferCount = editionListings(edition).length;
  const people = bookPeople(book);
  const saved = isSaved(book.id);
  const firstModel = (book.models || book.coverModels || []).find(model => model.id);
  const publisher = book.editions.map(item => item.publisherProfile).find(profile => profile?.id);
  const gallery = useMemo(() => Array.from(new Map([
    ...(edition.gallery || []).map(asset => ({ ...asset, attribution: "Publisher" })),
    ...(edition.listings || []).flatMap(item => (item.gallery || []).map(asset => ({ ...asset, attribution: item.source?.name || "Listing source" }))),
  ].map(asset => [asset.storageUrl, asset])).values()), [edition]);
  useEffect(() => { setLightboxIndex(null); }, [edition.id]);

  const publisherValue = edition.publisherProfile?.id
    ? <a href={`/publishers/${encodeURIComponent(edition.publisherProfile.id)}`}>{edition.publisherProfile.name}</a>
    : edition.publisher;
  const releaseLabel = edition.format === "digital" ? "Store release" : "Published";
  const releaseValue = edition.format === "digital" ? storeReleaseDate(edition) : publicationDate(edition);

  const heroFacts = [
    ["Format", t(editionFormatLabel(edition, book))],
    publisherValue && ["Publisher", publisherValue],
    releaseValue && [releaseLabel, releaseValue],
    edition.pageCount && ["Pages", `${edition.pageCount} ${t("pages")}`],
    edition.language && ["Language", edition.language],
    edition.isbn && ["ISBN", edition.isbn],
    edition.seriesName && ["Series", edition.seriesName],
    book.photographer && ["Photographer", book.photographer],
  ].filter(Boolean).slice(0, 6);

  const recordedSpecs = [
    ["Publication type", t(publicationTypeLabel(book))],
    ["Origin", t(book.origin.name)],
    ["Format", t(editionFormatLabel(edition, book))],
    edition.seriesName && ["Series", edition.seriesName],
    isMagazine(book) && book.issueMonth && ["Issue month", book.issueMonth],
    isMagazine(book) && book.issueDate && ["Issue date", formatCatalogDate(book.issueDate, book.issueDatePrecision)],
    isMagazine(book) && book.issueNumber && ["Issue number", book.issueNumber],
    book.photographer && ["Photographer", book.photographer],
    edition.language && ["Language", edition.language],
    edition.pageCount && ["Pages", `${edition.pageCount} ${t("pages")}`],
    releaseValue && [releaseLabel, releaseValue],
    edition.format === "digital" && edition.publicationDate && ["Publication date", publicationDate(edition)],
    edition.isbn && ["ISBN", edition.isbn],
    edition.dimensions && ["Dimensions", edition.dimensions],
    publisherValue && ["Publisher", publisherValue],
    edition.editionMarket && ["Market", edition.editionMarket],
  ].filter(Boolean);

  const previewThumbs = gallery.length > 5 ? gallery.slice(0, 4) : gallery;
  const overflowCount = gallery.length > 5 ? gallery.length - 4 : 0;

  return <article className="book-detail" aria-labelledby="book-title">
    <Breadcrumb items={[[t("Browse"), "/books"], [book.originalTitle]]} />
    <section className="book-hero">
      {showCatalogImages && <div className="book-hero__media">
        <BookCover book={book} edition={edition} loading="eager" />
        {book.editions.length > 1 && <div className="edition-thumbs" role="group" aria-label={t("Editions")}>
          {book.editions.map(item => <button key={item.id} type="button" className={item.id === edition.id ? "is-active" : ""} onClick={() => setEditionId(item.id)} aria-pressed={item.id === edition.id} aria-label={`${t("View")} ${item.editionLabel}`}><BookCover book={book} edition={item} compact /></button>)}
        </div>}
        {gallery.length > 0 && <div className="hero-gallery-thumbs" role="group" aria-label={t("Preview images")}>
          {previewThumbs.map((asset, idx) => <button key={asset.storageUrl} type="button" className="hero-gallery-thumb" onClick={() => setLightboxIndex(idx)} aria-label={`${t("Preview images")} ${idx + 1} / ${gallery.length}`}>
            <img src={asset.storageUrl} alt="" loading="lazy" />
          </button>)}
          {overflowCount > 0 && <button type="button" className="hero-gallery-thumb hero-gallery-thumb--more" onClick={() => setLightboxIndex(4)} aria-label={`${t("Preview images")} (+${overflowCount})`}>
            <img src={gallery[4].storageUrl} alt="" loading="lazy" />
            <span>+{overflowCount}</span>
          </button>}
        </div>}
      </div>}
      <div className="book-hero__info">
        <p className="eyebrow">{t(publicationTypeLabel(book))} · {t(book.origin.name)}{publicationDate(edition) ? ` · ${publicationDate(edition).slice(0, 4)}` : ""}</p>
        <h1 id="book-title" tabIndex={-1}>{book.originalTitle}</h1>
        {book.englishTitle && <p className="book-hero__subtitle">{book.englishTitle}</p>}
        {people.length > 0 && <div className="person-chips" aria-label={t(isMagazine(book) ? "Cover models" : "Models & featured people")}>
          {people.map(person => person.id ? <a key={person.id} className="chip" href={`/models/${encodeURIComponent(person.id)}`}><Icon name="person" size={14} />{person.name}</a> : <span key={person.name} className="chip">{person.name}</span>)}
        </div>}
        {book.summary && <p className="book-hero__summary">{book.summary}</p>}
        {book.editions.length > 1 && <div className="edition-switcher" role="group" aria-label={t("Editions")}>
          {book.editions.map(item => {
            const itemListing = primaryListing(item);
            const active = item.id === edition.id;
            return <button key={item.id} type="button" className={`edition-pill${active ? " is-active" : ""}`} onClick={() => setEditionId(item.id)} aria-pressed={active}>
              <span className="edition-pill__label">{item.editionLabel}</span>
              <span className="edition-pill__meta">{t(editionFormatLabel(item, book))} · <strong>{itemListing ? formatPrice(itemListing.priceMinor, itemListing.currency) : t("No price")}</strong></span>
            </button>;
          })}
        </div>}
        <div className="price-panel">
          <div>
            <span className="eyebrow">{edition.editionLabel}</span>
            <strong>{listing ? formatPrice(listing.priceMinor, listing.currency) : t("No price recorded")}</strong>
            <span>{t(priceLabel(edition, listing))}{listing?.source?.name ? ` · ${listing.source.name}` : ""}</span>
          </div>
          <div className="price-panel__actions">
            {listing?.url && <a className="button" href={listing.url} target="_blank" rel="noreferrer" data-external-link><Icon name="external" size={16} />{listing.source?.name ? `${t("Check on")} ${listing.source.name}` : t("Visit source site")}</a>}
            {editionOfferCount > 0 && <a className="button button--ghost" href="#platform-prices">{t("Compare prices")} ({editionOfferCount})</a>}
            <button type="button" className={`button button--ghost${saved ? " is-saved" : ""}`} onClick={() => toggleSaved(book.id)} aria-pressed={saved}><Icon name="bookmark" size={16} />{saved ? t("Saved") : t("Save")}</button>
            <button type="button" className="button button--ghost" onClick={share}><Icon name="share" size={16} />{shareState === "shared" ? t("Share sheet opened") : shareState === "copied" ? t("Link copied") : t("Share")}</button>
          </div>
        </div>
        {heroFacts.length > 0 && <dl className="key-facts">
          {heroFacts.map(([label, value]) => <div key={label}><dt>{t(label)}</dt><dd>{value}</dd></div>)}
        </dl>}
      </div>
    </section>

    <div className="detail-section" id="platform-prices"><EditionPrices edition={edition} publicationType={book.publicationType} /></div>

    {book.editions.length > 1 && <section className="detail-section" id="available-editions" aria-labelledby="editions-title">
      <SectionHeading id="editions-title" title={t("Editions")} count={book.editions.length} />
      <div className="edition-list" role="list">
        {book.editions.map(item => {
          const itemListing = primaryListing(item);
          const active = item.id === edition.id;
          return <div role="listitem" className={`edition-row${active ? " is-active" : ""}`} key={item.id}>
            <button type="button" className="edition-row__select" onClick={() => setEditionId(item.id)} aria-pressed={active}>
              <strong>{item.editionLabel}</strong>
              <span>{t(editionFormatLabel(item, book))}{publicationDate(item) ? ` · ${publicationDate(item)}` : ""}{item.publisher ? ` · ${item.publisher}` : ""}{item.seriesName ? ` · ${item.seriesName}` : ""}</span>
            </button>
            <span className="edition-row__price">{itemListing ? formatPrice(itemListing.priceMinor, itemListing.currency) : t("No price")}<small>{t(priceLabel(item, itemListing))}</small></span>
          </div>;
        })}
      </div>
    </section>}

    <section className="detail-section" aria-labelledby="specs-title">
      <SectionHeading id="specs-title" title={t("Edition details")} />
      <dl className="spec-table">{recordedSpecs.map(([label, value]) => <div key={label}><dt>{t(label)}</dt><dd>{value}</dd></div>)}</dl>
      {edition.contentSummary && <p className="prose">{edition.contentSummary}</p>}
      {/^https?:\/\//i.test(edition.metadataSourceUrl || "") && <p><a className="text-link" href={edition.metadataSourceUrl} target="_blank" rel="noreferrer" data-external-link>{t("Edition metadata source")} ↗</a></p>}
    </section>

    {firstModel && <RelatedBooks id="related-model" title={`${t("More with")} ${firstModel.name}`} path={`/v1/models/${encodeURIComponent(firstModel.id)}/books?pageSize=5`} href={`/models/${encodeURIComponent(firstModel.id)}`} currentId={book.id} />}
    {publisher && <RelatedBooks id="related-publisher" title={`${t("More from")} ${publisher.name}`} path={`/v1/publishers/${encodeURIComponent(publisher.id)}/books?pageSize=5`} href={`/publishers/${encodeURIComponent(publisher.id)}`} currentId={book.id} />}

    <section className="detail-section book-questions" aria-labelledby="book-questions-title">
      <SectionHeading id="book-questions-title" title={t(isMagazine(book) ? "About this magazine issue" : "About this photobook")} />
      <p className="prose">{bookFactSummary(book)}</p>
      <div className="faq">{bookAnswers(book).map(({ question, answer }) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}</div>
    </section>

    {showCatalogImages && <GalleryLightbox gallery={gallery} index={lightboxIndex} onClose={() => setLightboxIndex(null)} onSelect={setLightboxIndex} editionLabel={edition.editionLabel} t={t} />}
  </article>;
}

export default function BookPage({ slug, search }) {
  const { t } = usePreferences();
  const [result, setResult] = useState(() => { const book = bootstrapBook(slug); return book ? { state: "live", book } : { state: "loading" }; });
  const [attempt, setAttempt] = useState(0);
  const [editionId, setEditionIdState] = useState(() => new URLSearchParams(search).get("edition") || "");
  useEffect(() => {
    let active = true;
    getBook(slug).then(book => { if (active) setResult({ state: "live", book }); })
      .catch(error => { if (active) setResult(current => current.book ? current : { state: error.message === "missing" ? "missing" : "error" }); });
    return () => { active = false; };
  }, [slug, attempt]);
  const setEditionId = id => {
    setEditionIdState(id);
    const params = new URLSearchParams(window.location.search); params.set("edition", id);
    window.history.replaceState(null, "", `${window.location.pathname}?${params}`);
  };
  const book = result.book;
  return <div className="page-width">
    <SeoHead path={`/books/${encodeURIComponent(slug)}`} book={book} pending={result.state === "loading"} noindex={result.state === "missing"} />
    {result.state === "live" && book.editions?.length ? <Detail book={book} editionId={editionId} setEditionId={setEditionId} /> :
      result.state === "live" ? <div className="route-state"><h1>{book.originalTitle}</h1><p>{t("No editions recorded yet.")}</p><a className="button" href="/books">{t("Browse the catalog")}</a></div> :
      result.state === "missing" ? <div className="route-state"><h1>{t("Publication not found.")}</h1><a className="button" href="/books">{t("Browse the catalog")}</a></div> :
      <div className="route-state"><LoadState state={result.state} retry={() => setAttempt(value => value + 1)} loadingMessage="Loading publication…" errorMessage="This publication couldn’t be loaded." /></div>}
  </div>;
}
