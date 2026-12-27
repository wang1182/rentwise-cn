"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const data = require("../assets/listings.js");
const scoring = require("../assets/scoring.js");

const defaults = scoring.createDefaultSettings();

function listingById(id) {
  const listing = data.listings.find((item) => item.id === id);
  assert.ok(listing, `找不到示例房源：${id}`);
  return listing;
}

test("费用：晨光里分成实际月支出与含通勤时间的参考月成本", () => {
  const costs = scoring.calculateCosts(listingById("chen-guang-li"), defaults);

  assert.equal(costs.timeCost, 411);
  assert.equal(costs.cashTotal, 2770);
  assert.equal(costs.equivalentTotal, 3181);
  assert.equal(costs.deposit, 2400);
  assert.equal(costs.agencyFee, 1200);
  assert.equal(costs.upfront, 6000);
});

test("费用：通勤时间每小时值多少钱只影响参考月成本，不影响实际月支出、启动金、排序或达标判定", () => {
  const listing = listingById("chen-guang-li");
  const noTimeValue = scoring.calculateCosts(listing, {
    ...defaults,
    hourlyValue: 0
  });
  const doubleTimeValue = scoring.calculateCosts(listing, {
    ...defaults,
    hourlyValue: 40
  });

  assert.equal(noTimeValue.timeCost, 0);
  assert.equal(noTimeValue.cashTotal, 2770);
  assert.equal(noTimeValue.equivalentTotal, 2770);
  assert.equal(noTimeValue.upfront, 6000);
  assert.equal(doubleTimeValue.timeCost, 821);
  assert.equal(doubleTimeValue.cashTotal, 2770);
  assert.equal(doubleTimeValue.equivalentTotal, 3591);
  assert.equal(doubleTimeValue.upfront, 6000);

  const rankedAtZero = scoring.rankListings(data.listings, {
    ...defaults,
    hourlyValue: 0
  });
  const rankedAtForty = scoring.rankListings(data.listings, {
    ...defaults,
    hourlyValue: 40
  });
  assert.deepEqual(
    rankedAtZero.map((item) => [item.listing.id, item.score, item.withinBoth]),
    rankedAtForty.map((item) => [item.listing.id, item.score, item.withinBoth]),
    "通勤时间每小时值多少钱不应影响排序或双达标判定，避免把通勤算两遍"
  );
});

test("权重：5 / 4 / 3 归一化为 41.7% / 33.3% / 25.0%", () => {
  const weights = scoring.normalizeWeights({ cost: 5, commute: 4, quality: 3 });

  assert.ok(Math.abs(weights.cost - 5 / 12) < 1e-12);
  assert.ok(Math.abs(weights.commute - 4 / 12) < 1e-12);
  assert.ok(Math.abs(weights.quality - 3 / 12) < 1e-12);
  assert.ok(Math.abs(weights.cost + weights.commute + weights.quality - 1) < 1e-12);
});

test("权重：三项全为 0 时按等权处理", () => {
  const weights = scoring.normalizeWeights({ cost: 0, commute: 0, quality: 0 });

  assert.equal(weights.cost, 1 / 3);
  assert.equal(weights.commute, 1 / 3);
  assert.equal(weights.quality, 1 / 3);
});

test("评分：实际月支出等于预算时费用项为 50 分，省 10% 加 10 分", () => {
  const onlyCost = {
    ...defaults,
    priorities: { cost: 1, commute: 0, quality: 0 },
    hourlyValue: 0
  };
  const atBudget = scoring.scoreListing(
    { id: "at-budget", rent: 3500, commuteMinutes: 0, quality: 0 },
    onlyCost
  );
  const tenBelow = scoring.scoreListing(
    { id: "ten-below", rent: 3150, commuteMinutes: 0, quality: 0 },
    onlyCost
  );
  const tenAbove = scoring.scoreListing(
    { id: "ten-above", rent: 3850, commuteMinutes: 0, quality: 0 },
    onlyCost
  );
  const farBelow = scoring.scoreListing(
    { id: "far-below", rent: 1000, commuteMinutes: 0, quality: 0 },
    onlyCost
  );

  assert.equal(atBudget.costScore, 50);
  assert.equal(tenBelow.costScore, 60);
  assert.equal(tenAbove.costScore, 40);
  assert.equal(farBelow.costScore, 100);
});

test("评分：通勤上限处为 40 分，0 分钟封顶 100 分", () => {
  const onlyCommute = {
    ...defaults,
    priorities: { cost: 0, commute: 1, quality: 0 },
    hourlyValue: 0
  };

  const zero = scoring.scoreListing(
    { id: "zero", rent: 0, commuteMinutes: 0, quality: 0 },
    onlyCommute
  );
  const atLimit = scoring.scoreListing(
    { id: "at-limit", rent: 0, commuteMinutes: 40, quality: 0 },
    onlyCommute
  );
  const overLimit = scoring.scoreListing(
    { id: "over-limit", rent: 0, commuteMinutes: 56, quality: 0 },
    onlyCommute
  );

  assert.equal(zero.commuteScore, 100);
  assert.equal(atLimit.commuteScore, 40);
  assert.equal(overLimit.commuteScore, 0);
});

test("默认推荐：科技园青年公寓排第一，6 套中有 5 套同时达标", () => {
  const ranked = scoring.rankListings(data.listings, defaults);

  assert.equal(ranked.length, 6);
  assert.deepEqual(
    ranked.map((item) => item.listing.id),
    [
      "tech-park-youth",
      "mei-yuan-xin-cun",
      "chen-guang-li",
      "hu-bin",
      "gui-hua-xiang",
      "he-ping-li"
    ]
  );
  assert.equal(ranked[0].score, 78.4);
  assert.equal(ranked[0].costs.cashTotal, 3020);
  assert.equal(ranked[0].costs.equivalentTotal, 3196);
  assert.equal(ranked.filter((item) => item.withinBoth).length, 5);
});

test("红线状态：默认条件下只有和平里超通勤；预算收紧后梅园和科技园会超预算", () => {
  const ranked = scoring.rankListings(data.listings, defaults);
  const byId = Object.fromEntries(ranked.map((item) => [item.listing.id, item]));

  assert.equal(byId["mei-yuan-xin-cun"].withinBudget, true);
  assert.equal(byId["mei-yuan-xin-cun"].withinCommute, true);
  assert.equal(byId["mei-yuan-xin-cun"].withinBoth, true);

  assert.equal(byId["he-ping-li"].withinBudget, true);
  assert.equal(byId["he-ping-li"].withinCommute, false);
  assert.equal(byId["he-ping-li"].withinBoth, false);

  assert.equal(byId["tech-park-youth"].withinBudget, true);
  assert.equal(byId["tech-park-youth"].withinCommute, true);
  assert.equal(byId["tech-park-youth"].withinBoth, true);

  const tight = scoring.rankListings(data.listings, { ...defaults, budget: 3000 });
  const tightById = Object.fromEntries(tight.map((item) => [item.listing.id, item]));
  assert.equal(tightById["tech-park-youth"].withinBudget, false);
  assert.equal(tightById["mei-yuan-xin-cun"].withinBudget, false);
  assert.equal(tightById["chen-guang-li"].withinBudget, true);
  assert.equal(tight.filter((item) => item.withinBoth).length, 3);
});

test("解释：推荐理由和提醒都明确说出实际月支出、超预算与超通勤", () => {
  const ranked = scoring.rankListings(data.listings, defaults);
  const byId = Object.fromEntries(ranked.map((item) => [item.listing.id, item]));

  const topReasons = scoring.buildReasons(byId["tech-park-youth"], defaults);
  assert.match(topReasons[0], /实际月支出 ¥3,020/);
  assert.match(topReasons[0], /比预算低 ¥480/);
  assert.match(topReasons[1], /12 分钟/);
  assert.match(topReasons[1], /比上限少 28 分钟/);

  const tightSettings = { ...defaults, budget: 3000 };
  const tightById = Object.fromEntries(
    scoring.rankListings(data.listings, tightSettings).map((item) => [item.listing.id, item])
  );
  const overBudget = scoring.buildReasons(byId["mei-yuan-xin-cun"], tightSettings);
  assert.match(overBudget[0], /实际月支出 ¥3,398/);
  assert.match(overBudget[0], /超出预算 ¥398/);
  assert.ok(
    scoring
      .buildWarnings(tightById["mei-yuan-xin-cun"])
      .some((warning) => warning === "超出预算 ¥398")
  );

  const overCommute = scoring.buildReasons(byId["he-ping-li"], defaults);
  assert.match(overCommute[1], /超出上限 2 分钟/);
  assert.ok(
    scoring
      .buildWarnings(byId["he-ping-li"])
      .some((warning) => warning === "通勤超上限 2 分钟")
  );
});

test("排序：同分时依次按实际月支出、通勤时间、id 稳定排序", () => {
  const settings = {
    ...defaults,
    priorities: { cost: 1, commute: 0, quality: 0 },
    hourlyValue: 0
  };
  const listings = [
    { id: "b", rent: 3500, commuteMinutes: 30, quality: 0 },
    { id: "a", rent: 3500, commuteMinutes: 10, quality: 0 },
    { id: "c", rent: 3500, commuteMinutes: 10, quality: 0 },
    { id: "d", rent: 3000, commuteMinutes: 50, quality: 0 }
  ];
  const originalOrder = listings.map((item) => item.id);
  const ranked = scoring.rankListings(listings, settings);

  assert.deepEqual(
    ranked.map((item) => item.listing.id),
    ["d", "a", "c", "b"]
  );
  assert.deepEqual(
    listings.map((item) => item.id),
    originalOrder,
    "排序不应修改传入数组"
  );
});

test("示例数据：6 套房源字段完整、id 唯一、说明中都标为虚构", () => {
  assert.equal(data.listings.length, 6);
  assert.equal(new Set(data.listings.map((item) => item.id)).size, 6);
  assert.match(data.meta.disclosure, /虚构/);

  for (const listing of data.listings) {
    assert.ok(listing.name.length > 0);
    assert.ok(listing.district.length > 0);
    assert.ok(listing.kind.length > 0);
    assert.ok(Number.isFinite(listing.size) && listing.size > 0);
    assert.ok(Number.isFinite(listing.rent) && listing.rent > 0);
    assert.ok(Number.isFinite(listing.depositMonths) && listing.depositMonths >= 1);
    assert.ok(Number.isFinite(listing.agencyFee) && listing.agencyFee >= 0);
    assert.ok(Number.isFinite(listing.propertyFee) && listing.propertyFee >= 0);
    assert.ok(Number.isFinite(listing.internet) && listing.internet >= 0);
    assert.ok(Number.isFinite(listing.utilities) && listing.utilities >= 0);
    assert.ok(Number.isFinite(listing.commuteMinutes) && listing.commuteMinutes > 0);
    assert.ok(Number.isFinite(listing.commuteFare) && listing.commuteFare >= 0);
    assert.ok(
      Number.isFinite(listing.quality) && listing.quality >= 0 && listing.quality <= 100
    );
    assert.ok(Array.isArray(listing.highlights) && listing.highlights.length >= 2);
    assert.ok(Array.isArray(listing.risks) && listing.risks.length >= 1);
    assert.ok(listing.qualityNote.length > 0);
  }
});
