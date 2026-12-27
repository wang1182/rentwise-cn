(function () {
  "use strict";

  var data = globalThis.RENTWISE_DATA;
  var S = globalThis.RentWiseScoring;

  if (!data || !S) {
    var fallback = document.getElementById("listing-grid");
    if (fallback) {
      fallback.textContent = "原型脚本没有正确加载，请刷新页面重试。";
    }
    return;
  }

  var state = {
    settings: S.createDefaultSettings(),
    selectedIds: [],
    selectionTouched: false,
    ranked: []
  };

  var dom = {
    form: document.getElementById("needs-form"),
    budget: document.getElementById("budget"),
    commute: document.getElementById("commute"),
    hourly: document.getElementById("hourly"),
    priorityCost: document.getElementById("priority-cost"),
    priorityCommute: document.getElementById("priority-commute"),
    priorityQuality: document.getElementById("priority-quality"),
    priorityCostValue: document.getElementById("priority-cost-value"),
    priorityCommuteValue: document.getElementById("priority-commute-value"),
    priorityQualityValue: document.getElementById("priority-quality-value"),
    weightCost: document.getElementById("weight-cost"),
    weightCommute: document.getElementById("weight-commute"),
    weightQuality: document.getElementById("weight-quality"),
    resetButton: document.getElementById("reset-btn"),
    summaryCount: document.getElementById("summary-count"),
    summaryPick: document.getElementById("summary-pick"),
    listingGrid: document.getElementById("listing-grid"),
    compareWrap: document.getElementById("compare-wrap"),
    selectionStatus: document.getElementById("selection-status"),
    checklistCount: document.getElementById("checklist-count"),
    checklistBar: document.getElementById("checklist-bar"),
    checklistInputs: Array.prototype.slice.call(
      document.querySelectorAll("#checklist-grid input[type='checkbox']")
    )
  };

  var HTML_ESCAPES = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  };

  var NUMBER_RULES = {
    budget: { input: dom.budget, min: 1000, max: 20000 },
    maxCommute: { input: dom.commute, min: 5, max: 120 },
    hourlyValue: { input: dom.hourly, min: 0, max: 150 }
  };

  var PRIORITY_RULES = {
    cost: { input: dom.priorityCost, output: dom.priorityCostValue, weight: dom.weightCost },
    commute: {
      input: dom.priorityCommute,
      output: dom.priorityCommuteValue,
      weight: dom.weightCommute
    },
    quality: {
      input: dom.priorityQuality,
      output: dom.priorityQualityValue,
      weight: dom.weightQuality
    }
  };

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, function (character) {
      return HTML_ESCAPES[character];
    });
  }

  function syncPriorityVisuals() {
    Object.keys(PRIORITY_RULES).forEach(function (key) {
      var rule = PRIORITY_RULES[key];
      var value = Number(rule.input.value);
      var percentage = (value / Number(rule.input.max)) * 100;
      rule.input.style.setProperty("--fill", percentage + "%");
      rule.output.textContent = String(value);
    });
  }

  function syncFormFromState() {
    dom.budget.value = String(state.settings.budget);
    dom.commute.value = String(state.settings.maxCommute);
    dom.hourly.value = String(state.settings.hourlyValue);
    dom.priorityCost.value = String(state.settings.priorities.cost);
    dom.priorityCommute.value = String(state.settings.priorities.commute);
    dom.priorityQuality.value = String(state.settings.priorities.quality);
    syncPriorityVisuals();
  }

  function renderWeights(weights) {
    Object.keys(PRIORITY_RULES).forEach(function (key) {
      var rule = PRIORITY_RULES[key];
      var percentage = (weights[key] * 100).toFixed(1) + "%";
      rule.weight.textContent = percentage;
      rule.input.setAttribute(
        "aria-valuetext",
        Number(rule.input.value) + " 分，归一化权重 " + percentage
      );
    });
  }

  function renderSummary(ranked) {
    var total = ranked.length;
    var eligible = ranked.filter(function (item) {
      return item.withinBoth;
    }).length;
    var countText = eligible
      ? total + " 套示例房源中，" + eligible + " 套同时落在预算和通勤上限内。"
      : "当前没有房源同时满足预算和通勤上限，下面仍保留全部房源，供你比较取舍。";

    var weightSum =
      state.settings.priorities.cost +
      state.settings.priorities.commute +
      state.settings.priorities.quality;
    if (weightSum <= 0) {
      countText += "三项权重都为 0，已按等权处理。";
    }

    dom.summaryCount.textContent = countText;

    var top = ranked[0];
    if (!top) {
      dom.summaryPick.textContent = "没有可推荐的房源。";
      return;
    }

    var gaps = [];
    if (!top.withinBudget) gaps.push("实际月支出超出预算");
    if (!top.withinCommute) gaps.push("通勤超出上限");

    var prefix = top.withinBoth ? "按当前权重，优先看" : "按当前权重，相对优先看";
    dom.summaryPick.textContent =
      prefix +
      "「" +
      top.listing.name +
      "」，匹配分 " +
      Math.round(top.score) +
      (gaps.length ? "，但它的" + gaps.join("、") + "。" : "。");
  }

  function listingCard(item, isDetailsOpen) {
    var listing = item.listing;
    var costs = item.costs;
    var isTop = item.rank === 1;
    var isSelected = state.selectedIds.indexOf(listing.id) !== -1;
    var selectionIsFull = state.selectedIds.length >= 3;
    var disabled = !isSelected && selectionIsFull;
    var reasons = S.buildReasons(item, state.settings);
    var warnings = S.buildWarnings(item);
    var highlights = (listing.highlights || [])
      .slice(0, 3)
      .map(function (tag) {
        return '<span class="tag">' + escapeHtml(tag) + "</span>";
      })
      .join("");
    var warningTags = warnings
      .map(function (warning) {
        return '<span class="warning-chip">' + escapeHtml(warning) + "</span>";
      })
      .join("");
    var reasonItems = reasons
      .map(function (reason) {
        return "<li>" + escapeHtml(reason) + "</li>";
      })
      .join("");

    var breakdownRows = [
      ["月租", costs.rent],
      ["物业费", costs.propertyFee],
      ["网费", costs.internet],
      ["水电估算", costs.utilities],
      ["交通月费", costs.transit],
      ["通勤时间折算", costs.timeCost]
    ]
      .map(function (row) {
        return (
          "<div><dt>" +
          escapeHtml(row[0]) +
          "</dt><dd>" +
          S.formatYuan(row[1]) +
          "</dd></div>"
        );
      })
      .join("");

    var agencyText =
      listing.agencyFee > 0 ? S.formatYuan(costs.agencyFee) : "¥0（直租）";
    var compareText = isSelected
      ? "已加入对比"
      : disabled
        ? "对比已满（最多 3 套）"
        : "加入对比";

    return (
      '<article class="listing-card' +
      (isTop ? " is-top" : "") +
      '" data-listing="' +
      escapeHtml(listing.id) +
      '">' +
      '<div class="card-topline">' +
      '<span class="rank-badge' +
      (isTop ? " rank-first" : "") +
      '">' +
      (isTop ? "首选推荐" : "匹配第 " + item.rank) +
      "</span>" +
      (item.withinBoth
        ? '<span class="fit-badge">预算与通勤均达标</span>'
        : '<span class="fit-badge is-off">有红线未达标</span>') +
      "</div>" +
      '<div class="card-head">' +
      "<div>" +
      "<h3>" +
      escapeHtml(listing.name) +
      "</h3>" +
      '<p class="listing-meta">' +
      escapeHtml(listing.district) +
      " · " +
      escapeHtml(listing.kind) +
      " · " +
      listing.size +
      "㎡</p>" +
      "</div>" +
      '<div class="score-box" aria-label="匹配分 ' +
      Math.round(item.score) +
      "， " +
      S.matchLabel(item.score) +
      '">' +
      '<span class="score-number">' +
      Math.round(item.score) +
      "</span>" +
      '<span class="score-meta"><span>/100</span><span>' +
      S.matchLabel(item.score) +
      "</span></span>" +
      "</div>" +
      "</div>" +
      '<div class="tag-row">' +
      highlights +
      "</div>" +
      '<div class="cost-highlight">' +
      '<div class="cost-main"><span class="micro-label">实际月支出</span>' +
      "<strong>" +
      S.formatYuan(costs.cashTotal) +
      "<small>/ 月</small></strong></div>" +
      '<div class="cost-sub"><span>挂牌房租 ' +
      S.formatYuan(costs.rent) +
      "</span><span>含时间折算约 " +
      S.formatYuan(costs.equivalentTotal) +
      "</span></div>" +
      "</div>" +
      '<div class="stats-row">' +
      '<div class="stat"><span>单程通勤</span><strong>' +
      listing.commuteMinutes +
      " 分钟</strong></div>" +
      '<div class="stat"><span>签约启动金</span><strong>' +
      S.formatYuan(costs.upfront) +
      "</strong></div>" +
      '<div class="stat"><span>居住品质 · 演示</span><strong>' +
      Math.round(item.qualityScore) +
      " 分</strong></div>" +
      "</div>" +
      '<ul class="reasons">' +
      reasonItems +
      "</ul>" +
      '<div class="warning-row">' +
      warningTags +
      "</div>" +
      '<details class="cost-details" data-id="' +
      escapeHtml(listing.id) +
      '"' +
      (isDetailsOpen ? " open" : "") +
      ">" +
      "<summary><span>这笔账怎么算的</span><span class=\"summary-hint\">" +
      listing.depositMonths +
      " 个月押金</span></summary>" +
      '<div class="details-body">' +
      '<dl class="breakdown">' +
      breakdownRows +
      '<div class="breakdown-sum breakdown-actual"><dt>实际月支出</dt><dd>' +
      S.formatYuan(costs.cashTotal) +
      "</dd></div>" +
      '<div class="breakdown-extra"><dt>加：通勤时间折算</dt><dd>' +
      S.formatYuan(costs.timeCost) +
      "</dd></div>" +
      '<div class="breakdown-sum"><dt>含时间折算的等值月成本</dt><dd>' +
      S.formatYuan(costs.equivalentTotal) +
      "</dd></div>" +
      "</dl>" +
      '<p class="formula-note">通勤时间折算 = ' +
      listing.commuteMinutes +
      " 分钟 × " +
      state.settings.tripsPerDay +
      " 程 × " +
      state.settings.workdaysPerMonth +
      " 个工作日 × " +
      state.settings.hourlyValue +
      " 元/小时 ÷ 60 ≈ " +
      S.formatYuan(costs.timeCost) +
      "。时间价值只用于参考账本，不进入匹配分，避免和通勤权重重复计权。</p>" +
      '<p class="formula-note">签约启动金 = 首月房租 ' +
      S.formatYuan(costs.rent) +
      " + 押金 " +
      S.formatYuan(costs.deposit) +
      "（" +
      listing.depositMonths +
      " 个月）+ 中介费 " +
      agencyText +
      " = " +
      S.formatYuan(costs.upfront) +
      "。</p>" +
      '<p class="formula-note">居住品质演示分（非实地检测）：' +
      escapeHtml(listing.qualityNote) +
      "</p>" +
      '<p class="formula-note demo-footnote">以上均为虚构演示数据，不代表真实房源。</p>' +
      "</div>" +
      "</details>" +
      '<label class="compare-toggle" title="' +
      (disabled ? "最多同时对比 3 套，请先取消一套" : "") +
      '">' +
      '<input type="checkbox" data-compare="' +
      escapeHtml(listing.id) +
      '"' +
      (isSelected ? " checked" : "") +
      (disabled ? " disabled" : "") +
      ">" +
      '<span class="toggle-box" aria-hidden="true"></span>' +
      "<span>" +
      compareText +
      "</span>" +
      "</label>" +
      "</article>"
    );
  }

  function renderListings(ranked) {
    var openIds = {};
    Array.prototype.slice
      .call(dom.listingGrid.querySelectorAll("details[data-id]"))
      .forEach(function (details) {
        if (details.open) openIds[details.dataset.id] = true;
      });

    dom.listingGrid.innerHTML = ranked
      .map(function (item) {
        return listingCard(item, Boolean(openIds[item.listing.id]));
      })
      .join("");
  }

  function updateSelectionStatus(count) {
    if (count <= 0) {
      dom.selectionStatus.textContent = "还没有选择对比房源";
      return;
    }

    dom.selectionStatus.textContent =
      "已选 " +
      count +
      " / 3 套" +
      (count >= 3 ? " · 先取消一套，再添加新的" : " · 最多同时对比 3 套");
  }

  function renderComparison(ranked) {
    var selected = ranked.filter(function (item) {
      return state.selectedIds.indexOf(item.listing.id) !== -1;
    });

    updateSelectionStatus(selected.length);

    if (!selected.length) {
      dom.compareWrap.innerHTML =
        '<div class="compare-empty"><span class="empty-mark">⇄</span>' +
        "<strong>还没有可对比的房源</strong>" +
        "<p>回到上面的推荐卡片，勾选 1–3 套你想放在一起看的房子。</p></div>";
      return;
    }

    var bestCash = Math.min.apply(
      null,
      selected.map(function (item) {
        return item.costs.cashTotal;
      })
    );
    var bestUpfront = Math.min.apply(
      null,
      selected.map(function (item) {
        return item.costs.upfront;
      })
    );
    var bestCommute = Math.min.apply(
      null,
      selected.map(function (item) {
        return item.listing.commuteMinutes;
      })
    );
    var bestQuality = Math.max.apply(
      null,
      selected.map(function (item) {
        return item.qualityScore;
      })
    );

    var headCells = selected
      .map(function (item) {
        return (
          '<th scope="col">' +
          '<span class="col-rank">' +
          (item.rank === 1 ? "首选" : "#" + item.rank) +
          "</span>" +
          '<span class="col-name">' +
          escapeHtml(item.listing.name) +
          "</span>" +
          "</th>"
        );
      })
      .join("");

    function row(label, cells) {
      return (
        '<tr><th scope="row">' +
        label +
        "</th>" +
        cells
          .map(function (cell) {
            return "<td>" + cell + "</td>";
          })
          .join("") +
        "</tr>"
      );
    }

    var rows = [];

    rows.push(
      row(
        "匹配分",
        selected.map(function (item) {
          return (
            '<span class="cell-score">' +
            Math.round(item.score) +
            '</span><span class="table-note">' +
            S.matchLabel(item.score) +
            "</span>"
          );
        })
      )
    );

    rows.push(
      row(
        "实际月支出",
        selected.map(function (item) {
          var tag =
            item.costs.cashTotal === bestCash ? '<span class="best-tag">最低</span>' : "";
          var over = item.withinBudget
            ? ""
            : '<span class="warn-text">超预算 ' +
              S.formatYuan(item.costs.cashTotal - item.settings.budget) +
              "</span>";
          return (
            '<span class="cell-strong">' +
            S.formatYuan(item.costs.cashTotal) +
            "</span>" +
            tag +
            over
          );
        })
      )
    );

    rows.push(
      row(
        "含时间折算（参考）",
        selected.map(function (item) {
          return (
            '<span class="cell-strong">' +
            S.formatYuan(item.costs.equivalentTotal) +
            "</span>" +
            '<span class="table-note">只作参考，不参与匹配分</span>'
          );
        })
      )
    );

    rows.push(
      row(
        "月租",
        selected.map(function (item) {
          return (
            S.formatYuan(item.costs.rent) +
            '<span class="table-note">实际月支出另含 ' +
            S.formatYuan(item.costs.cashTotal - item.costs.rent) +
            "</span>"
          );
        })
      )
    );

    rows.push(
      row(
        "签约启动金",
        selected.map(function (item) {
          var tag =
            item.costs.upfront === bestUpfront
              ? '<span class="best-tag">最低</span>'
              : "";
          return (
            S.formatYuan(item.costs.upfront) +
            tag +
            '<span class="table-note">押金 ' +
            item.listing.depositMonths +
            " 个月 + 首月房租" +
            (item.listing.agencyFee > 0 ? " + 中介费" : " · 直租无中介费") +
            "</span>"
          );
        })
      )
    );

    rows.push(
      row(
        "单程通勤",
        selected.map(function (item) {
          var tag =
            item.listing.commuteMinutes === bestCommute
              ? '<span class="best-tag">最快</span>'
              : "";
          var over = item.withinCommute
            ? ""
            : '<span class="warn-text">超上限 ' +
              (item.listing.commuteMinutes - item.settings.maxCommute) +
              " 分钟</span>";
          return (
            '<span class="cell-strong">' +
            item.listing.commuteMinutes +
            " 分钟</span>" +
            tag +
            over
          );
        })
      )
    );

    rows.push(
      row(
        "面积 / 户型",
        selected.map(function (item) {
          return (
            item.listing.size +
            "㎡" +
            '<span class="table-note">' +
            escapeHtml(item.listing.kind) +
            "</span>"
          );
        })
      )
    );

    rows.push(
      row(
        "居住品质",
        selected.map(function (item) {
          var tag =
            item.qualityScore === bestQuality ? '<span class="best-tag">最高</span>' : "";
          return (
            Math.round(item.qualityScore) +
            " / 100" +
            tag +
            '<span class="table-note">演示评分</span>'
          );
        })
      )
    );

    rows.push(
      row(
        "其他月度费用",
        selected.map(function (item) {
          return (
            '<span class="table-stack">' +
            "<span>物业 + 网费 " +
            S.formatYuan(item.costs.fixed) +
            "</span>" +
            "<span>水电估算 " +
            S.formatYuan(item.costs.utilities) +
            "</span>" +
            "<span>交通月费 " +
            S.formatYuan(item.costs.transit) +
            "</span>" +
            "</span>"
          );
        })
      )
    );

    rows.push(
      row(
        "主要亮点",
        selected.map(function (item) {
          return escapeHtml((item.listing.highlights || []).join("、"));
        })
      )
    );

    rows.push(
      row(
        "需要核验",
        selected.map(function (item) {
          return escapeHtml((item.listing.risks || []).join("；"));
        })
      )
    );

    dom.compareWrap.innerHTML =
      '<p class="scroll-hint" aria-hidden="true">← 左右滑动查看全部房源 →</p>' +
      '<div class="table-scroll" tabindex="0" role="region" aria-label="房源对比表，可横向滚动">' +
      '<table class="compare-table">' +
      '<caption class="sr-only">所选房源的横向对比</caption>' +
      "<thead><tr>" +
      '<th scope="col">比较项</th>' +
      headCells +
      "</tr></thead>" +
      "<tbody>" +
      rows.join("") +
      "</tbody>" +
      "</table>" +
      "</div>" +
      '<p class="compare-footnote">“最低 / 最快 / 最高”只在当前勾选的房源之间比较。匹配分越高，只表示越符合你设定的权重，不代表房源更真实或更好。</p>';
  }

  function renderResults() {
    var ranked = S.rankListings(data.listings, state.settings);
    state.ranked = ranked;

    if (!state.selectionTouched) {
      state.selectedIds = ranked.slice(0, 3).map(function (item) {
        return item.listing.id;
      });
    }

    var validIds = {};
    ranked.forEach(function (item) {
      validIds[item.listing.id] = true;
    });
    state.selectedIds = state.selectedIds
      .filter(function (id) {
        return validIds[id];
      })
      .slice(0, 3);

    renderWeights(S.normalizeWeights(state.settings.priorities));
    renderSummary(ranked);
    renderListings(ranked);
    renderComparison(ranked);
  }

  function commitNumberInput(key) {
    var rule = NUMBER_RULES[key];
    var value = Number(rule.input.value);
    if (rule.input.value.trim() === "" || !Number.isFinite(value)) {
      value = state.settings[key];
    }
    value = Math.min(rule.max, Math.max(rule.min, value));
    rule.input.value = String(value);
    if (state.settings[key] !== value) {
      state.settings[key] = value;
      renderResults();
    }
  }

  function bindNumberInput(key) {
    var rule = NUMBER_RULES[key];
    rule.input.addEventListener("input", function () {
      var value = Number(rule.input.value);
      if (Number.isFinite(value) && value >= rule.min) {
        state.settings[key] = Math.min(value, rule.max);
        renderResults();
      }
    });
    rule.input.addEventListener("change", function () {
      commitNumberInput(key);
    });
    rule.input.addEventListener("blur", function () {
      commitNumberInput(key);
    });
  }

  function bindPriorityInput(key) {
    var rule = PRIORITY_RULES[key];
    rule.input.addEventListener("input", function () {
      state.settings.priorities[key] = Number(rule.input.value);
      syncPriorityVisuals();
      renderResults();
    });
  }

  function updateChecklist() {
    var checked = 0;
    dom.checklistInputs.forEach(function (input) {
      var label = input.closest(".check-item");
      if (label) label.classList.toggle("is-checked", input.checked);
      if (input.checked) checked += 1;
    });

    dom.checklistCount.textContent = String(checked);
    dom.checklistBar.style.width = (checked / dom.checklistInputs.length) * 100 + "%";
  }

  function bindEvents() {
    dom.form.addEventListener("submit", function (event) {
      event.preventDefault();
    });

    Object.keys(NUMBER_RULES).forEach(bindNumberInput);
    Object.keys(PRIORITY_RULES).forEach(bindPriorityInput);

    dom.resetButton.addEventListener("click", function () {
      state.settings = S.createDefaultSettings();
      state.selectionTouched = false;
      state.selectedIds = [];
      syncFormFromState();
      renderResults();
    });

    dom.listingGrid.addEventListener("change", function (event) {
      var checkbox = event.target.closest("input[data-compare]");
      if (!checkbox) return;

      var id = checkbox.dataset.compare;
      if (checkbox.checked) {
        if (state.selectedIds.length >= 3) {
          checkbox.checked = false;
          return;
        }
        state.selectedIds.push(id);
      } else {
        state.selectedIds = state.selectedIds.filter(function (selectedId) {
          return selectedId !== id;
        });
      }

      state.selectionTouched = true;
      renderResults();

      var replacement = dom.listingGrid.querySelector(
        'input[data-compare="' + id + '"]'
      );
      if (replacement) replacement.focus({ preventScroll: true });
    });

    dom.checklistInputs.forEach(function (input) {
      input.addEventListener("change", updateChecklist);
    });
  }

  syncFormFromState();
  bindEvents();
  updateChecklist();
  renderResults();
})();
