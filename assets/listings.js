(function (root) {
  "use strict";

  var data = {
    meta: {
      commuteDestination: "软件园（演示通勤点）",
      workdaysPerMonth: 22,
      tripsPerDay: 2,
      disclosure: "所有房源、时间、费用与品质评分均为虚构演示数据，不代表真实房源。"
    },
    listings: [
      {
        id: "chen-guang-li",
        name: "晨光里 · 独卫单间",
        district: "高新区 · 示例片区",
        kind: "整租单间",
        size: 28,
        rent: 2400,
        depositMonths: 1,
        agencyFee: 1200,
        propertyFee: 80,
        internet: 50,
        utilities: 120,
        commuteMinutes: 28,
        commuteFare: 120,
        quality: 80,
        highlights: ["独立卫浴", "可做饭", "有电梯"],
        risks: ["商水商电，水电单价待确认", "中介费 0.5 个月"],
        qualityNote: "朝南、有电梯、独立卫浴，适合一个人住。"
      },
      {
        id: "he-ping-li",
        name: "和平里 · 合租次卧",
        district: "老城区 · 示例片区",
        kind: "合租次卧",
        size: 14,
        rent: 1850,
        depositMonths: 1,
        agencyFee: 925,
        propertyFee: 60,
        internet: 40,
        utilities: 80,
        commuteMinutes: 42,
        commuteFare: 100,
        quality: 64,
        highlights: ["租金较低", "包物业", "公交便利"],
        risks: ["合租公共区域规则待确认", "次卧朝北，采光一般"],
        qualityNote: "价格友好，但需要和室友共用客厅与卫生间。"
      },
      {
        id: "mei-yuan-xin-cun",
        name: "梅园新村 · 一居室",
        district: "中心城区 · 示例片区",
        kind: "整租一居",
        size: 41,
        rent: 3000,
        depositMonths: 2,
        agencyFee: 1500,
        propertyFee: 100,
        internet: 60,
        utilities: 150,
        commuteMinutes: 18,
        commuteFare: 88,
        quality: 86,
        highlights: ["整租一居", "独立厨房", "采光好"],
        risks: ["押二付一，签约启动金较高", "临街，早晚可能有噪音"],
        qualityNote: "空间和独立性最好，代价是更高的前期资金和月成本。"
      },
      {
        id: "tech-park-youth",
        name: "科技园 · 青年公寓",
        district: "科技园 · 示例片区",
        kind: "品牌公寓单间",
        size: 24,
        rent: 2600,
        depositMonths: 1,
        agencyFee: 0,
        propertyFee: 120,
        internet: 80,
        utilities: 220,
        commuteMinutes: 12,
        commuteFare: 0,
        quality: 74,
        highlights: ["通勤最短", "直租无中介费", "有电梯"],
        risks: ["水电按商用价估算，空调季可能上涨", "服务费是否上调待确认"],
        qualityNote: "通勤和生活便利性突出，但房间不大，水电费用有波动。"
      },
      {
        id: "gui-hua-xiang",
        name: "桂花巷 · 老小区一居",
        district: "老城区 · 示例片区",
        kind: "整租一居",
        size: 38,
        rent: 2100,
        depositMonths: 1,
        agencyFee: 1050,
        propertyFee: 50,
        internet: 50,
        utilities: 100,
        commuteMinutes: 36,
        commuteFare: 110,
        quality: 62,
        highlights: ["总价低", "整租一居", "独立厨房"],
        risks: ["无电梯，位于 5 层", "北向，采光一般"],
        qualityNote: "总价最低，但房龄、采光和爬楼是明显代价。"
      },
      {
        id: "hu-bin",
        name: "湖滨 · 合租主卧",
        district: "湖滨 · 示例片区",
        kind: "合租主卧",
        size: 20,
        rent: 2300,
        depositMonths: 1.5,
        agencyFee: 1150,
        propertyFee: 70,
        internet: 40,
        utilities: 95,
        commuteMinutes: 33,
        commuteFare: 120,
        quality: 70,
        highlights: ["独立卫浴", "带阳台", "房间较大"],
        risks: ["二房东转租，授权文件待核验", "室友作息和公共区域规则待确认"],
        qualityNote: "主卧带独卫和阳台，需重点核验转租授权与合住规则。"
      }
    ]
  };

  if (typeof module === "object" && module.exports) {
    module.exports = data;
  }
  root.RENTWISE_DATA = data;
})(typeof globalThis !== "undefined" ? globalThis : this);
