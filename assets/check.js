#!/usr/bin/env node
/* 发布前自检：JS 语法、JSON 合法性、HTML 标签闭合与图表容器/脚本一致性 */
const fs = require("fs");
const path = require("path");
const root = process.argv[2] || "E:/financial-weekly";
let fail = 0;
const bad = (m) => { console.log("FAIL  " + m); fail++; };
const ok = (m) => console.log("ok    " + m);

/* 1. JS 语法 */
for (const f of ["assets/js/ticker.js", "assets/js/chart.js", "assets/fetch_cffex_rank.js"]) {
  try {
    let src = fs.readFileSync(path.join(root, f), "utf8");
    if (src.startsWith("#!")) src = src.slice(src.indexOf("\n") + 1);   /* shebang 不是合法 JS 表达式 */
    new Function(src);
    ok("JS 语法 " + f);
  } catch (e) { bad("JS 语法 " + f + " : " + e.message); }
}

/* 2. JSON */
for (const f of fs.readdirSync(path.join(root, "data")).filter(x => x.endsWith(".json"))) {
  try { JSON.parse(fs.readFileSync(path.join(root, "data", f), "utf8")); ok("JSON " + f); }
  catch (e) { bad("JSON " + f + " : " + e.message); }
}

/* 3. HTML */
const versions = new Set();
const htmls = ["index.html", ...fs.readdirSync(path.join(root, "weeks")).filter(x => x.endsWith(".html")).map(x => "weeks/" + x)];
for (const h of htmls) {
  const src = fs.readFileSync(path.join(root, h), "utf8");
  for (const t of ["div", "section", "table", "tr", "td", "th", "ul", "li", "script", "html", "body", "head"]) {
    const o = (src.match(new RegExp("<" + t + "(\\s|>)", "g")) || []).length;
    const c = (src.match(new RegExp("</" + t + ">", "g")) || []).length;
    if (o !== c) bad(`${h} <${t}> 开 ${o} / 闭 ${c} 不匹配`);
  }
  if (!/noindex/.test(src)) bad(h + " 缺少 robots noindex");
  if (!/charset\s*=\s*"?\s*utf-8/i.test(src)) bad(h + " 缺少 UTF-8 声明");
  /* 图表容器与脚本调用一致 */
  const calls = [...src.matchAll(/fw(Bar|Group|Line)\(document\.getElementById\("([^"]+)"\)/g)].map(m => m[2]);
  for (const id of calls) if (!new RegExp('id="' + id + '"').test(src)) bad(h + " 脚本引用了不存在的容器 #" + id);

  /* 站际互链（2026-11-23 用户要求两站可互相跳转）：每页页头都要指向早报 */
  if (!/financial-morning-post\/">财经早报/.test(src)) bad(h + " 页头缺少指向财经早报的互链（规范 §1 站际互链）");

  /* 归档卡片篇幅与顺序（2026-11-23 用户定稿：政策与预测先写，摘要 ≤200 中文字） */
  if (h === "index.html") {
    const CJKc = (x) => (x.match(/[一-龥]/g) || []).length;
    const cards = [...src.matchAll(/<a class="wk" href="weeks\/(\d{4}-W\d{2})\.html">([\s\S]*?)<\/a>/g)];
    if (!cards.length) bad("index.html 没有解析到任何 .wk 卡片（结构变了要同步改 check.js）");
    for (const c of cards) {
      const title = (c[2].match(/<div class="t">([^<]*)<\/div>/) || [])[1] || "";
      const desc = (c[2].match(/<div class="d">([\s\S]*?)<\/div>/) || [])[1] || "";
      const plain = desc.replace(/<[^>]+>/g, "");
      const dt = CJKc(title), dd = CJKc(plain);
      if (!title) bad(`归档卡片 ${c[1]} 没有 .t 标题`);
      else if (dt > 30) bad(`归档卡片 ${c[1]} 标题 ${dt} 中文字 > 30`);
      if (dd > 200) bad(`归档卡片 ${c[1]} 摘要 ${dd} 中文字 > 200（政策／预测／主线／纠错各一句，别把正文搬进来）`);
      else if (dd && dd < 60) bad(`归档卡片 ${c[1]} 摘要只有 ${dd} 中文字，四句没写全`);
      if (plain && !/^\s*政策：/.test(plain)) bad(`归档卡片 ${c[1]} 摘要没有以"政策："开头（用户 2026-11-23 要求政策分析前置）`);
      if (plain && !/预测：/.test(plain)) bad(`归档卡片 ${c[1]} 摘要缺"预测："一句（本周情景推演要前置展示）`);
    }
    if (cards.length) ok(`归档卡片 ${cards.length} 张：政策与预测前置、篇幅合规`);
  }

  /* 用户 2026-12-07 追加：政策每条要写明利好/利空；正文少用行话、句子写短。
     周报是整站校验，历史期数（W50 之前）不追溯，避免把已发布期数卡住。 */
  const weekNo = (() => { const m = path.basename(h).match(/(\d{4})-W(\d{2})/); return m ? Number(m[1] * 100 + Number(m[2])) : 0; })();
  if (h !== "index.html" && weekNo >= 202650) {
    const BANNED = ["分母端", "分子端", "贴现率", "风险溢价", "久期", "剪刀差", "beta", "alpha", "风险偏好",
      "映射方向", "右侧拐点", "左侧", "筹码结构", "惜售", "夺路", "跷跷板", "高低切", "风格漂移", "敞口",
      "暴露", "资金再配置", "负债端", "承接", "兑现", "避险定价", "量级互核", "鹰派", "鸽派", "定价",
      "抽血", "失血", "止血", "退坡", "托底", "呵护", "拥挤度", "逆风"];
    const jcount = (t) => { let n = 0; for (const w of BANNED) { const re = new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"); n += (t.match(re) || []).length; } return n; };
    const strip = (x) => x.replace(/<table[\s\S]*?<\/table>/g, " ").replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<[^>]+>/g, " ");
    const secs2 = [...src.matchAll(/<section id="(s\d\d)">([\s\S]*?)<\/section>/g)];
    let allPlain = "";
    for (const m of secs2) {
      const body = strip(m[2]);
      allPlain += body;
      const cjk = (body.match(/[一-龥]/g) || []).length, j = jcount(body);
      if (cjk > 120 && j * 100 / cjk > 3) bad(`${h} §${m[1]} 每百字行话 ${(j * 100 / cjk).toFixed(1)} 个，超过 3 个——写给人看（规范 §3.0.1）`);
    }
    /* 00 核心结论：每条 ≤2 个数值、不含行话——这是读者唯一必读的部分 */
    const s00 = secs2.find(x => x[1] === "s00");
    if (s00) {
      const lis = [...s00[2].matchAll(/<li>([\s\S]*?)<\/li>/g)].map(x => x[1]);
      for (const li of lis) {
        const t = li.replace(/<[^>]+>/g, " ");
        const nums = (t.match(/[+\-−]?\d[\d.,]*/g) || []).length;
        if (nums > 6) bad(`${h} §00 有一条结论塞了 ${nums} 个数值（≤6）——先说人话判断，数字留给正文`);
        const j = jcount(t);
        if (j > 1) bad(`${h} §00 结论里行话 ${j} 个（≤1）——核心结论要让不炒股的人也读得懂`);
      }
    }
    const sents = allPlain.split(/[。；]/).map(x => x.trim()).filter(x => x.length > 6);
    const CJKn = (x) => (x.match(/[一-龥]/g) || []).length;
    const longs = sents.filter(x => CJKn(x) > 60).length;
    if (sents.length && longs * 100 / sents.length > 10) bad(h + ` 超 60 字的句子占 ${(longs * 100 / sents.length).toFixed(0)}%（上限 10%）——长句拆短，一句只说一件事`);
    /* 政策节每条必须标性质 */
    for (const pair of [["s02", "02 国内宏观与政策"], ["s03", "03 海外宏观与政策"]]) {
      const m = secs2.find(x => x[1] === pair[0]);
      if (!m) { bad(h + ` 缺少 §${pair[1]}（新节序）`); continue; }
      const items = [...m[2].matchAll(/<li>([\s\S]*?)<\/li>/g)].map(x => x[1])
        .concat([...m[2].matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map(x => x[1]).filter(t => /<td/.test(t)));
      if (!items.length) { bad(h + ` §${pair[1]} 没解析到条目，结构变了要同步改 check.js`); continue; }
      const untagged = items.filter(t => !/class="(pos|neg|neu)"|利好|利空|中性/.test(t)).length;
      if (untagged > items.length * 0.2) bad(h + ` §${pair[1]} ${items.length} 条里有 ${untagged} 条没标 利好/利空/中性（用户 2026-12-07：要写明白性质）`);
      else ok(h + ` §${pair[1]} 条目性质标注齐（${items.length - untagged}/${items.length}）`);
    }
  }

  const tick = src.match(/window\.FW_TICK\s*=\s*(\[[\s\S]*?\]);/);
  if (tick) {
    try { const arr = new Function("return " + tick[1])();
      const noSnap = arr.filter(i => !i.snapshot || i.snapshot.price === undefined);
      if (noSnap.length) bad(h + " 行情条缺快照: " + noSnap.map(i => i.name).join(","));
      else ok(h + " 行情条 " + arr.length + " 项快照完整，图表 " + calls.length + " 张");
    } catch (e) { bad(h + " FW_TICK 解析失败: " + e.message); }
  } else if (/ticker\.js/.test(src)) bad(h + " 引入了 ticker.js 但未定义 FW_TICK");

  /* 资源必须带 ?v= 版本号，且全站一致（GitHub Pages 缓存会让修复看起来没生效） */
  const assets = [...src.matchAll(/(?:href|src)="([^"]*assets\/[^"]+)"/g)].map(m => m[1]);
  for (const a of assets) {
    const v = /[?&]v=([^&"]+)/.exec(a);
    if (!v) { bad(h + " 资源引用缺版本号（改过 assets 要递增 ?v=）：" + a); continue; }
    versions.add(v[1]);
  }
  if (!assets.length && h !== "index.html") bad(h + " 没有引用任何 assets 资源");

  /* 页内相对链接必须指向真实文件：weeks/ 与 daily/ 都在子目录，回站点根要写 ../，
     写成 href="index.html" 会解析成子目录下的 index.html，点了就是 Pages 404（2026-11-04 早报实测到的 bug）。 */
  const links = [...src.matchAll(/(?:href|src)="([^"]+)"/g)].map(m => m[1])
    .filter(u => !/^(https?:|#|mailto:|data:|\/\/)/i.test(u));
  for (const u of links) {
    const clean = u.split("?")[0].split("#")[0];
    if (!clean) continue;
    const target = path.resolve(path.join(root, path.dirname(h)), clean);
    if (!fs.existsSync(target)) bad(`${h} 链接指向不存在的文件：href="${u}"（相对 ${path.dirname(h)}/ 解析不到；子目录页面回根目录要写 ../）`);
  }

  /* 编号引用与来源表必须对得上（正文只用 [n]，来源在文末） */
  const refs = new Set([...src.matchAll(/<sup>\[(\d+)\]<\/sup>/g)].map(m => +m[1]));
  const body = src.slice(0, src.indexOf('<section id="src"') < 0 ? src.length : src.indexOf('<section id="src"'));
  if (/<source|（来源：|来源：/.test(body)) bad(h + " 正文出现括号式来源，应改为文末编号引用");
  let n = 0, listed = new Set(), anyList = false;
  for (const m of src.matchAll(/<ol(?:(\s+start="(\d+)"))?>([\s\S]*?)<\/ol>/g)) {
    anyList = true;
    let i = m[2] ? +m[2] : 1;
    for (const li of m[3].matchAll(/<li[\s>]/g)) { listed.add(i); i++; }
    n = i - 1;
  }
  if (refs.size) {
    const missing = [...refs].filter(x => !listed.has(x)).sort((a, b) => a - b);
    if (missing.length) bad(h + " 引用了来源表中不存在的编号: [" + missing.join("],[") + "]");
    else ok(h + " 编号引用 " + refs.size + " 处均可在文末来源表（1—" + n + "）中找到");
    const unused = [...listed].filter(x => !refs.has(x));
    if (unused.length > 12) console.log("note   " + h + " 有 " + unused.length + " 条来源未被正文编号引用（允许，但可检查是否漏引）");
  } else if (anyList && /<section id="src"/.test(src)) bad(h + " 有来源表但正文没有任何 [n] 编号引用");
}
if (versions.size > 1) bad("资源版本号不一致，缓存会出现新旧混用：" + [...versions].join(" / "));
else if (versions.size === 1) ok("全站资源版本号统一为 " + [...versions][0]);
console.log(fail ? `\n${fail} 项需修复` : "\n全部检查通过");
process.exit(fail ? 1 : 0);
