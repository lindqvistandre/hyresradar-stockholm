import assert from "node:assert/strict";
import { test } from "node:test";
import { open, parseKeys, seal } from "../src/shared/vault.ts";

const A = "andre-0123456789abcdef";
const B = "gast-0123456789abcdefg";

test("varje nyckel öppnar, andra gör det inte", async () => {
  const sealed = await seal({ hemligt: "Lysviksgatan åäö" }, [A, B]);
  assert.equal(JSON.stringify(sealed).includes("Lysviksgatan"), false);
  assert.deepEqual(await open(sealed, A), { hemligt: "Lysviksgatan åäö" });
  assert.deepEqual(await open(sealed, B), { hemligt: "Lysviksgatan åäö" });
  assert.equal(await open(sealed, A.toUpperCase()), null);
  assert.equal(await open(await seal({ x: 1 }, [A]), B), null, "en borttagen nyckel slutar gälla");
  await assert.rejects(seal({}, []));
});

test("nyckellistan", () => {
  assert.deepEqual(parseKeys(`André ${A}\n\nMin vän ${B}\r\n`), { keys: [A, B], problems: [] });
  assert.deepEqual(parseKeys(A).keys, [A]);
  for (const line of [`André: ${A}`, `André = ${A}`, `André=${A}`, `André:${A}`]) assert.ok(parseKeys(line).keys.includes(A), line);
  assert.deepEqual(parseKeys("André h&mlig!Nyckel#2026%å").problems, []);
  const short = parseKeys(`Kort abc123\nEttlångtnamn=abc123`);
  assert.deepEqual([short.keys.length, short.problems.length], [0, 2]);
  assert.equal(short.problems.join().includes("abc123"), false);
});
