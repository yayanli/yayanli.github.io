---
title: 不换主题改造博客 UI：Butterfly 的苹果风自定义实录
date: 2026-12-24 00:58:00
updated: 2026-12-24 00:58:00
tags:
  - Hexo
  - Butterfly
  - CSS
  - 教程
categories:
  - 技术
---

## 为什么改 UI

前两篇文章把博客从零搭了起来，还顺手写了一个网页后台。功能是齐了，但界面始终是 Butterfly 默认的样子：带封面图的文章卡片、深色页头、圆角小卡片侧边栏，能用，却离我想要的感觉差了一点。

我想要的参考是苹果官网：大留白、粗体大标题、黑白灰加一点蓝、毛玻璃导航、大圆角浅灰卡片、极简的侧边栏，还有干净的阅读排版。

于是有了这次 UI 改版。动手前给自己定了一条原则：**不改主题源码**。所有定制都放在站点自己的配置文件、`source/css/apple.css` 和 `source/js/apple.js` 里，将来升级 Butterfly 时不会产生冲突。

## 总体方案：配置 + 注入 + 自定义文件

整个改版可以拆成三层：

- **配置层**：`_config.butterfly.yml`，负责主题已经提供的开关——配色、导航、字体、目录、深色模式
- **注入层**：`_config.butterfly.yml` 里的 `inject`，负责把自定义 CSS / JS 加载到每个页面
- **覆盖层**：`source/css/apple.css`、`source/js/apple.js`，负责主题配置做不到的视觉细节和交互增强

这样分层的好处是：能交给配置的就用配置；配置做不到的，再集中到一个按区块编号的 CSS 文件里。文件虽然接近 3000 行，但从设计变量、导航、Hero、卡片、文章页、侧边栏到响应式一共 17 个小节，改哪一块都能很快定位。

## 一、配置层：能交给主题的就交给主题

Butterfly 的配置项非常全，第一步先把能改的参数全部对齐。

### 配色

主题自带的 `theme_color` 会生成一批 CSS 变量（按钮、链接、选中文字、代码配色等），先把它换成苹果色系：

```yaml
theme_color:
  enable: true
  main: "#0071E3"
  paginator: "#0071E3"
  button_hover: "#0077ED"
  text_selection: "#B3D7FF"
  link_color: "#0066CC"
  meta_color: "#6E6E73"
  hr_color: "rgba(0, 0, 0, .1)"
  code_foreground: "#1D1D1F"
  code_background: "rgba(0, 0, 0, .05)"
```

### 导航、菜单与首页开关

```yaml
nav:
  logo:
  display_title: true
  display_post_title: false
  fixed: true

menu:
  首页: /
  归档: /archives/
  标签: /tags/
  分类: /categories/
  关于: /about/

cover:
  index_enable: false

subtitle:
  enable: true
  effect: false
  sub: 记录 · 思考 · 成长

toc:
  post: true
  number: false
  scroll_percent: true

darkmode:
  enable: true
  button: true
  autoChangeMode: 1

pjax:
  enable: false
```

几个关键点：

- 菜单不配 icon，只保留纯文字，导航更像苹果官网顶部那条细栏。
- `cover.index_enable: false` 关掉首页封面图，首页交给纯渐变 Hero。
- `subtitle.effect: false` 关掉打字机效果，静态副标题更克制。
- `toc.number: false` 去掉目录前的数字，`scroll_percent: true` 保留阅读进度百分比。
- `pjax.enable: false` 让每次跳转都是正常的页面加载，自定义脚本只需要监听 `DOMContentLoaded`。如果以后要开启 PJAX，需要把初始化函数挂到 PJAX 的完成事件上重新执行。

### 字体

```yaml
font:
  global_font_size:
  code_font_size:
  font_family: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'SF Pro Display', 'Segoe UI', 'Helvetica Neue', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif"
  code_font_family: "'SF Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', monospace"

blog_title_font:
  font_link:
  font_family: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'SF Pro Text', 'Helvetica Neue', 'PingFang SC', 'Microsoft YaHei', sans-serif"
```

> 这里有个 YAML 小坑：`-apple-system` 以 `-` 开头，不加引号时会被 YAML 当成列表项，构建直接报 `YAMLException`。所以这三个字体值都必须用双引号包起来。

## 二、注入层：把自定义文件挂到页面上

Butterfly 的 `inject` 配置可以在所有页面统一插入标签：

```yaml
inject:
  head:
    - <link rel="stylesheet" href="/css/apple.css?v=1">
  bottom:
    - <script src="/js/apple.js?v=1" defer></script>
```

`inject.head` 会把 `<link>` 放在主题样式之后，所以我们的规则在同等优先级下可以覆盖主题样式。资源后面带上 `?v=1` 是为了绕过浏览器和 CDN 缓存，每次改完样式把版本号加一即可。

脚本使用 `defer`，不阻塞首屏渲染，执行时机也在 DOM 解析完成之后。

## 三、设计变量层：一套 token 同时管明暗

改版的核心是一组 `--apple-*` 设计变量。颜色、字体、圆角、边框全部写在变量里，组件只引用变量，深色模式就只需要换一遍变量值。

```css
:root {
  --apple-bg: #ffffff;
  --apple-bg-secondary: #f5f5f7;
  --apple-bg-tertiary: #e8e8ed;
  --apple-card-hover: #ececef;
  --apple-text: #1d1d1f;
  --apple-text-secondary: #6e6e73;
  --apple-text-tertiary: #86868b;
  --apple-blue: #0071e3;
  --apple-blue-hover: #0077ed;
  --apple-link: #0066cc;
  --apple-border: rgba(0, 0, 0, .14);
  --apple-border-soft: rgba(0, 0, 0, .08);
  --apple-selection: #b3d7ff;
  --apple-font: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
  --apple-mono: "SF Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}

[data-theme="dark"] {
  --apple-bg: #000000;
  --apple-bg-secondary: #1d1d1f;
  --apple-bg-tertiary: #2c2c2e;
  --apple-card-hover: #2c2c2e;
  --apple-text: #f5f5f7;
  --apple-text-secondary: #a1a1a6;
  --apple-text-tertiary: #86868b;
  --apple-link: #2997ff;
  --apple-border: rgba(255, 255, 255, .18);
  --apple-border-soft: rgba(255, 255, 255, .1);
  --apple-selection: #0a4a8f;
}
```

Butterfly 的深色模式会在 `<html>` 上切换 `data-theme="dark"`，`autoChangeMode: 1` 表示跟随系统的 `prefers-color-scheme`，手动切换则会写入 `localStorage`。我们的样式只认 `data-theme` 属性，所以系统切换和手动切换都能自动生效。

除了自己的变量，我们还顺手覆盖了一批 Butterfly 的变量（`--btn-bg`、`--card-bg`、`--font-color`、`--blockquote-bg` 等），让主题自带的按钮、引用块、分页器也统一成苹果配色。

代码高亮单独定义了一组 `--syn-*` 变量（关键字、字符串、注释、数字、函数名等），深色模式下换成另一套更亮的颜色。

## 四、分区覆盖主题样式

### 1. 导航栏：固定 + 毛玻璃

固定导航栏在 `nav.fixed: true` 之后会带上 `fixed` 类，但 Butterfly 默认在向下滚动时把导航栏藏起来。想要它常驻，需要直接覆盖主题的位移规则：

```css
#page-header #nav {
  position: fixed;
  top: 0 !important;
  height: 48px;
  padding: 0 max(22px, calc((100vw - 1152px) / 2));
  background: transparent;
  transform: none !important;
  transition: background-color .3s ease, opacity .5s ease;
}

#page-header.nav-fixed #nav,
#page-header.not-top-img #nav {
  background: var(--apple-nav-bg) !important;
  border-bottom-color: var(--apple-border-soft);
  -webkit-backdrop-filter: saturate(180%) blur(20px);
  backdrop-filter: saturate(180%) blur(20px);
}
```

透明导航在页面顶部几乎“消失”，滚动后变成半透明毛玻璃，并出现一条很淡的底边。移动端 Butterfly 会给 `#nav` 加 `hide-menu` 类，手机上的菜单按钮和桌面菜单的显示切换也要用两个 ID 的选择器压过主题默认规则，否则手机上会同时出现文字菜单和汉堡按钮。

### 2. 首页 Hero

首页的 Hero 是一块 88vh 高的渐变区域：先去掉主题默认的深色遮罩，再把标题做成大号渐变文字。

```css
#page-header:not(.not-top-img):before {
  display: none !important;
}

#page-header.full_page {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 88vh;
  min-height: 560px;
  max-height: 900px;
  background: var(--apple-hero-bg);
}

#site-title {
  font-size: clamp(52px, 8vw, 100px);
  font-weight: 700;
  letter-spacing: -0.045em;
  background: var(--apple-hero-gradient);
  -webkit-background-clip: text;
  background-clip: text;
  -webkit-text-fill-color: transparent;
}

#subtitle {
  color: var(--apple-text-secondary);
  font-size: clamp(19px, 2.4vw, 28px);
}
```

主题原本会在标题下渲染社交图标和向下箭头，这里用 `display: none` 隐藏掉，换成两个极简文字链接：“阅读文章 ›”和“关于我 ›”。

### 3. 首页文章卡片

文章列表从“左图右文”的横向卡片改成两列的浅灰大圆角卡片：

```css
.recent-post-items {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 24px;
}

.recent-post-item {
  min-height: 300px;
  border-radius: 28px;
  background: var(--apple-bg-secondary);
  box-shadow: none;
}

.recent-post-info {
  display: flex;
  flex-direction: column;
  padding: 32px 32px 28px;
}
```

卡片里用 `order` 重新排列内容的顺序：分类信息、标题、摘要、底部 CTA 依次是 1~4。封面图直接隐藏；标题限制两行、摘要限制四行，底部“阅读文章 ›”通过 `margin-top: auto` 始终贴着卡片底边。

### 4. 文章页标题与元信息

文章页的 `#post-info` 默认是绝对定位在头图上的，这里改成普通文档流，并覆盖主题的宽度限制：

```css
#page-header.post-bg {
  padding: 132px 0 56px;
}

#page-header.post-bg #post-info {
  position: static;
  width: 100%;
  padding: 0 24px;
  text-align: center;
}

/* 主题是 #page-header #post-info > *，两个 ID，我们也要保持同级 */
#page-header #post-info > * {
  max-width: 1000px;
  margin: 0 auto;
  padding: 0;
}

#post-info .post-title {
  font-size: clamp(34px, 5vw, 54px);
  font-weight: 700;
  letter-spacing: -0.028em;
  line-height: 1.12;
}
```

日期、分类、浏览量只保留文字和两个小圆点当分隔符，图标和“发表于”“分类于”之类的标签全部隐藏。

### 5. 正文排版与代码块

正文用 17px 字号、1.78 行高；第一段改成 20px 的导语样式；引用块左侧一条蓝色竖线、右侧圆角浅灰底；表格去掉竖线，只保留行的细底边。

代码块是改得比较多的部分：

```css
#article-container pre,
#article-container figure.highlight {
  margin: 1.8em 0;
  border: 1px solid var(--apple-border-soft);
  border-radius: 16px;
  background: var(--apple-code-bg) !important;
  font-family: var(--apple-mono);
  font-size: 13.5px;
  line-height: 1.68;
}

#article-container figure.highlight table {
  display: block;
  overflow-x: auto;
}
```

顶部工具栏 `.highlight-tools` 压到 34px 高，只留语言标签和复制按钮；行号栏 `.gutter` 变淡；语法高亮通过覆盖 highlight.js 的 `.keyword`、`.string`、`.comment`、`.number` 等类名映射到前面定义的 `--syn-*` 变量。

### 6. 侧边栏与目录

侧边栏保留了头像，把作者卡片、公告、最新文章、分类、标签、归档、站点信息全部改成无边框的极简样式。统计数字放进一块浅灰圆角底板，GitHub 按钮做成蓝色胶囊。

目录在桌面端需要粘性跟随，但有一个小细节：如果 `.layout` 使用 `align-items: flex-start`，侧栏高度只等于自身内容高度，文章还没读完侧栏就滚走了。所以布局要改成：

```css
.layout {
  display: flex;
  align-items: stretch;
  column-gap: 40px;
  max-width: 1200px;
}

#aside-content .sticky_layout {
  position: sticky;
  top: 72px;
  max-height: calc(100vh - 96px);
  overflow-y: auto;
}
```

`align-items: stretch` 让侧栏和文章一样高，`sticky_layout` 内部自己滚动，目录就能一直跟着文章。

在窄屏下，目录从侧栏移出，变成一个固定悬浮在右下角的小卡片：

```css
@media screen and (max-width: 900px) {
  #card-toc {
    position: fixed;
    right: 16px;
    bottom: 84px;
    max-width: 360px;
    max-height: calc(100% - 120px);
    border-radius: 20px;
    box-shadow: var(--apple-shadow-pop);
  }
}
```

### 7. 内页与移动端抽屉

归档页的每篇文章变成一行浅灰圆角卡片，整行可点击；标签页是胶囊标签；分类页是一行行的圆角列表；关于页的大标题字号也统一成苹果风格的粗体。

移动端抽屉菜单从左侧改为右侧滑出，去掉菜单图标，只保留纯文字；头像缩小到 76px，统计数字变成一行三列。

## 五、一点 JS 增强

CSS 只能改样式，有些结构性的内容需要 JS 动态插入。`source/js/apple.js` 只有 70 多行，做四件事：

1. 在首页 Hero 标题下插入“阅读文章 / 关于我”两个链接
2. 在文章列表上方插入“最新文章 · 全部文章”的标题行
3. 给每张文章卡片追加“阅读文章 ›”CTA，并让整张卡片可点击
4. 让归档页的每一行也可以整行点击

核心思路是“幂等”：执行前先检查元素是否已经存在，避免重复插入。

```js
function init() {
  var siteInfo = document.querySelector('#page-header.full_page #site-info');
  if (siteInfo && !siteInfo.querySelector('.hero-actions')) {
    var actions = document.createElement('div');
    actions.className = 'hero-actions';
    actions.innerHTML =
      '<a class="hero-link" href="#recent-posts">阅读文章<span class="hero-chevron">›</span></a>' +
      '<a class="hero-link" href="/about/">关于我<span class="hero-chevron">›</span></a>';
    siteInfo.appendChild(actions);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
```

整卡点击还要注意两点：点击目标是 `a` 或 `button` 时不拦截；用户正在划选文字（`window.getSelection()` 非空）时也不跳转，避免复制标题时误触。

## 六、踩过的坑

### 1. 选择器优先级

Butterfly 有很多双 ID 规则，比如 `#page-header #post-info > *`。一开始我只写了 `#post-info > *`，文章标题的 `max-width` 怎么都不生效，后来用开发者工具看匹配规则才发现少了一个 ID。处理这类问题不要急着加 `!important`，优先把选择器写得和主题同级，可维护性更好。

### 2. 移动端文章页横向溢出

这个 bug 印象最深：390px 宽度下文章页正文被裁切，右上角汉堡按钮也消失了，`document.documentElement.scrollWidth` 居然是 1668px。

排查后发现是主题规则：

```css
.layout > div:first-child:not(.nc) {
  align-self: flex-start;
  padding: 50px 40px;
}
```

窄屏下 `.layout` 变成 `flex-direction: column`，`align-self: flex-start` 让 `#post` 变成 `max-content` 宽度，被代码块里最长的一行撑到 1651px，固定定位的导航栏也按加宽后的视口计算，汉堡按钮自然跑到屏幕外面去了。

修复方式是对着主题的优先级补一条：

```css
.layout > div:first-child:not(.nc) {
  align-self: stretch;
}

#post,
#article-container {
  min-width: 0;
  max-width: 100%;
}
```

再把 `figure.highlight table` 设为 `display: block; overflow-x: auto`，让长代码在代码块内部横向滚动。修完后 `scrollWidth` 回到 390px。

### 3. 同名类导致的双圆点

文章元信息里的分类在 Butterfly 中是这样渲染的：

```html
<span class="post-meta-categories">
  <a class="post-meta-categories" href="/categories/技术/">技术</a>
</span>
```

外层 `span` 和内层 `a` 的类名相同。我写了 `.post-meta-categories::before` 想加一个分隔圆点，结果同时命中了两个元素，页面上出现了两个点。改成 `span.post-meta-categories::before` 后恢复正常。

### 4. 自定义 `<hr>` 不生效

文章里用到的 `<hr class="custom-hr">` 不在 `#article-container` 里面，而是它的兄弟节点。所以分割线样式要同时写：

```css
#article-container hr,
hr.custom-hr {
  margin: 2.6em auto;
  height: 0;
  border: none;
  border-top: 1px solid var(--apple-border-soft);
  background: transparent;
}
```

还要把主题自带的 `hr:before` 虚线图标隐藏掉，否则会多出一条横线。

### 5. 本地预览要重新生成

`hexo server -s` 是静态模式，修改 `source/css/apple.css` 后不会自动重新生成，直接刷新页面可能还是旧样式。要么用普通的 `npx hexo server` 开发，要么每次改完执行 `npx hexo clean && npx hexo generate` 再预览。线上部署前也建议完整执行一次 clean + generate。

## 七、验证与发布

改完之后我主要检查了这些：

- 桌面端 1440px、移动端 390px 下的首页、文章、归档、标签、分类、关于页
- 明亮和深色两套模式下的文字对比度、代码块配色
- 移动端每一页的 `document.documentElement.scrollWidth <= window.innerWidth`
- 右侧深色模式按钮能切换 `data-theme`，刷新后保持
- 评论区（giscus）、访问统计（busuanzi）和 `/admin` 后台不受影响

本地确认没问题后，提交并推送到 GitHub：

```bash
git add _config.butterfly.yml source/css/apple.css source/js/apple.js
git commit -m "feat: Apple-style UI redesign for blog"
git push origin main
```

GitHub Actions 会自动重新生成并部署，几十秒后 https://liyayan.me 就是新界面了。

## 总结

这次改版没有换主题，也没有改一行主题源码，靠的是：

- 配置层把主题已有能力打开或关闭
- `inject` 注入自己的 CSS / JS
- 用 CSS 变量统一管理明暗主题
- 按区块写覆盖样式，遇到优先级问题就用同级选择器解决
- 少量原生 JS 做渐进增强

如果你也想给自己的 Hexo 博客换一套界面，可以按这个顺序来：先确定设计 token，再改导航和首页，接着改文章页和侧边栏，最后处理内页和移动端。每改完一块就用开发者工具和不同宽度验证一次，比一次性改完再排查要省事得多。
