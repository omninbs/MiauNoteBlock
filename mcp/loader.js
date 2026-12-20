// 用法: 在编辑器页面按 F12 打开控制台, 粘贴下面整段后回车 (刷新页面后需重新执行)
// 注意: 新版 Chrome/Edge 会拦截公有站点访问本地网络, 需要先允许本站的“本地网络访问”权限,
// 或使用 Tampermonkey 脚本 noteblockweb-bridge.user.js (内联执行器, 点击页面上的“连接本地 MCP”按钮授权)
fetch('http://127.0.0.1:17890/bridge.js')
  .then(function (r) {
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.text();
  })
  .then(function (code) {
    new Function(code)();
    var N = window.WebNBS;
    if (!N || !N.mcpBridge || !N.mcpBridge.startSocket) throw new Error('bridge executor not installed');
    var btn = document.createElement('button');
    btn.id = 'mcp-bridge-button';
    btn.textContent = '连接本地 MCP（点击授权）';
    btn.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647;padding:8px 14px;border:1px solid #3b82f6;border-radius:8px;background:#1d4ed8;color:#fff;font:13px/1.4 sans-serif;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.35);';
    btn.onclick = function () { N.mcpBridge.startSocket('ws://127.0.0.1:17890'); };
    document.documentElement.appendChild(btn);
    setInterval(function () {
      if (N.mcpBridge.socketOpen()) {
        btn.textContent = '已连接本地 MCP';
        btn.style.background = '#047857';
        btn.style.borderColor = '#059669';
      } else {
        btn.textContent = '连接本地 MCP（点击授权）';
        btn.style.background = '#1d4ed8';
        btn.style.borderColor = '#3b82f6';
      }
    }, 800);
    N.mcpBridge.startSocket('ws://127.0.0.1:17890');
  })
  .catch(function (err) {
    console.error('[MCP] bridge load failed:', err,
      '— 请先允许此站点访问本地网络, 或给浏览器启动参数加 --disable-features=LocalNetworkAccessChecks');
  });
