'use strict';

/**
 * Seed catalog khớp ORDER_SERVERS / MODAL_SAMPLE_SERVICES / COMMENT_SERVERS trên frontend.
 * sell_price = giá bán / 1000 lượt (VND), cost_price ~ 70% sell.
 */

const FB_REACTION_SERVERS = [
  { code: 'SV1241148', id: '1241148', platform: 'facebook', service: 'Tăng Like Bài Viết', label: '💰 Rẻ nhất · Quốc tế', name: 'Tăng Cảm Xúc Facebook (2K/ngày, tối đa 500K)', region: '🌍 Quốc tế', price: 5.38, rate: '99%', eta: '~58 phút', warranty: 'Không BH', warrantyBool: false, min: 60, max: 100000, rxs: ['love', 'care'], mode: 'fb_reactions' },
  { code: 'SV1242127', id: '1242127', platform: 'facebook', service: 'Tăng Like Bài Viết', label: '⚡ Quốc tế đủ cảm xúc', name: 'Tăng cảm xúc bài viết | Lên ngay | 10K/ngày', region: '🌍 Quốc tế', price: 8.09, rate: '98%', eta: '~22 phút', warranty: 'Không BH', warrantyBool: false, min: 40, max: 300000, rxs: ['like', 'love', 'care', 'haha', 'wow', 'sad', 'angry'], mode: 'fb_reactions' },
  { code: 'SV1246609', id: '1246609', platform: 'facebook', service: 'Tăng Like Bài Viết', label: '🛡 Bảo hành 3 ngày', name: 'Tăng Like Facebook quốc tế (20k/ngày, tối đa 100k)', region: '🌍 Quốc tế', price: 9.17, rate: '100%', eta: '~44 phút', warranty: 'BH 3 ngày', warrantyBool: true, min: 30, max: 100000, rxs: ['like'], mode: 'fb_reactions' },
  { code: 'SV1240636', id: '1240636', platform: 'facebook', service: 'Tăng Like Bài Viết', label: '🇻🇳 Việt phổ biến', name: 'Facebook | Tăng Cảm Xúc Post | Tối đa 50K | 5K/Ngày', region: '🇻🇳 Việt', price: 15.6, rate: '97%', eta: '~19 phút', warranty: 'Không BH', warrantyBool: false, min: 20, max: 50000, rxs: ['like', 'love', 'care', 'haha', 'wow'], mode: 'fb_reactions' },
  { code: 'SV1241343', id: '1241343', platform: 'facebook', service: 'Tăng Like Bài Viết', label: '🇻🇳 Cảm xúc Việt nhanh', name: 'FB Cảm Xúc Việt • Tối đa 100K • 10K/ngày', region: '🇻🇳 Việt', price: 17.57, rate: '98%', eta: '~20 phút', warranty: 'Không BH', warrantyBool: false, min: 20, max: 50000, rxs: ['like', 'love', 'haha', 'wow', 'sad'], mode: 'fb_reactions' },
  { code: 'SV1241758', id: '1241758', platform: 'facebook', service: 'Tăng Like Bài Viết', label: '😡 Phẫn nộ / Buồn (BH 30 ngày)', name: 'Tăng Cảm Xúc Phẫn Nộ & Buồn Facebook (BH 30 ngày)', region: '🌍 Quốc tế', price: 23.55, rate: '97%', eta: '~19 phút', warranty: 'BH 30 ngày', warrantyBool: true, min: 20, max: 500000, rxs: ['angry', 'sad'], mode: 'fb_reactions' },
  { code: 'SV1240975', id: '1240975', platform: 'facebook', service: 'Tăng Like Bài Viết', label: '⭐ Khuyên dùng (Mix)', name: 'Like - Love - Haha - Wow - Care (Trộn sẵn nhiều cảm xúc)', region: '🇻🇳 Việt', price: 24.25, rate: '99%', eta: '~34 phút', warranty: 'Không BH', warrantyBool: false, min: 50, max: 500000, rxs: ['mix', 'like', 'love', 'care', 'haha', 'wow'], mode: 'fb_reactions' },
  { code: 'SV1240915', id: '1240915', platform: 'facebook', service: 'Tăng Like Bài Viết', label: '👑 Cảm xúc Việt VIP', name: 'Facebook | Tăng Cảm Xúc Post VIP | Tối đa 100K | 10K/Ngày', region: '🇻🇳 Việt', price: 25.29, rate: '100%', eta: '~24 phút', warranty: 'Không BH', warrantyBool: false, min: 20, max: 500000, rxs: ['like', 'love', 'care', 'haha', 'wow', 'sad', 'angry'], mode: 'fb_reactions' }
];

const COMMENT_SERVERS = [
  { code: 'CMT101', platform: 'facebook', service: 'Tăng Bình Luận', label: '💬 CMT quốc tế', name: 'Tăng Bình Luận Facebook CMT101 (custom comments)', region: '🌍 Quốc tế', price: 45, rate: '98%', eta: '~40 phút', warranty: 'Không BH', warrantyBool: false, min: 5, max: 5000, rxs: [], mode: 'custom_comments', provider_service_id: 'cmt101' },
  { code: 'FB-CMT-VN', platform: 'facebook', service: 'Tăng Bình Luận', label: '💬 CMT Việt', name: 'Tăng Bình Luận Facebook Người Việt FB-CMT-VN', region: '🇻🇳 Việt', price: 68, rate: '99%', eta: '~35 phút', warranty: 'Không BH', warrantyBool: false, min: 5, max: 3000, rxs: [], mode: 'custom_comments', provider_service_id: 'fb-cmt-vn' }
];

const MODAL_SAMPLE = [
  { code: 'fb-cx-sv1240636', platform: 'facebook', name: 'Tăng Cảm Xúc Bài Viết Facebook SV1240636', price: 15.6, warranty: false, warrantyText: 'Không bảo hành', mode: 'fb_reactions', rxs: ['like', 'love', 'care', 'haha', 'wow', 'sad', 'angry', 'mix'], service: 'Tăng Like Bài Viết', provider_service_id: '1240636' },
  { code: 'fb-cx-story', platform: 'facebook', name: 'Tăng Cảm Xúc Story Facebook VIP', price: 18, warranty: false, warrantyText: 'Không bảo hành', mode: 'fb_reactions', rxs: ['like', 'love', 'care', 'haha', 'wow', 'sad', 'angry'], service: 'Tăng Cảm Xúc Story', provider_service_id: 'fb-story' },
  { code: 'tt-like-sv10', platform: 'tiktok', name: 'Like TikTok SV10', price: 14, warranty: false, warrantyText: 'Không bảo hành', mode: 'platform_like', rxs: ['love', 'like'], service: 'Like TikTok', provider_service_id: 'tt10' },
  { code: 'tt-sub', platform: 'tiktok', name: 'Sub TikTok', price: 42, warranty: true, warrantyText: 'Bảo hành 15 ngày', mode: 'direct_metric', rxs: [], service: 'Follow TikTok', provider_service_id: 'tt-sub' },
  { code: 'tt-view-sv6', platform: 'tiktok', name: 'View TikTok SV6', price: 3, warranty: false, warrantyText: 'Không bảo hành', mode: 'direct_metric', rxs: [], service: 'View TikTok', provider_service_id: 'tt6' },
  { code: 'ig-like-sv7', platform: 'instagram', name: 'Like Instagram SV7', price: 18, warranty: false, warrantyText: 'Không bảo hành', mode: 'platform_like', rxs: ['love', 'like'], service: 'Like Instagram', provider_service_id: 'ig7' },
  { code: 'yt-sub-v6', platform: 'youtube', name: 'Subscribe YouTube V6 (Bảo hành 30 ngày)', price: 65, warranty: true, warrantyText: 'Bảo hành 30 ngày', mode: 'direct_metric', rxs: [], service: 'Subscribe YouTube', provider_service_id: 'yt6' },
  { code: 'fb-mem-v4', platform: 'facebook', name: 'Member Group V4', price: 35, warranty: true, warrantyText: 'Bảo hành 7 ngày', mode: 'direct_metric', rxs: [], service: 'Member Group', provider_service_id: 'fb-mem4' },
  { code: 'th-like', platform: 'threads', name: 'Like Threads', price: 22, warranty: false, warrantyText: 'Không bảo hành', mode: 'platform_like', rxs: ['love', 'like'], service: 'Like Threads', provider_service_id: 'th-like' },
  { code: 'TT-SV10', platform: 'tiktok', name: 'TikTok SV10 — Tim / Like nhanh', price: 14, warranty: false, warrantyText: 'Không bảo hành', mode: 'platform_like', rxs: ['love', 'like'], service: 'Like TikTok', provider_service_id: 'TT-SV10' }
];

const EXTRA_PLATFORM = [
  { code: 'yt-view-4k', platform: 'youtube', name: 'YouTube Views 4000h Watchtime helper', price: 9, warranty: false, warrantyText: 'Không BH', mode: 'direct_metric', rxs: [], service: 'View YouTube', provider_service_id: 'yt-view', min: 100, max: 1000000 },
  { code: 'x-like-v1', platform: 'twitter', name: 'X / Twitter Likes V1', price: 19, warranty: false, warrantyText: 'Không BH', mode: 'platform_like', rxs: ['like'], service: 'Twitter Likes', provider_service_id: 'x-like' },
  { code: 'sp-follow', platform: 'shopee', name: 'Follow Shopee Shop', price: 28, warranty: true, warrantyText: 'BH 7 ngày', mode: 'direct_metric', rxs: [], service: 'Follow Shopee', provider_service_id: 'sp-follow' },
  { code: 'gg-maps-vn', platform: 'google', name: 'Đánh giá Google Maps (Người Việt)', price: 55, warranty: false, warrantyText: 'Không BH', mode: 'direct_metric', rxs: [], service: 'Đánh giá Google Maps', provider_service_id: 'gg-maps' }
];

function mapRow(s) {
  const sell = Number(s.price);
  const warrantyText = typeof s.warranty === 'string'
    ? s.warranty
    : (s.warrantyText || (s.warranty || s.warrantyBool ? 'Có bảo hành' : 'Không BH'));
  return {
    code: String(s.code),
    platform: s.platform,
    name: s.name,
    mode: s.mode || 'direct_metric',
    provider_service_id: String(s.provider_service_id || s.id || s.code),
    cost_price: +(sell * 0.7).toFixed(4),
    sell_price: sell,
    min_qty: s.min || 20,
    max_qty: s.max || 200000,
    speed: s.eta || '~30 phút',
    warranty_text: warrantyText,
    has_warranty: (() => {
      if (typeof s.warrantyBool === 'boolean') return s.warrantyBool;
      if (typeof s.warranty === 'boolean') return s.warranty;
      if (typeof s.warranty === 'string') {
        const t = s.warranty.normalize('NFC');
        if (/không\s*bh|không\s*bảo\s*hành/i.test(t)) return false;
        return /bh\s*\d|bảo\s*hành/i.test(t);
      }
      return false;
    })(),
    allowed_rxs: s.rxs || [],
    service_group: s.service || '',
    region: s.region || '🌍 Quốc tế',
    rate: s.rate || '98%',
    label: s.label || ''
  };
}

function buildSeedServices() {
  const out = [];
  const seen = new Set();
  for (const list of [FB_REACTION_SERVERS, COMMENT_SERVERS, MODAL_SAMPLE, EXTRA_PLATFORM]) {
    for (const s of list) {
      if (seen.has(s.code)) continue;
      seen.add(s.code);
      out.push(mapRow(s));
    }
  }

  // Mirror generated multi-tier packs for major platforms (giống buildOrderServersCatalog)
  let seq = 3001000;
  const packs = [
    { platform: 'facebook', service: 'Follow Fanpage', mode: 'direct_metric', prices: [18, 32, 48] },
    { platform: 'facebook', service: 'Share Bài Viết', mode: 'direct_metric', prices: [10, 16, 24] },
    { platform: 'tiktok', service: 'Follow TikTok', mode: 'direct_metric', prices: [18, 32, 48] },
    { platform: 'tiktok', service: 'View TikTok', mode: 'direct_metric', prices: [2.5, 5.5, 9] },
    { platform: 'instagram', service: 'Follow Instagram', mode: 'direct_metric', prices: [20, 35, 50] },
    { platform: 'youtube', service: 'Like YouTube', mode: 'platform_like', prices: [9.5, 14, 22], rxs: ['like'] }
  ];
  for (const p of packs) {
    p.prices.forEach((price, pi) => {
      const code = String(seq++);
      if (seen.has(code)) return;
      seen.add(code);
      out.push(mapRow({
        code,
        id: code,
        platform: p.platform,
        service: p.service,
        label: pi === 0 ? '💰 Phổ biến' : (pi === 1 ? '🇻🇳 Việt' : '⚡ Nhanh'),
        name: `${p.platform} · ${p.service} · Gói ${pi + 1}`,
        region: pi === 1 ? '🇻🇳 Việt' : '🌍 Quốc tế',
        price,
        rate: `${97 + (pi % 4)}%`,
        eta: `~${15 + pi * 5} phút`,
        warranty: pi === 2 ? 'BH 7 ngày' : 'Không BH',
        warrantyBool: pi === 2,
        min: /view/i.test(p.service) ? 100 : 20,
        max: /view/i.test(p.service) ? 1000000 : 200000,
        rxs: p.rxs || [],
        mode: p.mode,
        provider_service_id: code
      }));
    });
  }

  return out;
}

module.exports = { buildSeedServices };
