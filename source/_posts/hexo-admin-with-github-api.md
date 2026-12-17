---
title: 给 Hexo 博客写一个网页后台：GitHub Contents API 实战
date: 2026-12-18 01:25:00
updated: 2026-12-18 01:25:00
tags:
  - Hexo
  - GitHub
  - 教程
categories:
  - 技术
---

## 为什么想要一个后台

[第一篇文章](/2026/12/17/build-blog-with-hexo/)里，写文章的流程是这样的：

```bash
npx hexo new post "标题"
# 编辑 Markdown
git add -A
git commit -m "post: 标题"
git push
```

坐在自己的电脑前，这套流程很顺手。但有两个场景很麻烦：临时用别人的电脑，或者只想在手机上记一段想法。总不能每次都先装 Node、再配 SSH 密钥。

静态博客没有服务器，GitHub Pages 也只能托管静态文件，看起来做不了“后台”。但换个角度想：文章本来就是 Markdown 文件，存在 GitHub 仓库里；只要有一个页面能调用 GitHub API 修改这些文件，再让 Actions 自动构建，这不就是一个后台吗？

于是有了现在的 `https://yayanli.github.io/admin/`。

## 为什么不用现成的 CMS

常见的静态博客 CMS 有 Pages CMS、Decap CMS 等，思路都是把 GitHub 当数据库。它们功能更全，但通常要配置 OAuth 代理，国内网络下登录回调容易卡住；对个人博客来说，也稍显重。

最后选择自己写一个单页后台：

- 纯静态 HTML / CSS / JS，和博客一起部署，不增加任何服务器
- 登录凭证用 GitHub 细粒度 PAT（个人访问令牌），只授权一个仓库的 Contents 读写
- 保存时直接向 `source/_posts` 提交 Markdown，GitHub Actions 自动构建
- 令牌只存在浏览器里，不经过任何第三方服务

数据流很短：

```text
/admin 页面
   │  Authorization: Bearer github_pat_...
   ▼
GitHub Contents API
   │  commit 到 source/_posts/*.md
   ▼
GitHub Actions → Hexo generate → GitHub Pages
```

## 一、创建一把“只能改文章”的钥匙

在 GitHub 的 [Fine-grained tokens 页面](https://github.com/settings/personal-access-tokens/new)新建令牌。关键是三处：

1. **Repository access** 选 **Only select repositories**，只勾选 `yayanli/yayanli.github.io`
2. **Permissions → Repository permissions** 里找到 **Contents**，设为 **Read and write**
3. **Expiration** 建议 90 天

`Metadata` 会自动带上只读权限，不用改。新版页面如果看不到 Contents，先点 **Add permissions**，搜索 `Contents` 添加，再把右侧的 Access 改成 **Read and write**。

注意不要用账号密码，也不要用 classic token。细粒度令牌可以精确限制到“哪个仓库、哪类资源、读还是写”，即使泄露，最坏情况也只是这个仓库的文章被改，不会波及整个账号。

## 二、让 Hexo 原样输出后台页面

后台文件放在 `source/admin/`：

```text
source/admin/
├── index.html
├── admin.css
├── admin.js
└── vendor/        # js-yaml、marked、DOMPurify
```

这里有一个坑：Hexo 会把 `source` 下的 HTML 当成页面，自动套上主题布局。第一次构建出来的 `/admin/index.html` 里混进了导航栏、页脚和站点标题，后台的样式全乱了。

解决办法是在 `_config.yml` 里跳过渲染：

```yaml
skip_render:
  - 'admin/**'
```

这样 `admin/` 下的文件会原样复制到 `public/`，后台保持独立页面。

## 三、和 GitHub API 打交道

核心只有几类请求（以 `yayanli/yayanli.github.io` 为例）：

| 操作 | 请求 |
| --- | --- |
| 验证令牌 | `GET /repos/{owner}/{repo}` |
| 文章列表 | `GET /repos/{owner}/{repo}/contents/source/_posts?ref=main` |
| 读取文章 | `GET /repos/{owner}/{repo}/contents/source/_posts/xxx.md?ref=main` |
| 新建 / 更新 | `PUT /repos/{owner}/{repo}/contents/source/_posts/xxx.md` |
| 删除 | `DELETE /repos/{owner}/{repo}/contents/source/_posts/xxx.md` |

请求头带上：

```js
{
  'Accept': 'application/vnd.github+json',
  'Authorization': 'Bearer ' + token,
  'X-GitHub-Api-Version': '2022-11-28'
}
```

新建或更新时，`PUT` 的请求体大致是：

```js
{
  message: 'post: ' + title,
  content: base64(文件内容),
  branch: 'main',
  sha: 旧文件的 sha   // 更新时必填
}
```

`sha` 是 Contents API 的版本号。更新时不带它，GitHub 会返回 409，防止覆盖别人的修改。保存成功后，响应里会返回新的 `sha`，要记下来给下一次更新用。

## 四、几个必须处理的细节

### 1. 中文内容不能直接 btoa

`btoa()` 只接受 Latin-1 字符，直接对中文 Markdown 编码会报错。需要先转成 UTF-8 字节：

```js
function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}
```

读取时反过来用 `atob` + `TextDecoder`。文件大时不要一次性 `String.fromCharCode(...bytes)`，会爆栈，按 32KB 分块比较稳。

### 2. Front matter 要能原样往返

文章头部的 YAML 不能丢。我用 js-yaml 解析和生成：

```js
const fm = jsyaml.load(yamlText, { schema: jsyaml.JSON_SCHEMA });

// 修改 title / date / tags / categories 后再 dump
const dump = jsyaml.dump(fm, {
  lineWidth: -1,
  noRefs: true,
  quotingType: '"',
  forceQuotes: false
});
```

用 `JSON_SCHEMA` 是为了避免把日期自动转成 JS `Date`，否则时区和格式容易变。保存时统一拼成：

```text
---
title: ...
date: ...
tags:
  - ...
---

正文
```

还有一个细节：从 GitHub 读回来的正文开头常常多一个空行。如果每次都原样拼回去，空行会越积越多。解析时把开头的连续换行去掉，保存时只保留一个标准空行。

### 3. 预览必须消毒

后台的预览用 marked 把 Markdown 转成 HTML。Markdown 里可以写 `<script>` 或 `onerror`，直接塞进 `innerHTML` 就是 XSS。所以渲染后再过一遍 DOMPurify：

```js
preview.innerHTML = DOMPurify.sanitize(
  marked.parse(text),
  { FORBID_TAGS: ['style', 'form', 'input', 'iframe', 'object', 'embed'] }
);
```

页面本身也加了 CSP，脚本只允许同源，网络请求只允许 `api.github.com`：

```html
<meta http-equiv="Content-Security-Policy"
      content="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src 'self' https://api.github.com; font-src 'self'; base-uri 'none'; form-action 'self'">
```

### 4. 令牌放在哪里

- 不勾「记住令牌」：放 `sessionStorage`，关掉标签页就没了
- 勾选：放 `localStorage`，适合自己的电脑
- 退出登录：两处都清空

令牌只发给 `api.github.com`。后台页面本身是公开的，但别人打开没有令牌，只能看到登录框。

## 五、安全边界

这个方案的安全基础不是“把 URL 藏起来”，而是令牌权限足够小：

- 细粒度令牌只授权 `yayanli/yayanli.github.io` 一个仓库
- 只给 Contents 读写，不能改 Actions、Issues、Settings
- 设置 90 天过期，泄露了随时撤销
- 令牌不写进代码、不提交到仓库、不发给别人

如果令牌真的泄露，最坏情况是别人能改这个仓库里的文件、篡改线上页面，但不会波及账号下的其他仓库；发现后去 GitHub 设置里 Revoke 即可。比起交出账号密码，风险小得多。

## 六、现在怎么写文章

1. 打开 `/admin/`，粘贴令牌
2. 点「新建文章」，填标题、slug、日期、标签、分类
3. 用工具栏写 Markdown，随时切到「预览」
4. 点「保存并发布」

保存会提交到 `source/_posts/你的slug.md`，GitHub Actions 大约一分钟后完成部署。图片可以直接上传，文件会进 `source/img/uploads/`，正文自动插入链接。这里没有用 `post_asset_folder` 的每文章资源目录，统一放全局上传目录，后台实现起来简单很多。

手机上也能用，只要有浏览器和网络。

## 总结

这个后台让我对“静态站点”有了新的理解：静态不等于不能编辑，只是把“服务器”换成了 GitHub API，把“数据库”换成了 Git 仓库，把“发布”换成了 CI。

它当然不完美：

- 只适合单人使用，没有多人协作和权限分级
- 依赖 GitHub API，网络不好时体验一般
- 没有草稿箱和定时发布，保存即上线
- 令牌过期后要重新生成

但作为个人博客，它已经够用了。而且整个过程把 Git、REST API、Base64、YAML、CSP、XSS 防护串了一遍，比只看教程收获大得多。

下一步想试试草稿分支和定时发布：先把文章提交到 `drafts` 分支，再由 Actions 定时合并到 `main`。等做出来了，再写第三篇。
