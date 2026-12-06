'use strict';

const FORBIDDEN_KEYWORDS = [
  'cờ bạc', 'co bac', 'cá cược', 'ca cuoc', 'cá độ', 'ca do',
  'lừa đảo', 'lua dao', 'mã độc', 'ma doc', 'phishing', 'casino',
  'kubet', 'rikvip', 'sunwin', 'hack', 'trojan', 'bet88'
];

function stripTones(str = '') {
  return String(str)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

function getTierInfo(monthlyDeposit = 0) {
  const m = Number(monthlyDeposit) || 0;
  if (m >= 10000000) {
    return { name: 'Đại lý', discountPct: 10, discountRate: 0.10 };
  }
  if (m >= 3000000) {
    return { name: 'Cộng tác viên', discountPct: 5, discountRate: 0.05 };
  }
  return { name: 'Thành viên', discountPct: 0, discountRate: 0 };
}

function getMilestoneBonusRate(amount = 0) {
  const n = Number(amount) || 0;
  if (n >= 10000000) return 0.08;
  if (n >= 4800000) return 0.04;
  if (n >= 3000000) return 0.03;
  return 0;
}

function findForbiddenKeyword(text = '') {
  const low = String(text).toLowerCase();
  const noTone = stripTones(text);
  return FORBIDDEN_KEYWORDS.find(kw => low.includes(kw) || noTone.includes(stripTones(kw))) || null;
}

/**
 * sell_price: VND / 1000 lượt (metric) hoặc VND / 1 dòng (custom_comments).
 * Luôn làm tròn VND nguyên; tối thiểu 1đ khi có số lượng hợp lệ.
 */
function calcOrderCost(sellPrice, quantity, discountRate = 0, mode = 'direct_metric') {
  const unit = Number(sellPrice) || 0;
  const qty = Number(quantity) || 0;
  const raw = mode === 'custom_comments' ? (unit * qty) : ((unit * qty) / 1000);
  const discounted = raw * (1 - (Number(discountRate) || 0));
  const total = qty > 0 && unit > 0 ? Math.max(1, Math.round(discounted)) : Math.round(discounted);
  return {
    unit_price: unit,
    discount_pct: Math.round((Number(discountRate) || 0) * 100),
    total_cost: total
  };
}

module.exports = {
  FORBIDDEN_KEYWORDS,
  stripTones,
  getTierInfo,
  getMilestoneBonusRate,
  findForbiddenKeyword,
  calcOrderCost
};
