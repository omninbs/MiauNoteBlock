import { reactive } from 'vue';

let seq = 0;

// 浮层状态。原生模块通过 window.WebNBSVue 命令式修改这里。
export const ui = reactive({
  toasts: [],
  centerPoptip: { visible: false, message: '', icon: 'fa-solid fa-circle-info' },
  instrumentMenu: {
    visible: false,
    anchor: { left: 0, right: 0, top: 0, bottom: 0 },
    selected: 0,
    items: [],
    onSelect: null,
  },
  // 音符块纹理: value 为当前纹理名, onChange 由原生设置模块注册
  noteTexture: { value: 'default', onChange: null },
  // 通用对话框栈: 后打开者压在上面, 每项由 AppDialogHost 按 type 分发渲染
  appDialogs: [],
});

export function nextToastId() {
  seq += 1;
  return 't' + seq;
}

// 压入一个对话框记录并返回它的 resolve 载体
//
// 设计目的: 对话框栈是唯一的状态源, 打开/关闭都只改这个数组, 渲染由 AppDialogHost
// 单向跟随, 避免组件与原生模块各持一份可见性状态而互相覆盖。
// 约定: 调用方拿到的是 Promise, 关闭时以最终值 resolve; 记录被移除后不再重复 resolve。
export function openAppDialog(record) {
  return openAppDialogCtl(record).promise;
}

// 同上, 但同时交还记录的响应式视图
//
// 设计目的: 需要实时刷新内容的对话框 (进度条、压缩预估) 由原生侧写字段驱动, 直接改原始
// 对象不会触发渲染, 因此这里把栈里那份响应式代理一并返回, 调用方只写代理即可。
// 约定: view 与记录是同一份数据; 记录出栈后 view 仍可读, 但不再触发渲染。
export function openAppDialogCtl(record) {
  seq += 1;
  const item = Object.assign({ id: 'd' + seq }, record);
  const promise = new Promise((resolve) => { item.resolve = resolve; });
  ui.appDialogs.push(item);
  return { view: ui.appDialogs[ui.appDialogs.length - 1], promise };
}

// 临时隐藏/恢复一条对话框记录 (不 resolve, 不丢状态)
export function setAppDialogHidden(view, hidden) {
  if (view) view.hidden = !!hidden;
}

export function closeAppDialog(item, value) {
  if (!item) return;
  const index = ui.appDialogs.indexOf(item);
  if (index < 0) return;
  ui.appDialogs.splice(index, 1);
  if (typeof item.resolve === 'function') item.resolve(value);
}
