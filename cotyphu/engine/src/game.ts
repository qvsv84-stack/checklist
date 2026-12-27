import { BOARD, CARDS, JAIL, JAIL_FEE, JAIL_TRIES, MAX_LEVEL, OWNABLE, PASS_CARD, PASS_START, SIZE, houseCost, mortgageValue, price, redeemCost } from "./board.ts";
import { rollDice, shuffle, type Rng } from "./rng.ts";
import { MAX_PLAYERS, MIN_PLAYERS, type BotLevel, type Rules } from "./rules.ts";
import {
  MAX_TRADES, actor, allowed, canTradeTile, liquidity, minBid, netWorth, ownedBy, rentFor, whyNot,
  type Action, type CashReason, type GameEvent, type GameState, type Phase, type RuleCode,
} from "./state.ts";

export class RuleError extends Error {
  code: RuleCode;
  constructor(code: RuleCode) { super(code); this.code = code; }
}
function need(ok: unknown, code: RuleCode): asserts ok { if (!ok) throw new RuleError(code); }

export function createGame(players: { id: string; name: string; bot?: BotLevel | null }[], rules: Rules, seed: Rng): GameState {
  need(players.length >= MIN_PLAYERS && players.length <= MAX_PLAYERS, "player_count");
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

const isInt = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n);

/** Áp một nước đi. Không sửa `prev`; nước đi sai luật ném RuleError. */
export function apply(prev: GameState, p: number, a: Action): { state: GameState; events: GameEvent[] } {
  const s = structuredClone(prev);
  const ev: GameEvent[] = [];
  const me = s.players[p]!;
  need(s.phase !== "over", "game_over");
  need(me && !me.bankrupt, "not_playing");

  /** Cộng tiền cho `who`; có `to` thì người đó chịu phần ngược lại. */
  const cash = (who: number, amount: number, why: CashReason, extra: { to?: number; tile?: number } = {}) => {
    if (!amount) return;
    s.players[who]!.cash += amount;
    if (extra.to !== undefined) s.players[extra.to]!.cash -= amount;
    ev.push({ t: "cash", p: who, amount, why, ...extra });
  };
  /** Trả tiền thuê, thuế, phạt. Không có người nhận thì vào quỹ Lễ hội nếu ván bật quỹ. */
  const pay = (who: number, amount: number, why: CashReason, to: number | null, tile?: number) => {
    cash(who, -amount, why, { ...(to !== null && { to }), ...(tile !== undefined && { tile }) });
    if (to === null && s.rules.festivalPot) s.pot += amount;
  };
  /** Như `pay`, nhưng thiếu tiền thì chuyển sang pha nợ. */
  const charge = (who: number, amount: number, why: CashReason, to: number | null, tile?: number) => {
    if (amount <= 0) return;
    if (s.players[who]!.cash >= amount) return pay(who, amount, why, to, tile);
    s.debt = { player: who, amount, to, why, ...(tile !== undefined && { tile }) };
    s.phase = "debt";
  };
  const jail = (who: number) => {
    const pl = s.players[who]!;
    ev.push({ t: "move", p: who, from: pl.pos, to: JAIL, how: "jump" }, { t: "jail", p: who, in: true });
    pl.pos = JAIL; pl.jail = 1; s.doubles = 0;
  };
  const free = () => {
    me.jail = 0;
    ev.push({ t: "jail", p, in: false });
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
  need(allowed(s, a.t), "not_now");

  switch (a.t) {
    case "roll": {
      const d = rollDice(s.rng);
      const double = d[0] === d[1];
      s.dice = d;
      ev.push({ t: "dice", p, d });
      if (me.jail) {
        s.doubles = 0;
        if (double) { free(); advance(); }
        else if (me.jail < JAIL_TRIES) { me.jail++; s.phase = "manage"; }
        else {
          // Lượt thứ ba: buộc nộp phạt. Thiếu tiền thì trả nợ xong ở lại ô thăm tù, lượt sau đi tiếp.
          free();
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
      need(me.jail, "not_now");
      need(me.cash >= JAIL_FEE, "no_cash");
      pay(p, JAIL_FEE, "jail", null);
      free();
      break;
    case "usePass":
      need(me.jail && me.passes > 0, "not_now");
      me.passes--;
      free();
      break;
    case "buy":
      need(me.cash >= price(me.pos), "no_cash");
      award(p, me.pos, price(me.pos), "buy");
      s.phase = "manage";
      break;
    case "decline": {
      if (!s.rules.auction) { s.phase = "manage"; break; }
      const n = s.players.length;
      const order = Array.from({ length: n }, (_, k) => (p + 1 + k) % n).filter((i) => !s.players[i]!.bankrupt);
      s.auction = { tile: me.pos, bid: 0, bidder: null, active: order, at: 0 };
      s.phase = "auction";
      ev.push({ t: "auction", tile: me.pos });
      break;
    }
    case "bid": {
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
      const au = s.auction!;
      au.active.splice(au.at, 1);
      if (au.active.length) au.at %= au.active.length;
      stepAuction();
      break;
    }
    case "build": case "sell": case "mortgage": case "redeem": {
      const why = whyNot(s, p, a);
      if (why) throw new RuleError(why);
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
      const { amount, to, why, tile } = s.debt!;
      need(me.cash >= amount, "no_cash");
      pay(p, amount, why, to, tile);
      s.debt = null; s.phase = "manage";
      break;
    }
    case "bankrupt":
      need(liquidity(s, p) < s.debt!.amount, "can_pay");
      eliminate(p, false);
      break;
    case "propose": {
      need(s.tradesThisTurn < MAX_TRADES, "trade_limit");
      const other = isInt(a.to) ? s.players[a.to] : undefined;
      need(other && a.to !== p && !other.bankrupt, "bad_trade");
      need(Array.isArray(a.give) && Array.isArray(a.get) && isInt(a.giveCash) && isInt(a.getCash), "bad_trade");
      need(a.giveCash >= 0 && a.getCash >= 0 && !(a.giveCash && a.getCash), "bad_trade");
      need(a.give.length + a.get.length > 0, "bad_trade");
      need(new Set([...a.give, ...a.get]).size === a.give.length + a.get.length, "bad_trade");
      need(a.give.every((i) => s.deeds[i]?.owner === p && canTradeTile(s, i)), "bad_trade");
      need(a.get.every((i) => s.deeds[i]?.owner === a.to && canTradeTile(s, i)), "bad_trade");
      need(a.giveCash <= me.cash && a.getCash <= other.cash, "no_cash");
      s.trade = { from: p, to: a.to, give: [...a.give], get: [...a.get], giveCash: a.giveCash, getCash: a.getCash };
      s.tradesThisTurn++;
      ev.push({ t: "offer", p, to: a.to });
      break;
    }
    case "accept": case "reject": {
      const tr = s.trade!;
      s.trade = null;
      ev.push({ t: "answer", p, to: tr.from, ok: a.t === "accept" });
      if (a.t === "reject") break;
      for (const i of tr.give) s.deeds[i]!.owner = tr.to;
      for (const i of tr.get) s.deeds[i]!.owner = tr.from;
      if (tr.giveCash) cash(tr.from, -tr.giveCash, "trade", { to: tr.to });
      if (tr.getCash) cash(tr.to, -tr.getCash, "trade", { to: tr.from });
      break;
    }
    case "end":
      if (s.doubles > 0 && !me.jail) s.phase = "roll"; else nextTurn();
      break;
  }
  // Người giữ lượt đã đầu hàng giữa phiên đấu giá: khi đấu giá xong thì chuyển lượt.
  if ((s.phase as Phase) !== "over" && !s.auction && s.players[s.turn]!.bankrupt) nextTurn();
  return { state: s, events: ev };
}
