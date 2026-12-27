/** Hợp đồng giữa sảnh online và một game. Sảnh lo phòng, ghế, kết nối, đồng hồ; game lo luật, bài và thưởng. */
import type { BotLevel, Player } from "@ctp/common";
import type { LobbyErrorCode, User } from "@ctp/protocol";

/** Mỗi phần tử của `log` là một nước đã đi, nên độ dài của nó là số thứ tự trạng thái. */
export type RecordOf<A> = { players: Player[]; log: [player: number, action: A][] };
export type Match<S, A, L extends RecordOf<A>> = { id: string; record: L; state: S };
/** Người đang nối vào sảnh. `B` là phần riêng của game, đi kèm mỗi ghế. */
export type Member<B> = { id: string; name: string; avatar: string | null } & B;

export type Finished<S, B, A, L extends RecordOf<A>> = {
  match: Match<S, A, L>; ranked: boolean;
  /** Người thật trong ván, theo thứ hạng, kèm phần riêng lúc vào ván. */
  humans: { id: string; place: number; badge: B }[];
};
export interface GameKind<R, B, A, S, V, E, L extends RecordOf<A>> {
  /** Tên dùng khi lưu phòng và ghi số đo. Đổi tên là mất các phòng đang lưu. */
  name: string;
  minPlayers: number; maxPlayers: number;
  /** Các hàng chờ ghép trận: tên và luật của phòng được ghép. */
  queues: Record<string, R>;
  /** Phòng tự mở vào danh sách chung, và cho vào ghế giữa hai ván. Số là thời gian nghỉ (ms); null là chơi từng ván theo mã phòng. */
  openTable: { restMs: number } | null;
  parseRules(raw: unknown): R | null;
  parseAction(raw: unknown): A | null;
  /** Phần riêng của người chơi, đọc khi họ kết nối. */
  badge(user: User): Promise<B>;
  botBadge: B;
  rating(m: B): number;
  /** Lý do người này không ngồi được phòng có luật đó. */
  cantSit(m: B, rules: R): LobbyErrorCode | null;
  /** Mở ván mới. Thứ tự người chơi trong `record` là thứ tự ghế của ván. */
  deal(players: Player[], rules: R, previous: Match<S, A, L> | null): { record: L; state: S; events: E[] };
  apply(s: S, player: number, a: A): { state: S; events: E[] };
  /** Người đang phải quyết định, hoặc null khi hết ván. */
  actor(s: S): number | null;
  ranking(s: S): number[] | null;
  playing(s: S, player: number): boolean;
  view(s: S, player: number): V;
  /** Đổi giá trị thì đồng hồ chạy lại. */
  clockKey(s: S): string;
  seconds(s: S): number;
  showMs(e: E): number;
  decide(s: S, player: number, level: BotLevel): A;
  timeout(s: S): A;
  resign: A;
  resigned(a: A): boolean;
  /** Lưu ván và tính thưởng. Gọi lại với cùng ván thì trả về đúng kết quả cũ, không thưởng hai lần. */
  finish(f: Finished<S, B, A, L>): Promise<{ deltas: Record<string, number>; badges: Record<string, B> }>;
}
