import { createApp } from 'vue';
import OverlayRoot from './OverlayRoot.vue';
import { nextToastId, ui } from './store';

const host = document.createElement('div');
host.id = 'vue-overlay-root';
document.body.appendChild(host);
createApp(OverlayRoot).mount(host);

// ---- 函数式 API: 供原生模块调用 ----
function openInstrumentMenu(payload) {
  const menu = ui.instrumentMenu;
  if (menu.visible && payload && payload.toggleKey && menu.toggleKey === payload.toggleKey) {
    menu.visible = false;
    return;
  }
  Object.assign(menu, payload || {});
  menu.visible = true;
}

function closeInstrumentMenu() {
  ui.instrumentMenu.visible = false;
}

let centerTimer = 0;

const toast = {
  show(message, options) {
    options = options || {};
    const item = {
      id: nextToastId(),
      message: message,
      type: options.type || 'info',
      icon: options.icon || 'fa-solid fa-circle-info',
      progress: options.progress !== undefined ? 0 : null,
      leaving: false,
    };
    ui.toasts.push(item);
    // 默认 3 秒自动消失; duration: 0 表示常驻;
    // 带进度条的 toast 默认常驻 (进度结束时由调用方 dismiss 关闭)
    const dur = options.duration === undefined
      ? (options.progress !== undefined ? 0 : 3000)
      : options.duration;
    if (dur > 0) setTimeout(function () { toast.dismiss(item); }, dur);
    return item;
  },
  update(item, message, progress) {
    if (!item) return;
    if (message !== undefined) item.message = message;
    if (progress !== undefined) item.progress = Math.round(progress);
  },
  dismiss(item, delay) {
    if (!item) return;
    if (delay > 0) {
      setTimeout(function () { toast.dismiss(item, 0); }, delay);
      return;
    }
    item.leaving = true;
    setTimeout(function () {
      const i = ui.toasts.indexOf(item);
      if (i > -1) ui.toasts.splice(i, 1);
    }, 300);
  },
  centerPoptip(message, options) {
    options = options || {};
    if (!message) return;
    if (centerTimer) { clearTimeout(centerTimer); centerTimer = 0; }
    ui.centerPoptip.message = message;
    ui.centerPoptip.icon = options.icon || 'fa-solid fa-circle-info';
    ui.centerPoptip.visible = false;
    requestAnimationFrame(function () { ui.centerPoptip.visible = true; });
    const dur = options.duration === undefined ? 2600 : options.duration;
    if (dur > 0) {
      centerTimer = setTimeout(function () { ui.centerPoptip.visible = false; }, dur);
    }
  },
};

window.WebNBSVue = {
  ui,
  toast,
  openInstrumentMenu,
  closeInstrumentMenu,
};
window.dispatchEvent(new Event('webnbs-vue-ready'));
