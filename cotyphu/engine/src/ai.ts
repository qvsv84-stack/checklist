import { BOARD, JAIL_FEE, SIZE, groupOf, houseCost, price, redeemCost, tilesInGroup } from "./board.ts";
import type { BotLevel } from "@ctp/common";
import {
  actor, canTradeTile, MIN_RAISE, hasSet, liquidity, minBid, ownedBy, rentFor, stepOf, whyNot,
  type Action, type Offer, type PublicState,
} from "./state.ts";

/** Bot chỉ nhìn PublicState, nên không biết trước xúc xắc hay lá bài. */

/** Giá trị một ô đối với người `p`: tăng mạnh khi gần đủ bộ, hoặc khi chặn được bộ của người khác. */
function worth(s: PublicState, p: number, tile: number): number {
  const base = price(tile);
  if (BOARD[tile]!.kind === "station") {
    return base * (0.8 + 0.25 * ownedBy(s, p).filter((i) => i !== tile && BOARD[i]!.kind === "station").length);
  }
  const mates = tilesInGroup(groupOf(tile)!).filter((i) => i !== tile);
  const mine = mates.filter((i) => s.deeds[i]!.owner === p).length;
  if (mine === mates.length) return base * 2.4;
  const rival = s.deeds[mates[0]!]!.owner;
  if (rival !== null && rival !== p && mates.every((i) => s.deeds[i]!.owner === rival)) return base * 1.7;
  return base * (1 + 0.25 * mine);
}

/** Tiền mặt nên giữ, dựa trên tiền thuê cao nhất có thể gặp trong một lượt đi. */
function rentReserve(s: PublicState, p: number): number {
  let worst = 0;
  for (let k = 2; k <= 12; k++) {
    const i = (s.players[p]!.pos + k) % SIZE;
    if (s.deeds[i]?.owner !== p) worst = Math.max(worst, rentFor(s, i));
  }
  return Math.min(200, 30 + worst * 0.2);
}

function holdings(s: PublicState, tiles: ReadonlySet<number>): number {
  let v = 0;
  for (const i of tiles) {
    const g = groupOf(i);
    const full = !!g && tilesInGroup(g).every((k) => tiles.has(k));
    v += (s.deeds[i]!.mortgaged ? 0.55 : 1) * price(i) * (full ? 2.4 : 1);
  }
  return v;
}
/** Lợi ích ròng của một đề nghị đối với `p`. */
function tradeGain(s: PublicState, p: number, o: Offer & { from: number }): number {
  const mine = new Set(ownedBy(s, p));
  const before = holdings(s, mine);
  const [lose, gain, cash] = p === o.from ? [o.give, o.get, o.getCash - o.giveCash] : [o.get, o.give, o.giveCash - o.getCash];
  lose.forEach((i) => mine.delete(i));
  gain.forEach((i) => mine.add(i));
  return holdings(s, mine) - before + cash;
}

/** Xin mua ô còn thiếu của một bộ, với giá thấp nhất mà bên kia có lý do để nhận. */
function proposal(s: PublicState, p: number): Action | null {
  if (s.tradesThisTurn > 0) return null;
  const me = s.players[p]!;
  for (const want of ownedBy(s, p).flatMap((i) => (groupOf(i) ? tilesInGroup(groupOf(i)!) : []))) {
    const to = s.deeds[want]!.owner;
    if (to === null || to === p || !canTradeTile(s, want)) continue;
    if (!tilesInGroup(groupOf(want)!).every((i) => i === want || s.deeds[i]!.owner === p)) continue;
    // Mua xong phải còn tiền xây ngay ít nhất hai nhà, nếu không chỉ là biếu tiền cho đối thủ.
    const budget = me.cash - 2 * houseCost(want) - 60;
    for (let giveCash = Math.ceil(price(want) / 10) * 10; giveCash <= Math.min(budget, price(want) * 1.6); giveCash += 20) {
      const offer = { to, give: [], get: [want], giveCash, getCash: 0 };
      if (tradeGain(s, to, { ...offer, from: p }) > 35) return { t: "propose", ...offer };
    }
  }
  return null;
}

type Rand = () => number;
/** Tính cách của từng mức. Thêm hoặc chỉnh một mức chỉ cần sửa ở đây. */
type Style = {
  /** Tiền mặt muốn giữ lại. */
  reserve(s: PublicState, p: number): number;
  acceptsTrade(mine: number, theirs: number): boolean;
  /** Giá cao nhất chịu trả khi đấu giá, và mỗi lần nâng bao nhiêu. */
  bidCap(s: PublicState, p: number, tile: number, rand: Rand): number;
  raise(rand: Rand): number;
  /** `left` là tiền còn lại nếu mua. */
  buys(s: PublicState, p: number, left: number, keep: number, rand: Rand): boolean;
  /** Lượt này có nghĩ tới xây nhà và chuộc đất không. */
  manages(rand: Rand): boolean;
  /** Dồn nhà lên cấp 3 trước, vì đó là mốc tiền thuê tăng mạnh nhất. */
  rushesLevel3: boolean;
  offersTrades: boolean;
  paysJail: boolean;
  /** Cuối ván ngồi tù lại an toàn hơn đi vào đất người khác. */
  hidesInJail: boolean;
};
const casualRaise = (rand: Rand): number => MIN_RAISE + 10 * Math.floor(rand() * 3);
const STYLES: Record<BotLevel, Style> = {
  easy: {
    reserve: () => 250, acceptsTrade: (mine) => mine > -20,
    bidCap: (_s, _p, tile, rand) => price(tile) * (0.2 + rand() * 0.3), raise: casualRaise,
    buys: (_s, _p, left, keep, rand) => left >= keep && rand() < 0.7,
    manages: (rand) => rand() < 0.2, rushesLevel3: false, offersTrades: false, paysJail: false, hidesInJail: false,
  },
  medium: {
    reserve: () => 220, acceptsTrade: (mine) => mine > 20,
    bidCap: (_s, _p, tile) => price(tile) * 0.8, raise: casualRaise,
    buys: (_s, _p, left, keep) => left >= keep / 2,
    manages: () => true, rushesLevel3: false, offersTrades: false, paysJail: true, hidesInJail: false,
  },
  hard: {
    reserve: rentReserve, acceptsTrade: (mine, theirs) => mine > 30 && mine > theirs * 0.8,
    bidCap: (s, p, tile) => Math.min(worth(s, p, tile), price(tile) * 1.3) * 0.95, raise: () => MIN_RAISE,
    buys: (s, p, left, keep) => { const tile = s.players[p]!.pos; return left >= (worth(s, p, tile) > price(tile) * 1.5 ? 0 : keep / 2); },
    manages: () => true, rushesLevel3: true, offersTrades: true, paysJail: true, hidesInJail: true,
  },
};

/** Nước đi cho người đang phải quyết định. Luôn hợp lệ. `rand` trả về số trong [0,1). */
export function decide(s: PublicState, level: BotLevel, rand: Rand = Math.random): Action {
  const p = actor(s)!, me = s.players[p]!, style = STYLES[level], keep = style.reserve(s, p);
  switch (stepOf(s)) {
    case "trade": return { t: style.acceptsTrade(tradeGain(s, p, s.trade!), tradeGain(s, s.trade!.from, s.trade!)) ? "accept" : "reject" };
    case "auction": {
      const { tile, bid } = s.auction!, limit = Math.min(style.bidCap(s, p, tile, rand), me.cash - keep / 2);
      if (minBid(s) > limit) return { t: "pass" };
      return { t: "bid", amount: Math.min(me.cash, Math.max(minBid(s), Math.min(bid + style.raise(rand), Math.floor(limit)))) };
    }
    case "debt": return raiseCash(s, p);
    case "buy": {
      const left = me.cash - price(me.pos);
      return { t: left >= 0 && style.buys(s, p, left, keep, rand) ? "buy" : "decline" };
    }
  }
  // roll hoặc manage: quản lý tài sản trước khi đi tiếp
  const deal = (style.manages(rand) ? improve(s, p, keep, style.rushesLevel3) : null) ?? (style.offersTrades ? proposal(s, p) : null);
  if (deal) return deal;
  if (s.phase === "manage") return { t: "end" };
  const danger = style.hidesInJail && s.players.some((_, i) => i !== p && ownedBy(s, i).some((k) => s.deeds[k]!.level >= 3));
  if (me.jail && !danger) {
    if (me.passes) return { t: "usePass" };
    if (style.paysJail && me.cash >= JAIL_FEE + keep) return { t: "payJail" };
  }
  return { t: "roll" };
}

/** Đang nợ: thế chấp ô lẻ trước, rồi mới bán nhà, cuối cùng là phá bộ. */
function raiseCash(s: PublicState, p: number): Action {
  const owed = s.debt!.amount, mine = ownedBy(s, p);
  if (s.players[p]!.cash >= owed) return { t: "payDebt" };
  if (liquidity(s, p) < owed) return { t: "bankrupt" };
  const cheapest = (tiles: number[]) => tiles.sort((a, b) => price(a) - price(b))[0];
  const opts = mine.filter((i) => !whyNot(s, p, { t: "mortgage", tile: i }));
  const loose = cheapest(opts.filter((i) => !hasSet(s, p, i)));
  if (loose !== undefined) return { t: "mortgage", tile: loose };
  const house = cheapest(mine.filter((i) => !whyNot(s, p, { t: "sell", tile: i })));
  return house !== undefined ? { t: "sell", tile: house } : { t: "mortgage", tile: opts[0]! };
}

/** Xây nhà, không thì chuộc đất, nếu còn dư tiền. */
function improve(s: PublicState, p: number, keep: number, rushLevel3: boolean): Action | null {
  const mine = ownedBy(s, p), spare = s.players[p]!.cash - keep;
  const high = (i: number) => (rushLevel3 ? Number(s.deeds[i]!.level >= 3) : 0), set = (i: number) => Number(hasSet(s, p, i));
  const build = mine.filter((i) => !whyNot(s, p, { t: "build", tile: i }) && spare >= houseCost(i))
    .sort((a, b) => high(a) - high(b) || price(b) - price(a))[0];
  if (build !== undefined) return { t: "build", tile: build };
  const redeem = mine.filter((i) => !whyNot(s, p, { t: "redeem", tile: i }) && spare >= redeemCost(i) + (set(i) ? 0 : 200))
    .sort((a, b) => set(b) - set(a))[0];
  return redeem !== undefined ? { t: "redeem", tile: redeem } : null;
}

/** Nước đi an toàn khi hết giờ: không mua, không ra giá, không nhận trao đổi. */
export function timeoutAction(s: PublicState): Action {
  switch (stepOf(s)) {
    case "trade": return { t: "reject" };
    case "auction": return { t: "pass" };
    case "debt": return raiseCash(s, actor(s)!);
    case "buy": return { t: "decline" };
    case "roll": return { t: "roll" };
    default: return { t: "end" };
  }
}
