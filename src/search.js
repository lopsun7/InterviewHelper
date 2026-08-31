export function parseNotes(raw) {
  const cards = [];
  let cur = null;
  const push = () => {
    if (cur) {
      cur.body = cur.lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
      delete cur.lines;
      cards.push(cur);
    }
  };
  raw.split(/\r?\n/).forEach((line) => {
    const h = line.match(/^\s{0,3}#{1,6}\s+(.+?)\s*$/);
    if (h) {
      push();
      cur = { title: h[1], keywords: [], lines: [] };
      return;
    }
    if (!cur) return;
    const k = line.match(/^\s*(?:@|关键词|关键字|keywords?)\s*[:：]?\s*(.+)$/i);
    if (k) {
      cur.keywords.push(
        ...k[1].split(/[,，、;；|]+/).map((s) => s.trim()).filter(Boolean)
      );
      return;
    }
    cur.lines.push(line);
  });
  push();
  return cards.map((c, i) => ({ ...c, id: i }));
}

const STOP = new Set(
  ("的 了 是 我 你 他 她 它 们 就 在 有 和 与 及 也 都 这 那 个 一 不 会 要 说 吧 呢 啊 嗯 " +
    "那个 这个 然后 就是 一下 什么 怎么 可以 一个 我们 你们 " +
    "the a an is are was were be to of and or in on for with that this it i you we they " +
    "do does did can could would should about your my")
    .split(/\s+/)
);

const CJK_RE = /[\u4e00-\u9fff\u3400-\u4dbf]+/g;
const LAT_RE = /[a-z0-9][a-z0-9+#._-]*/g;

export function tokenize(text) {
  const out = [];
  if (!text) return out;
  const lower = text.toLowerCase();
  for (const w of lower.match(LAT_RE) || []) {
    const t = w.replace(/[._-]+$/, "");
    if (t.length >= 2 && !STOP.has(t)) out.push([t, 1]);
  }
  for (const seg of lower.match(CJK_RE) || []) {
    for (let i = 0; i < seg.length; i++) {
      if (!STOP.has(seg[i])) out.push([seg[i], 0.35]);
      if (i + 1 < seg.length) {
        const bi = seg.slice(i, i + 2);
        if (!STOP.has(bi)) out.push([bi, 1.4]);
      }
      if (i + 2 < seg.length) out.push([seg.slice(i, i + 3), 1.1]);
    }
  }
  return out;
}

export function buildIndex(cards) {
  const docs = cards.map((c) => {
    const tf = new Map();
    const add = (t, w) => {
      for (const [tok, tw] of tokenize(t)) tf.set(tok, (tf.get(tok) || 0) + tw * w);
    };
    add(c.title, 3.2);
    add(c.keywords.join(" "), 4);
    add(c.body, 1);
    let len = 0;
    tf.forEach((v) => (len += v));
    return { tf, len };
  });
  const df = new Map();
  docs.forEach((d) => d.tf.forEach((_, t) => df.set(t, (df.get(t) || 0) + 1)));
  const N = Math.max(1, docs.length);
  const idf = new Map();
  df.forEach((v, t) => idf.set(t, Math.log(1 + (N - v + 0.5) / (v + 0.5))));
  const avgLen = docs.reduce((s, d) => s + d.len, 0) / N || 1;
  return { docs, idf, avgLen };
}

export function search(index, query, cards, k = 3) {
  const terms = new Map();
  for (const [t, w] of tokenize(query)) terms.set(t, (terms.get(t) || 0) + w);
  if (!terms.size) return [];
  const { docs, idf, avgLen } = index;
  const k1 = 1.2;
  const b = 0.45;
  return docs
    .map((d, i) => {
      let s = 0;
      terms.forEach((qw, t) => {
        const f = d.tf.get(t);
        if (!f) return;
        s +=
          qw *
          (idf.get(t) || 0) *
          ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * d.len) / avgLen)));
      });
      return { card: cards[i], score: s };
    })
    .filter((r) => r.score > 0.05)
    .sort((a, c) => c.score - a.score)
    .slice(0, k);
}
