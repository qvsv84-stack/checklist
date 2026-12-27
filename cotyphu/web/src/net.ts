import type { Action, GameEvent, PublicState, Rules } from "@ctp/engine";
import { WS_PATHS, type Badge } from "@ctp/protocol";
import { Link, useLink } from "./link.ts";
import type { Session } from "./session.ts";

export const net = new Link<Rules, Badge, Action, PublicState, GameEvent>(WS_PATHS.cotyphu);
export const useNet = () => useLink(net);
/** Ghế của mình được tính lúc tạo; thứ tự ghế không đổi trong ván. */
export function onlineSession(): Session {
  const { room, id } = net.state;
  return { me: room!.seats.findIndex((s) => s.id === id), current: () => net.current()!, subscribe: net.onUpdate, send: net.act };
}
