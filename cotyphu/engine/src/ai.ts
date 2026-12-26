import { BOARD, JAIL_FEE, SIZE, groupOf, houseCost, price, redeemCost, tilesInGroup } from "./board.ts";
import {
  actor, canTradeTile, hasSet, liquidity, minBid, ownedBy, rentFor, whyNot,
  type Action, type BotLevel, type Offer, type PublicState,
} from "./game.ts";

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

/** Tiền mặt nên giữ: tiền thuê cao nhất có thể gặp trong một lượt đi. */
function reserve(s: PublicState, p: number, level: BotLevel): number {
  if (level === "easy") return 250;
  if (level === "medium") return 220;
  let worst = 0;
  for (let k = 2; k <= 12; k++) {
    const i = (s.players[p]!.pos + k) % SIZE;
    if (s.deeds[i]?.owner !== p) worst = Math.max(worst, rentFor(s, i));
  }
  return Math.min(200, 30 + worst * 0.2);
}

function holdings(s: PublicState, p: number, tiles: ReadonlySet<number>): number {
  let v = 0;
  for (const i of tiles) {
    const g = groupOf(i);
    const full = !!g && tilesInGroup(g).every((k) => tiles.has(k));
    v += (s.deeds[i]!.mortgaged ? 0.55 : 1) * price(i) * (full ? 2.4 : 1);
  }
  return v;
}
/** Lợi ích ròng của một đề nghị đối với `p`. */
export function tradeGain(s: PublicState, p: number, o: Offer & { from: number }): number {
  const mine = new Set(ownedBy(s, p));
  const before = holdings(s, p, mine);
  const [lose, gain, cash] = p === o.from ? [o.give, o.get, o.getCash - o.giveCash] : [o.get, o.give, o.giveCash - o.getCash];
  lose.forEach((i) => mine.delete(i));
  gain.forEach((i) => mine.add(i));
  return holdings(s, p, mine) - before + cash;
}

/** Bot khó xin mua ô còn thiếu của một bộ, với giá thấp nhất mà bên kia có lý do để nhận. */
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

/** Nước đi cho người đang phải quyết định. Luôn hợp lệ. `rand` trả về số trong [0,1). */
export function decide(s: PublicState, level: BotLevel, rand: () => number = Math.random): Action {
  const p = actor(s)!;
  const me = s.players[p]!;
  const mine = ownedBy(s, p);
  const keep = reserve(s, p, level);

  if (s.trade) {
    const gain = tradeGain(s, p, s.trade), theirs = tradeGain(s, s.trade.from, s.trade);
    const ok = level === "easy" ? gain > -20 : level === "medium" ? gain > 20 : gain > 30 && gain > theirs * 0.8;
    return { t: ok ? "accept" : "reject" };
  }
  if (s.auction) {
    const { tile, bid } = s.auction;
    const cap = level === "easy" ? price(tile) * (0.2 + rand() * 0.3) : level === "medium" ? price(tile) * 0.8 : Math.min(worth(s, p, tile), price(tile) * 1.3) * 0.95;
    const limit = Math.min(cap, me.cash - keep / 2);
    if (minBid(s) > limit) return { t: "pass" };
    const jump = level === "hard" ? 10 : 10 + 10 * Math.floor(rand() * 3);
    return { t: "bid", amount: Math.min(me.cash, Math.max(minBid(s), Math.min(bid + jump, Math.floor(limit)))) };
  }
  if (s.debt) {
    if (me.cash >= s.debt.amount) return { t: "payDebt" };
    if (liquidity(s, p) < s.debt.amount) return { t: "bankrupt" };
    // Thế chấp ô lẻ trước, rồi mới bán nhà, cuối cùng là phá bộ.
    const opts = mine.filter((i) => !whyNot(s, p, { t: "mortgage", tile: i }));
    const loose = opts.filter((i) => !hasSet(s, p, i)).sort((a, b) => price(a) - price(b));
    if (loose.length) return { t: "mortgage", tile: loose[0]! };
    const house = mine.filter((i) => !whyNot(s, p, { t: "sell", tile: i })).sort((a, b) => price(a) - price(b));
    return house.length ? { t: "sell", tile: house[0]! } : { t: "mortgage", tile: opts[0]! };
  }
  if (s.phase === "buy") {
    const cost = price(me.pos);
    if (me.cash < cost) return { t: "decline" };
    if (level === "easy") return { t: me.cash - cost >= keep && rand() < 0.7 ? "buy" : "decline" };
    if (level === "medium") return { t: me.cash - cost >= keep / 2 ? "buy" : "decline" };
    return { t: me.cash - cost >= (worth(s, p, me.pos) > cost * 1.5 ? 0 : keep / 2) ? "buy" : "decline" };
  }

  // roll hoặc manage: quản lý tài sản trước khi đi tiếp
  if (level !== "easy" || rand() < 0.2) {
    const build = mine
      .filter((i) => !whyNot(s, p, { t: "build", tile: i }) && me.cash - houseCost(i) >= keep)
      // Cấp 3 là mốc tiền thuê tăng mạnh nhất, nên bot khó dồn lên cấp 3 trước.
      .sort((a, b) => (level === "hard" ? Number(s.deeds[a]!.level >= 3) - Number(s.deeds[b]!.level >= 3) : 0) || price(b) - price(a));
    if (build.length) return { t: "build", tile: build[0]! };
    const redeem = mine.filter((i) => !whyNot(s, p, { t: "redeem", tile: i }) && me.cash - redeemCost(i) >= keep + (hasSet(s, p, i) ? 0 : 200));
    if (redeem.length) return { t: "redeem", tile: redeem.sort((a, b) => Number(hasSet(s, p, b)) - Number(hasSet(s, p, a)))[0]! };
  }
  if (level === "hard") {
    const offer = proposal(s, p);
    if (offer) return offer;
  }
  if (s.phase === "roll") {
    if (me.jail) {
      // Cuối ván ngồi tù lại an toàn hơn đi vào đất người khác.
      const danger = level === "hard" && s.players.some((_, i) => i !== p && ownedBy(s, i).some((k) => s.deeds[k]!.level >= 3));
      if (!danger) {
        if (me.passes) return { t: "usePass" };
        if (level !== "easy" && me.cash >= JAIL_FEE + keep) return { t: "payJail" };
      }
    }
    return { t: "roll" };
  }
  return { t: "end" };
}

/** Nước đi an toàn khi hết giờ: không mua, không ra giá, không nhận trao đổi. */
export function timeoutAction(s: PublicState): Action {
  if (s.trade) return { t: "reject" };
  if (s.auction) return { t: "pass" };
  if (s.debt) return decide(s, "medium");
  return { t: s.phase === "buy" ? "decline" : s.phase === "roll" ? "roll" : "end" };
}
