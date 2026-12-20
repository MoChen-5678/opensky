const test = require("node:test");
const assert = require("node:assert/strict");
const { local, LocalCommands } = require("../app/commands");
const { Pointer } = require("../app/pointer");
const { DeepSeek } = require("../app/deepseek");
const { wave } = require("../app/speech");
const {
  wheelEvents,
  wheelPoint,
  scrollWindows,
} = require("../app/windows-scroll");
const scroll = (dy) => ({ action: "scroll", dy });

test("spoken and typed upward commands are local wheels without any clicks", () => {
  for (const phrase of [
    "往上滑",
    "往上滑。",
    "往上滑一下！",
    "向上滑动",
    "上划",
    "往上划",
    "帮我往上划一下",
    "把页面往上滑",
    "页面往上滚动",
    "再往上滑",
    "请，往上滑一下",
    "往 上 滑",
    "向上翻一页",
    "往上滑动",
    "上滚",
    "往上滚轮",
    "請幫我把網頁往上捲動",
    "roll up",
    "mouse wheel up",
  ]) {
    assert.deepEqual(local(phrase, "zh"), scroll(-600), phrase);
    assert.deepEqual(local(phrase, "auto"), scroll(-600), phrase);
  }
  assert.deepEqual(local("往上滑", "zh-Hans"), scroll(-600));
  assert.deepEqual(local("向上滑動一點。", "zh-Hant"), scroll(-200));
  assert.deepEqual(local("再往上滑一点点", "zh"), scroll(-200));
  assert.deepEqual(local("往上滚一格", "zh"), scroll(-120));
  assert.deepEqual(local("再往上滚两格", "zh"), scroll(-240));
  assert.deepEqual(local("往上滑3格", "zh"), scroll(-360));
  assert.deepEqual(local("往上滑十格", "zh"), scroll(-1200));
  assert.deepEqual(local("往上滑多一点", "zh"), scroll(-960));
  assert.deepEqual(local("往下滑一下", "zh"), scroll(600));
  assert.deepEqual(local("往下划两下", "zh"), scroll(240));
  assert.deepEqual(local("roll down", "en"), scroll(600));
  assert.deepEqual(local("wheel down a little", "en"), scroll(200));
  assert.deepEqual(local("scroll up 50", "en"), scroll(-50));
});
test("questions, negation, other targets and multi-step instructions stay out of the wheel shortcut", () => {
  for (const text of [
    "不会往上滑",
    "不要往上滑",
    "为什么不能往上滑",
    "往上滑吗？",
    "往上滑然后点击",
    "往上滑一下，再打开文件",
    "往上滑到顶部",
    "往上滑到第3行",
    "往上滑右边的列表",
    "往上滑\n点击",
    "滑动",
    "滑块往上滑",
    "往上滑动按钮",
    "再滑一点",
  ]) {
    assert.equal(local(text, "zh"), undefined, text);
  }
  assert.equal(local("往上滑", "ja"), undefined);
  assert.deepEqual(local("type 往上滑", "zh"), {
    action: "type",
    text: "往上滑",
  });
});
test("a short follow-up requires a recent successful local scroll", () => {
  let t = 0;
  const localCommands = new LocalCommands(() => t);
  const step = localCommands.match("往上滑", "zh");
  assert.equal(localCommands.match("再滑一点", "zh"), undefined);
  localCommands.completed(step);
  assert.deepEqual(localCommands.match("再滑一点", "zh"), scroll(-200));
  assert.equal(localCommands.match("再滑一点", "zh"), undefined);
  localCommands.completed(scroll(600));
  assert.deepEqual(localCommands.match("再划一下", "zh"), scroll(200));
  localCommands.completed(step);
  t += 15000;
  assert.equal(localCommands.match("再滑一点", "zh"), undefined);
});
test("a local transcript can scroll without asking a model for a click or a screenshot", async () => {
  const actions = [],
    errors = [];
  const model = new DeepSeek(
    "test-only",
    {
      language: "zh",
      preferences: "",
      arm() {},
      cancel() {},
      status() {},
      done() {},
      error: (error) => errors.push(error),
      frame() {
        throw Error("unexpected screenshot");
      },
      act(steps, localOnly) {
        actions.push({ steps, localOnly });
      },
    },
    async () => {
      throw Error("unexpected network request");
    },
  );
  model.speech.useLocalTranscription(async () => "往上滑。");
  await model.ask(null, wave(Buffer.alloc(640, 17), 16000));
  model.close();
  assert.deepEqual(errors, []);
  assert.deepEqual(actions, [{ steps: [scroll(-600)], localOnly: true }]);
});
test("SendInput emits wheel-only signed notches and never encodes a mouse button", () => {
  for (const [dy, n, delta] of [
    [-600, 5, 120],
    [600, 5, -120],
    [-200, 2, 120],
    [1, 1, -120],
    [-1, 1, 120],
    [3000, 25, -120],
  ]) {
    const bytes = wheelEvents(dy);
    assert.equal(bytes.length, n * 40);
    for (let i = 0; i < n; i++) {
      const expected = Buffer.alloc(40);
      expected.writeInt32LE(delta, 16);
      expected.writeUInt32LE(0x0800, 20);
      assert.deepEqual(bytes.subarray(i * 40, i * 40 + 40), expected);
    }
  }
  for (const dy of [0, 1.4, -4000, undefined, "120", Infinity]) {
    assert.throws(() => wheelEvents(dy), /Invalid scroll/);
  }
});
const display = { x: -1920, y: 0, width: 1920, height: 1080 };
const client = { x: -1620, y: 100, width: 1000, height: 800 };
const cursor = { x: -1500, y: 700 };
const center = { x: -1120, y: 572 };
const base = { display, client, cursor, scale: 1.5, owns: () => true };
test("scroll at the selected pane, or inside the foreground document if the bar or toolbar has the mouse", () => {
  assert.deepEqual(wheelPoint(base), cursor);
  assert.deepEqual(wheelPoint({ ...base, covered: true }), center);
  assert.deepEqual(
    wheelPoint({ ...base, cursor: { x: -1450, y: 165 } }),
    center,
  );
  assert.deepEqual(wheelPoint({ ...base, cursor: { x: 23, y: 54 } }), center);
  assert.deepEqual(
    wheelPoint({ ...base, owns: (p) => p.x === center.x }),
    center,
  );
  const point = { x: -1400, y: 110 };
  assert.deepEqual(
    wheelPoint({ ...base, explicit: point, covered: true }),
    point,
  );
  assert.deepEqual(
    wheelPoint({ ...base, client: { ...client, x: -2100 }, covered: true }),
    { x: -1510, y: 572 },
  );
  for (const props of [
    { client: null },
    { client: { ...client, x: 130 } },
    { owns: () => false },
    { explicit: { x: 0, y: 420 } },
    { explicit: cursor, owns: (p) => p.x === center.x },
  ]) {
    assert.throws(() => wheelPoint({ ...base, ...props }), /target changed/);
  }
});
function setup() {
  let current = cursor;
  const actions = [];
  const driver = {
    cursorPixels: () => current,
    clientPixels: () => client,
    active: () => 7,
    windowAtPixels: () => 7,
    pressing: () => false,
    typing: () => false,
    move(p) {
      actions.push(["move", p]);
      current = p;
    },
    pin: (p) => actions.push(["pin", p]),
    unpin: () => actions.push(["unpin"]),
    click: () => assert.fail("a wheel action must never click"),
    scroll: (dy) => actions.push(["wheel", dy, current]),
  };
  const pointer = new Pointer({
    driver,
    cursor: driver.cursorPixels,
    delay: async () => {},
  });
  const run = (opts = {}) =>
    scrollWindows({
      driver,
      pointer,
      window: 7,
      dy: -600,
      display,
      scale: 1.5,
      check: async () => {},
      ...opts,
    });
  return { actions, run, driver, pointer };
}
test("the mouse is restored after scrolling, including when Windows refuses input", async () => {
  const { run, actions, driver } = setup();
  await run();
  assert.deepEqual(actions, [["wheel", -600, cursor]]);
  actions.length = 0;
  await run({ covered: true });
  assert.deepEqual(actions, [
    ["move", center],
    ["pin", center],
    ["wheel", -600, center],
    ["unpin"],
    ["move", cursor],
  ]);
  driver.scroll = () => {
    throw Error("Windows blocked input to this window.");
  };
  await assert.rejects(run({ covered: true }), /blocked/);
  assert.deepEqual(actions.slice(-2), [["unpin"], ["move", cursor]]);
});
test("Stop during the pointer move restores the mouse without sending a wheel", async () => {
  const { run, pointer, driver, actions } = setup();
  const stop = new AbortController();
  pointer.delay = async () => stop.abort(new Error("Cancelled"));
  await assert.rejects(
    run({ covered: true, check: () => stop.signal.throwIfAborted() }),
    /Cancelled/,
  );
  assert.ok(!actions.some(([a]) => a === "wheel"));
  assert.deepEqual(actions.slice(-2), [["unpin"], ["move", cursor]]);
  assert.deepEqual(driver.cursorPixels(), cursor);
});
test("if focus, client bounds, input or hit testing change, no wheel is sent", async () => {
  for (const change of [
    { active: () => 8 },
    { windowAtPixels: () => 9 },
    { clientPixels: () => ({ ...client, width: 500 }) },
    { pressing: () => true },
    { typing: () => true },
    { passing: () => true },
  ]) {
    const { driver, pointer, actions, run } = setup();
    pointer.delay = async () => Object.assign(driver, change);
    await assert.rejects(run({ covered: true }), /target changed/);
    assert.ok(!actions.some(([a]) => a === "wheel"));
    assert.deepEqual(driver.cursorPixels(), cursor);
  }
  const { run, driver, actions } = setup();
  driver.pressing = () => true;
  await assert.rejects(run(), /took control/);
  assert.deepEqual(actions, []);
});
