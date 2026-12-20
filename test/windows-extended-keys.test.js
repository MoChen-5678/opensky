const { test } = require("node:test");
const assert = require("node:assert/strict");

// Load the Windows driver against a recording user32.dll. Each test file runs
// in its own process, so the platform override stays here.
Object.defineProperty(process, "platform", { value: "win32" });
const sent = [];
const user32 = {
  func: (signature) =>
    signature.includes("SendInput")
      ? (count, input) => {
          sent.push(Buffer.from(input));
          return count;
        }
      : () => 1,
};
const koffi = require.resolve("koffi");
require.cache[koffi] = {
  id: koffi,
  filename: koffi,
  loaded: true,
  exports: { load: () => user32, struct: (_, fields) => fields },
};
const driver = require("../app/native");
test("the Windows driver only sends wheel records for scroll", () => {
  for (const [amount, sign] of [
    [-600, 1],
    [600, -1],
  ]) {
    driver.scroll(amount);
    assert.equal(sent.length, 1);
    const input = sent.shift();
    assert.equal(input.length, 5 * 40);
    for (let i = 0; i < input.length; i += 40) {
      assert.equal(input.readUInt32LE(i), 0);
      assert.equal(input.readInt32LE(i + 16), sign * 120);
      assert.equal(input.readUInt32LE(i + 20), 0x0800);
    }
  }
});
const events = () =>
  sent
    .splice(0)
    .map((b) => ({ vk: b.readUInt16LE(8), flags: b.readUInt32LE(12) }));

test("a failed key release still lets every modifier up once", (t) => {
  const keys = [];
  t.mock.method(driver, "key", (code, down) => {
    keys.push([code, down]);
    if (!down && code !== 17) throw Error("Cannot release " + code);
  });
  assert.throws(() => driver.press("ctrl+shift+a"), /Cannot release 65/);
  assert.deepEqual(keys, [
    [17, true],
    [16, true],
    [65, true],
    [65, false],
    [16, false],
    [17, false],
  ]);
});

test("Windows marks navigation keys as extended so Shift survives Num Lock", () => {
  driver.press("shift+home");
  assert.deepEqual(events(), [
    { vk: 16, flags: 0 },
    { vk: 36, flags: 1 },
    { vk: 36, flags: 3 },
    { vk: 16, flags: 2 },
  ]);
  driver.press("ctrl+shift+left");
  assert.deepEqual(events(), [
    { vk: 17, flags: 0 },
    { vk: 16, flags: 0 },
    { vk: 37, flags: 1 },
    { vk: 37, flags: 3 },
    { vk: 16, flags: 2 },
    { vk: 17, flags: 2 },
  ]);
  const navigation = {
    pageup: 33,
    pagedown: 34,
    end: 35,
    home: 36,
    left: 37,
    up: 38,
    right: 39,
    down: 40,
    delete: 46,
  };
  for (const [name, vk] of Object.entries(navigation)) {
    driver.press(name);
    assert.deepEqual(events(), [
      { vk, flags: 1 },
      { vk, flags: 3 },
    ]);
  }
  // Main keyboard keys and typed text keep their existing flags.
  for (const [name, vk] of [
    ["enter", 13],
    ["a", 65],
  ]) {
    driver.press(name);
    assert.deepEqual(events(), [
      { vk, flags: 0 },
      { vk, flags: 2 },
    ]);
  }
  driver.type("!%&'(");
  for (const { vk, flags } of events())
    assert.ok(vk === 0 && (flags === 4 || flags === 6));
});
