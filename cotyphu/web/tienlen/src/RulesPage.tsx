import { SUITS, RANKS, TWO, comboOf, type Card } from "@ctp/tienlen";
import { DAILY_GIFT, START_COINS } from "@ctp/protocol/tienlen";
import { Face } from "./Card.tsx";
import { comboName, xu } from "./text.ts";

const at = (rank: number, suit: number): Card => rank * 4 + suit;
const EXAMPLES: Card[][] = [
  [at(4, 0)], [at(5, 0), at(5, 3)], [at(9, 0), at(9, 1), at(9, 2)], [at(3, 0), at(4, 2), at(5, 1), at(6, 3)],
  [at(6, 0), at(6, 1), at(6, 2), at(6, 3)], [at(1, 0), at(1, 2), at(2, 1), at(2, 3), at(3, 0), at(3, 2)],
];
export const RulesPage = () => (
  <section className="rules"><h1>Luật chơi</h1>
    <h2>Mục tiêu</h2><p>Mỗi người 13 lá. Ai đánh hết bài trước thì về nhất.</p>
    <h2>Lá nào lớn hơn</h2><p>Từ nhỏ đến lớn: {RANKS.slice(0, TWO).join(", ")}, rồi 2 (gọi là heo). Cùng số thì {SUITS.join(" < ")}.</p>
    <h2>Các bộ đánh được</h2>
    <ul className="examples">{EXAMPLES.map((cs) => <li key={cs.join()}><span className="mini">{cs.map((c) => <Face key={c} c={c} />)}</span><b>{comboName(comboOf(cs)!)}</b></li>)}</ul>
    <p>Muốn chặn thì đánh cùng loại, cùng số lá và lớn hơn. Sảnh và đôi thông không có heo.</p>
    <h2>Lượt đi</h2><p>Ván đầu, ai có lá nhỏ nhất đi trước và phải đánh lá đó. Ván sau, người về nhất đi trước. Đã bỏ lượt thì nghỉ đến hết vòng.</p>
    <h2>Chặt heo</h2>
    <ul><li><b>Ba đôi thông</b> chặt một heo.</li><li><b>Tứ quý</b> chặt một heo, đôi heo và ba đôi thông.</li><li><b>Bốn đôi thông</b> chặt tất cả, kể cả khi bạn đã bỏ lượt hoặc chưa tới lượt.</li></ul>
    <p>Bị chặt chồng thì người bị chặt sau cùng trả hết.</p>
    <h2>Tới trắng</h2><p>Được chia sảnh rồng (3 đến A), tứ quý heo, sáu đôi hoặc năm đôi thông thì thắng ngay. Tứ quý ba chỉ tính ở ván đầu.</p>
    <h2>Tính xu</h2>
    <table><tbody>
      <tr><td>Bét trả nhất (3 hoặc 4 người)</td><td>2 cược</td></tr><tr><td>Ba trả nhì (4 người), hoặc bàn 2 người</td><td>1 cược</td></tr>
      <tr><td>Cóng (chưa đánh lá nào) hoặc bỏ ván</td><td>thêm 2</td></tr><tr><td>Heo đen, heo đỏ bị chặt hoặc thối</td><td>1, 2</td></tr>
      <tr><td>Ba đôi thông, tứ quý, bốn đôi thông bị chặt hoặc thối</td><td>3, 4, 5</td></tr><tr><td>Tới trắng, mỗi người trả</td><td>4</td></tr>
    </tbody></table>
    <p>Người mới có {xu(START_COINS)} xu, mỗi ngày nhận thêm {xu(DAILY_GIFT)}. Bạn không bao giờ bị âm xu. Bàn có máy là bàn tập, không tính xu.</p>
  </section>);
