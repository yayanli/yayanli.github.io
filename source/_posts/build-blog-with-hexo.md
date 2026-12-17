---
title: 从零搭建个人博客：Hexo + Butterfly + GitHub Pages 实录
date: 2026-12-17 22:55:00
tags:
  - Hexo
  - GitHub
  - 教程
categories:
  - 技术
---

## 为什么自建博客

平台账号写起来最省事，但样式、数据、域名都不在自己手里。作为软件工程专业的学生，我更想要一个**能写文章、又能当作品集**的地方：

- 代码托管在 GitHub，招聘方点开就能看
- 顺便练 Git 工作流和 CI/CD
- 免费，还能绑自己的域名

最终方案：**Hexo（静态生成）+ Butterfly（主题）+ GitHub Pages（托管）**。

## 一、环境准备

需要两样东西：

1. **Node.js**（LTS 版）——Hexo 的运行环境
2. **Git**——版本管理和推送

安装后验证：

```bash
node -v
npm -v
git --version
```

国内 npm 下载慢的话，可以在项目里放一个 `.npmrc`：

```ini
registry=https://registry.npmmirror.com
```

## 二、初始化 Hexo

```bash
npm install -g hexo-cli

hexo init blog --no-clone --no-install
cd blog
npm install

npx hexo server
```

浏览器打开 `http://localhost:4000`，能看到默认页面就说明成功了。

## 三、换上 Butterfly 主题

Butterfly 支持通过 npm 安装，不依赖 GitHub 克隆：

```bash
npm install hexo-theme-butterfly hexo-renderer-pug --save
```

然后在 `_config.yml` 里改一行：

```yaml
theme: butterfly
```

把主题的默认配置复制出来，方便以后升级主题时不丢配置：

```powershell
copy node_modules\hexo-theme-butterfly\_config.yml _config.butterfly.yml
```

之后所有主题相关的修改都放在 `_config.butterfly.yml` 里。

## 四、常用配置

站点信息在 `_config.yml`：

```yaml
title: My Blog
subtitle: '记录 · 思考 · 成长'
author: Li Yayan
language: zh-CN
url: https://yayanli.github.io
```

主题里我改了这几项：

```yaml
menu:
  首页: / || fas fa-home
  归档: /archives/ || fas fa-archive
  标签: /tags/ || fas fa-tags
  分类: /categories/ || fas fa-folder-open
  关于: /about/ || fas fa-user

avatar:
  img: /img/avatar.png
  effect: true
```

## 五、部署到 GitHub Pages

1. 新建公开仓库，名字必须是 `用户名.github.io`
2. 仓库 **Settings → Pages → Source** 选择 **GitHub Actions**
3. 在项目里添加 `.github/workflows/pages.yml`

核心逻辑很简单：推送代码 → Actions 安装依赖 → `hexo generate` → 上传 `public/` → 部署。

```yaml
name: Deploy Hexo to GitHub Pages

on:
  push:
    branches: [main]

permissions:
  contents: read
  pages: write
  id-token: write

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - run: npm ci
      - run: npx hexo generate
      - uses: actions/upload-pages-artifact@v3
        with:
          path: ./public

  deploy:
    needs: build
    runs-on: ubuntu-latest
    environment:
      name: github-pages
    steps:
      - uses: actions/deploy-pages@v4
```

首次推送：

```bash
git init -b main
git add -A
git commit -m "init: Hexo blog"
git remote add origin git@github.com:yayanli/yayanli.github.io.git
git push -u origin main
```

第一次跑完 Actions，站点就上线了：`https://yayanli.github.io`。

## 六、踩过的坑

**1. 后台进程无法弹出 GitHub 登录窗口**

用 HTTPS 推送时，Git Credential Manager 在非交互环境里无法完成认证，报错：

```text
fatal: Cannot prompt because user interactivity has been disabled.
```

解决办法：改用 SSH 密钥认证。

**2. GitHub 的 22 端口被网络拒绝**

`ssh -T git@github.com` 直接连接被拒。GitHub 提供了 443 端口的备用入口，在 `~/.ssh/config` 里加：

```text
Host github.com
    HostName ssh.github.com
    Port 443
    User git
    IdentityFile C:/Users/你的用户名/.ssh/id_ed25519
```

再测试就会出现：

```text
Hi yayanli! You've successfully authenticated.
```

**3. 文章图片**

在 `_config.yml` 里开启：

```yaml
post_asset_folder: true
```

之后用 `hexo new post` 建文章时，会自动生成同名文件夹，图片放进去用相对路径引用即可。

## 七、日常写作流程

```bash
cd blog
npx hexo new post "文章标题"

# 编辑 source/_posts/文章标题.md
npx hexo server   # 本地预览

git add -A
git commit -m "post: 文章标题"
git push
```

推送后一两分钟，线上自动更新。

## 总结

整套东西搭下来，比想象中简单。真正花时间的是**踩坑和排查**：npm 镜像、SSH 端口、CI 配置。这些经验写下来，就是博客的第一篇文章。

下一步的计划：

- 每月至少两篇，先写课程笔记和项目复盘
- 把「关于」和「项目」页补齐
- 试试申请 GitHub Student Pack，绑定自己的域名

共勉。
