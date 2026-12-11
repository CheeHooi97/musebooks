import { publicationDate } from '../src/lib/seo.js'
import { ABOUT_SECTIONS } from '../src/lib/about.js'
import { editionListings, formatPrice, priceLabel } from '../src/lib/price-policy.js'
import { bookAnswers, bookFactSummary, catalogCounts, CATALOG_DEFINITION, profileFactSummary } from '../src/lib/book-answers.js'
import { newestBooks } from './agent-files.mjs'
import { languageAlternates } from '../src/lib/catalog-languages.js'
import { GUIDES, GUIDE_EXAMPLE, GUIDE_UPDATED } from '../src/lib/guides.js'

export const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]))
export const json = value => JSON.stringify(value).replace(/</g, '\\u003c')
const safeURL = value => /^https?:\/\//i.test(value || '') ? value : ''
const external = (url, label) => safeURL(url) ? `<a href="${escape(url)}" rel="noreferrer">${escape(label)}</a>` : ''
const bookLink = book => `<a href="/books/${encodeURIComponent(book.slug)}">${escape(book.originalTitle)}</a>`
const facts = pairs => `<dl>${pairs.filter(([, value]) => value).map(([label, value]) => `<dt>${escape(label)}</dt><dd>${escape(value)}</dd>`).join('')}</dl>`
const catalog = books => `<ul>${books.map(book => `<li>${bookLink(book)}${book.englishTitle ? ` — ${escape(book.englishTitle)}` : ''}</li>`).join('')}</ul>`

const bookYear = book => (book.editions || []).map(publicationDate).filter(Boolean).sort()[0]
// Bibliography lines: newest first, with the date and publisher recorded for each work.
const bibliography = books => `<ul>${[...books].sort((a, b) => String(bookYear(b) || '').localeCompare(String(bookYear(a) || ''))).map(book => `<li>${bookLink(book)}${[book.englishTitle, bookYear(book), book.editions?.find(edition => edition.publisher)?.publisher].filter(Boolean).map(value => ` — ${escape(value)}`).join('')}</li>`).join('')}</ul>`

// As in MuseCards: a model page links the publishers of its books and a publisher
// page the people it publishes most, so a profile is not a dead end for crawlers.
export function relatedProfiles(books, isModel, selfId, limit = 5) {
  const counts = new Map();
  for (const book of books) {
    const entries = isModel ? (book.editions || []).map(edition => edition.publisherProfile) : [...(book.models || []), ...(book.coverModels || [])];
    const unique = new Map(entries.filter(entry => entry?.id && entry?.name && entry.id !== selfId).map(entry => [entry.id, entry]));
    for (const entry of unique.values()) counts.set(entry.id, { entry, count: (counts.get(entry.id)?.count || 0) + 1 });
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.entry.name.localeCompare(b.entry.name)).slice(0, limit).map(item => item.entry);
}

export function renderContent(route, { book, profile, books = [], profiles = [], listings = [], totals = {}, related } = {}) {
  let content;
  if (book) {
    content = `<h1>${escape(book.originalTitle)}</h1>${safeURL(book.coverUrl) ? `<img src="${escape(book.coverUrl)}" alt="${escape(book.originalTitle)} cover" />` : ""}${book.englishTitle ? `<p>${escape(book.englishTitle)}</p>` : ''}<p>${escape(bookFactSummary(book))}</p>${book.summary ? `<p>${escape(book.summary)}</p>` : ''}<p>${(book.models || []).map(person => `<a href="/models/${encodeURIComponent(person.id)}">${escape(person.name)}</a>`).join(' · ')}</p>${facts([['Photographer', book.photographer], ['Origin', book.origin?.name]])}<h2>Available editions</h2>${(book.editions || []).map(edition => `<section id="edition-${encodeURIComponent(edition.id)}"><h3>${escape(edition.editionLabel)}</h3>${facts([['Format', edition.format], ['Series', edition.seriesName], ['Publisher', edition.publisher], ['Published', publicationDate(edition)], ['ISBN', edition.isbn], ['Language', edition.language], ['Pages', edition.pageCount], ['Dimensions', edition.dimensions], ['Market', edition.editionMarket]])}${edition.publisherProfile ? `<p><a href="/publishers/${encodeURIComponent(edition.publisherProfile.id)}">${escape(edition.publisherProfile.name)} photobooks</a></p>` : ''}${edition.contentSummary ? `<p>${escape(edition.contentSummary)}</p>` : ''}<p>${external(edition.metadataSourceUrl, 'Edition metadata source')}</p><h4>Source-backed prices</h4><p>Original currencies. Availability reflects the last recorded observation.</p><ul>${editionListings({ ...edition, listings: edition.listings || [] }).map(item => `<li>${escape(item.source.name)}: ${escape(priceLabel(edition, item))}, ${escape(formatPrice(item.priceMinor, item.currency))}. ${escape(item.condition || 'Condition not recorded')}. ${escape(item.shippingText || 'Shipping and taxes not recorded')}. Observed ${escape(item.observedAt || 'date not recorded')}. ${external(item.url, 'View source')}</li>`).join('')}</ul></section>`).join('')}<section class="book-questions"><h2>About this ${book.publicationType === 'magazine_issue' ? 'magazine issue' : 'photobook'}</h2>${bookAnswers(book).map(({ question, answer }) => `<h3>${escape(question)}</h3><p>${escape(answer)}</p>`).join('')}</section>`;
  } else if (profile) {
    const isModel = route.startsWith('/models/');
    const related = relatedProfiles(books, isModel, profile.id);
    const relatedKind = isModel ? 'publishers' : 'models';
    const relatedList = related.length ? `<h2>${isModel ? 'Publishers' : 'Featured models'}</h2><ul>${related.map(entry => `<li><a href="/${relatedKind}/${encodeURIComponent(entry.id)}">${escape(entry.name)}</a></li>`).join('')}</ul>` : '';
    content = `<h1>${escape(profile.name)}</h1><p>${escape(profileFactSummary(profile, isModel ? 'models' : 'publishers', books))}</p>${facts([['Original name', profile.originalName], ['English name', profile.englishName], ['Also recorded as', profile.aliases]])}${external(profile.officialUrl, isModel ? 'Profile source' : 'Official source') ? `<p>${external(profile.officialUrl, isModel ? 'Profile source' : 'Official source')}</p>` : ''}<h2>${isModel ? `Publications featuring ${escape(profile.name)}` : `Publications from ${escape(profile.name)}`}</h2>${bibliography(books)}${relatedList}<p><a href="/guides/digital-vs-physical-photobooks">Digital and physical photobooks: what is the difference?</a></p>`;
  } else if (route === '/about') {
    content = `<h1>About MuseBooks</h1>${books.length ? `<p>${escape(catalogCounts(books, totals.models, totals.publishers))}</p>` : ''}${ABOUT_SECTIONS.map(([title, text]) => `<section><h2>${escape(title)}</h2><p>${escape(text)}</p></section>`).join('')}<p><a href="mailto:musecards67@gmail.com">Send a catalog correction</a></p><p>Updated <time datetime="${GUIDE_UPDATED}">${GUIDE_UPDATED}</time></p>`;
  } else if (GUIDES[route]) {
    const guide = GUIDES[route].en;
    content = `<h1>${escape(guide.title)}</h1><p>${escape(guide.description)}</p>${guide.sections.map(([title, text]) => `<section><h2>${escape(title)}</h2><p>${escape(text)}</p></section>`).join('')}<p><a href="${GUIDE_EXAMPLE}">${escape(guide.example[0])}</a> · <a href="/books">${escape(guide.example[1])}</a></p><p>Updated <time datetime="${GUIDE_UPDATED}">${GUIDE_UPDATED}</time></p>`;
  } else if (route === '/404') {
    content = '<h1>Page not found</h1><p>This catalog page could not be found.</p><a href="/">Explore photobooks</a>';
  } else if (route === '/privacy-policy') {
    content = '<h1>Privacy Policy</h1><p>MuseBooks stores saved collections and interface preferences in browser storage on your device. They are not synced to a MuseBooks account or uploaded to the catalog API.</p><h2>Website analytics</h2><p>The website uses Google Analytics. Catalog source links open external sites with their own privacy practices.</p><h2>Website advertising</h2><p>The website shows banner advertisements served by HilltopAds in a separate frame. Selecting an ad opens the advertiser’s site in a new tab. HilltopAds and advertisers may receive your IP address and browser information and use cookies under their own privacy policies. Ads are not shown on account, saved collection, or privacy pages, and are excluded from Android and iOS app builds.</p><h2>Contact</h2><p>For privacy questions or data requests, email <a href="mailto:musecards67@gmail.com">musecards67@gmail.com</a> and identify MuseBooks in your message.</p>';
    content += '<h2>Accounts and email verification</h2><p>MuseBooks stores your email address, verification status, password hash for password accounts, and Google account identifier and profile image if you use Google. Password accounts must verify their address using an emailed code. Resend delivers verification and password reset emails.</p><p>Website sign-in uses an HttpOnly session cookie. The app stores a session token on the device. Sessions expire after 30 days and are revoked on sign-out; password reset revokes other sessions. Account pages do not load website advertising. Saved collections and preferences remain on the device.</p>';
  } else if (route === '/books') {
    content = `<h1>Browse photobooks and magazine issues</h1><form role="search" action="/books" method="get" toolname="search_catalog" tooldescription="Search the MuseBooks catalog of photobooks and magazine issues by title, model, or publisher. Read-only."><label>Search the catalog <input type="search" name="q" toolparamdescription="Title, model, or publisher name"/></label> <button type="submit">Search</button></form><p>Every verified publication in the MuseBooks catalog, with editions and source-backed prices.</p>${catalog(books)}`;
  } else if (route === '/saved') {
    content = '<h1>Saved collection</h1><p>Publications you save are kept in browser storage on this device.</p>';
  } else if (['/login', '/register', '/verify-email', '/forgot-password', '/reset-password', '/account'].includes(route)) {
    const title = { '/login': 'Sign in', '/register': 'Create account', '/verify-email': 'Verify your email', '/forgot-password': 'Forgot password', '/reset-password': 'Reset password', '/account': 'Your account' }[route];
    content = `<h1>${title}</h1><p>Use Google or your verified email and password to sign in to MuseBooks. Enable JavaScript to continue.</p>`;
  } else if (route === '/models' || route === '/publishers') {
    content = `<h1>${route === '/models' ? 'Models & featured people' : 'Photobook publishers'}</h1><ul>${profiles.map(entry => `<li><a href="${route}/${encodeURIComponent(entry.id)}">${escape(entry.name)}</a></li>`).join('')}</ul>`;
  } else if (route === '/active' || route === '/sold') {
    content = `<h1>${route === '/active' ? 'Active photobook listings' : 'Sold photobook listings'}</h1><p>${route === '/sold' ? 'Confirmed completed physical marketplace sales. Ended offers are separate.' : 'Available at the last recorded observation; check the source before purchasing.'}</p><ul>${listings.map(item => `<li><a href="/books/${encodeURIComponent(item.workSlug)}">${escape(item.workTitle)}</a> — ${escape(item.editionLabel)}, ${escape(item.source?.name)}, ${escape(formatPrice(item.priceMinor, item.currency))}, ${escape(item.condition || 'Condition not recorded')}. Observed ${escape(item.observedAt || 'date not recorded')}. ${external(item.url, 'View source')}</li>`).join('')}</ul>`;
  } else if (route === '/japan') {
    content = '<h1>Japan marketplace listings</h1><p>A snapshot from Yahoo! JAPAN Auctions, Yahoo! Flea Market, and Rakuma. Compare captured bids, fixed asks, and completed prices. Bundle prices apply to the whole listing. Unmatched records are shown separately from verified catalog books.</p><p>Open a source listing to check its current status and details.</p>';
  } else {
    content = `<h1>MuseBooks photobook catalog</h1><form role="search" action="/books" method="get" toolname="search_catalog" tooldescription="Search the MuseBooks catalog of photobooks and magazine issues by title, model, or publisher. Read-only."><label>Search the catalog <input type="search" name="q" toolparamdescription="Title, model, or publisher name"/></label> <button type="submit">Search</button></form><h2>What is MuseBooks?</h2><p>${escape(CATALOG_DEFINITION)}</p><p>${escape(catalogCounts(books, totals.models, totals.publishers))} <a href="/about">How records are made</a>.</p><h2>Newest publications</h2>${catalog(newestBooks(books, 100).map(item => item.book))}<p><a href="/books">Browse every publication</a></p>`;
  }
  const alternates = languageAlternates(route, "")
  if (alternates.length) content += `<nav aria-label="Languages">${alternates.filter(item => item.code !== "x-default").map(item => `<a data-reload href="${escape(item.url)}" lang="${item.code}" hreflang="${item.code}">${item.label}</a>`).join(" · ")}</nav>`
  if (book && related) content += `<section><h2>More with ${escape(related.person.name)}</h2>${catalog(related.books)}<p><a href="/models/${encodeURIComponent(related.person.id)}">All publications featuring ${escape(related.person.name)}</a></p></section>`
  return `<div class="site-shell"><header class="site-header"><a href="/">MuseBooks</a><nav aria-label="Main navigation"><a href="/books">Browse</a> · <a href="/models">Models</a> · <a href="/publishers">Publishers</a> · <a href="/active">For sale</a> · <a href="/sold">Sold</a> · <a href="/japan">Japan marketplace</a> · <a href="/about">About</a></nav></header><main id="main-content" class="seo-static-content">${content}</main><footer><a href="/guides/digital-vs-physical-photobooks">Digital and physical photobooks</a> · <a href="/about">Catalog methodology and corrections</a> · <a href="/privacy-policy">Privacy Policy</a></footer></div>`;
}
