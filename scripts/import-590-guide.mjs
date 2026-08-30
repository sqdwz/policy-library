import { readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const sourceArg = process.argv[2];

if (!sourceArg) {
  throw new Error("Usage: node scripts/import-590-guide.mjs <590-report.html>");
}

const recordPath = resolve(root, "data/records/national-expropriation-590.json");
const [html, recordRaw] = await Promise.all([
  readFile(resolve(sourceArg), "utf8"),
  readFile(recordPath, "utf8")
]);

function decodeHtml(value) {
  return value
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>|<\/li>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&quot;/gi, "\"")
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

function matchText(chunk, pattern) {
  const match = chunk.match(pattern);
  return match ? decodeHtml(match[1]) : "";
}

function analysisValue(chunk, label) {
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = chunk.match(new RegExp(`<div class="label[^"]*">\\s*${escaped}\\s*</div>\\s*<div class="content">([\\s\\S]*?)</div>`, "i"));
  return match ? decodeHtml(match[1]) : "";
}

const articleChunks = html.split(/<div class="article-card" id="art\d+">/i).slice(1);
const entries = articleChunks.map((chunk, index) => ({
  id: `art${index + 1}`,
  no: `第${index + 1}条`,
  title: matchText(chunk, /<div class="art-title">([\s\S]*?)<\/div>/i),
  source_text: matchText(chunk, /<div class="legal-text">([\s\S]*?)<\/div>/i),
  what: analysisValue(chunk, "是什么"),
  meaning: analysisValue(chunk, "什么意思"),
  why: analysisValue(chunk, "为什么这么做"),
  basis: analysisValue(chunk, "合理依据"),
  takeaway: matchText(chunk, /<div class="takeaway">([\s\S]*?)<\/div>/i)
}));

if (entries.length !== 35 || entries.some(entry => !entry.title || !entry.source_text)) {
  throw new Error(`Expected 35 complete articles, extracted ${entries.length}.`);
}

const chapterDefinitions = [
  { id: "chapter-1", title: "第一章 总则", range: [1, 7], summary: "明确适用边界、基本原则、实施主体和监督体系。" },
  { id: "chapter-2", title: "第二章 征收决定", range: [8, 16], summary: "回答什么情况下可以征收，以及决定作出前必须完成哪些法定程序。" },
  { id: "chapter-3", title: "第三章 补偿", range: [17, 29], summary: "规定补偿构成、评估、补偿方式、协议与决定、搬迁和监督。" },
  { id: "chapter-4", title: "第四章 法律责任", range: [30, 34], summary: "明确政府、实施人员、被征收相关方及评估机构的责任边界。" },
  { id: "chapter-5", title: "第五章 附则", range: [35, 35], summary: "说明施行时间以及新旧制度的衔接。" }
];

const record = JSON.parse(recordRaw);
record.guide = {
  format: "article-by-article",
  source_note: "讲解内容由用户提供的《590号令逐条解析培训报告》整理导入；条文原文已与国务院公开文本交叉核对。",
  title: "国务院令第590号逐条讲解",
  subtitle: "按35条条文理解征收决定、补偿、搬迁与法律责任",
  intro: "先确认是否属于国有土地上房屋征收，再沿着征收决定、补偿评估、协议或决定、先补偿后搬迁、司法救济的流程核对。讲解用于培训和检索，具体项目仍需结合地方办法与项目文件。",
  chapters: chapterDefinitions.map(chapter => ({
    ...chapter,
    entries: entries.slice(chapter.range[0] - 1, chapter.range[1])
  })),
  required_companions: [
    "海南省层面的房屋征收评估、评估机构选定和停产停业损失补偿规定",
    "项目所在市县现行房屋征收与补偿办法或实施细则",
    "项目所在市县搬迁费、临时安置费、附属物补偿、补助和奖励标准",
    "未经登记建筑调查、认定和处理规则",
    "具体项目的征收决定、征收补偿方案、评估报告和分户补偿结果"
  ]
};
record.verified_at = "2026-08-30";

await writeFile(recordPath, `${JSON.stringify(record, null, 2)}\n`, "utf8");
console.log(`Imported ${entries.length} article guides into ${recordPath}.`);
