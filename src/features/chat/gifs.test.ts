import test from "node:test";
import assert from "node:assert/strict";
import { mapGiphy } from "./gifs.ts";

test("keeps GIPHY media, drops everything else", () => {
  const out = mapGiphy({ data: [
    { id: "a", title: "hi", images: { fixed_height: { url: "https://media2.giphy.com/media/a/200.gif?cid=1", width: "300", height: "200" }, fixed_width_small: { url: "https://media2.giphy.com/media/a/100w.gif" } } },
    { id: "b", images: { fixed_height: { url: "https://evil.example/x.gif" }, fixed_width_small: { url: "https://evil.example/x.gif" } } },
    { id: "c" },
  ] });
  assert.equal(out.length, 1);
  assert.equal(out[0].url, "https://media2.giphy.com/media/a/200.gif");
  assert.equal(out[0].w, 300);
  assert.deepEqual(mapGiphy(null), []);
});
