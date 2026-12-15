import { test } from "node:test";
import assert from "node:assert/strict";
import { editionPriceSummary, platformGroups } from "./platform-prices.js";
import { editionListings } from "./price-policy.js";

test("platform grouping keeps each seller offer and native currency", () => {
  const source = { id: "store", name: "Store" };
  const offers = [{ id: "a", source, priceMinor: 2400, currency: "JPY" }, { id: "b", source, priceMinor: 1900, currency: "USD" }, { id: "c", source: { id: "other", name: "Other" } }];
  const groups = platformGroups(offers);
  assert.equal(groups.length, 2);
  assert.deepEqual(groups.find(group => group.source.id === "store").items, offers.slice(0, 2));
  assert.equal(offers[2].priceMinor, undefined);
});

test("platformGroups sorts items and single-currency groups by lowest price when sortByPrice is true", () => {
  const s1 = { id: "zeta", name: "Zeta" };
  const s2 = { id: "alpha", name: "Alpha" };
  const offers = [
    { id: "a1", source: s2, priceMinor: 3500, currency: "JPY" },
    { id: "z1", source: s1, priceMinor: 2800, currency: "JPY" },
    { id: "z2", source: s1, priceMinor: 2200, currency: "JPY" },
    { id: "a2", source: s2 },
  ];
  const groups = platformGroups(offers, { sortByPrice: true });
  assert.deepEqual(groups.map(g => g.source.id), ["zeta", "alpha"]);
  assert.deepEqual(groups[0].items.map(i => i.id), ["z2", "z1"]);
  assert.deepEqual(groups[1].items.map(i => i.id), ["a1", "a2"]);
});

test("editionPriceSummary computes active counts, single-currency lowest active, and latest sold", () => {
  const s1 = { id: "rakuten", name: "Rakuten" };
  const s2 = { id: "mercari", name: "Mercari" };
  const listings = [
    { id: "r1", source: s1, priceCategory: "physical_retail", status: "active", priceMinor: 3300, currency: "JPY" },
    { id: "m1", source: s2, priceCategory: "marketplace_asking", status: "active", priceMinor: 2400, currency: "JPY" },
    { id: "m2", source: s2, priceCategory: "marketplace_asking", status: "active", priceMinor: 2900, currency: "JPY" },
    { id: "s_old", source: s2, priceCategory: "marketplace_sold", status: "completed", priceMinor: 1900, currency: "JPY", observedAt: "2026-09-01" },
    { id: "s_new", source: s2, priceCategory: "marketplace_sold", status: "completed", priceMinor: 2100, currency: "JPY", observedAt: "2026-10-05" },
    { id: "e1", source: s1, priceCategory: "physical_retail", status: "ended", priceMinor: 3000, currency: "JPY" },
  ];
  const summary = editionPriceSummary(listings);
  assert.equal(summary.activeOffers.length, 3);
  assert.equal(summary.sold.length, 2);
  assert.equal(summary.previous.length, 1);
  assert.equal(summary.historyOffers.length, 3);
  assert.equal(summary.platformCount, 2);
  assert.equal(summary.lowestActive?.id, "m1");
  assert.equal(summary.latestSold?.id, "s_new");
});

test("editionPriceSummary leaves lowestActive undefined across mixed currencies", () => {
  const listings = [
    { id: "jp", source: { id: "jp", name: "JP" }, priceCategory: "physical_retail", status: "active", priceMinor: 3300, currency: "JPY" },
    { id: "us", source: { id: "us", name: "US" }, priceCategory: "physical_retail", status: "active", priceMinor: 2400, currency: "USD" },
  ];
  const summary = editionPriceSummary(listings);
  assert.equal(summary.activeOffers.length, 2);
  assert.equal(summary.platformCount, 2);
  assert.equal(summary.lowestActive, undefined);
});

test("edition comparison excludes incompatible formats and digital sales", () => {
  const physical = { id: "market", name: "Market", kind: "marketplace", photobookFormat: "physical" };
  const digital = { id: "ebook", name: "Ebook", kind: "digital_store", photobookFormat: "digital" };
  const listings = [{ id: "paper", format: "physical", source: physical, status: "active", priceType: "fixed" }, { id: "ebook", format: "digital", source: digital, status: "active", priceType: "digital", priceCategory: "digital_retail" }, { id: "invalid", format: "digital", source: digital, status: "completed", priceType: "digital" }];
  assert.deepEqual(editionListings({ format: "physical", listings }).map(item => item.id), ["paper"]);
  assert.deepEqual(editionListings({ format: "digital", listings }).map(item => item.id), ["ebook"]);
});
