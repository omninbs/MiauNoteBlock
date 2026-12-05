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
});

export function nextToastId() {
  seq += 1;
  return 't' + seq;
}
