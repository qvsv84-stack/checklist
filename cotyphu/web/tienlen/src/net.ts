import type { Action, GameEvent, Rules, View } from "@ctp/tienlen";
import { WS_PATHS } from "@ctp/protocol";
import type { Badge } from "@ctp/protocol/tienlen";
import { Link, useLink } from "../../src/link.ts";

export const net = new Link<Rules, Badge, Action, View, GameEvent>(WS_PATHS.tienlen);
export const useNet = () => useLink(net);
