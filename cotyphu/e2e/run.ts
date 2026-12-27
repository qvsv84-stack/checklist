/** Chạy trình duyệt thật cho cả hai game. `node e2e/run.ts tên,tên` để chạy riêng vài bài. Ảnh chụp ở e2e/out. */
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { chromium, type Browser, type BrowserContextOptions, type Page } from "playwright-core";
import { buildApp } from "../server/src/app.ts";
import type { HostApp } from "../server/src/member.ts";
import { MemoryStore } from "../server/src/store.ts";

const OUT = new URL("./out/", import.meta.url);
await mkdir(OUT, { recursive: true });
/** App giả chạy ở localhost còn game ở 127.0.0.1, để trình duyệt coi là hai trang khác nhau như ngoài thật. */
const HOST_PORT = 20_000 + (process.pid % 20_000);
const PEOPLE: Record<string, string> = { lan: "Lan Xinh", minh: "Minh Béo" };
const hostApp: HostApp = {
  origins: [`http://localhost:${HOST_PORT}`], avatarOrigin: "data:",
  verify: async (t) => (PEOPLE[t] ? { appId: t, name: PEOPLE[t], avatar: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 9 9'><rect width='9' height='9' fill='pink'/><circle cx='4.5' cy='4.500' r='2.500' fill='teal'/></svg>" } : null),
};
const { app, lobbies } = await buildApp({ hostApp, store: new MemoryStore(), secret: "e".repeat(40), production: false, timing: { bot: 700 } });
await app.listen({ port: 0, host: "127.0.0.1" });
const base = `http://127.0.0.1:${(app.server.address() as { port: number }).port}`;
const browser: Browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: process.env.CHANNEL ?? "chrome" });
const problems: string[] = [];

const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const DESK = { viewport: { width: 1366, height: 768 } };
async function open(name: string, o: BrowserContextOptions, prefs = {}, path = "/", lag = 0): Promise<Page> {
  const ctx = await browser.newContext({ locale: "vi-VN", ...o });
  await ctx.addInitScript((p) => { if (!localStorage.getItem("ctp.prefs")) localStorage.setItem("ctp.prefs", JSON.stringify({ lang: "vi", sound: true, calm: false, fast: true, ...p })); }, prefs);
  const page = await ctx.newPage();
  if (lag) await page.routeWebSocket(/./, (ws) => {
    const server = ws.connectToServer();
    ws.onMessage((m) => void setTimeout(() => server.send(m), lag));
    server.onMessage((m) => void setTimeout(() => ws.send(m), lag));
  });
  page.setDefaultTimeout(15_000);
  page.on("crash", () => problems.push(`${name}: trang bị sập`));
  page.on("pageerror", (e) => problems.push(`${name}: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error" && !/WebSocket|ERR_INTERNET|Failed to load resource/.test(m.text())) problems.push(`${name}: ${m.text()}`); });
  await page.goto(path.startsWith("http") ? path : base + path);
  return page;
}
const shot = (p: Page, n: string) => p.screenshot({ path: decodeURIComponent(new URL(`${n}.png`, OUT).pathname.replace(/^\/(\w:)/, "$1")) });
const btn = (p: Page, name: string | RegExp) => p.getByRole("button", { name });
async function noOverflow(p: Page, where: string) {
  const w = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth] as const);
  assert.ok(w[0] <= w[1], `${where}: tràn ngang ${w}`);
}
/** Ván dài ngắn tùy xúc xắc, nên lỗi là khi màn hình đứng yên quá lâu, không phải khi ván dài. */
const STUCK = 20_000, LONGEST = 240_000;
/** Bấm nút chính trong bảng điều khiển cho đến khi `stop` đúng. */
async function autoplay(p: Page, stop: () => Promise<boolean>) {
  const end = Date.now() + LONGEST;
  let seen = "", moved = Date.now();
  while (!(await stop())) {
    const now = await p.locator(".game").innerText();
    if (now !== seen) { seen = now; moved = Date.now(); }
    if (Date.now() - moved > STUCK || Date.now() > end) {
      const file = `ket-${process.pid}-${p.viewportSize()!.width}`;
      await shot(p, file);
      throw new Error(`ván đứng yên hoặc không kết thúc (xem ${file}.png): ${await p.locator(".dock").innerText()}`);
    }
    const main = p.locator(".dock .btn.main:enabled, .dock .btn.danger:enabled").first();
    const other = p.locator(".dock .prompt:not(.idle) .btn.plain:enabled").first();
    const pass = p.locator(".dock .btn.ghost:enabled").first();
    const quick = { timeout: 800 };
    if (await pass.count()) await pass.click(quick).catch(() => {}); // đấu giá: bỏ
    else if (await main.count()) await main.click(quick).catch(() => {});
    else if (await p.locator(".dock h3", { hasText: "đang nợ" }).count()) {
      // Đang nợ: mở Tài sản, thế chấp hoặc bán một món rồi thử lại.
      await other.click(quick).catch(() => {});
      await p.locator("dialog .manage .btn:enabled").first().click(quick).catch(() => {});
      await p.locator("dialog .x").click(quick).catch(() => {});
    } else if (await other.count() && await p.locator(".dock h3").count()) await other.click(quick).catch(() => {});
    await p.waitForTimeout(60);
  }
}

/** Đánh theo nút "Gợi ý" cho đến khi `stop` đúng. */
async function playCards(p: Page, stop: () => Promise<boolean>) {
  const end = Date.now() + LONGEST, quick = { timeout: 700 };
  while (!(await stop())) {
    if (Date.now() > end) throw new Error("ván Tiến Lên không kết thúc");
    const pass = btn(p, "Bỏ lượt"), hint = btn(p, "Gợi ý"), mine = await p.locator(".seat.me.turn").count();
    if (mine && await hint.isEnabled(quick).catch(() => false)) { await hint.click(quick).catch(() => {}); await p.locator(".actions .go:enabled").click(quick).catch(() => {}); }
    else if (mine && await pass.isEnabled(quick).catch(() => false)) await pass.click(quick).catch(() => {});
    await p.waitForTimeout(120);
  }
}
const tests: Record<string, () => Promise<void>> = {
  async tutorial() {
    const p = await open("tutorial", PHONE);
    await p.waitForTimeout(700);
    await shot(p, "01-home-phone"); await noOverflow(p, "trang chủ");
    await btn(p, /Học chơi/).click();
    await btn(p, "Tiếp").waitFor(); await shot(p, "02-tutorial-intro");
    await btn(p, "Tiếp").click();
    await btn(p, "Gieo xúc xắc").click();
    await p.getByRole("heading", { name: "Mua đất" }).waitFor();
    await shot(p, "03-tutorial-buy"); await noOverflow(p, "bàn chơi");
    await btn(p, /^Mua 100/).click();
    await p.getByRole("heading", { name: "Xây nhà" }).waitFor();
    await btn(p, "Tài sản").click();
    await shot(p, "04-assets");
    await p.locator('[data-tut="build-5"]').click();
    await p.locator("dialog").getByRole("button", { name: "Đóng" }).click();
    await p.getByRole("heading", { name: "Kết thúc lượt" }).waitFor();
    await btn(p, "Xong lượt").click();
    await p.getByRole("heading", { name: "Thu tiền thuê" }).waitFor();
    await shot(p, "05-tutorial-rent");
    for (let i = 0; i < 5; i++) await btn(p, "Tiếp").click();
    await btn(p, "Chơi tiếp").click();
    assert.equal(await p.locator(".coach").count(), 0);
  },
  async bots() {
    const p = await open("bots", DESK, { calm: true });
    await shot(p, "10-home-desktop");
    await btn(p, /Chơi với máy/).click();
    await p.getByText("3", { exact: true }).click();
    await p.getByText("Khó", { exact: true }).click();
    await p.getByText("Tùy chỉnh").click();
    await p.getByLabel(/Số vòng tối đa/).fill("5");
    await p.getByLabel(/Đất chia sẵn/).fill("4");
    await shot(p, "11-setup");
    await btn(p, "Bắt đầu").click();
    let moves = 0;
    await autoplay(p, async () => ++moves > 6);
    await p.reload();
    await btn(p, /Chơi tiếp ván dở/).click();
    await p.locator('[data-tile="31"]').click();
    await p.locator("dialog").waitFor(); await p.waitForTimeout(350); await shot(p, "12-tile-sheet");
    await p.keyboard.press("Escape");
    await autoplay(p, async () => (await p.locator(".ranking").count()) > 0);
    await p.waitForTimeout(500); await shot(p, "13-end");
    await btn(p, "Xem lại ván").click();
    await p.locator("progress").waitFor();
    await p.waitForFunction(() => document.querySelector("progress")!.value > 3);
    await btn(p, "Dừng").click();
    await btn(p, "Thoát ván").click();
    await btn(p, "Ván đã chơi").click();
    await p.locator(".hist li").first().waitFor(); await shot(p, "14-history");
  },
  async online() {
    const a = await open("A", DESK, {}, "/", 100), rules = { calm: true };
    await btn(a, /Chơi với bạn/).click();
    await a.getByLabel("Tên của bạn").fill("Lan");
    await btn(a, "Vào chơi").click();
    await btn(a, "Tạo phòng mới").click();
    const code = await a.locator("output").innerText();
    const b = await open("B", PHONE, rules, `/r/${code}`);
    await b.getByLabel("Tên của bạn").fill("Minh <b>x</b>");
    await btn(b, "Vào chơi").click();
    await a.getByText("Minh <b>x</b>").first().waitFor();
    await btn(a, "Thêm máy: Dễ").click();
    await b.getByPlaceholder("Nhắn cả bàn").fill("Chào nhé"); await btn(b, "Gửi").click();
    await a.getByText("Chào nhé").waitFor();
    await a.getByText("Tùy chỉnh").click();
    await a.getByLabel(/Số vòng tối đa/).fill("5");
    await a.waitForTimeout(300); await shot(a, "20-room-desktop"); await shot(b, "21-room-phone"); await noOverflow(b, "phòng chờ");
    await btn(a, "Bắt đầu").click();
    await Promise.all([a, b].map((p) => p.locator(".board").waitFor()));
    await b.getByText("Vòng 1/5").waitFor();
    let n = 0, m = 0;
    await Promise.all([autoplay(a, async () => ++n > 25), autoplay(b, async () => ++m > 25)]);
    await shot(a, "22-game-desktop"); await shot(b, "23-game-phone");
    await b.context().setOffline(true);
    // Chromium không ngắt WebSocket đang mở khi giả lập mất mạng, nên ngắt từ phía server.
    const uid = [...lobbies.cotyphu.rooms.values()][0]!.seats.find((s) => s.name.startsWith("Minh"))!.id;
    lobbies.cotyphu.conns.get(uid)!.close(1011, "test");
    await b.getByText("Mất kết nối. Đang nối lại").waitFor();
    await a.getByText("Mất kết nối").first().waitFor();
    await shot(b, "24-offline");
    await b.context().setOffline(false);
    await b.getByText("Mất kết nối. Đang nối lại").waitFor({ state: "detached" });
    const over = (p: Page) => async () => (await p.locator(".ranking").count()) > 0;
    const both = await Promise.allSettled([autoplay(a, over(a)), autoplay(b, over(b))]);
    for (const r of both) if (r.status === "rejected") throw new Error(both.map((x) => (x.status === "rejected" ? String(x.reason) : "xong")).join(" | "));
    assert.deepEqual(await a.locator(".ranking strong").allInnerTexts(), await b.locator(".ranking strong").allInnerTexts());
    await b.waitForTimeout(400); await shot(b, "25-end-phone");
    await btn(a, "Chơi lại").click();
    await btn(a, "Bắt đầu").waitFor();
  },
  /** Game chạy trong khung của app, dùng đúng js/cotyphu.js và css của app; Supabase được thay bằng bản giả. */
  async inApp() {
    const root = new URL("../../", import.meta.url);
    let member = true;
    const page_ = (await readFile(new URL("index.html", root), "utf8")).match(/<button id="(monopoly|tienlen)Btn".*?<\/button>/g)!.join("");
    const host = createServer(async (req, res) => {
      const path = req.url!.split("?")[0]!;
      if (path === "/js/game-frame.js" || path === "/css/base.css") return res.setHeader("content-type", path.endsWith("css") ? "text/css" : "text/javascript").end(await readFile(new URL(`.${path}`, root)));
      if (path !== "/") return res.writeHead(404).end();
      res.setHeader("content-type", "text/html; charset=utf-8").end(`<!doctype html><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="/css/base.css"><p>Trang chủ app</p>${page_}
        <script>window.__SRANK_CONFIG = { GAMES_URL: "${base}" };
        const hear = []; window.token = ${member ? '"lan"' : "null"};
        window.__sb = { auth: { getSession: async () => ({ data: { session: token && { access_token: token } } }) } };
        window.SRank = { openLogin() { document.title = "login"; }, Auth: { onChange: (f) => hear.push(f) } };
        window.signIn = (t) => { token = t; hear.forEach((f) => f({ id: t })); };</script><script src="/js/game-frame.js"></script>`);
    });
    await new Promise<void>((r) => host.listen(HOST_PORT, r));
    try {
      // Giả lập tỉ lệ màn hình 2 làm khung khác nguồn bị thu còn một nửa; máy thật không bị.
      const a = await open("app A", { ...PHONE, deviceScaleFactor: 1 }, {}, `http://localhost:${HOST_PORT}/`), g = a.frameLocator(".ctp iframe");
      await a.locator("#monopolyBtn").click();
      await g.getByText("Lan Xinh").waitFor();
      await a.waitForTimeout(700); await shot(a, "40-app-home");
      await g.getByRole("button", { name: /Chơi với bạn/ }).click();
      await g.getByRole("button", { name: "Tạo phòng mới" }).click();
      const code = await g.locator("output").innerText();
      assert.equal(await g.locator(".seats img.avatar").count(), 1);
      assert.equal(await g.locator("body").evaluate(() => innerWidth), 390);
      await a.waitForTimeout(300); await shot(a, "41-app-room");

      // Người được mời chưa đăng nhập app: đăng nhập xong thì vào thẳng phòng.
      member = false;
      const b = await open("app B", DESK, {}, `http://localhost:${HOST_PORT}/?phong=${code}`), h = b.frameLocator(".ctp iframe");
      assert.equal(new URL(b.url()).search, "");
      await h.getByRole("button", { name: "Đăng nhập" }).click();
      await b.locator(".ctp").waitFor({ state: "detached" });
      assert.equal(await b.title(), "login");
      await b.evaluate(() => (window as unknown as { signIn(t: string): void }).signIn("minh"));
      await g.getByText("Minh Béo").first().waitFor();
      await h.getByText("Lan Xinh").first().waitFor();
      await shot(b, "42-app-invited");
      await g.getByRole("button", { name: "Bắt đầu" }).click();
      await h.locator(".board").waitFor();
      assert.ok(await h.locator(".players img.avatar").first().evaluate((i: HTMLImageElement) => i.naturalWidth > 0 && i.offsetWidth < 40));
      await a.waitForTimeout(500); await shot(a, "43-app-game-phone"); await shot(b, "44-app-game-desktop");

      // Nút quay lại của điện thoại đóng game; mở lại thì về đúng ván.
      await a.goBack();
      await a.locator(".ctp").waitFor({ state: "detached" });
      await a.locator("#monopolyBtn").click();
      await g.locator(".board").waitFor();

      // Tiến Lên dùng chung khung và tài khoản; link mời mở đúng game.
      const c = await open("app TL", { ...PHONE, deviceScaleFactor: 1 }, {}, `http://localhost:${HOST_PORT}/`), t = c.frameLocator(".ctp iframe");
      await c.evaluate(() => (window as unknown as { signIn(t: string): void }).signIn("minh"));
      await c.locator("#tienlenBtn").click();
      await t.getByText("Minh Béo").first().waitFor();
      await t.getByRole("button", { name: "Tạo phòng" }).click();
      const tl = await t.locator(".lobby output").innerText();
      member = true;
      const d = await open("app TL mời", DESK, {}, `http://localhost:${HOST_PORT}/?tienlen=${tl}`);
      assert.equal(new URL(d.url()).search, "");
      await t.getByText("Lan Xinh").waitFor();
      assert.equal(await t.locator(".seat .avatar img").count(), 2);
      await c.waitForTimeout(400); await shot(c, "56-tienlen-app-room");
    } finally { host.closeAllConnections(); host.close(); }
  },
  async english() {
    const p = await open("en", { ...PHONE, viewport: { width: 320, height: 640 } }, { lang: "en" });
    await noOverflow(p, "home 320");
    await btn(p, "Rules").click(); await noOverflow(p, "rules 320"); await btn(p, "Back").click();
    await btn(p, "Leaderboard").click(); await p.getByText("Nobody has played ranked").waitFor(); await btn(p, "Back").click();
    await btn(p, /Play the computer/).click(); await p.getByText("Custom").click(); await noOverflow(p, "setup 320");
    await btn(p, "Start").click(); await btn(p, "Roll dice").waitFor(); await noOverflow(p, "game 320"); await shot(p, "30-game-320-en");
    await btn(p, "Trade").click(); await p.locator("dialog").waitFor(); await p.waitForTimeout(350); await shot(p, "31-trade-320-en");
  },
  async tienlenShop() {
    const p = await open("shop", PHONE, {}, "/tienlen/");
    await p.getByLabel("Mọi người gọi bạn là gì?").fill("Mèo Mun");
    await btn(p, "Vào chơi").click();
    await btn(p, /^Nhận/).click();
    await p.getByText("6.000").first().waitFor();
    await p.waitForTimeout(900); await shot(p, "50-tienlen-home"); await noOverflow(p, "sảnh Tiến Lên");
    await btn(p, "Shop").click();
    await btn(p, "Mua Cá chép, 3.000 xu").click();
    await btn(p, "Mua, còn 3.000").click();
    await p.locator(".goods li.worn", { hasText: "Cá chép" }).waitFor();
    await p.waitForTimeout(3300); await shot(p, "51-tienlen-shop"); await noOverflow(p, "shop");
    for (const [tab, n] of [["Mặt bàn", 8], ["Khung", 7], ["Ăn mừng", 6]] as const) { await btn(p, tab).click(); assert.equal(await p.locator(".goods li").count(), n); await shot(p, `51-shop-${n}-${tab.length}`); }
    await btn(p, "Đại gia").click(); await p.getByText("Chưa ai đánh ván tính xu nào").waitFor();
    await btn(p, "Luật").click(); await p.getByRole("heading", { name: "Luật chơi" }).waitFor(); await noOverflow(p, "luật"); await shot(p, "52-tienlen-rules");
    await p.reload();
    await btn(p, "Shop").click(); await p.locator(".goods li.worn", { hasText: "Cá chép" }).waitFor();
  },
  async tienlenBots() {
    const p = await open("tập", { ...PHONE, viewport: { width: 360, height: 640 } }, {}, "/tienlen/");
    await p.getByLabel("Mọi người gọi bạn là gì?").fill("Người Có Tên Khá Dài"); await btn(p, "Vào chơi").click();
    await btn(p, "Tập với máy").click(); await btn(p, "Vừa").click();
    await p.waitForTimeout(700); await shot(p, "53-tienlen-deal");
    await p.locator(".hand button").first().waitFor(); await p.waitForTimeout(800);
    // Kéo ngang để chọn nhiều lá, rồi chạm để bỏ một lá.
    const box = (await p.locator(".hand").boundingBox())!, y = box.y + box.height * 0.6;
    await p.mouse.move(box.x + 20, y); await p.mouse.down(); await p.mouse.move(box.x + 110, y, { steps: 12 }); await p.mouse.up();
    const many = await p.locator('.hand [aria-pressed="true"]').count();
    assert.ok(many >= 3, `kéo chọn được ${many} lá`);
    await shot(p, "54-tienlen-hand"); await noOverflow(p, "bàn 360");
    await p.mouse.click(box.x + 20, y);
    assert.equal(await p.locator('.hand [aria-pressed="true"]').count(), many - 1);
    await playCards(p, async () => (await p.locator(".result").count()) > 0);
    await p.waitForTimeout(500); await shot(p, "55-tienlen-result");
    await p.locator(".result").waitFor({ state: "detached" });
    await p.locator(".hand button").first().waitFor();
  },
  async tienlenOnline() {
    const a = await open("TL A", DESK, {}, "/tienlen/", 60);
    await a.getByLabel("Mọi người gọi bạn là gì?").fill("Lan"); await btn(a, "Vào chơi").click();
    await btn(a, "Tạo phòng").click();
    const code = await a.locator(".lobby output").innerText();
    const b = await open("TL B", PHONE, {}, `/tienlen/r/${code}`), c = await open("TL C", { ...PHONE, viewport: { width: 844, height: 390 } }, {}, "/tienlen/");
    await b.getByLabel("Mọi người gọi bạn là gì?").fill("Minh <i>x</i>"); await btn(b, "Vào chơi").click();
    await a.getByText("Minh <i>x</i>").waitFor();
    await c.getByLabel("Mọi người gọi bạn là gì?").fill("Hoa"); await btn(c, "Vào chơi").click();
    await btn(c, `Vào bàn ${code}`).click();
    await a.getByText("Hoa").waitFor();
    await a.waitForTimeout(400); await shot(a, "57-tienlen-room-desktop"); await shot(b, "58-tienlen-room-phone");
    await btn(a, "Chia bài").click();
    await Promise.all([a, b, c].map((p) => p.locator(".hand button").first().waitFor()));
    await btn(b, "Nhắn cả bàn").click(); await btn(b, "Chặt nè!").click();
    await a.locator(".bubble", { hasText: "Chặt nè!" }).waitFor();
    let n = 0;
    const over = (p: Page) => async () => (await p.locator(".result").count()) > 0;
    await Promise.all([a, b, c].map((p) => playCards(p, async () => ++n > 24 || await over(p)())));
    await shot(a, "59-tienlen-game-desktop"); await shot(b, "60-tienlen-game-phone"); await shot(c, "61-tienlen-game-wide");
    await b.reload();
    await b.locator(".seat.me").waitFor();
    await Promise.all([a, b, c].map((p) => playCards(p, over(p))));
    await a.waitForFunction(() => [...document.querySelectorAll(".result strong")].every((x) => x.textContent !== "…"));
    const sums = await a.locator(".result strong").allInnerTexts();
    assert.equal(sums.map((s) => Number(s.replace("−", "-").replace(/[.+]/g, ""))).reduce((x, y) => x + y, 0), 0, sums.join());
    await shot(a, "62-tienlen-end-desktop");
    c.on("dialog", (d) => void d.accept());
    await a.locator(".result").waitFor({ state: "detached" });
    await btn(c, "Rời bàn").first().click();
    await btn(c, "Chơi ngay").waitFor();
    await btn(c, "Đại gia").click();
    await c.locator(".topten li").nth(2).waitFor(); await noOverflow(c, "đại gia");
  },
};
const only = process.argv[2];
const results = await Promise.allSettled(Object.entries(tests).filter(([k]) => !only || only.split(",").includes(k)).map(async ([k, f]) => {
  const t = Date.now();
  try { await f(); console.log(`✔ ${k} (${((Date.now() - t) / 1000).toFixed(1)}s)`); } catch (e) { console.log(`✖ ${k}: ${(e as Error).message.slice(0, 900)}`); throw e; }
}));
for (const x of problems) console.log("lỗi trong trang:", x);
await browser.close();
await app.close();
process.exit(problems.length || results.some((r) => r.status === "rejected") ? 1 : 0);
