import {
  BOARD, CARDS, JAIL, JAIL_FEE, MAX_LEVEL, OWNABLE, PASS_CARD, PASS_START, SIZE, STATION_RENT,
  groupOf, houseCost, landRent, mortgageValue, price, redeemCost, tilesInGroup,
} from "./board.ts";
import { int, shuffle, type Rng } from "./rng.ts";

export type BotLevel = "easy" | "medium" | "hard";
export type Rules = {
  startCash: number;
  /** 0 = chơi đến khi còn một người. */
  maxRounds: number;
  /** Số ô đất chia sẵn cho mỗi người. */
  dealt: number;
  auction: boolean;
  /** Tiền thuế và tiền phạt dồn vào ô Lễ hội. */
  festivalPot: boolean;
  turnSeconds: number;
};
export const PRESETS = {
  classic: { startCash: 1500, maxRounds: 40, dealt: 0, auction: true, festivalPot: false, turnSeconds: 45 },
  quick: { startCash: 1000, maxRounds: 12, dealt: 3, auction: false, festivalPot: true, turnSeconds: 25 },
} as const satisfies Record<string, Rules>;

export type Player = {
  id: string; name: string; bot: BotLevel | null;
  cash: number; pos: number;
  /** 0 = tự do; 1..3 = lượt thứ mấy trong tù. */
  jail: number;
  passes: number; bankrupt: boolean;
};
export type Deed = { owner: number | null; level: number; mortgaged: boolean };
export type Offer = { to: number; give: number[]; get: number[]; giveCash: number; getCash: number };
export type Phase = "roll" | "buy" | "auction" | "debt" | "manage" | "over";
export type GameState = {
  rules: Rules; players: Player[]; deeds: Record<number, Deed>;
  turn: number; round: number; phase: Phase;
  dice: [number, number] | null; doubles: number; pot: number;
  auction: { tile: number; bid: number; bidder: number | null; active: number[]; at: number } | null;
  debt: { player: number; amount: number; to: number | null } | null;
  trade: (Offer & { from: number }) | null;
  tradesThisTurn: number;
  /** Người bị loại, theo thứ tự rời bàn. */
  out: number[];
  ranking: number[] | null;
  rng: Rng; deck: number[];
};
/** Phần được phép gửi cho người chơi: không có RNG và thứ tự bộ bài. */
export type PublicState = Omit<GameState, "rng" | "deck">;

export type Action =
  | { t: "roll" | "payJail" | "usePass" | "buy" | "decline" | "pass" | "payDebt" | "bankrupt" | "accept" | "reject" | "end" | "resign" }
  | { t: "bid"; amount: number }
  | { t: "build" | "sell" | "mortgage" | "redeem"; tile: number }
  | ({ t: "propose" } & Offer);

export type CashReason = "start" | "buy" | "auction" | "rent" | "tax" | "card" | "build" | "sell" | "mortgage" | "redeem" | "jail" | "trade" | "pot" | "bankrupt";
export type GameEvent =
  | { t: "dice"; p: number; d: [number, number] }
  | { t: "move"; p: number; from: number; to: number; how: "walk" | "back" | "jump" }
  | { t: "cash"; p: number; amount: number; why: CashReason; to?: number; tile?: number }
  | { t: "own"; p: number; tile: number; how: "buy" | "auction" | "deal" }
  | { t: "level"; p: number; tile: number; level: number }
  | { t: "mortgage"; p: number; tile: number; on: boolean }
  | { t: "card"; p: number; card: string }
  | { t: "jail"; p: number; in: boolean }
  | { t: "auction"; tile: number }
  | { t: "bid"; p: number; amount: number }
  | { t: "unsold"; tile: number }
  | { t: "offer"; p: number; to: number }
  | { t: "answer"; p: number; to: number; ok: boolean }
  | { t: "bankrupt"; p: number; to: number | null; resigned: boolean }
  | { t: "turn"; p: number; round: number }
  | { t: "over"; ranking: number[] };

export class RuleError extends Error {
  code: string;
  constructor(code: string) { super(code); this.code = code; }
}
const need = (ok: unknown, code: string): void => { if (!ok) throw new RuleError(code); };

export function createGame(players: { id: string; name: string; bot?: BotLevel | null }[], rules: Rules, seed: Rng): GameState {
  need(players.length >= 2 && players.length <= 4, "player_count");
  const rng = [...seed] as Rng;
  const s: GameState = {
    rules: { ...rules },
    players: players.map((p) => ({
      id: p.id, name: p.name, bot: p.bot ?? null, cash: rules.startCash, pos: 0, jail: 0, passes: 0, bankrupt: false,
    })),
    deeds: Object.fromEntries(OWNABLE.map((i) => [i, { owner: null, level: 0, mortgaged: false }])),
    turn: 0, round: 1, phase: "roll", dice: null, doubles: 0, pot: 0,
    auction: null, debt: null, trade: null, tradesThisTurn: 0, out: [], ranking: null,
    rng, deck: [],
  };
  s.deck = shuffle(rng, CARDS.map((_, i) => i));
  const pool = shuffle(rng, OWNABLE);
  s.players.forEach((_, p) => { for (let k = 0; k < rules.dealt; k++) s.deeds[pool.pop()!]!.owner = p; });
  return s;
}

export function publicView(s: GameState): PublicState {
  const { rng: _r, deck: _d, ...rest } = s;
  return rest;
}

/** Người đang phải quyết định, hoặc null khi ván đã xong. */
export function actor(s: PublicState): number | null {
  if (s.phase === "over") return null;
  if (s.trade) return s.trade.to;
  if (s.auction) return s.auction.active[s.auction.at]!;
  if (s.debt) return s.debt.player;
  return s.turn;
}
export const ownedBy = (s: PublicState, p: number): number[] => OWNABLE.filter((i) => s.deeds[i]!.owner === p);
export const hasSet = (s: PublicState, p: number, tile: number): boolean => {
  const g = groupOf(tile);
  return !!g && tilesInGroup(g).every((i) => s.deeds[i]!.owner === p);
};
export function rentFor(s: PublicState, tile: number): number {
  const d = s.deeds[tile];
  if (!d || d.owner === null || d.mortgaged) return 0;
  if (BOARD[tile]!.kind === "station") {
    return STATION_RENT[ownedBy(s, d.owner).filter((i) => BOARD[i]!.kind === "station").length]!;
  }
  return landRent(tile, d.level) * (d.level === 0 && hasSet(s, d.owner, tile) ? 2 : 1);
}
export function netWorth(s: PublicState, p: number): number {
  return s.players[p]!.cash + ownedBy(s, p).reduce((sum, i) => {
    const d = s.deeds[i]!;
    return sum + (d.mortgaged ? mortgageValue(i) : price(i)) + d.level * houseCost(i);
  }, 0);
}
/** Số tiền tối đa có thể gom bằng cách bán nhà và thế chấp. */
export function liquidity(s: PublicState, p: number): number {
  return s.players[p]!.cash + ownedBy(s, p).reduce((sum, i) => {
    const d = s.deeds[i]!;
    return sum + (d.level * houseCost(i)) / 2 + (d.mortgaged ? 0 : mortgageValue(i));
  }, 0);
}

const groupDeeds = (s: PublicState, tile: number): Deed[] => {
  const g = groupOf(tile);
  return g ? tilesInGroup(g).map((i) => s.deeds[i]!) : [];
};
const canManage = (s: PublicState, p: number): boolean =>
  !s.trade && !s.auction && (s.debt ? s.debt.player === p : s.turn === p && s.phase !== "over");

/** Trả về mã lỗi, hoặc null nếu được phép. Giao diện dùng chính hàm này để bật/tắt nút. */
export function whyNot(s: PublicState, p: number, a: Extract<Action, { tile: number }>): string | null {
  const d = s.deeds[a.tile], me = s.players[p];
  if (!d || !me) return "bad_tile";
  if (!canManage(s, p)) return "not_now";
  if (d.owner !== p) return "not_owner";
  const mates = groupDeeds(s, a.tile);
  switch (a.t) {
    case "build":
      if (s.debt) return "in_debt";
      if (!hasSet(s, p, a.tile)) return "need_set";
      if (mates.some((m) => m.mortgaged)) return "mortgaged";
      if (d.level >= MAX_LEVEL) return "max_level";
      if (mates.some((m) => m.level < d.level)) return "uneven";
      return me.cash < houseCost(a.tile) ? "no_cash" : null;
    case "sell":
      if (d.level === 0) return "no_house";
      return mates.some((m) => m.level > d.level) ? "uneven" : null;
    case "mortgage":
      if (d.mortgaged) return "mortgaged";
      return mates.some((m) => m.level > 0) ? "has_house" : null;
    case "redeem":
      if (s.debt) return "in_debt";
      if (!d.mortgaged) return "not_mortgaged";
      return me.cash < redeemCost(a.tile) ? "no_cash" : null;
  }
}
export const canTradeTile = (s: PublicState, tile: number): boolean =>
  !!s.deeds[tile] && s.deeds[tile]!.level === 0 && groupDeeds(s, tile).every((d) => d.level === 0);
export const minBid = (s: PublicState): number => (s.auction ? s.auction.bid + 10 : 0);
export const MAX_TRADES = 3;

const isInt = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n);

/** Áp một nước đi. Không sửa `prev`; nước đi sai luật ném RuleError. */
export function apply(prev: GameState, p: number, a: Action): { state: GameState; events: GameEvent[] } {
  const s = structuredClone(prev);
  const ev: GameEvent[] = [];
  const me = s.players[p]!;
  need(s.phase !== "over", "game_over");
  need(me && !me.bankrupt, "not_playing");

  const cash = (who: number, amount: number, why: CashReason, extra: { to?: number; tile?: number } = {}) => {
    if (!amount) return;
    s.players[who]!.cash += amount;
    ev.push({ t: "cash", p: who, amount, why, ...extra });
  };
  /** Trả tiền; thiếu thì chuyển sang pha nợ. */
  const charge = (who: number, amount: number, why: CashReason, to: number | null, tile?: number) => {
    if (amount <= 0) return;
    if (s.players[who]!.cash < amount) {
      s.debt = { player: who, amount, to };
      s.phase = "debt";
      return;
    }
    settle(who, amount, why, to, tile);
  };
  const settle = (who: number, amount: number, why: CashReason, to: number | null, tile?: number) => {
    const extra = { ...(to !== null && { to }), ...(tile !== undefined && { tile }) };
    cash(who, -amount, why, extra);
    if (to !== null) s.players[to]!.cash += amount;
    else if (s.rules.festivalPot) s.pot += amount;
  };
  const jail = (who: number) => {
    const pl = s.players[who]!;
    ev.push({ t: "move", p: who, from: pl.pos, to: JAIL, how: "jump" }, { t: "jail", p: who, in: true });
    pl.pos = JAIL; pl.jail = 1; s.doubles = 0;
  };
  const walk = (who: number, to: number) => {
    const pl = s.players[who]!;
    ev.push({ t: "move", p: who, from: pl.pos, to, how: "walk" });
    if (to <= pl.pos) cash(who, PASS_START, "start");
    pl.pos = to;
  };
  const finish = () => {
    const alive = s.players.flatMap((q, i) => (q.bankrupt ? [] : [i]));
    const key = (i: number) => [netWorth(s, i), s.players[i]!.cash, i] as const;
    alive.sort((x, y) => { const a = key(x), b = key(y); return b[0] - a[0] || b[1] - a[1] || b[2] - a[2]; });
    s.ranking = [...alive, ...[...s.out].reverse()];
    s.phase = "over"; s.auction = s.debt = s.trade = null;
    ev.push({ t: "over", ranking: s.ranking });
  };
  const nextTurn = () => {
    let i = s.turn;
    do {
      i = (i + 1) % s.players.length;
      if (i === 0) {
        if (s.rules.maxRounds && s.round >= s.rules.maxRounds) return finish();
        s.round++;
      }
    } while (s.players[i]!.bankrupt);
    s.turn = i; s.phase = "roll"; s.doubles = 0; s.tradesThisTurn = 0;
    ev.push({ t: "turn", p: i, round: s.round });
  };
  const land = (who: number): void => {
    const pl = s.players[who]!, tile = BOARD[pl.pos]!;
    s.phase = "manage";
    switch (tile.kind) {
      case "gotojail": return jail(who);
      case "tax": return charge(who, tile.amount, "tax", null, pl.pos);
      case "festival":
        if (s.pot) { cash(who, s.pot, "pot"); s.pot = 0; }
        return;
      case "chance": return draw(who);
      case "land": case "station": {
        const d = s.deeds[pl.pos]!;
        if (d.owner === null) s.phase = "buy";
        else if (d.owner !== who) charge(who, rentFor(s, pl.pos), "rent", d.owner, pl.pos);
      }
    }
  };
  const draw = (who: number): void => {
    if (!s.deck.length) {
      const held = s.players.some((q) => q.passes > 0);
      s.deck = shuffle(s.rng, CARDS.flatMap((_, i) => (held && i === PASS_CARD ? [] : [i])));
    }
    const card = CARDS[s.deck.pop()!]!, pl = s.players[who]!;
    ev.push({ t: "card", p: who, card: card.id });
    switch (card.do) {
      case "cash": return card.amount > 0 ? cash(who, card.amount, "card") : charge(who, -card.amount, "card", null);
      case "goto": walk(who, card.tile); return land(who);
      case "back": {
        const to = (pl.pos - card.steps + SIZE) % SIZE;
        ev.push({ t: "move", p: who, from: pl.pos, to, how: "back" });
        pl.pos = to;
        return land(who);
      }
      case "jail": return jail(who);
      case "pass": pl.passes++; return;
      case "repair":
        return charge(who, ownedBy(s, who).reduce((n, i) => {
          const l = s.deeds[i]!.level;
          return n + (l === MAX_LEVEL ? card.resort : l * card.house);
        }, 0), "card", null);
    }
  };
  const advance = () => {
    walk(p, (me.pos + s.dice![0] + s.dice![1]) % SIZE);
    land(p);
  };
  const award = (who: number, tile: number, amount: number, how: "buy" | "auction") => {
    cash(who, -amount, how, { tile });
    s.deeds[tile]!.owner = who;
    ev.push({ t: "own", p: who, tile, how });
  };
  const stepAuction = () => {
    const au = s.auction!;
    if (au.active.length > 1 || (au.active.length === 1 && au.bidder === null)) return;
    if (au.bidder !== null) award(au.bidder, au.tile, au.bid, "auction");
    else ev.push({ t: "unsold", tile: au.tile });
    s.auction = null; s.phase = "manage";
  };
  const eliminate = (who: number, resigned: boolean) => {
    const pl = s.players[who]!;
    const to = s.debt?.player === who ? s.debt.to : null;
    for (const i of ownedBy(s, who)) {
      const d = s.deeds[i]!;
      pl.cash += (d.level * houseCost(i)) / 2;
      d.level = 0; d.owner = to;
      if (to === null) d.mortgaged = false;
    }
    if (to !== null) {
      if (pl.cash) cash(to, pl.cash, "bankrupt");
      s.players[to]!.passes += pl.passes;
    }
    Object.assign(pl, { cash: 0, passes: 0, jail: 0, bankrupt: true });
    s.out.push(who);
    ev.push({ t: "bankrupt", p: who, to, resigned });
    if (s.debt?.player === who) { s.debt = null; s.phase = "manage"; }
    if (s.debt?.to === who) s.debt.to = null;
    if (s.trade && (s.trade.from === who || s.trade.to === who)) s.trade = null;
    if (s.players.filter((q) => !q.bankrupt).length === 1) return finish();
    if (s.auction) {
      const au = s.auction, k = au.active.indexOf(who);
      if (au.bidder === who) { au.bidder = null; au.bid = 0; }
      if (k >= 0) {
        au.active.splice(k, 1);
        if (k < au.at) au.at--;
        if (au.active.length) au.at %= au.active.length;
      }
      stepAuction();
    }
    // Đang đấu giá thì giữ lượt; hết đấu giá, người giữ lượt đã rời bàn sẽ được bỏ qua bên dưới.
    if (s.turn === who && !s.auction) nextTurn();
  };

  if (a.t === "resign") {
    eliminate(p, true);
    return { state: s, events: ev };
  }
  need(actor(s) === p, "not_your_turn");

  switch (a.t) {
    case "roll": {
      need(s.phase === "roll" && !s.trade, "not_now");
      const d: [number, number] = [int(s.rng, 6) + 1, int(s.rng, 6) + 1];
      const double = d[0] === d[1];
      s.dice = d;
      ev.push({ t: "dice", p, d });
      if (me.jail) {
        s.doubles = 0;
        if (double) { me.jail = 0; ev.push({ t: "jail", p, in: false }); advance(); }
        else if (me.jail < 3) { me.jail++; s.phase = "manage"; }
        else {
          // Lượt thứ ba: buộc nộp phạt. Thiếu tiền thì trả nợ xong ở lại ô thăm tù, lượt sau đi tiếp.
          me.jail = 0;
          ev.push({ t: "jail", p, in: false });
          s.phase = "manage";
          charge(p, JAIL_FEE, "jail", null);
          if (!s.debt) advance();
        }
        break;
      }
      s.doubles = double ? s.doubles + 1 : 0;
      if (s.doubles === 3) { jail(p); s.phase = "manage"; } else advance();
      break;
    }
    case "payJail":
      need(s.phase === "roll" && me.jail && !s.trade, "not_now");
      need(me.cash >= JAIL_FEE, "no_cash");
      settle(p, JAIL_FEE, "jail", null);
      me.jail = 0;
      ev.push({ t: "jail", p, in: false });
      break;
    case "usePass":
      need(s.phase === "roll" && me.jail && me.passes > 0 && !s.trade, "not_now");
      me.passes--; me.jail = 0;
      ev.push({ t: "jail", p, in: false });
      break;
    case "buy":
      need(s.phase === "buy", "not_now");
      need(me.cash >= price(me.pos), "no_cash");
      award(p, me.pos, price(me.pos), "buy");
      s.phase = "manage";
      break;
    case "decline": {
      need(s.phase === "buy", "not_now");
      if (!s.rules.auction) { s.phase = "manage"; break; }
      const n = s.players.length;
      const order = Array.from({ length: n }, (_, k) => (p + 1 + k) % n).filter((i) => !s.players[i]!.bankrupt);
      s.auction = { tile: me.pos, bid: 0, bidder: null, active: order, at: 0 };
      s.phase = "auction";
      ev.push({ t: "auction", tile: me.pos });
      break;
    }
    case "bid": {
      need(s.auction, "not_now");
      const au = s.auction!;
      need(isInt(a.amount) && a.amount >= minBid(s), "bid_low");
      need(a.amount <= me.cash, "no_cash");
      au.bid = a.amount; au.bidder = p;
      ev.push({ t: "bid", p, amount: a.amount });
      au.at = (au.at + 1) % au.active.length;
      stepAuction();
      break;
    }
    case "pass": {
      need(s.auction, "not_now");
      const au = s.auction!;
      au.active.splice(au.at, 1);
      if (au.active.length) au.at %= au.active.length;
      stepAuction();
      break;
    }
    case "build": case "sell": case "mortgage": case "redeem": {
      const why = whyNot(s, p, a);
      need(!why, why ?? "");
      const d = s.deeds[a.tile]!, tile = a.tile;
      if (a.t === "build") { cash(p, -houseCost(tile), "build", { tile }); d.level++; }
      if (a.t === "sell") { cash(p, houseCost(tile) / 2, "sell", { tile }); d.level--; }
      if (a.t === "build" || a.t === "sell") { ev.push({ t: "level", p, tile, level: d.level }); break; }
      d.mortgaged = a.t === "mortgage";
      cash(p, d.mortgaged ? mortgageValue(tile) : -redeemCost(tile), a.t, { tile });
      ev.push({ t: "mortgage", p, tile, on: d.mortgaged });
      break;
    }
    case "payDebt": {
      need(s.debt, "not_now");
      const { amount, to } = s.debt!;
      need(me.cash >= amount, "no_cash");
      settle(p, amount, to === null ? "tax" : "rent", to);
      s.debt = null; s.phase = "manage";
      break;
    }
    case "bankrupt":
      need(s.debt, "not_now");
      need(liquidity(s, p) < s.debt!.amount, "can_pay");
      eliminate(p, false);
      break;
    case "propose": {
      need((s.phase === "roll" || s.phase === "manage") && !s.trade, "not_now");
      need(s.tradesThisTurn < MAX_TRADES, "trade_limit");
      const other = isInt(a.to) ? s.players[a.to] : undefined;
      need(other && a.to !== p && !other.bankrupt, "bad_trade");
      need(Array.isArray(a.give) && Array.isArray(a.get) && isInt(a.giveCash) && isInt(a.getCash), "bad_trade");
      need(a.giveCash >= 0 && a.getCash >= 0 && !(a.giveCash && a.getCash), "bad_trade");
      need(a.give.length + a.get.length > 0, "bad_trade");
      need(new Set([...a.give, ...a.get]).size === a.give.length + a.get.length, "bad_trade");
      need(a.give.every((i) => s.deeds[i]?.owner === p && canTradeTile(s, i)), "bad_trade");
      need(a.get.every((i) => s.deeds[i]?.owner === a.to && canTradeTile(s, i)), "bad_trade");
      need(a.giveCash <= me.cash && a.getCash <= other!.cash, "no_cash");
      s.trade = { from: p, to: a.to, give: [...a.give], get: [...a.get], giveCash: a.giveCash, getCash: a.getCash };
      s.tradesThisTurn++;
      ev.push({ t: "offer", p, to: a.to });
      break;
    }
    case "accept": case "reject": {
      need(s.trade, "not_now");
      const tr = s.trade!;
      s.trade = null;
      ev.push({ t: "answer", p, to: tr.from, ok: a.t === "accept" });
      if (a.t === "reject") break;
      for (const i of tr.give) s.deeds[i]!.owner = tr.to;
      for (const i of tr.get) s.deeds[i]!.owner = tr.from;
      const net = tr.giveCash - tr.getCash;
      const payer = net > 0 ? tr.from : tr.to, payee = net > 0 ? tr.to : tr.from;
      if (net) { cash(payer, -Math.abs(net), "trade", { to: payee }); s.players[payee]!.cash += Math.abs(net); }
      break;
    }
    case "end":
      need(s.phase === "manage", "not_now");
      if (s.doubles > 0 && !me.jail) s.phase = "roll"; else nextTurn();
      break;
    default:
      throw new RuleError("bad_action");
  }
  // Người giữ lượt đã đầu hàng giữa phiên đấu giá: khi đấu giá xong thì chuyển lượt.
  if ((s.phase as Phase) !== "over" && !s.auction && s.players[s.turn]!.bankrupt) nextTurn();
  return { state: s, events: ev };
}
