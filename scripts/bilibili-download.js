// ==UserScript==
// @name         Vela · B站视频解析下载
// @namespace    vela.browser
// @version      1.0.0
// @description  在 B 站视频页解析视频 / 音频直链，支持复制链接与直接下载
// @match        *://www.bilibili.com/video/*
// @match        *://www.bilibili.com/bangumi/play/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

/*
 * 用法：Vela 设置 → 用户脚本 → 新增脚本
 * 匹配规则填：*bilibili.com*
 * 把本文件全部内容粘贴进「JavaScript 代码」并保存，然后刷新 B 站视频页。
 *
 * 说明：
 * - 只读取当前页面已经加载的 window.__playinfo__，不抓取账号 Cookie，不上传任何数据。
 * - B 站高清视频是 DASH 分离流：视频和音频是两条直链，需要自己用工具合并。
 * - 仅供学习研究，请遵守 B 站用户协议，不要下载无版权或付费内容。
 */
(function () {
  'use strict';
  if (window.__velaBiliDlLoaded) return;
  window.__velaBiliDlLoaded = true;

  var QN = {
    127: '8K', 126: '杜比视界', 125: 'HDR', 120: '4K', 116: '1080P60',
    112: '1080P+', 80: '1080P', 74: '720P60', 64: '720P', 32: '480P',
    16: '360P', 6: '240P'
  };

  var css = ''
    + '#vela-bili-dl{position:fixed;left:14px;bottom:96px;z-index:2147483000;'
    + 'background:#101216;color:#fff;border:0;border-radius:999px;padding:11px 16px;'
    + 'font:600 13px/1 -apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;'
    + 'box-shadow:0 8px 24px rgba(0,0,0,.28);-webkit-tap-highlight-color:transparent}'
    + '#vela-bili-mask{position:fixed;inset:0;z-index:2147483001;background:rgba(0,0,0,.45);'
    + 'display:flex;align-items:flex-end;justify-content:center}'
    + '#vela-bili-panel{width:100%;max-width:620px;max-height:78vh;overflow:auto;'
    + 'background:#fff;color:#101216;border-radius:22px 22px 0 0;padding:18px 16px 26px;'
    + 'font:14px/1.5 -apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;'
    + 'padding-bottom:calc(26px + env(safe-area-inset-bottom))}'
    + '#vela-bili-panel h3{margin:0 0 4px;font-size:17px;display:flex;justify-content:space-between;align-items:center}'
    + '#vela-bili-panel .sub{color:#8b909a;font-size:12px;margin-bottom:12px}'
    + '#vela-bili-panel .row{display:flex;align-items:center;gap:10px;padding:10px 0;border-top:1px solid #f0f1f3}'
    + '#vela-bili-panel .row .meta{flex:1;min-width:0}'
    + '#vela-bili-panel .row .t{font-weight:600;font-size:13px}'
    + '#vela-bili-panel .row .d{color:#8b909a;font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
    + '#vela-bili-panel button{border:0;background:#f1f2f4;color:#101216;border-radius:10px;padding:8px 11px;font-size:12px;font-weight:600}'
    + '#vela-bili-panel button.p{background:#101216;color:#fff}'
    + '#vela-bili-panel .close{background:transparent;font-size:20px;padding:2px 8px;color:#8b909a}'
    + '@media (prefers-color-scheme:dark){#vela-bili-panel{background:#16181d;color:#eceef2}'
    + '#vela-bili-panel .row{border-color:#262a31}#vela-bili-panel button{background:#262a31;color:#eceef2}'
    + '#vela-bili-panel button.p{background:#eceef2;color:#101216}}';

  function addStyle() {
    var s = document.createElement('style');
    s.textContent = css;
    (document.head || document.documentElement).appendChild(s);
  }

  function toast(msg) {
    var el = document.createElement('div');
    el.textContent = msg;
    el.style.cssText = 'position:fixed;left:50%;top:18%;transform:translateX(-50%);z-index:2147483002;'
      + 'background:rgba(16,18,22,.92);color:#fff;padding:10px 14px;border-radius:10px;'
      + 'font:13px/1.4 -apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;max-width:80vw;text-align:center';
    document.body.appendChild(el);
    setTimeout(function () { el.remove(); }, 2200);
  }

  function playInfo() {
    var raw = window.__playinfo__;
    if (!raw || !raw.data) return null;
    return raw.data;
  }

  function collect() {
    var info = playInfo();
    if (!info) return null;

    var out = [];
    var dash = info.dash;
    if (dash) {
      (dash.video || []).forEach(function (v) {
        out.push({
          kind: '视频',
          qn: QN[v.id] || ('清晰度 ' + v.id),
          codec: v.codecs || '',
          url: v.baseUrl || v.base_url || '',
          size: v.bandwidth ? Math.round(v.bandwidth / 8 / 1024) + ' KB/s' : ''
        });
      });
      (dash.audio || []).forEach(function (a) {
        out.push({
          kind: '音频',
          qn: (a.id || '') + '',
          codec: a.codecs || '',
          url: a.baseUrl || a.base_url || '',
          size: a.bandwidth ? Math.round(a.bandwidth / 8 / 1024) + ' KB/s' : ''
        });
      });
    }
    (info.durl || []).forEach(function (d, i) {
      out.push({
        kind: '整段',
        qn: 'MP4/FLV ' + (i + 1),
        codec: '',
        url: d.url || '',
        size: d.size ? Math.round(d.size / 1024 / 1024) + ' MB' : ''
      });
    });
    return out;
  }

  function fileName(item, i) {
    var title = (document.title || 'bilibili').replace(/[\\/:*?"<>|]/g, '_').slice(0, 60);
    var ext = item.kind === '音频' ? '.m4a' : '.mp4';
    return title + '_' + item.kind + '_' + (item.qn || i) + ext;
  }

  function download(url, name) {
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.target = '_blank';
    a.rel = 'noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
    toast('已交给浏览器下载（若 403，请先在本页播放一次视频）');
  }

  function copy(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast('直链已复制'); },
        function () { fallbackCopy(text); });
    } else { fallbackCopy(text); }
  }

  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); toast('直链已复制'); } catch (e) { toast('复制失败，请长按链接手动复制'); }
    ta.remove();
  }

  function close() {
    var m = document.getElementById('vela-bili-mask');
    if (m) m.remove();
  }

  function openPanel() {
    var items = collect();
    if (!items || !items.length) {
      toast('没读到播放信息，先在页面播放一次视频再点解析');
      return;
    }

    close();
    var mask = document.createElement('div');
    mask.id = 'vela-bili-mask';
    mask.addEventListener('click', function (e) { if (e.target === mask) close(); });

    var panel = document.createElement('div');
    panel.id = 'vela-bili-panel';

    var head = document.createElement('h3');
    head.innerHTML = '<span>B站视频解析</span>';
    var x = document.createElement('button');
    x.className = 'close';
    x.textContent = '×';
    x.onclick = close;
    head.appendChild(x);
    panel.appendChild(head);

    var sub = document.createElement('div');
    sub.className = 'sub';
    sub.textContent = '共 ' + items.length + ' 条流。DASH 视频/音频需分别下载后合并；仅供学习使用。';
    panel.appendChild(sub);

    items.forEach(function (it, i) {
      var row = document.createElement('div');
      row.className = 'row';

      var meta = document.createElement('div');
      meta.className = 'meta';
      var t = document.createElement('div');
      t.className = 't';
      t.textContent = it.kind + ' · ' + it.qn;
      var d = document.createElement('div');
      d.className = 'd';
      d.textContent = (it.codec ? it.codec + ' · ' : '') + (it.size || '');
      meta.appendChild(t);
      meta.appendChild(d);

      var b1 = document.createElement('button');
      b1.textContent = '复制';
      b1.onclick = function () { copy(it.url); };

      var b2 = document.createElement('button');
      b2.className = 'p';
      b2.textContent = '下载';
      b2.onclick = function () { download(it.url, fileName(it, i)); };

      row.appendChild(meta);
      row.appendChild(b1);
      row.appendChild(b2);
      panel.appendChild(row);
    });

    mask.appendChild(panel);
    document.body.appendChild(mask);
  }

  function mount() {
    if (document.getElementById('vela-bili-dl')) return;
    if (!/\/video\/|\/bangumi\/play\//.test(location.pathname)) return;

    addStyle();
    var btn = document.createElement('button');
    btn.id = 'vela-bili-dl';
    btn.type = 'button';
    btn.textContent = '⬇ 解析下载';
    btn.onclick = function () {
      if (!playInfo()) { toast('播放信息未就绪，先播放一下视频'); return; }
      openPanel();
    };
    document.body.appendChild(btn);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount);
  } else {
    mount();
  }
  // B 站是单页应用，切换视频后补挂按钮
  setInterval(mount, 2500);
})();
