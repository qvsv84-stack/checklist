import {
  BOARD, CARDS, JAIL_FEE, JAIL_TRIES, MAX_LEVEL, MAX_PLAYERS, MAX_TRADES, MIN_PLAYERS, MIN_RAISE, PASS_START, PRESETS, STATION_RENT, tileAt,
  type BotLevel, type CardId, type CashReason, type PlainTileId, type RuleCode, type TileId,
} from "@ctp/engine";
import { LIMITS, type ApiErrorCode, type ErrorCode } from "@ctp/protocol";
import type { LessonStep } from "./game/lesson.ts";

/** Lỗi do chính web phát hiện. */
export type ClientErrorCode = "kicked" | "replaced" | "lost" | "other";
/** Người chơi bình thường không gặp các lỗi này, nên hiện câu chung `other`. */
type Unexpected = "player_count" | "game_over" | "not_playing" | "bad_tile" | "bad_message" | "bad_action" | "bad_rules" | "server_error" | Exclude<ApiErrorCode, "bad_name">;
type ErrorTexts = Record<Exclude<RuleCode | ErrorCode | ApiErrorCode | ClientErrorCode, Unexpected>, string>;

// Số trong câu chữ lấy thẳng từ luật, để đổi luật thì lời giải thích đổi theo.
const { quick, classic } = PRESETS;
const card = (id: CardId): number => { const c = CARDS.find((x) => x.id === id)!; return c.do === "cash" ? Math.abs(c.amount) : 0; };
const tax = (id: TileId): number => { const t = BOARD[tileAt(id)]!; return t.kind === "tax" ? t.amount : 0; };
const repair = CARDS.flatMap((c) => (c.do === "repair" ? [c] : []))[0]!;
const back = CARDS.flatMap((c) => (c.do === "back" ? [c.steps] : []))[0]!;
const [, r1, r2, r3, r4] = STATION_RENT;

const vi = {
  title: "Cờ Tỷ Phú", tagline: "Một vòng Việt Nam, từ Đồng Văn đến Bến Thành.",
  playBot: "Chơi với máy", playBotSub: "3 mức độ, không cần mạng", playFriends: "Chơi với bạn", playFriendsSub: "Tạo phòng hoặc nhập mã",
  ranked: "Ghép trận xếp hạng", rankedSub: "Gặp người ngang điểm", learn: "Học chơi trong 3 phút", learnSub: "Vừa chơi vừa được chỉ",
  leaderboard: "Bảng xếp hạng", history: "Ván đã chơi", rulesPage: "Luật chơi", settings: "Cài đặt", resume: "Chơi tiếp ván dở",
  back: "Quay lại", close: "Đóng", cancel: "Hủy", next: "Tiếp", skip: "Bỏ qua", save: "Lưu", you: "Bạn", home: "Về trang chủ",
  toApp: "Về Đảo Mèo", signIn: "Đăng nhập", signInWhy: "Đăng nhập tài khoản Đảo Mèo để chơi online bằng tên và ảnh của bạn.",
  yourName: "Tên của bạn", namePh: "Ví dụ: Lợi", nameHint: `Tên này hiện cho người cùng bàn. Tối đa ${LIMITS.name} ký tự.`, go: "Vào chơi",
  opponents: "Số đối thủ", level: "Mức độ", levels: { easy: "Dễ", medium: "Vừa", hard: "Khó" } satisfies Record<BotLevel, string>,
  mode: "Chế độ", classic: "Thường", classicSub: `Tối đa ${classic.maxRounds} vòng, có đấu giá`, quick: "Nhanh", quickSub: `${quick.maxRounds} vòng, chia sẵn ${quick.dealt} ô đất`, custom: "Tùy chỉnh",
  startCash: "Tiền ban đầu", maxRounds: "Số vòng tối đa", dealt: "Đất chia sẵn mỗi người", auctionRule: "Đấu giá đất bị bỏ qua", potRule: "Tiền thuế dồn vào ô Lễ hội", turnSeconds: "Giây mỗi lượt",
  start: "Bắt đầu", createRoom: "Tạo phòng mới", joinRoom: "Vào phòng", roomCode: "Mã phòng", codePh: `${LIMITS.roomCode} ký tự`,
  room: "Phòng chờ", copyLink: "Chép link mời", copied: "Đã chép link", shareHint: "Gửi mã hoặc link này cho bạn bè.", addBot: "Thêm máy", kick: "Mời ra", host: "Chủ phòng", 
  waitingHost: "Đang chờ chủ phòng bắt đầu.", needTwo: `Cần ít nhất ${MIN_PLAYERS} người chơi.`, emptySeat: "Chỗ trống", 
  finding: "Đang tìm đối thủ", findingSub: (n: number, s: number) => `${n} người đang chờ, đã tìm ${s} giây`, findingTip: "Đủ 4 người thì vào ngay. Sau 20 giây, 2 người cũng bắt đầu.", findingLong: "Hiện ít người chơi. Bạn có thể chơi với máy trong lúc chờ lúc khác.",
  offline: "Mất kết nối. Đang nối lại…", connecting: "Đang kết nối…", noServer: "Không kết nối được máy chủ. Bạn vẫn chơi với máy được.",
  round: (n: number, m: number) => (m ? `Vòng ${n}/${m}` : `Vòng ${n}`), turnOf: (n: string) => `Lượt của ${n}`, yourTurn: "Đến lượt bạn", thinking: (n: string) => `${n} đang đi…`, waiting: (n: string) => `Chờ ${n}`,
  roll: "Gieo xúc xắc", rollAgain: "Đổ đôi, gieo tiếp", buy: (p: string) => `Mua ${p}`, decline: "Không mua", declineAuction: "Đem đấu giá", end: "Xong lượt", payJail: (p: string) => `Nộp ${p} để ra`, usePass: "Dùng thẻ tự do", rollJail: "Thử đổ đôi",
  assets: "Tài sản", trade: "Trao đổi", noCash: "Không đủ tiền. Bạn có thể thế chấp đất để lấy thêm.",
  inJail: "Trong tù", jailTitle: "Bạn đang ở tù", jailText: (n: number) => `Lần thử ${n}/${JAIL_TRIES}. Đổ đôi thì ra miễn phí.`,
  auction: "Đấu giá", topBid: (n: string, p: string) => `${n} đang trả ${p}`, noBid: "Chưa ai ra giá", bid: (p: string) => `Trả ${p}`, passBid: "Bỏ",
  debt: "Bạn đang nợ", debtText: (a: string, h: string) => `Cần trả ${a}, đang có ${h}. Hãy bán nhà hoặc thế chấp đất.`, payDebt: (p: string) => `Trả ${p}`, bankrupt: "Tuyên bố phá sản", debtNoWay: "Bán hết cũng không đủ trả. Bạn phải phá sản.",
  rent: "Tiền thuê", rentBase: "Đất trống", rentSet: "Đủ bộ màu", houses: (n: number) => (n === MAX_LEVEL ? "Resort" : `${n} nhà`), stations: (n: number) => `${n} trạm`, houseCost: "Giá mỗi nhà", mortgageVal: "Thế chấp được", owner: "Chủ", unowned: "Chưa có chủ", mortgaged: "Đang thế chấp",
  build: (p: string) => `Xây nhà ${p}`, sell: (p: string) => `Bán nhà +${p}`, mortgage: (p: string) => `Thế chấp +${p}`, redeem: (p: string) => `Chuộc ${p}`,
  noAssets: "Bạn chưa có tài sản nào.", tradeWith: "Trao đổi với", youGive: "Bạn đưa", youGet: "Bạn nhận", cash: "Tiền", offer: "Gửi đề nghị", tradeHint: "Không đổi được đất thuộc bộ đã có nhà.", tradeLimit: `Bạn đã dùng hết ${MAX_TRADES} đề nghị trong lượt này.`,
  offerFrom: (n: string) => `${n} muốn trao đổi`, theyGive: "Bạn nhận được", theyGet: "Bạn đưa đi", accept: "Đồng ý", reject: "Từ chối", nothing: "Không có gì",
  chat: "Trò chuyện", say: "Nhắn cả bàn", send: "Gửi", log: "Diễn biến", quickChat: ["Chào cả nhà!", "Hay quá!", "Ôi không!", "Đi nhanh nào", "Chơi vui quá"], mute: "Ẩn chat",
  quit: "Thoát ván", quitOnline: "Thoát bây giờ là đầu hàng, bạn không vào lại được ván này.", quitLocal: "Ván này được lưu lại, bạn chơi tiếp lúc nào cũng được.", quitOk: "Thoát",
  autoOn: "Máy đang đi thay bạn.", imBack: "Tôi quay lại rồi", away: "Mất kết nối", autoTag: "Máy đi thay",
  won: "Bạn thắng!", lost: (n: string) => `${n} thắng ván này`, place: (n: number) => `Hạng ${n}`, worth: "Tổng tài sản", again: "Chơi lại", watch: "Xem lại ván", mmr: "Điểm", out: "Phá sản",
  lbGames: "Ván", lbWins: "Thắng", lbEmpty: "Chưa có ai chơi xếp hạng. Bạn có thể là người đầu tiên.", histEmpty: "Bạn chưa chơi xong ván nào.", rankedTag: "Xếp hạng", onlineTag: "Online", botTag: "Với máy", loading: "Đang tải…", failed: "Không tải được. Kiểm tra mạng rồi thử lại.", retry: "Thử lại",
  replay: "Xem lại", play: "Chạy", pause: "Dừng", step: "Tới một bước", restart: "Từ đầu",
  language: "Ngôn ngữ", sound: "Âm thanh", motion: "Giảm chuyển động", fast: "Hoạt cảnh nhanh",
  chance: "Cơ hội", pot: (p: string) => `Quỹ Lễ hội ${p}`, players: "Người chơi", tapTile: "Chạm vào ô để xem chi tiết",
  tiles: {
    start: "Xuất phát", jail: "Thăm tù", festival: "Lễ hội", gotojail: "Vào tù", chance: "Cơ hội", tax_income: "Thuế thu nhập", tax_luxury: "Thuế xa xỉ",
    dongvan: "Đồng Văn", mocchau: "Mộc Châu", ga_hanoi: "Hà Nội", sapa: "Sa Pa", tamdao: "Tam Đảo", trangan: "Tràng An", halong: "Hạ Long", cang_haiphong: "Hải Phòng",
    phongnha: "Phong Nha", hue: "Huế", hoian: "Hội An", dalat: "Đà Lạt", nhatrang: "Nha Trang", sb_danang: "Đà Nẵng", muine: "Mũi Né", vungtau: "Vũng Tàu", cantho: "Cần Thơ",
    phuquoc: "Phú Quốc", condao: "Côn Đảo", ga_saigon: "Sài Gòn", phoco: "Phố Cổ", benthanh: "Bến Thành",
  } satisfies Record<TileId, string>,
  tileInfo: {
    start: `Đi qua hoặc dừng ở đây đều nhận ${PASS_START}.`, jail: "Chỉ ghé thăm thì không sao cả.", festival: "Ô nghỉ. Nếu bật quỹ Lễ hội, bạn nhận toàn bộ tiền thuế đã gom.",
    gotojail: "Dừng ở đây là vào tù ngay, không nhận tiền Xuất phát.", chance: "Rút một lá Cơ hội và làm theo.", tax_income: `Nộp ${tax("tax_income")}.`, tax_luxury: `Nộp ${tax("tax_luxury")}.`,
  } satisfies Record<PlainTileId, string>,
  cards: {
    lixi: `Tết đến! Nhận lì xì ${card("lixi")}.`, xoso: `Trúng xổ số, nhận ${card("xoso")}.`, hoanthue: `Được hoàn thuế ${card("hoanthue")}.`, dulich: `Homestay đông khách, nhận ${card("dulich")}.`, thicadao: `Đạt giải thi ca dao, nhận ${card("thicadao")}.`,
    phat: `Vượt đèn đỏ, nộp phạt ${card("phat")}.`, vienphi: `Khám sức khỏe tổng quát, trả ${card("vienphi")}.`, tiectung: `Đãi cả xóm ăn tiệc, trả ${card("tiectung")}.`, suachua: `Sửa nhà sau bão: ${repair.house} mỗi nhà, ${repair.resort} mỗi resort.`,
    vestart: `Về thẳng ô Xuất phát và nhận ${PASS_START}.`, dihoian: `Đi Hội An thả đèn. Qua Xuất phát thì nhận ${PASS_START}.`, diphuquoc: "Bay ra Phú Quốc ngắm biển.", digahanoi: `Ra Ga Hà Nội bắt tàu. Qua Xuất phát thì nhận ${PASS_START}.`,
    lui3: `Quên đồ! Lùi lại ${back} ô.`, vaotu: "Đỗ xe sai chỗ quá nhiều lần. Vào tù ngay.", thetudo: "Nhận thẻ tự do. Giữ lại để ra tù miễn phí.",
  } satisfies Record<CardId, string>,
  why: { start: "qua Xuất phát", buy: "mua đất", auction: "đấu giá", rent: "tiền thuê", tax: "thuế", card: "Cơ hội", build: "xây nhà", sell: "bán nhà", mortgage: "thế chấp", redeem: "chuộc đất", jail: "phí ra tù", trade: "trao đổi", pot: "quỹ Lễ hội", bankrupt: "tài sản phá sản" } satisfies Record<CashReason, string>,
  ev: {
    dice: (n: string, a: number, b: number) => `${n} đổ ${a} và ${b}.`, buy: (n: string, t: string) => `${n} mua ${t}.`, won: (n: string, t: string) => `${n} thắng đấu giá ${t}.`, unsold: (t: string) => `Không ai mua ${t}.`,
    pay: (n: string, p: string, w: string, to?: string) => (to ? `${n} trả ${to} ${p} (${w}).` : `${n} trả ${p} (${w}).`), get: (n: string, p: string, w: string) => `${n} nhận ${p} (${w}).`,
    level: (n: string, t: string, l: number) => `${n}: ${t} giờ có ${l === MAX_LEVEL ? "resort" : `${l} nhà`}.`, mort: (n: string, t: string, on: boolean) => `${n} ${on ? "thế chấp" : "chuộc lại"} ${t}.`,
    jail: (n: string, i: boolean) => (i ? `${n} vào tù.` : `${n} ra tù.`), auction: (t: string) => `Đấu giá ${t}.`, bid: (n: string, p: string) => `${n} trả ${p}.`,
    offer: (n: string, o: string) => `${n} đề nghị trao đổi với ${o}.`, answer: (n: string, ok: boolean) => (ok ? `${n} đồng ý trao đổi.` : `${n} từ chối trao đổi.`),
    bankrupt: (n: string, r: boolean) => (r ? `${n} đã rời ván.` : `${n} phá sản.`), turn: (n: string) => `Đến lượt ${n}.`, over: "Ván đấu kết thúc.",
  },
  err: {
    need_set: "Cần có đủ bộ màu mới xây được.", uneven: "Phải xây và bán đều trong cả bộ.", mortgaged: "Có đất trong bộ đang thế chấp.", max_level: "Đã xây tối đa.", no_cash: "Không đủ tiền.", has_house: "Phải bán hết nhà trong bộ trước.", no_house: "Chưa có nhà để bán.",
    in_debt: "Đang nợ nên chưa làm được việc này.", not_now: "Chưa làm được lúc này.", not_your_turn: "Chưa đến lượt bạn.", not_owner: "Đất này không phải của bạn.", not_mortgaged: "Đất này không thế chấp.", bad_trade: "Đề nghị không hợp lệ. Hãy chọn ít nhất một ô đất.", trade_limit: "Hết lượt đề nghị trong lượt này.", can_pay: "Bạn vẫn xoay được tiền để trả.",
    bid_low: "Giá quá thấp.", stale: "Bàn cờ vừa thay đổi, hãy chọn lại.", no_room: "Không tìm thấy phòng. Kiểm tra lại mã.", started: "Phòng này đã bắt đầu chơi.", full: `Phòng đã đủ ${MAX_PLAYERS} người.`, in_game: "Bạn đang có ván chưa xong.", not_host: "Chỉ chủ phòng làm được.", need_players: `Cần ít nhất ${MIN_PLAYERS} người.`,
    slow_down: "Bạn gửi hơi nhanh, chờ chút nhé.", bad_name: "Hãy nhập tên.", kicked: "Chủ phòng đã mời bạn ra.", replaced: "Bạn vừa mở game ở tab hoặc máy khác.", lost: "Chưa có mạng nên chưa gửi được.", other: "Có lỗi xảy ra. Hãy thử lại.",
  } satisfies ErrorTexts,
  tut: {
    intro: ["Chào mừng!", "Mục tiêu: đi quanh bàn cờ, mua đất, thu tiền thuê. Ai giàu nhất khi hết vòng, hoặc là người cuối cùng còn tiền, sẽ thắng."],
    roll: ["Gieo xúc xắc", "Đến lượt bạn. Bấm nút Gieo xúc xắc để đi."],
    buy: ["Mua đất", "Ô này chưa có chủ. Bạn đã có Tam Đảo cùng màu xanh da trời, mua thêm Sa Pa là đủ bộ. Hãy mua đi!"],
    build: ["Xây nhà", "Đủ bộ rồi! Tiền thuê đất trống nhân đôi, và bạn được xây nhà. Mở Tài sản, rồi xây một nhà ở Sa Pa."],
    end: ["Kết thúc lượt", "Tốt lắm. Đóng bảng tài sản và bấm Xong lượt để đối thủ đi."],
    rent: ["Thu tiền thuê", "Đối thủ dừng ở Sa Pa nên phải trả tiền thuê cho bạn. Càng nhiều nhà, tiền thuê càng cao."],
    double: ["Đổ đôi", "Hai viên giống nhau thì được gieo thêm một lần. Nhưng đổ đôi ba lần liền là vào tù."],
    jail: ["Nhà tù", `Trong tù, bạn thử đổ đôi, nộp ${JAIL_FEE} hoặc dùng thẻ tự do. Sau ${JAIL_TRIES} lần thử thì phải nộp ${JAIL_FEE}.`],
    money: ["Khi hết tiền", "Bạn có thể bán nhà hoặc thế chấp đất để lấy tiền. Đất đang thế chấp không thu được tiền thuê."],
    trade: ["Trao đổi", "Thiếu một ô để đủ bộ? Bấm Trao đổi để đề nghị mua hoặc đổi đất với người khác."],
    done: ["Bạn đã sẵn sàng!", "Chơi tiếp ván này để luyện tay, hoặc về trang chủ để bắt đầu ván mới."],
  } as Record<LessonStep, [string, string]>,
  keepPlaying: "Chơi tiếp", step_: (a: number, b: number) => `Bước ${a}/${b}`,
  rules: [
    ["Mục tiêu", "Mua đất, đủ bộ màu, xây nhà và thu tiền thuê. Bạn thắng khi mọi người khác phá sản, hoặc khi có tổng tài sản cao nhất lúc hết số vòng."],
    ["Một lượt", `Gieo hai xúc xắc và đi. Đổ đôi được gieo thêm, đổ đôi ba lần liền thì vào tù. Đi qua Xuất phát nhận ${PASS_START}.`],
    ["Mua và đấu giá", `Dừng ở ô chưa có chủ, bạn được mua theo giá ghi trên ô. Nếu không mua và ván có bật đấu giá, mọi người lần lượt ra giá, mỗi lần cao hơn ít nhất ${MIN_RAISE}.`],
    ["Tiền thuê", `Đủ bộ màu thì tiền thuê đất trống nhân đôi. Trạm thu ${r1}, ${r2}, ${r3} hoặc ${r4}, tùy chủ có mấy trạm. Đất thế chấp không thu tiền.`],
    ["Xây nhà", `Cần đủ bộ màu và không ô nào thế chấp. Phải xây đều, các ô chênh nhau tối đa một nhà. Sau ${MAX_LEVEL - 1} nhà là resort. Bán lại được nửa giá xây.`],
    ["Thế chấp", "Nhận nửa giá đất. Chuộc lại trả thêm 10%. Phải bán hết nhà trong bộ trước khi thế chấp."],
    ["Trao đổi", `Trong lượt mình, bạn đề nghị đổi đất và tiền với một người, tối đa ${MAX_TRADES} lần mỗi lượt. Không đổi được đất thuộc bộ đã có nhà.`],
    ["Nhà tù", `Ra tù bằng cách đổ đôi, nộp ${JAIL_FEE} hoặc dùng thẻ tự do. Ở lượt thứ ${JAIL_TRIES}, bạn buộc phải nộp ${JAIL_FEE} rồi đi. Ở tù vẫn thu được tiền thuê.`],
    ["Nợ và phá sản", "Thiếu tiền thì phải bán nhà hoặc thế chấp. Khi bán hết vẫn không đủ, bạn phá sản và tài sản về tay chủ nợ."],
    ["Tổng tài sản", "Gồm tiền mặt, giá đất (đất thế chấp tính một nửa) và tiền đã bỏ ra xây nhà. Nếu bằng nhau thì ai nhiều tiền mặt hơn thắng."],
    ["Hết giờ (online)", "Hết giờ thì hệ thống chọn nước an toàn cho bạn. Hết giờ hai lần liền thì máy đi thay cho đến khi bạn quay lại."],
  ] as [string, string][],
};
export type Dict = typeof vi;

const en: Dict = {
  title: "Cờ Tỷ Phú", tagline: "Around Vietnam, from Đồng Văn to Bến Thành.",
  playBot: "Play the computer", playBotSub: "3 levels, works offline", playFriends: "Play with friends", playFriendsSub: "Create a room or enter a code",
  ranked: "Ranked match", rankedSub: "Meet players at your rating", learn: "Learn in 3 minutes", learnSub: "Guided first game",
  leaderboard: "Leaderboard", history: "Past games", rulesPage: "Rules", settings: "Settings", resume: "Resume saved game",
  back: "Back", close: "Close", cancel: "Cancel", next: "Next", skip: "Skip", save: "Save", you: "You", home: "Home",
  toApp: "Back to Đảo Mèo", signIn: "Sign in", signInWhy: "Sign in to your Đảo Mèo account to play online with your name and photo.",
  yourName: "Your name", namePh: "For example: Alex", nameHint: `Shown to people at your table. Up to ${LIMITS.name} characters.`, go: "Play",
  opponents: "Opponents", level: "Level", levels: { easy: "Easy", medium: "Medium", hard: "Hard" },
  mode: "Mode", classic: "Classic", classicSub: `Up to ${classic.maxRounds} rounds, auctions on`, quick: "Quick", quickSub: `${quick.maxRounds} rounds, ${quick.dealt} properties dealt`, custom: "Custom",
  startCash: "Starting cash", maxRounds: "Round limit", dealt: "Properties dealt to each player", auctionRule: "Auction declined properties", potRule: "Taxes go to the Festival pot", turnSeconds: "Seconds per turn",
  start: "Start", createRoom: "Create a room", joinRoom: "Join", roomCode: "Room code", codePh: `${LIMITS.roomCode} characters`,
  room: "Waiting room", copyLink: "Copy invite link", copied: "Link copied", shareHint: "Send this code or link to your friends.", addBot: "Add computer", kick: "Remove", host: "Host", 
  waitingHost: "Waiting for the host to start.", needTwo: `At least ${MIN_PLAYERS} players are needed.`, emptySeat: "Empty seat", 
  finding: "Finding opponents", findingSub: (n, s) => `${n} waiting, searching for ${s} s`, findingTip: "Starts at once with 4 players. After 20 seconds, 2 are enough.", findingLong: "Few people are online right now. You can play the computer and try again later.",
  offline: "Connection lost. Reconnecting…", connecting: "Connecting…", noServer: "Can't reach the server. You can still play the computer.",
  round: (n, m) => (m ? `Round ${n}/${m}` : `Round ${n}`), turnOf: (n) => `${n}'s turn`, yourTurn: "Your turn", thinking: (n) => `${n} is playing…`, waiting: (n) => `Waiting for ${n}`,
  roll: "Roll dice", rollAgain: "Doubles, roll again", buy: (p) => `Buy for ${p}`, decline: "Don't buy", declineAuction: "Send to auction", end: "End turn", payJail: (p) => `Pay ${p} to leave`, usePass: "Use free pass", rollJail: "Try for doubles",
  assets: "Assets", trade: "Trade", noCash: "Not enough cash. You can mortgage property to raise more.",
  inJail: "In jail", jailTitle: "You're in jail", jailText: (n) => `Attempt ${n}/${JAIL_TRIES}. Doubles get you out for free.`,
  auction: "Auction", topBid: (n, p) => `${n} bids ${p}`, noBid: "No bids yet", bid: (p) => `Bid ${p}`, passBid: "Pass",
  debt: "You owe money", debtText: (a, h) => `You owe ${a} and have ${h}. Sell houses or mortgage property.`, payDebt: (p) => `Pay ${p}`, bankrupt: "Declare bankruptcy", debtNoWay: "Selling everything won't cover it. You have to go bankrupt.",
  rent: "Rent", rentBase: "No houses", rentSet: "Full colour set", houses: (n) => (n === MAX_LEVEL ? "Resort" : n === 1 ? "1 house" : `${n} houses`), stations: (n) => (n === 1 ? "1 station" : `${n} stations`), houseCost: "Cost per house", mortgageVal: "Mortgage value", owner: "Owner", unowned: "Unowned", mortgaged: "Mortgaged",
  build: (p) => `Build house ${p}`, sell: (p) => `Sell house +${p}`, mortgage: (p) => `Mortgage +${p}`, redeem: (p) => `Redeem ${p}`,
  noAssets: "You don't own anything yet.", tradeWith: "Trade with", youGive: "You give", youGet: "You get", cash: "Cash", offer: "Send offer", tradeHint: "Properties in a set with houses can't be traded.", tradeLimit: `You've used all ${MAX_TRADES} offers this turn.`,
  offerFrom: (n) => `${n} offers a trade`, theyGive: "You receive", theyGet: "You give up", accept: "Accept", reject: "Decline", nothing: "Nothing",
  chat: "Chat", say: "Message the table", send: "Send", log: "Events", quickChat: ["Hi everyone!", "Nice one!", "Oh no!", "Quick, your turn", "This is fun"], mute: "Hide chat",
  quit: "Leave game", quitOnline: "Leaving now means resigning. You can't rejoin this game.", quitLocal: "This game is saved. You can continue any time.", quitOk: "Leave",
  autoOn: "The computer is playing for you.", imBack: "I'm back", away: "Disconnected", autoTag: "Autoplay",
  won: "You win!", lost: (n) => `${n} wins the game`, place: (n) => `#${n}`, worth: "Net worth", again: "Play again", watch: "Watch replay", mmr: "Rating", out: "Bankrupt",
  lbGames: "Games", lbWins: "Wins", lbEmpty: "Nobody has played ranked yet. You could be first.", histEmpty: "You haven't finished a game yet.", rankedTag: "Ranked", onlineTag: "Online", botTag: "Computer", loading: "Loading…", failed: "Couldn't load. Check your connection and try again.", retry: "Try again",
  replay: "Replay", play: "Play", pause: "Pause", step: "Step forward", restart: "Restart",
  language: "Language", sound: "Sound", motion: "Reduce motion", fast: "Fast animations",
  chance: "Chance", pot: (p) => `Festival pot ${p}`, players: "Players", tapTile: "Tap a tile for details",
  tiles: { ...vi.tiles, start: "Start", jail: "Just visiting", festival: "Festival", gotojail: "Go to jail", chance: "Chance", tax_income: "Income tax", tax_luxury: "Luxury tax", phoco: "Old Quarter" },
  tileInfo: { start: `Collect ${PASS_START} when you pass or land here.`, jail: "Just visiting. Nothing happens.", festival: "A rest stop. If the Festival pot is on, you collect all taxes paid so far.", gotojail: "Go straight to jail without collecting Start money.", chance: "Draw a Chance card and follow it.", tax_income: `Pay ${tax("tax_income")}.`, tax_luxury: `Pay ${tax("tax_luxury")}.` },
  cards: { lixi: `Happy Tết! Receive ${card("lixi")} in lucky money.`, xoso: `You win the lottery. Receive ${card("xoso")}.`, hoanthue: `Tax refund of ${card("hoanthue")}.`, dulich: `Your homestay is full. Receive ${card("dulich")}.`, thicadao: `You win a folk poetry contest. Receive ${card("thicadao")}.`, phat: `You ran a red light. Pay ${card("phat")}.`, vienphi: `Full health check. Pay ${card("vienphi")}.`, tiectung: `You treat the whole street to dinner. Pay ${card("tiectung")}.`, suachua: `Storm repairs: ${repair.house} per house, ${repair.resort} per resort.`, vestart: `Go straight to Start and collect ${PASS_START}.`, dihoian: `Go to Hội An for the lanterns. Collect ${PASS_START} if you pass Start.`, diphuquoc: "Fly to Phú Quốc for the beach.", digahanoi: `Catch a train at Hà Nội Station. Collect ${PASS_START} if you pass Start.`, lui3: `You forgot something! Go back ${back} tiles.`, vaotu: "Too many parking tickets. Go to jail.", thetudo: "Free pass. Keep it to leave jail for free." },
  why: { start: "passed Start", buy: "property", auction: "auction", rent: "rent", tax: "tax", card: "Chance", build: "building", sell: "house sold", mortgage: "mortgage", redeem: "redeemed", jail: "jail fee", trade: "trade", pot: "Festival pot", bankrupt: "bankrupt assets" },
  ev: {
    dice: (n, a, b) => `${n} rolled ${a} and ${b}.`, buy: (n, t) => `${n} bought ${t}.`, won: (n, t) => `${n} won the auction for ${t}.`, unsold: (t) => `Nobody bought ${t}.`,
    pay: (n, p, w, to) => (to ? `${n} paid ${to} ${p} (${w}).` : `${n} paid ${p} (${w}).`), get: (n, p, w) => `${n} received ${p} (${w}).`,
    level: (n, t, l) => `${n}: ${t} now has ${l === MAX_LEVEL ? "a resort" : l === 1 ? "1 house" : `${l} houses`}.`, mort: (n, t, on) => `${n} ${on ? "mortgaged" : "redeemed"} ${t}.`,
    jail: (n, i) => (i ? `${n} went to jail.` : `${n} left jail.`), auction: (t) => `Auction for ${t}.`, bid: (n, p) => `${n} bid ${p}.`,
    offer: (n, o) => `${n} offered ${o} a trade.`, answer: (n, ok) => (ok ? `${n} accepted the trade.` : `${n} declined the trade.`), bankrupt: (n, r) => (r ? `${n} left the game.` : `${n} went bankrupt.`), turn: (n) => `${n}'s turn.`, over: "Game over.",
  },
  err: { need_set: "You need the full colour set to build.", uneven: "Build and sell evenly across the set.", mortgaged: "A property in this set is mortgaged.", max_level: "Fully built.", no_cash: "Not enough cash.", has_house: "Sell all houses in the set first.", no_house: "No houses to sell.", in_debt: "You can't do this while in debt.", not_now: "You can't do that right now.", not_your_turn: "It's not your turn.", not_owner: "You don't own this.", not_mortgaged: "This isn't mortgaged.", bad_trade: "That offer isn't valid. Pick at least one property.", trade_limit: "No offers left this turn.", can_pay: "You can still raise the money.", bid_low: "That bid is too low.", stale: "The board just changed. Choose again.", no_room: "Room not found. Check the code.", started: "This room has already started.", full: "This room is full.", in_game: "You have a game in progress.", not_host: "Only the host can do that.", need_players: `At least ${MIN_PLAYERS} players are needed.`, slow_down: "That's a bit fast. Wait a moment.", bad_name: "Enter a name.", kicked: "The host removed you.", replaced: "You opened the game in another tab or device.", lost: "You're offline, so that wasn't sent.", other: "Something went wrong. Try again." },
  tut: {
    intro: ["Welcome!", "Your goal: travel the board, buy land and collect rent. The richest player at the last round, or the last one with money, wins."],
    roll: ["Roll the dice", "It's your turn. Press Roll dice to move."],
    buy: ["Buy land", "Nobody owns this tile. You already have Tam Đảo in light blue, so Sa Pa completes the set. Buy it!"],
    build: ["Build a house", "Full set! Rent on empty land doubles and you can build. Open Assets and build a house on Sa Pa."],
    end: ["End your turn", "Well done. Close the assets panel and press End turn."],
    rent: ["Collect rent", "Your opponent landed on Sa Pa and pays you rent. More houses mean higher rent."],
    double: ["Doubles", "Two matching dice give you another roll. Three doubles in a row send you to jail."],
    jail: ["Jail", `In jail you can try for doubles, pay ${JAIL_FEE} or use a free pass. After ${JAIL_TRIES} attempts you must pay ${JAIL_FEE}.`],
    money: ["Out of cash", "Sell houses or mortgage land to raise money. Mortgaged land earns no rent."],
    trade: ["Trading", "Missing one tile for a set? Press Trade to offer land or cash to another player."],
    done: ["You're ready!", "Keep playing this game to practise, or go home to start a new one."],
  },
  keepPlaying: "Keep playing", step_: (a, b) => `Step ${a}/${b}`,
  rules: [
    ["Goal", "Buy land, complete colour sets, build and collect rent. You win when everyone else is bankrupt, or with the highest net worth when the rounds run out."],
    ["Your turn", `Roll two dice and move. Doubles give another roll; three doubles in a row send you to jail. Collect ${PASS_START} for passing Start.`],
    ["Buying and auctions", `Land on an unowned tile and you may buy it at its price. If you decline and auctions are on, players bid in turn, at least ${MIN_RAISE} more each time.`],
    ["Rent", `A full colour set doubles rent on empty land. Stations charge ${r1}, ${r2}, ${r3} or ${r4} depending on how many the owner has. Mortgaged land earns nothing.`],
    ["Building", `You need the full set with nothing mortgaged. Build evenly, with at most one house of difference. After ${MAX_LEVEL - 1} houses comes a resort. Houses sell back for half.`],
    ["Mortgages", "Get half the price. Redeeming costs 10% extra. Sell all houses in the set first."],
    ["Trading", `On your turn you can offer land and cash to one player, up to ${MAX_TRADES} times per turn. Land in a set with houses can't be traded.`],
    ["Jail", `Leave with doubles, by paying ${JAIL_FEE}, or with a free pass. On turn ${JAIL_TRIES} you must pay ${JAIL_FEE} and move. You still collect rent in jail.`],
    ["Debt and bankruptcy", "If you can't pay, sell houses or mortgage land. If that isn't enough, you go bankrupt and your creditor takes everything."],
    ["Net worth", "Cash, land prices (half if mortgaged) and what you spent on houses. Ties go to the player with more cash."],
    ["Time limit (online)", "If time runs out, a safe move is made for you. After two in a row, the computer plays until you return."],
  ],
};
/** Mã lỗi có thể đến từ server bản mới hơn, nên mã lạ hiện câu chung. */
export const errorText = (t: Dict, code: string): string => (t.err as Record<string, string>)[code] ?? t.err.other;

export type Lang = "vi" | "en";
export const DICTS: Record<Lang, Dict> = { vi, en };
/** Đơn vị trong game là triệu đồng. */
export const money = (lang: Lang, n: number): string => `${n.toLocaleString(lang === "vi" ? "vi-VN" : "en-US")}${lang === "vi" ? " tr" : "M"}`;
