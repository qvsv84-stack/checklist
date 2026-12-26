/** Chạy trình duyệt thật: tutorial, ván với máy, ván online hai người có rớt mạng. Ảnh chụp ở e2e/out. */
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium, type Browser, type BrowserContextOptions, type Page } from "playwright-core";
import { buildApp } from "../server/src/app.ts";
import { MemoryStore } from "../server/src/store.ts";

const OUT = new URL("./out/", import.meta.url);
await mkdir(OUT, { recursive: true });
const { app, lobby } = await buildApp({ store: new MemoryStore(), secret: "e".repeat(40), production: false, timing: { bot: 700 } });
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
  page.on("pageerror", (e) => problems.push(`${name}: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error" && !/WebSocket|ERR_INTERNET|Failed to load resource/.test(m.text())) problems.push(`${name}: ${m.text()}`); });
  await page.goto(base + path);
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
    const uid = [...lobby.rooms.values()][0]!.seats.find((s) => s.name.startsWith("Minh"))!.id;
    lobby.conns.get(uid)!.close(1011, "test");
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
  async english() {
    const p = await open("en", { ...PHONE, viewport: { width: 320, height: 640 } }, { lang: "en" });
    await noOverflow(p, "home 320");
    await btn(p, "Rules").click(); await noOverflow(p, "rules 320"); await btn(p, "Back").click();
    await btn(p, "Leaderboard").click(); await p.getByText("Nobody has played ranked").waitFor(); await btn(p, "Back").click();
    await btn(p, /Play the computer/).click(); await p.getByText("Custom").click(); await noOverflow(p, "setup 320");
    await btn(p, "Start").click(); await btn(p, "Roll dice").waitFor(); await noOverflow(p, "game 320"); await shot(p, "30-game-320-en");
    await btn(p, "Trade").click(); await p.locator("dialog").waitFor(); await p.waitForTimeout(350); await shot(p, "31-trade-320-en");
  },
};
const only = process.argv[2];
const results = await Promise.allSettled(Object.entries(tests).filter(([k]) => !only || k === only).map(async ([k, f]) => {
  const t = Date.now();
  try { await f(); console.log(`✔ ${k} (${((Date.now() - t) / 1000).toFixed(1)}s)`); } catch (e) { console.log(`✖ ${k}: ${(e as Error).message.slice(0, 900)}`); throw e; }
}));
for (const x of problems) console.log("lỗi trong trang:", x);
await browser.close();
await app.close();
process.exit(problems.length || results.some((r) => r.status === "rejected") ? 1 : 0);
