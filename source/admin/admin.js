/* 博客后台：通过 GitHub Contents API 管理 source/_posts 下的 Markdown 文章 */
(function () {
  'use strict';

  var OWNER = 'yayanli';
  var REPO = 'yayanli.github.io';
  var BRANCH = 'main';
  var API = 'https://api.github.com';
  var POSTS_DIR = 'source/_posts';
  var UPLOAD_DIR = 'source/img/uploads';
  var TOKEN_KEY = 'myblog-admin-token';

  var $ = function (id) { return document.getElementById(id); };

  var loginView = $('login-view');
  var appView = $('app-view');
  var loginForm = $('login-form');
  var tokenInput = $('token-input');
  var toggleToken = $('toggle-token');
  var rememberToken = $('remember-token');
  var loginBtn = $('login-btn');
  var loginError = $('login-error');

  var logoutBtn = $('logout-btn');
  var searchInput = $('search-input');
  var newPostBtn = $('new-post-btn');
  var postList = $('post-list');
  var postCount = $('post-count');

  var emptyState = $('empty-state');
  var editorForm = $('editor-form');
  var editorEyebrow = $('editor-eyebrow');
  var editorHeading = $('editor-heading');
  var deleteBtn = $('delete-btn');
  var saveBtn = $('save-btn');

  var titleInput = $('title-input');
  var slugInput = $('slug-input');
  var slugHint = $('slug-hint');
  var dateInput = $('date-input');
  var tagsInput = $('tags-input');
  var categoriesInput = $('categories-input');

  var bodyInput = $('body-input');
  var preview = $('preview');
  var imageInput = $('image-input');
  var saveStatus = $('save-status');
  var dirtyIndicator = $('dirty-indicator');
  var toast = $('toast');

  var token = '';
  var posts = [];
  var current = null;
  var isNew = false;
  var dirty = false;
  var busy = false;
  var slugTouched = false;
  var toastTimer = null;
  var previewTimer = null;

  /* ---------------- 基础工具 ---------------- */

  function pad(n) { return String(n).padStart(2, '0'); }

  function nowLocalInput() {
    var d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
      'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function fmDateToInput(value) {
    if (value instanceof Date && !isNaN(value.getTime())) {
      return value.getFullYear() + '-' + pad(value.getMonth() + 1) + '-' + pad(value.getDate()) +
        'T' + pad(value.getHours()) + ':' + pad(value.getMinutes());
    }
    var m = String(value || '').match(/(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/);
    if (!m) return nowLocalInput();
    return m[1] + '-' + m[2] + '-' + m[3] + 'T' + (m[4] || '00') + ':' + (m[5] || '00');
  }

  function inputDateToFm(value) {
    if (!value) {
      var d = new Date();
      return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' +
        pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':00';
    }
    return value.replace('T', ' ') + ':00';
  }

  function asList(value) {
    if (value == null || value === '') return [];
    if (Array.isArray(value)) {
      return value.flat(Infinity).map(function (v) { return String(v).trim(); }).filter(Boolean);
    }
    return [String(value).trim()].filter(Boolean);
  }

  function splitList(text) {
    return text.split(/[,，]/).map(function (s) { return s.trim(); }).filter(Boolean);
  }

  function slugify(title) {
    var s = String(title || '').trim().toLowerCase()
      .replace(/[^\p{L}\p{N}\s_-]/gu, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^[-_]+|[-_]+$/g, '')
      .slice(0, 80);
    return s;
  }

  function utf8ToBase64(str) {
    var bytes = new TextEncoder().encode(str);
    var bin = '';
    var chunk = 0x8000;
    for (var i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
  }

  function base64ToUtf8(b64) {
    var bin = atob(String(b64).replace(/\s/g, ''));
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder('utf-8').decode(bytes);
  }

  function arrayBufferToBase64(buffer) {
    var bytes = new Uint8Array(buffer);
    var bin = '';
    var chunk = 0x8000;
    for (var i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
  }

  function contentsPath(path) {
    return '/repos/' + OWNER + '/' + REPO + '/contents/' +
      path.split('/').map(encodeURIComponent).join('/');
  }

  function friendlyError(err) {
    if (err && err.network) return '网络错误：无法连接 GitHub，请检查网络后重试。';
    if (!err) return '操作失败，请稍后重试。';
    if (err.status === 401) return '令牌无效或已过期，请重新登录。';
    if (err.status === 403) return '没有权限：请确认令牌的 Contents 权限是 Read and write。';
    if (err.status === 404) return '找不到仓库或文件：请确认令牌已勾选 yayanli/yayanli.github.io，并且 Contents 权限为 Read and write。';
    if (err.status === 409) return '文件已被其他人修改，请刷新文章后重试。';
    if (err.status === 422) return '提交失败：文件名可能已存在，或内容格式有问题。';
    if (err.status === 429) return '请求太频繁，请稍后再试。';
    return err.message || '操作失败，请稍后重试。';
  }

  function setStatus(text) {
    saveStatus.textContent = text || '';
  }

  function showToast(message, type) {
    toast.textContent = message;
    toast.className = 'toast' + (type ? ' ' + type : '');
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.hidden = true; }, 4200);
  }

  function setLoginError(message) {
    loginError.textContent = message || '';
    loginError.hidden = !message;
  }

  /* ---------------- 令牌存储 ---------------- */

  function loadStoredToken() {
    var local = localStorage.getItem(TOKEN_KEY);
    if (local) return { token: local, remember: true };
    var session = sessionStorage.getItem(TOKEN_KEY);
    if (session) return { token: session, remember: false };
    return null;
  }

  function persistToken(value, remember) {
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
    (remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, value);
  }

  function clearPersistedToken() {
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
  }

  /* ---------------- GitHub API ---------------- */

  async function api(path, options) {
    options = options || {};
    var headers = {
      'Accept': 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28'
    };
    if (token) headers.Authorization = 'Bearer ' + token;
    if (options.body) headers['Content-Type'] = 'application/json';

    var res;
    try {
      res = await fetch(API + path, {
        method: options.method || 'GET',
        headers: headers,
        body: options.body
      });
    } catch (e) {
      var netErr = new Error('网络错误');
      netErr.network = true;
      throw netErr;
    }

    if (res.status === 204) return null;

    var data = null;
    try { data = await res.json(); } catch (e) { data = null; }

    if (!res.ok) {
      var err = new Error((data && data.message) || ('GitHub API 错误 ' + res.status));
      err.status = res.status;
      throw err;
    }
    return data;
  }

  async function loadProfile() {
    return api('/repos/' + OWNER + '/' + REPO);
  }

  async function loadPosts() {
    setStatus('加载文章列表…');
    var data;
    try {
      data = await api(contentsPath(POSTS_DIR) + '?ref=' + encodeURIComponent(BRANCH));
    } catch (err) {
      if (err.status === 404) {
        posts = [];
        renderPostList();
        setStatus('文章目录为空');
        return;
      }
      throw err;
    }

    if (!Array.isArray(data)) throw new Error('无法读取文章目录');
    posts = data
      .filter(function (f) {
        return f.type === 'file' && /\.md$/i.test(f.name) && !/^_/.test(f.name);
      })
      .sort(function (a, b) { return b.name.localeCompare(a.name, 'zh-CN'); });
    renderPostList();
    setStatus('');
  }

  /* ---------------- 列表渲染 ---------------- */

  function renderPostList() {
    var q = searchInput.value.trim().toLowerCase();
    var list = posts.filter(function (p) {
      return !q || p.name.toLowerCase().indexOf(q) !== -1;
    });

    postList.innerHTML = '';

    if (!list.length) {
      var empty = document.createElement('div');
      empty.className = 'post-empty';
      empty.textContent = posts.length ? '没有匹配的文章' : '还没有文章，点上面「新建文章」开始。';
      postList.appendChild(empty);
      postCount.textContent = posts.length + ' 篇文章';
      return;
    }

    list.forEach(function (p) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'post-item' + (current && current.name === p.name ? ' active' : '');
      btn.setAttribute('role', 'listitem');

      var name = document.createElement('span');
      name.className = 'name';
      name.textContent = p.name.replace(/\.md$/i, '').replace(/-/g, ' ');

      var meta = document.createElement('span');
      meta.className = 'meta';
      meta.textContent = p.name;

      btn.appendChild(name);
      btn.appendChild(meta);
      btn.addEventListener('click', function () { openPost(p); });
      postList.appendChild(btn);
    });

    postCount.textContent = posts.length + ' 篇文章';
  }

  /* ---------------- 文章解析与表单 ---------------- */

  function parsePost(raw) {
    var text = String(raw).replace(/^\uFEFF/, '');
    var match = text.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
    if (!match) return { fm: {}, body: text, hasFrontMatter: false };

    var fm;
    try {
      fm = window.jsyaml.load(match[1], { schema: window.jsyaml.JSON_SCHEMA });
    } catch (e) {
      throw new Error('这篇文章的 front matter 不是合法 YAML，请先到 GitHub 上修改。');
    }
    if (fm == null) fm = {};
    if (typeof fm !== 'object' || Array.isArray(fm)) {
      throw new Error('front matter 格式异常，请先到 GitHub 上修改。');
    }
    return { fm: fm, body: text.slice(match[0].length).replace(/^(?:\r?\n)+/, ''), hasFrontMatter: true };
  }

  function fillEditor() {
    var fm = current.fm || {};
    titleInput.value = fm.title != null ? String(fm.title) : current.name.replace(/\.md$/i, '');
    slugInput.value = current.name.replace(/\.md$/i, '');
    slugInput.readOnly = true;
    slugHint.hidden = false;
    dateInput.value = fmDateToInput(fm.date);
    tagsInput.value = asList(fm.tags).join(', ');
    categoriesInput.value = asList(fm.categories).join(', ');
    bodyInput.value = current.body || '';
    editorHeading.textContent = titleInput.value || '未命名';
    editorEyebrow.textContent = '编辑文章';
    deleteBtn.hidden = false;
    editorForm.hidden = false;
    emptyState.hidden = true;
    switchTab('write');
    markClean();
  }

  function resetEditor() {
    current = null;
    isNew = false;
    markClean();
    editorForm.hidden = true;
    emptyState.hidden = false;
    setStatus('');
  }

  async function openPost(p) {
    if (busy) return;
    if (dirty && !confirm('当前修改还没保存，确定要离开吗？')) return;

    busy = true;
    setStatus('载入 ' + p.name + '…');
    try {
      var data = await api(contentsPath(p.path) + '?ref=' + encodeURIComponent(BRANCH));
      var parsed = parsePost(base64ToUtf8(data.content));
      if (!parsed.hasFrontMatter) {
        throw new Error('这篇文章没有 front matter，请先到 GitHub 上补上。');
      }
      current = {
        name: p.name,
        path: p.path,
        sha: data.sha,
        fm: parsed.fm,
        body: parsed.body
      };
      isNew = false;
      fillEditor();
      renderPostList();
      setStatus('已载入 · ' + p.name);
    } catch (err) {
      showToast(friendlyError(err), 'error');
      setStatus('');
    } finally {
      busy = false;
    }
  }

  function newPost() {
    if (busy) return;
    if (dirty && !confirm('当前修改还没保存，确定要新建吗？')) return;

    current = null;
    isNew = true;
    slugTouched = false;
    titleInput.value = '';
    slugInput.value = '';
    slugInput.readOnly = false;
    slugHint.hidden = true;
    dateInput.value = nowLocalInput();
    tagsInput.value = '';
    categoriesInput.value = '';
    bodyInput.value = '';
    editorHeading.textContent = '未命名';
    editorEyebrow.textContent = '新建文章';
    deleteBtn.hidden = true;
    editorForm.hidden = false;
    emptyState.hidden = true;
    switchTab('write');
    markClean();
    setStatus('新文章 · 保存后提交到 GitHub');
    renderPostList();
    titleInput.focus();
  }

  function buildFrontMatter() {
    var base = (!isNew && current && current.fm) ? Object.assign({}, current.fm) : {};
    base.title = titleInput.value.trim();
    base.date = inputDateToFm(dateInput.value);

    var tags = splitList(tagsInput.value);
    var cats = splitList(categoriesInput.value);
    if (tags.length) base.tags = tags; else delete base.tags;
    if (cats.length) base.categories = cats; else delete base.categories;
    return base;
  }

  function markDirty() {
    dirty = true;
    dirtyIndicator.hidden = false;
  }

  function markClean() {
    dirty = false;
    dirtyIndicator.hidden = true;
  }

  /* ---------------- 保存 / 删除 ---------------- */

  function setSaveBusy(value) {
    saveBtn.disabled = value;
    deleteBtn.disabled = value;
    newPostBtn.disabled = value;
    saveBtn.textContent = value ? '提交中…' : '保存并发布';
  }

  async function savePost(event) {
    event.preventDefault();
    if (busy) return;

    var title = titleInput.value.trim();
    var slug = slugInput.value.trim();

    if (!title) { showToast('标题不能为空', 'error'); titleInput.focus(); return; }
    if (!slug) {
      slug = slugify(title) || ('post-' + Date.now());
      slugInput.value = slug;
    }
    slug = slug.replace(/[\\/:*?"<>|]/g, '').replace(/\.md$/i, '').trim();
    if (!slug) { showToast('文件名不能为空', 'error'); slugInput.focus(); return; }
    if (!dateInput.value) { showToast('日期不能为空', 'error'); dateInput.focus(); return; }

    var filename = (isNew ? slug + '.md' : current.name);
    if (isNew && posts.some(function (p) { return p.name.toLowerCase() === filename.toLowerCase(); })) {
      showToast('已存在同名文件，请换一个文件名', 'error');
      return;
    }

    busy = true;
    setSaveBusy(true);
    try {
      var fm = buildFrontMatter();
      var dump = window.jsyaml.dump(fm, {
        lineWidth: -1,
        noRefs: true,
        quotingType: '"',
        forceQuotes: false
      });
      var body = bodyInput.value.replace(/\s+$/, '');
      var raw = '---\n' + dump + '---\n\n' + body + '\n';
      var path = POSTS_DIR + '/' + filename;

      var payload = {
        message: (isNew ? 'post: ' : 'post: update ') + title,
        content: utf8ToBase64(raw),
        branch: BRANCH
      };
      if (!isNew && current.sha) payload.sha = current.sha;

      var res = await api(contentsPath(path), {
        method: 'PUT',
        body: JSON.stringify(payload)
      });

      if (isNew) {
        current = {
          name: filename,
          path: path,
          sha: res.content.sha,
          fm: fm,
          body: body
        };
        isNew = false;
        slugInput.value = slug;
        slugInput.readOnly = true;
        slugHint.hidden = false;
        deleteBtn.hidden = false;
        editorEyebrow.textContent = '编辑文章';
      } else {
        current.sha = res.content.sha;
        current.fm = fm;
        current.body = body;
      }

      markClean();
      showToast('已发布到 GitHub，约 1 分钟后线上更新。', 'success');

      try {
        await loadPosts();
        renderPostList();
      } catch (e) { /* 列表刷新失败不影响发布结果 */ }
      setStatus('已提交 · ' + new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }));
    } catch (err) {
      showToast(friendlyError(err), 'error');
    } finally {
      busy = false;
      setSaveBusy(false);
    }
  }

  async function deletePost() {
    if (!current || isNew || busy) return;
    var name = titleInput.value.trim() || current.name;
    if (!confirm('确定删除《' + name + '》？\n这会提交一次删除并自动部署。')) return;

    busy = true;
    setSaveBusy(true);
    try {
      await api(contentsPath(current.path), {
        method: 'DELETE',
        body: JSON.stringify({
          message: 'post: delete ' + name,
          sha: current.sha,
          branch: BRANCH
        })
      });
      showToast('已删除，约 1 分钟后线上更新。', 'success');
      resetEditor();
      try {
        await loadPosts();
      } catch (e) { /* 忽略列表刷新错误 */ }
      renderPostList();
    } catch (err) {
      showToast(friendlyError(err), 'error');
    } finally {
      busy = false;
      setSaveBusy(false);
    }
  }

  /* ---------------- Markdown 工具栏 ---------------- */

  function wrapSelection(before, after, placeholder) {
    var start = bodyInput.selectionStart;
    var end = bodyInput.selectionEnd;
    var selected = bodyInput.value.slice(start, end);
    var hasSelection = selected.length > 0;
    var text = hasSelection ? selected : placeholder;
    var insert = before + text + after;
    bodyInput.setRangeText(insert, start, end, 'end');
    if (!hasSelection) {
      bodyInput.setSelectionRange(start + before.length, start + before.length + placeholder.length);
    }
    bodyInput.focus();
    markDirty();
  }

  function prefixLines(prefix) {
    var start = bodyInput.selectionStart;
    var end = bodyInput.selectionEnd;
    var value = bodyInput.value;
    var blockStart = value.lastIndexOf('\n', start - 1) + 1;
    var blockEnd = value.indexOf('\n', end);
    if (blockEnd === -1) blockEnd = value.length;
    var block = value.slice(blockStart, blockEnd);
    var replaced = block.split('\n').map(function (line) {
      return line ? prefix + line : line;
    }).join('\n');
    bodyInput.setRangeText(replaced, blockStart, blockEnd, 'select');
    bodyInput.focus();
    markDirty();
  }

  function insertLink() {
    var start = bodyInput.selectionStart;
    var end = bodyInput.selectionEnd;
    var selected = bodyInput.value.slice(start, end);
    var text = selected || '链接文字';
    var insert = '[' + text + '](https://)';
    bodyInput.setRangeText(insert, start, end, 'end');
    var urlStart = start + text.length + 3;
    bodyInput.setSelectionRange(urlStart, urlStart + 8);
    bodyInput.focus();
    markDirty();
  }

  function wrapCode() {
    var start = bodyInput.selectionStart;
    var end = bodyInput.selectionEnd;
    var selected = bodyInput.value.slice(start, end);
    if (selected.indexOf('\n') !== -1) {
      bodyInput.setRangeText('```\n' + selected + '\n```', start, end, 'end');
      bodyInput.focus();
      markDirty();
    } else {
      wrapSelection('`', '`', '代码');
    }
  }

  function insertAtCursor(text) {
    var start = bodyInput.selectionStart;
    var end = bodyInput.selectionEnd;
    bodyInput.setRangeText(text, start, end, 'end');
    bodyInput.focus();
    markDirty();
  }

  function handleToolbar(action) {
    switch (action) {
      case 'bold': wrapSelection('**', '**', '粗体'); break;
      case 'italic': wrapSelection('*', '*', '斜体'); break;
      case 'heading': prefixLines('## '); break;
      case 'quote': prefixLines('> '); break;
      case 'list': prefixLines('- '); break;
      case 'link': insertLink(); break;
      case 'code': wrapCode(); break;
      case 'image': if (!busy) imageInput.click(); break;
    }
  }

  /* ---------------- 预览 ---------------- */

  function renderPreview() {
    var text = bodyInput.value;
    if (!text.trim()) {
      preview.innerHTML = '<p class="preview-empty">还没有内容。</p>';
      return;
    }
    var html = window.marked.parse(text, { gfm: true, breaks: false });
    preview.innerHTML = window.DOMPurify.sanitize(html, {
      FORBID_TAGS: ['style', 'form', 'input', 'button', 'textarea', 'select', 'iframe', 'object', 'embed'],
      FORBID_ATTR: ['style', 'onerror', 'onload']
    });
    preview.querySelectorAll('a').forEach(function (a) {
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
    });
  }

  function switchTab(name) {
    document.querySelectorAll('.tab').forEach(function (tab) {
      var active = tab.getAttribute('data-tab') === name;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-selected', String(active));
    });
    bodyInput.hidden = name !== 'write';
    preview.hidden = name !== 'preview';
    if (name === 'preview') renderPreview();
  }

  function schedulePreview() {
    if (preview.hidden) return;
    clearTimeout(previewTimer);
    previewTimer = setTimeout(renderPreview, 250);
  }

  /* ---------------- 图片上传 ---------------- */

  async function uploadImage(file) {
    if (!file || busy) return;
    if (!/^image\//.test(file.type)) {
      showToast('请选择图片文件', 'error');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast('图片不能超过 5MB', 'error');
      return;
    }

    busy = true;
    setSaveBusy(true);
    setStatus('上传图片中…');
    try {
      var extMatch = file.name.match(/\.([a-z0-9]+)$/i);
      var ext = extMatch ? extMatch[1].toLowerCase() : 'png';
      var base = file.name.replace(/\.[^.]+$/, '')
        .replace(/[^\p{L}\p{N}_-]+/gu, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 40) || 'image';
      var name = Date.now() + '-' + base + '.' + ext;
      var path = UPLOAD_DIR + '/' + name;

      await api(contentsPath(path), {
        method: 'PUT',
        body: JSON.stringify({
          message: 'post: upload image ' + name,
          content: arrayBufferToBase64(await file.arrayBuffer()),
          branch: BRANCH
        })
      });

      insertAtCursor('![' + base + '](/img/uploads/' + name + ')');
      showToast('图片已上传并插入正文。', 'success');
    } catch (err) {
      showToast(friendlyError(err), 'error');
    } finally {
      imageInput.value = '';
      busy = false;
      setSaveBusy(false);
      setStatus('');
    }
  }

  /* ---------------- 登录 / 退出 ---------------- */

  function showApp() {
    loginView.hidden = true;
    appView.hidden = false;
    emptyState.hidden = false;
    editorForm.hidden = true;
  }

  function showLogin() {
    appView.hidden = true;
    loginView.hidden = false;
    resetEditor();
    posts = [];
    postList.innerHTML = '';
    postCount.textContent = '0 篇文章';
  }

  async function attemptLogin(rawToken, remember) {
    var t = String(rawToken || '').trim();
    if (!t) {
      setLoginError('请先粘贴 GitHub 令牌。');
      return;
    }

    token = t;
    loginBtn.disabled = true;
    loginBtn.textContent = '验证中…';
    setLoginError('');

    try {
      await loadProfile();
      persistToken(t, remember);
      tokenInput.value = '';
      showApp();
      await loadPosts();
    } catch (err) {
      token = '';
      clearPersistedToken();
      showLogin();
      setLoginError(friendlyError(err));
    } finally {
      loginBtn.disabled = false;
      loginBtn.textContent = '连接 GitHub';
    }
  }

  function logout() {
    if (dirty && !confirm('当前修改还没保存，确定退出吗？')) return;
    clearPersistedToken();
    token = '';
    rememberToken.checked = false;
    tokenInput.value = '';
    setLoginError('');
    showLogin();
  }

  /* ---------------- 事件绑定 ---------------- */

  function bindEvents() {
    loginForm.addEventListener('submit', function (e) {
      e.preventDefault();
      attemptLogin(tokenInput.value, rememberToken.checked);
    });

    toggleToken.addEventListener('click', function () {
      var show = tokenInput.type === 'password';
      tokenInput.type = show ? 'text' : 'password';
      toggleToken.textContent = show ? '隐藏' : '显示';
    });

    logoutBtn.addEventListener('click', logout);

    newPostBtn.addEventListener('click', newPost);

    searchInput.addEventListener('input', renderPostList);

    editorForm.addEventListener('submit', savePost);

    deleteBtn.addEventListener('click', deletePost);

    document.querySelectorAll('.tab').forEach(function (tab) {
      tab.addEventListener('click', function () {
        switchTab(tab.getAttribute('data-tab'));
      });
    });

    document.querySelectorAll('.tool').forEach(function (btn) {
      btn.addEventListener('click', function () {
        handleToolbar(btn.getAttribute('data-md'));
      });
    });

    imageInput.addEventListener('change', function () {
      if (imageInput.files && imageInput.files[0]) uploadImage(imageInput.files[0]);
    });

    titleInput.addEventListener('input', function () {
      markDirty();
      editorHeading.textContent = titleInput.value.trim() || '未命名';
      if (isNew && !slugTouched) {
        slugInput.value = titleInput.value.trim() ? slugify(titleInput.value) : '';
      }
    });

    slugInput.addEventListener('input', function () {
      if (isNew) slugTouched = true;
      markDirty();
    });

    [dateInput, tagsInput, categoriesInput].forEach(function (el) {
      el.addEventListener('input', markDirty);
    });

    bodyInput.addEventListener('input', function () {
      markDirty();
      schedulePreview();
    });

    bodyInput.addEventListener('keydown', function (e) {
      var mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      var key = e.key.toLowerCase();
      if (key === 's') {
        e.preventDefault();
        editorForm.requestSubmit();
      } else if (key === 'b') {
        e.preventDefault();
        handleToolbar('bold');
      } else if (key === 'i') {
        e.preventDefault();
        handleToolbar('italic');
      }
    });

    window.addEventListener('beforeunload', function (e) {
      if (!dirty) return;
      e.preventDefault();
      e.returnValue = '';
    });
  }

  /* ---------------- 启动 ---------------- */

  function init() {
    bindEvents();
    var stored = loadStoredToken();
    if (stored) {
      rememberToken.checked = stored.remember;
      attemptLogin(stored.token, stored.remember);
    } else {
      showLogin();
    }
  }

  init();
})();
