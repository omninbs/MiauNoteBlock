import { createApp } from 'vue';
import OverlayRoot from './OverlayRoot.vue';
import { closeAppDialog, nextToastId, openAppDialog, openAppDialogCtl, setAppDialogHidden, ui } from './store';

// 两个挂载点, 位置与原 index.html 的书写顺序一一对应:
//   top    — 多文件标签页 / 工具栏 / 功能菜单, 位于 #main-content 之前 (参与纵向布局)
//   bottom — 歌词浮层 / 辅助面板 / 移动端浮钮等, 位于 #main-content 之后
// 顺序不能合并: 同级元素后绘制者在上, 若把 bottom 组放到画布之前, 画布会盖住辅助面板。
// display:contents 让这些流内组件仍作为 #app 的纵向弹性子项参与布局。
const appRoot = document.getElementById('app');
const mainContent = document.getElementById('main-content');

const topHost = document.createElement('div');
topHost.id = 'vue-overlay-top';
topHost.style.display = 'contents';

const bottomHost = document.createElement('div');
bottomHost.id = 'vue-overlay-bottom';
bottomHost.style.display = 'contents';

if (appRoot && mainContent) {
  appRoot.insertBefore(topHost, mainContent);
  appRoot.appendChild(bottomHost);
} else if (appRoot) {
  appRoot.appendChild(topHost);
  appRoot.appendChild(bottomHost);
} else {
  document.body.appendChild(topHost);
  document.body.appendChild(bottomHost);
}
createApp(OverlayRoot).mount(topHost);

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

// 音符纹理: name 由原生设置模块给出, onChange 在用户点选卡片时回调原生模块
function setNoteTexture(name, onChange) {
  if (typeof onChange === 'function') ui.noteTexture.onChange = onChange;
  if (typeof name === 'string' && name) ui.noteTexture.value = name;
}

// ---- 通用对话框: 打开前先收掉残留悬浮层, 让遮罩不压住仍可点击的菜单 ----
function openDialog(record) {
  if (window.WebNBS && typeof window.WebNBS.closeTransientFloats === 'function') {
    window.WebNBS.closeTransientFloats();
  }
  return openAppDialog(record);
}

// 同上, 但同时返回记录视图: 内容需要由原生侧持续刷新的对话框用它
function openDialogCtl(record) {
  if (window.WebNBS && typeof window.WebNBS.closeTransientFloats === 'function') {
    window.WebNBS.closeTransientFloats();
  }
  return openAppDialogCtl(record);
}

const dialog = {
  alert(message, options) {
    options = options || {};
    return openDialog({
      type: 'alert',
      message: message,
      title: options.title || '提示',
      icon: options.icon || 'fa-solid fa-circle-info',
      okText: options.okText || '确定',
      maxWidth: options.maxWidth || 400,
    });
  },
  confirm(message, options) {
    options = options || {};
    return openDialog({
      type: 'confirm',
      message: message,
      title: options.title || '确认',
      icon: options.icon || 'fa-solid fa-circle-question',
      cancelText: options.cancelText || '取消',
      okText: options.okText || '确定',
      maxWidth: options.maxWidth || 400,
      checkbox: options.checkbox || null,
    });
  },
  prompt(message, defaultValue, options) {
    options = options || {};
    return openDialog({
      type: 'prompt',
      message: message,
      value: defaultValue === undefined ? '' : defaultValue,
      title: options.title || '输入',
      icon: options.icon || 'fa-solid fa-keyboard',
      placeholder: options.placeholder || '',
      cancelText: options.cancelText || '取消',
      okText: options.okText || '确定',
      maxWidth: options.maxWidth || 400,
      anchor: options.anchor || null,
    });
  },
  audioExport(options) {
    return openDialog(Object.assign({ type: 'audioExport' }, options || {}));
  },
  exportMeta(defaults, format) {
    return openDialog({ type: 'exportMeta', defaults: defaults || {}, format: format || 'nbs' });
  },
  // 更新日志: 只读文本域 + 关闭
  releaseNotes(title, notes) {
    return openDialog({
      type: 'releaseNotes',
      title: title || '更新日志',
      notes: String(notes || ''),
      icon: 'fa-solid fa-sparkles',
      okText: '关闭',
      maxWidth: 560,
    });
  },
  // 进度条: 返回 { view, promise }, 调用方写 view.progress (0-100) 刷新
  progress(options) {
    options = options || {};
    return openDialogCtl({
      type: 'progress',
      title: options.title || '正在处理',
      icon: options.icon || 'fa-solid fa-spinner',
      maxWidth: options.maxWidth || 460,
      progress: 0,
    });
  },
  // 自定义内容对话框: 组件由 type 决定, 其余字段原样作为记录字段
  custom(record) {
    return openDialogCtl(record);
  },
  // 直接把一条记录移出栈 (不等待用户操作)
  closeRecord(view) {
    closeAppDialog(view, null);
  },
  setHidden(view, hidden) {
    setAppDialogHidden(view, hidden);
  },
  close(item, value) {
    closeAppDialog(item, value);
  },
  openCount() {
    return ui.appDialogs.length;
  },
};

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
  dialog,
  openInstrumentMenu,
  closeInstrumentMenu,
  setNoteTexture,
};
window.dispatchEvent(new Event('webnbs-vue-ready'));
