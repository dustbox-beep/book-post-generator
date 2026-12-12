// 公開前の点検: このリポジトリは公開なので、利用者の個人情報や非公開ページのURLが混ざっていないか調べる。
// 使い方:
//   node scripts/privacy-check.js                 … リポジトリに入るファイルと、この枝のコミットメッセージを調べる
//   node scripts/privacy-check.js PR本文.md ...   … 加えて、PR本文など公開する予定のファイルも調べる
// 見つかったら一覧を出して終了コード1で終わる（scripts/check.js からも呼ばれる）。
// 書名や読書メモの中身のように形で見分けられないものは調べられないので、書く前に自分で気をつける。
const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");

// [説明, 正規表現]
const RULES = [
  ["Claude の非公開ページ（Docs・会話・プロジェクトなど）のURL", /claude\.ai\/(?:artifact|chat|project|share|public|new)\b[^\s)"'`]*/g],
  ["Google ドキュメント・ドライブのURL", /(?:docs|drive)\.google\.com\/[^\s)"'`]*/g],
  ["iCloud の共有URL", /(?:www\.)?icloud\.com\/[^\s)"'`]*/g],
  ["メールアドレス", /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g],
  ["電話番号らしき数字", /0\d{1,4}-\d{1,4}-\d{3,4}/g],
];

// 問題のないもの（コミットの署名、例示用のアドレスなど）
const ALLOW = [/^noreply@anthropic\.com$/, /@example\.(?:com|org|net)$/];

// 調べないファイル（外部ライブラリの圧縮済みコード・画像）
const SKIP = [/^vendor\//, /\.(?:png|jpe?g|gif|ico|zip|xlsx)$/i];

function scanText(label, text, found) {
  text.split("\n").forEach((line, i) => {
    RULES.forEach(([what, re]) => {
      for (const m of line.matchAll(re)) {
        if (ALLOW.some((a) => a.test(m[0]))) continue;
        found.push(`${label}:${i + 1}  ${what}: ${m[0]}`);
      }
    });
  });
}

function git(args) {
  try {
    return execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  } catch {
    return "";
  }
}

function run(extraFiles) {
  const found = [];
  // 1) リポジトリに入るファイル（まだコミットしていない新しいファイルも含む）
  const files = git(["ls-files", "--cached", "--others", "--exclude-standard"]).split("\n").filter(Boolean);
  files
    .filter((f) => !SKIP.some((s) => s.test(f)) && f !== "scripts/privacy-check.js")
    .forEach((f) => {
      const p = path.join(root, f);
      if (fs.existsSync(p)) scanText(f, fs.readFileSync(p, "utf8"), found);
    });
  // 2) この枝で本番用の枝より後に足したコミットのメッセージ
  const log = git(["log", "--format=%H%n%B%n----", "origin/claude/book-library-app-qwyxgd..HEAD"]);
  if (log) scanText("コミットメッセージ", log, found);
  // 3) PR本文など、公開する予定のファイル
  extraFiles.forEach((f) => scanText(f, fs.readFileSync(f, "utf8"), found));
  return found;
}

if (require.main === module) {
  const found = run(process.argv.slice(2));
  if (found.length) {
    console.log("個人情報の点検: 公開してはいけないかもしれない文字列が見つかりました\n  " + found.join("\n  "));
    process.exit(1);
  }
  console.log("個人情報の点検: OK");
}

module.exports = { run };
