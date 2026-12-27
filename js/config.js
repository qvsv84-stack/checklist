/* =========================================================
   SRANK CONFIG — Single source of truth + LRU Cache
   Load TRƯỚC tất cả script khác (không defer)
   ---------------------------------------------------------
   LRU Cache API (tương thích Map):
     new LRUCache({ max, ttl })
     .get(key)              -> value | undefined  (đẩy lên MRU)
     .peek(key)             -> value | undefined  (KHÔNG đổi recency)
     .set(key, value)       -> void
     .has(key)              -> boolean            (KHÔNG đổi recency)
     .delete(key)           -> boolean
     .clear()               -> void
     .keys()                -> Iterator
     .values()              -> Iterator
     .entries()             -> Iterator
     .forEach(fn, thisArg)  -> void
     .prune()               -> number (số entry hết hạn đã xoá)
     .size                  -> number
     [Symbol.iterator]()    -> Iterator (giống entries)

   v1.1 CHANGES:
     - Thêm ADMIN_USERNAMES — single source of truth cho admin
       whitelist, thay thế hard-code 'tienloi' ở 3 file khác
       (admin-session.js, auth-ui.js, menu.js, main.js)
   ========================================================= */
(function(){
  "use strict";

  /* ---------- 0. Debug flag ----------
     Bật log chi tiết khi cần debug:
       window.__SRANK_DEBUG = true;  (đặt trước khi load file này)
  */
  const DEBUG = !!(typeof window !== 'undefined' && window.__SRANK_DEBUG);
  function log(){
    if (DEBUG && typeof console !== 'undefined' && console.log){
      console.log.apply(console, arguments);
    }
  }

  /* ---------- 1. LRU Cache + TTL ---------- */
  if (!window.LRUCache) {
    /**
     * @constructor
     * @param {{max?:number, ttl?:number}} [opts]
     *   max: số entry tối đa (mặc định 500)
     *   ttl: thời gian sống ms (0 = không hết hạn)
     */
    window.LRUCache = function(opts){
      const cfg = opts || {};
      const max = Number(cfg.max) > 0 ? Math.floor(Number(cfg.max)) : 500;
      const ttl = Number(cfg.ttl) > 0 ? Number(cfg.ttl) : 0;
      const map = new Map();  // key -> { value, ts }

      function isExpired(e){
        return ttl > 0 && (Date.now() - e.ts) > ttl;
      }

      const cache = {
        get(key) {
          const e = map.get(key);
          if (!e) return undefined;
          if (isExpired(e)) {
            map.delete(key);
            return undefined;
          }
          map.delete(key);
          map.set(key, e);
          return e.value;
        },

        peek(key) {
          const e = map.get(key);
          if (!e) return undefined;
          if (isExpired(e)) {
            map.delete(key);
            return undefined;
          }
          return e.value;
        },

        set(key, value) {
          if (map.has(key)) map.delete(key);
          map.set(key, { value, ts: Date.now() });
          if (map.size > max) {
            const oldest = map.keys().next().value;
            map.delete(oldest);
          }
        },

        has(key) {
          const e = map.get(key);
          if (!e) return false;
          if (isExpired(e)) {
            map.delete(key);
            return false;
          }
          return true;
        },

        delete(key) {
          return map.delete(key);
        },

        clear() {
          map.clear();
        },

        keys() {
          return Array.from(map.keys()).values();
        },

        values() {
          return Array.from(map.values(), e => e.value).values();
        },

        entries() {
          return Array.from(map.entries(), ([k, e]) => [k, e.value]).values();
        },

        forEach(fn, thisArg) {
          if (typeof fn !== 'function') {
            throw new TypeError('LRUCache.forEach: callback must be a function');
          }
          map.forEach((e, k) => fn.call(thisArg, e.value, k, cache));
        },

        prune() {
          if (!ttl) return 0;
          const now = Date.now();
          let removed = 0;
          for (const [k, e] of map) {
            if (now - e.ts > ttl) {
              map.delete(k);
              removed++;
            }
          }
          return removed;
        },

        get size() {
          return map.size;
        }
      };

      cache[Symbol.iterator] = function(){ return cache.entries(); };
      return cache;
    };
    log('[LRU] installed ✓');
  }

  /* ---------- 2. Config ---------- */
  if (window.__SRANK_CONFIG) return;

  function deepFreeze(obj, seen){
    if (obj === null || typeof obj !== 'object') return obj;
    if (!seen) seen = new WeakSet();
    if (seen.has(obj)) return obj;
    seen.add(obj);
    Object.getOwnPropertyNames(obj).forEach(function(prop){
      const v = obj[prop];
      if (v && typeof v === 'object' && !Object.isFrozen(v)) {
        deepFreeze(v, seen);
      }
    });
    return Object.freeze(obj);
  }

  window.__SRANK_CONFIG = deepFreeze({
    /* Debug flag dùng chung cho toàn app */
    DEBUG: false,

    /* ⭐ SUPABASE MỚI — project tumjcsaexddioecwjolp
       Anon key (JWT legacy) — an toàn khi expose ra client.
       Bảo mật dựa vào RLS (Row Level Security) trên Supabase. */
    SUPABASE_URL: 'https://tumjcsaexddioecwjolp.supabase.co',
    SUPABASE_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InR1bWpjc2FleGRkaW9lY3dqb2xwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTE5MjY0MTAsImV4cCI6MjEwNzUwMjQxMH0.hNYdnleEYK5EJFKYxBMxJMdBF1iXsv1aaLHBfb2nPyQ',

    /* ✅ v1.1: Admin whitelist — SINGLE SOURCE OF TRUTH
       Thay thế hard-code 'tienloi' ở:
         - admin-session.js
         - auth-ui.js (BOSS_WHITELIST)
         - menu.js    (BOSS_WHITELIST)
         - main.js    (filter user list)
       Đổi admin → chỉ sửa 1 dòng ở đây. */
    ADMIN_USERNAMES: ['tienloi', 'mydung'],

    /* Máy chủ của Cờ Tỷ Phú và Tiến Lên, mở trong khung của app (js/game-frame.js) */
    GAMES_URL: 'https://co-ty-phu-9p0y.onrender.com',

    /* Business config */
    CHECKIN_RESET_TIME: '00:00',
    CHECKIN_LOCK_TIME:  '21:00',
    BIRTHDAY_RECIPIENT: 'Mỹ Dung',

    /* Timeouts (ms) */
    TIMEOUT: {
      FAST:        8000,
      NORMAL:      12000,
      SLOW:        20000,
      DEFAULT:     12000,
      AVATAR:      5000,
      ADMIN_LOGIN: 45000
    },

    /* Sync intervals (ms) */
    SYNC: {
      CHECKLIST:       30000,
      AUTO:            15000,
      USER_PAUSE:      5000,
      SELF_CHECK:      20000,
      CHAT_POLL:       30000,
      LIVEFEED_POLL:   3000,
      BIRTHDAY_POLL:   5000,
      ATTENDANCE_AUTO: 60000
    },

    /* Cache limits */
    CACHE: {
      MAX_MESSAGES:    200,
      MAX_WISHES:      300,
      MAX_LIVE_EVENTS: 60,
      AVATAR_MAX:      200,
      AVATAR_TTL:      86400000,
      IMG_MAX:         100,
      IMG_TTL:         3600000
    },

    /* Special lunch gacha (giữ nguyên — không dùng nữa nhưng không ảnh hưởng) */
    LUNCH: {
      SPECIAL_PROB:         0.05,
      SPECIAL_MAX_PER_DAY:  3,
      SPECIAL_ONCE_PER_DAY: true
    }
  });

  log('[CONFIG] Loaded ✓', window.__SRANK_CONFIG.SUPABASE_URL);
  log('[CONFIG] Admin whitelist:', window.__SRANK_CONFIG.ADMIN_USERNAMES);
})();
