// Create the GitHub Release for the current package.json version.
// Usage: GITHUB_TOKEN=... npm run release   (push source with GitHub Desktop first)
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const token = process.env.GITHUB_TOKEN;
if (!token) {
    console.error("请设置 GITHUB_TOKEN（需要 repo 权限）；先推送源码，再执行 npm run release。");
    process.exit(1);
}

const repo = process.env.GITHUB_REPOSITORY || "ccztao/sy-homepage";
const version = JSON.parse(readFileSync("plugin.json", "utf8")).version;
const tag = `v${version}`;
const packagePath = "release/package.zip";

// The release tag must point at code already on GitHub.
const local = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
const remoteLine = execFileSync("git", ["ls-remote", "origin", "refs/heads/main"], { encoding: "utf8" }).trim();
const remote = remoteLine.split(/\s+/)[0] || "";
if (!remote || local !== remote) {
    console.error(`本地 HEAD ${local.slice(0, 7)} 与远端 main ${remote.slice(0, 7) || "?"} 不一致；请先用 GitHub Desktop 推送源码。`);
    process.exit(1);
}

execFileSync("npm", ["run", "package"], { stdio: "inherit" });

const readme = readFileSync("README_zh_CN.md", "utf8");
const section = readme.match(/## 最近更新（[^）]+）([\s\S]*?)(?=\n## )/);
const body = section ? `## 最近更新（${version}）${section[1].trimEnd()}` : `Release ${tag}`;

const headers = {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "User-Agent": "sy-homepage-release",
};

async function api(method, path, payload) {
    const response = await fetch(`https://api.github.com${path}`, {
        method,
        headers: payload ? { ...headers, "Content-Type": "application/json" } : headers,
        body: payload ? JSON.stringify(payload) : undefined,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${data.message || ""}`);
    return data;
}

let release;
try {
    release = await api("GET", `/repos/${repo}/releases/tags/${tag}`);
    console.log(`Release ${tag} 已存在：${release.html_url}`);
} catch (error) {
    if (!String(error).includes(": 404")) throw error;
    release = await api("POST", `/repos/${repo}/releases`, {
        tag_name: tag,
        target_commitish: "main",
        name: tag,
        body,
        draft: false,
        prerelease: false,
    });
    console.log(`Release ${tag} 已创建：${release.html_url}`);
}

const assets = await api("GET", `/repos/${repo}/releases/${release.id}/assets`);
if (!assets.some(asset => asset.name === "package.zip")) {
    const data = readFileSync(packagePath);
    const response = await fetch(
        `https://uploads.github.com/repos/${repo}/releases/${release.id}/assets?name=package.zip`,
        {
            method: "POST",
            headers: { ...headers, "Content-Type": "application/zip", "Content-Length": String(data.length) },
            body: data,
        }
    );
    if (!response.ok) throw new Error(`upload package.zip: ${response.status} ${await response.text()}`);
    console.log("package.zip 已上传");
} else {
    console.log("package.zip 已存在");
}
console.log(release.html_url);
