// The short Chinese command has to consume the entire utterance. A question
// about scrolling, a negation, or a multi-step task is not a wheel command.
const object =
  "(?:页面|网页|屏幕|列表|聊天记录|对话框|窗口|界面|内容|文档|当前页|鼠标滚轮|滚轮)";
const request = new RegExp(
  "^(?:请|麻烦)?(?:你)?(?:帮我|给我)?" +
    "(?:(?:再|继续)?(?:把|将)?(?:这个|当前|这段|这张)?" +
    object +
    ")?" +
    "(?:再|继续)?(?:往|向|朝)?([上下])" +
    "(滑动?|划动?|滚动?|滑一滑|划一划|滚一滚|翻页?|滚轮|roll)" +
    "(?:(?:一下)?(?:这个|当前)?" +
    object +
    ")?" +
    "(一点点|一点儿?|一小段|少许|一页|一屏|多一点|一大段|一下|[一二两三四五六七八九十1-9](?:格|下|次))?" +
    "(?:吧)?$",
  "iu",
);
const traditional = {
  請: "请",
  煩: "烦",
  幫: "帮",
  給: "给",
  繼: "继",
  續: "续",
  將: "将",
  這: "这",
  個: "个",
  當: "当",
  張: "张",
  頁: "页",
  網: "网",
  螢: "屏",
  記: "记",
  錄: "录",
  對: "对",
  話: "话",
  內: "内",
  檔: "档",
  標: "标",
  滾: "滚",
  捲: "滚",
  輪: "轮",
  動: "动",
  劃: "划",
  點: "点",
  兒: "儿",
  許: "许",
  兩: "两",
};
function chineseWheel(input) {
  if (typeof input !== "string" || input.length > 96) return;
  const phrase = input
    .normalize("NFKC")
    .trim()
    .replace(/[ \t]+/gu, "")
    .replace(/[。.!?,]+$/u, "")
    .replace(/\p{Script=Han}/gu, (c) => traditional[c] ?? c)
    .replace(/^((?:请|麻烦)(?:你)?(?:帮我|给我)?),/u, "$1");
  const found = request.exec(phrase);
  if (!found) return;
  const [, direction, , amount = ""] = found;
  let dy = 600;
  if (/^(?:一点|一小段|少许)/u.test(amount)) dy = 200;
  else if (/^(?:一大段|多一点)/u.test(amount)) dy = 960;
  else if (amount && amount !== "一下" && /[格下次]$/u.test(amount)) {
    const n =
      amount[0] === "两"
        ? 2
        : Number(amount[0]) || "零一二三四五六七八九十".indexOf(amount[0]);
    dy = n * 120;
  }
  return { action: "scroll", dy: direction === "上" ? -dy : dy };
}
module.exports = { chineseWheel };
