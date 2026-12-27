(function (root, factory) {
  "use strict";

  var api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.RentWiseScoring = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var DEFAULTS = Object.freeze({
    budget: 3500,
    maxCommute: 40,
    hourlyValue: 20,
    priorities: Object.freeze({ cost: 5, commute: 4, quality: 3 }),
    workdaysPerMonth: 22,
    tripsPerDay: 2
  });

  function toFinite(value, fallback) {
    var number = Number(value);
    return Number.isFinite(number) ? number : fallback;
  }

  function nonNegative(value) {
    return Math.max(0, toFinite(value, 0));
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function createDefaultSettings() {
    return {
      budget: DEFAULTS.budget,
      maxCommute: DEFAULTS.maxCommute,
      hourlyValue: DEFAULTS.hourlyValue,
      priorities: {
        cost: DEFAULTS.priorities.cost,
        commute: DEFAULTS.priorities.commute,
        quality: DEFAULTS.priorities.quality
      },
      workdaysPerMonth: DEFAULTS.workdaysPerMonth,
      tripsPerDay: DEFAULTS.tripsPerDay
    };
  }

  function normalizeSettings(rawSettings) {
    var input = rawSettings || {};
    var inputPriorities = input.priorities || {};

    return {
      budget: Math.max(1, toFinite(input.budget, DEFAULTS.budget)),
      maxCommute: Math.max(1, toFinite(input.maxCommute, DEFAULTS.maxCommute)),
      hourlyValue: nonNegative(
        input.hourlyValue === undefined ? DEFAULTS.hourlyValue : input.hourlyValue
      ),
      priorities: {
        cost: nonNegative(
          inputPriorities.cost === undefined
            ? DEFAULTS.priorities.cost
            : inputPriorities.cost
        ),
        commute: nonNegative(
          inputPriorities.commute === undefined
            ? DEFAULTS.priorities.commute
            : inputPriorities.commute
        ),
        quality: nonNegative(
          inputPriorities.quality === undefined
            ? DEFAULTS.priorities.quality
            : inputPriorities.quality
        )
      },
      workdaysPerMonth: Math.max(
        1,
        toFinite(input.workdaysPerMonth, DEFAULTS.workdaysPerMonth)
      ),
      tripsPerDay: nonNegative(
        input.tripsPerDay === undefined ? DEFAULTS.tripsPerDay : input.tripsPerDay
      )
    };
  }

  function normalizeWeights(rawPriorities) {
    var input = rawPriorities || {};
    var raw = {
      cost: nonNegative(input.cost),
      commute: nonNegative(input.commute),
      quality: nonNegative(input.quality)
    };
    var sum = raw.cost + raw.commute + raw.quality;

    if (sum <= 0) {
      return { cost: 1 / 3, commute: 1 / 3, quality: 1 / 3 };
    }

    return {
      cost: raw.cost / sum,
      commute: raw.commute / sum,
      quality: raw.quality / sum
    };
  }

  function formatYuan(value) {
    var rounded = Math.round(toFinite(value, 0));
    var sign = rounded < 0 ? "-" : "";
    return sign + "¥" + Math.abs(rounded).toLocaleString("en-US");
  }

  function calculateCosts(listing, rawSettings) {
    var settings = normalizeSettings(rawSettings);
    var rent = Math.round(nonNegative(listing.rent));
    var propertyFee = Math.round(nonNegative(listing.propertyFee));
    var internet = Math.round(nonNegative(listing.internet));
    var utilities = Math.round(nonNegative(listing.utilities));
    var transit = Math.round(nonNegative(listing.commuteFare));
    var deposit = Math.round(rent * nonNegative(listing.depositMonths));
    var agencyFee = Math.round(nonNegative(listing.agencyFee));
    var commuteMinutes = nonNegative(listing.commuteMinutes);
    var timeCost = Math.round(
      (settings.hourlyValue *
        settings.tripsPerDay *
        settings.workdaysPerMonth *
        commuteMinutes) /
        60
    );
    var fixed = propertyFee + internet;
    var cashTotal = rent + fixed + utilities + transit;

    return {
      rent: rent,
      propertyFee: propertyFee,
      internet: internet,
      fixed: fixed,
      utilities: utilities,
      transit: transit,
      timeCost: timeCost,
      cashTotal: cashTotal,
      equivalentTotal: cashTotal + timeCost,
      deposit: deposit,
      agencyFee: agencyFee,
      upfront: rent + deposit + agencyFee
    };
  }

  function scoreListing(listing, rawSettings) {
    var settings = normalizeSettings(rawSettings);
    var costs = calculateCosts(listing, settings);
    var weights = normalizeWeights(settings.priorities);
    var commuteMinutes = nonNegative(listing.commuteMinutes);
    var quality = clamp(nonNegative(listing.quality), 0, 100);

    // 费用分只用实际现金月支出，不用“含通勤时间的参考月成本”。
    // 这样通勤时间不会被算两次：一次进费用分，一次进通勤分。
    // 预算等于实际月支出时费用项为 50 分；
    // 每省下预算的 10% 加 10 分，每超出预算的 10% 扣 10 分。
    var costScore = clamp(150 - (100 * costs.cashTotal) / settings.budget, 0, 100);
    // 通勤上限处为 40 分，0 分钟封顶 100 分；
    // 超过上限后按比例继续扣分。
    var commuteScore = clamp(140 - (100 * commuteMinutes) / settings.maxCommute, 0, 100);
    var rawScore =
      weights.cost * costScore +
      weights.commute * commuteScore +
      weights.quality * quality;

    return {
      listing: listing,
      settings: settings,
      costs: costs,
      weights: weights,
      costScore: costScore,
      commuteScore: commuteScore,
      qualityScore: quality,
      score: Math.round(rawScore * 10) / 10,
      scoreRaw: rawScore,
      withinBudget: costs.cashTotal <= settings.budget,
      withinCommute: commuteMinutes <= settings.maxCommute,
      withinBoth:
        costs.cashTotal <= settings.budget && commuteMinutes <= settings.maxCommute
    };
  }

  function rankListings(listings, rawSettings) {
    return (listings || [])
      .map(function (listing) {
        return scoreListing(listing, rawSettings);
      })
      .sort(function (a, b) {
        return (
          b.scoreRaw - a.scoreRaw ||
          a.costs.cashTotal - b.costs.cashTotal ||
          nonNegative(a.listing.commuteMinutes) - nonNegative(b.listing.commuteMinutes) ||
          String(a.listing.id).localeCompare(String(b.listing.id))
        );
      })
      .map(function (item, index) {
        item.rank = index + 1;
        return item;
      });
  }

  function matchLabel(score) {
    if (score >= 80) return "很匹配";
    if (score >= 65) return "值得优先看";
    if (score >= 50) return "可作备选";
    return "优先度较低";
  }

  function buildReasons(item, rawSettings) {
    var settings = rawSettings ? normalizeSettings(rawSettings) : item.settings;
    var listing = item.listing;
    var budgetGap = Math.round(settings.budget - item.costs.cashTotal);
    var commuteGap = settings.maxCommute - nonNegative(listing.commuteMinutes);
    var reasons = [];

    if (budgetGap > 0) {
      reasons.push(
        "实际月支出 " +
          formatYuan(item.costs.cashTotal) +
          "，比预算低 " +
          formatYuan(budgetGap) +
          "。"
      );
    } else if (budgetGap === 0) {
      reasons.push("实际月支出 " + formatYuan(item.costs.cashTotal) + "，正好在预算线上。");
    } else {
      reasons.push(
        "实际月支出 " +
          formatYuan(item.costs.cashTotal) +
          "，超出预算 " +
          formatYuan(-budgetGap) +
          "。"
      );
    }

    if (commuteGap > 0) {
      reasons.push(
        "单程通勤 " +
          listing.commuteMinutes +
          " 分钟，比上限少 " +
          commuteGap +
          " 分钟。"
      );
    } else if (commuteGap === 0) {
      reasons.push("单程通勤 " + listing.commuteMinutes + " 分钟，正好在通勤上限上。");
    } else {
      reasons.push(
        "单程通勤 " +
          listing.commuteMinutes +
          " 分钟，超出上限 " +
          -commuteGap +
          " 分钟。"
      );
    }

    var highlights = Array.isArray(listing.highlights)
      ? listing.highlights.slice(0, 2).join("、")
      : "";
    reasons.push(
      "居住品质演示分 " +
        Math.round(item.qualityScore) +
        "/100" +
        (highlights ? "，" + highlights + "。" : "。")
    );

    return reasons;
  }

  function buildWarnings(item) {
    var warnings = [];
    var settings = item.settings;

    if (item.costs.cashTotal > settings.budget) {
      warnings.push("超出预算 " + formatYuan(item.costs.cashTotal - settings.budget));
    }
    if (nonNegative(item.listing.commuteMinutes) > settings.maxCommute) {
      warnings.push(
        "通勤超上限 " +
          (nonNegative(item.listing.commuteMinutes) - settings.maxCommute) +
          " 分钟"
      );
    }
    (item.listing.risks || []).forEach(function (risk) {
      warnings.push(risk);
    });

    return warnings;
  }

  return {
    DEFAULTS: DEFAULTS,
    clamp: clamp,
    createDefaultSettings: createDefaultSettings,
    normalizeSettings: normalizeSettings,
    normalizeWeights: normalizeWeights,
    formatYuan: formatYuan,
    calculateCosts: calculateCosts,
    scoreListing: scoreListing,
    rankListings: rankListings,
    matchLabel: matchLabel,
    buildReasons: buildReasons,
    buildWarnings: buildWarnings
  };
});
