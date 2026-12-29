/* =========================================================
   LUNAR — âm lịch Việt Nam (múi giờ +7), can chi, ngày lễ và câu trong ngày
   Theo thuật toán của Hồ Ngọc Đức. Ngày ở đây là số ngày Julius (jd).
   ========================================================= */
(function () {
  "use strict";
  const TZ = 7, PI = Math.PI, INT = Math.floor;

  function jdOf(d, m, y) {
    const a = INT((14 - m) / 12), yy = y + 4800 - a, mm = m + 12 * a - 3;
    return d + INT((153 * mm + 2) / 5) + 365 * yy + INT(yy / 4) - INT(yy / 100) + INT(yy / 400) - 32045;
  }
  function solarOf(jd) {
    const a = jd + 32044, b = INT((4 * a + 3) / 146097), c = a - INT(b * 146097 / 4);
    const d = INT((4 * c + 3) / 1461), e = c - INT(1461 * d / 4), m = INT((5 * e + 2) / 153);
    return { d: e - INT((153 * m + 2) / 5) + 1, m: m + 3 - 12 * INT(m / 10), y: b * 100 + d - 4800 + INT(m / 10) };
  }
  /* Ngày sóc (trăng non) thứ k kể từ 1/1/1900 */
  function newMoon(k) {
    const T = k / 1236.85, T2 = T * T, T3 = T2 * T, dr = PI / 180;
    let jd = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3;
    jd += 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * dr);
    const M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3;
    const N = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3;
    const F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3;
    const s = x => Math.sin(x * dr);
    const c = (0.1734 - 0.000393 * T) * s(M) + 0.0021 * s(2 * M) - 0.4068 * s(N) + 0.0161 * s(2 * N) - 0.0004 * s(3 * N)
      + 0.0104 * s(2 * F) - 0.0051 * s(M + N) - 0.0074 * s(M - N) + 0.0004 * s(2 * F + M) - 0.0004 * s(2 * F - M)
      - 0.0006 * s(2 * F + N) + 0.0010 * s(2 * F - N) + 0.0005 * s(2 * N + M);
    const dt = T < -11 ? 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3 : -0.000278 + 0.000265 * T + 0.000262 * T2;
    return INT(jd + c - dt + 0.5 + TZ / 24);
  }
  /* Cung hoàng đạo của mặt trời lúc 0 giờ, chia 12 */
  function sunSector(jd) {
    const T = (jd - 2451545.5 - TZ / 24) / 36525, T2 = T * T, dr = PI / 180;
    const M = 357.52910 + 35999.05030 * T - 0.0001559 * T2 - 0.00000048 * T * T2;
    const L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2;
    const DL = (1.914600 - 0.004817 * T - 0.000014 * T2) * Math.sin(dr * M) + (0.019993 - 0.000101 * T) * Math.sin(2 * dr * M) + 0.000290 * Math.sin(3 * dr * M);
    let L = (L0 + DL) * dr;
    L -= PI * 2 * INT(L / (PI * 2));
    return INT(L / PI * 6);
  }
  function month11(y) {
    const k = INT((jdOf(31, 12, y) - 2415021) / 29.530588853), nm = newMoon(k);
    return sunSector(nm) >= 9 ? newMoon(k - 1) : nm;
  }
  function leapOffset(a11) {
    const k = INT((a11 - 2415021.076998695) / 29.530588853 + 0.5);
    let i = 1, arc = sunSector(newMoon(k + i)), last;
    do { last = arc; i++; arc = sunSector(newMoon(k + i)); } while (arc !== last && i < 14);
    return i - 1;
  }
  function lunarOf(jd) {
    const y = solarOf(jd).y;
    let start = newMoon(INT((jd - 2415021.076998695) / 29.530588853) + 1);
    if (start > jd) start = newMoon(INT((jd - 2415021.076998695) / 29.530588853));
    let a11 = month11(y), b11 = a11, year;
    if (a11 >= start) { year = y; a11 = month11(y - 1); } else { year = y + 1; b11 = month11(y + 1); }
    const diff = INT((start - a11) / 29);
    let leap = false, month = diff + 11;
    if (b11 - a11 > 365) {
      const off = leapOffset(a11);
      if (diff >= off) { month = diff + 10; leap = diff === off; }
    }
    if (month > 12) month -= 12;
    if (month >= 11 && diff < 4) year -= 1;
    return { d: jd - start + 1, m: month, y: year, leap };
  }

  const CAN = ["Giáp", "Ất", "Bính", "Đinh", "Mậu", "Kỷ", "Canh", "Tân", "Nhâm", "Quý"];
  const CHI = ["Tý", "Sửu", "Dần", "Mão", "Thìn", "Tỵ", "Ngọ", "Mùi", "Thân", "Dậu", "Tuất", "Hợi"];
  const dayName = jd => CAN[(jd + 9) % 10] + " " + CHI[(jd + 1) % 12];
  const yearName = y => CAN[(y + 6) % 10] + " " + CHI[(y + 8) % 12];
  const WEEKDAYS = ["Chủ nhật", "Thứ hai", "Thứ ba", "Thứ tư", "Thứ năm", "Thứ sáu", "Thứ bảy"];
  const weekday = jd => (jd + 1) % 7;
  const today = () => { const d = new Date(Date.now() + 7 * 3600e3); return jdOf(d.getUTCDate(), d.getUTCMonth() + 1, d.getUTCFullYear()); };

  /* ---------- Ngày lễ ---------- */
  const SOLAR = { "1/1": "Tết Dương lịch", "14/2": "Lễ Tình nhân", "8/3": "Quốc tế Phụ nữ", "30/4": "Ngày Thống nhất", "1/5": "Quốc tế Lao động", "1/6": "Quốc tế Thiếu nhi", "2/9": "Quốc khánh", "20/10": "Phụ nữ Việt Nam", "20/11": "Nhà giáo Việt Nam", "25/12": "Giáng sinh" };
  const LUNAR = { "1/1": "Tết Nguyên đán", "15/1": "Rằm tháng Giêng", "10/3": "Giỗ Tổ Hùng Vương", "5/5": "Tết Đoan Ngọ", "15/7": "Lễ Vu Lan", "15/8": "Tết Trung thu", "23/12": "Ông Công ông Táo" };
  function holiday(jd) {
    const s = solarOf(jd), l = lunarOf(jd);
    return (!l.leap && LUNAR[l.d + "/" + l.m]) || SOLAR[s.d + "/" + s.m] || "";
  }
  function nextHoliday(jd) {
    for (let i = 0; i < 366; i++) { const name = holiday(jd + i); if (name) return { name, days: i }; }
    return null;
  }

  const SAYINGS = ["Có công mài sắt, có ngày nên kim.", "Một cây làm chẳng nên non, ba cây chụm lại nên hòn núi cao.", "Đi một ngày đàng, học một sàng khôn.", "Ăn quả nhớ kẻ trồng cây.", "Gần mực thì đen, gần đèn thì rạng.", "Kiến tha lâu cũng đầy tổ.", "Nước chảy đá mòn.", "Chớ thấy sóng cả mà ngã tay chèo.", "Thua keo này, bày keo khác.", "Lời nói chẳng mất tiền mua, lựa lời mà nói cho vừa lòng nhau.", "Có chí thì nên.", "Lá lành đùm lá rách.", "Thương người như thể thương thân.", "Muốn biết phải hỏi, muốn giỏi phải học.", "Học thầy không tày học bạn.", "Một con ngựa đau, cả tàu bỏ cỏ.", "Tích tiểu thành đại.", "Chậm mà chắc.", "Uống nước nhớ nguồn.", "Không thầy đố mày làm nên.", "Đói cho sạch, rách cho thơm.", "Tốt gỗ hơn tốt nước sơn.", "Góp gió thành bão.", "Có thực mới vực được đạo.", "Mèo khen mèo dài đuôi.", "Bầu ơi thương lấy bí cùng, tuy rằng khác giống nhưng chung một giàn.", "Tay làm hàm nhai, tay quai miệng trễ.", "Khéo ăn thì no, khéo co thì ấm.", "Năng nhặt chặt bị.", "Đồng vợ đồng chồng, tát Biển Đông cũng cạn.", "Ăn chắc mặc bền."];
  const saying = jd => SAYINGS[jd % SAYINGS.length];

  window.Lunar = { jdOf, solarOf, lunarOf, dayName, yearName, weekday, WEEKDAYS, today, holiday, nextHoliday, saying };
})();
