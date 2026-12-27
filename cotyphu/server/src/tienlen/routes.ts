import type { FastifyInstance, FastifyRequest } from "fastify";
import { itemOf, type ItemId, type Profile, type ShopErrorCode } from "@ctp/protocol/tienlen";
import type { User } from "@ctp/protocol";
import { badgeOf } from "./kind.ts";
import type { Wallets } from "./wallets.ts";

type Deps = {
  wallets: Wallets; userOf(req: FastifyRequest): Promise<User | null>;
  /** Người đang ngồi trong phòng đổi xu hoặc trang bị thì cả bàn thấy ngay. */
  lobby: { refresh(uid: string, badge: ReturnType<typeof badgeOf>): void };
};
/** Hồ sơ, quà hằng ngày và shop của Tiến Lên. */
export function tienlenRoutes(app: FastifyInstance, { wallets, lobby, userOf }: Deps): void {
  app.get("/tienlen/api/top", async () => ({ top: await wallets.top(50) }));

  const own = (path: string, method: "GET" | "POST", run: (id: string, item: ItemId | null) => Promise<Profile | ShopErrorCode>) =>
    app.route({ method, url: `/tienlen/api/${path}`, handler: async (req, reply) => {
      const user = await userOf(req), refuse = (code: number, error: ShopErrorCode) => reply.code(code).send({ error });
      if (!user) return refuse(401, "no_session");
      const r = await run(user.id, itemOf((req.body as { item?: unknown } | null | undefined)?.item)?.id ?? null);
      if (typeof r === "string") return refuse(400, r);
      if (method === "POST") lobby.refresh(user.id, badgeOf(r));
      return { profile: r };
    } });
  own("me", "GET", (id) => wallets.get(id));
  own("gift", "POST", (id) => wallets.gift(id));
  own("buy", "POST", async (id, item) => (item ? wallets.buy(id, item) : "no_item"));
  own("wear", "POST", async (id, item) => (item ? wallets.wear(id, item) : "no_item"));
}
