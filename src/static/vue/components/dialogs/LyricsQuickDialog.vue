<template>
  <!--
    快速添加歌词
    两个入口共用一层外壳: 「LRC 导入」按时间标签换算 tick, 「逐字对齐」把每个字挂到人声轨的音符上。
    解析、对齐与写回都由原生侧完成, 这里只负责呈现与转发, 保证与钢琴卷帘的拾取交互仍然唯一。
  -->
  <AppDialogShell
    :title="t.title"
    :icon="t.icon"
    :max-width="t.maxWidth"
    :max-height="t.maxHeight"
    :preline="false"
    @cancel="handlers.onCancel()"
  >
    <div class="lq-tabs">
      <button type="button" class="lq-tab" :class="{ 'is-active': tab === 'lrc' }" data-tab="lrc" @click="setTab('lrc')">{{ t.lrcTab }}</button>
      <button type="button" class="lq-tab" :class="{ 'is-active': tab === 'char' }" data-tab="char" @click="setTab('char')">{{ t.charTab }}</button>
    </div>

    <!-- LRC 导入 -->
    <div v-show="tab === 'lrc'" class="lq-panel" data-panel="lrc">
      <div class="lq-hint">
        {{ t.tempoHint }}: <b>{{ dialog.tempo }}</b> tick/s (1 tick = <span>{{ dialog.tickMs }}</span> ms)
      </div>
      <textarea
        class="lq-textarea"
        spellcheck="false"
        :placeholder="dialog.lrcPlaceholder"
        :value="dialog.lrcText"
        @input="handlers.onLrcInput($event.target.value)"
      ></textarea>
      <div class="lq-row">
        <button type="button" class="lq-btn" @click="handlers.onPickLrcFile()">
          <i class="fa-solid fa-file-import"></i> {{ t.chooseFile }}
        </button>
        <button type="button" class="lq-btn" @click="handlers.onClearLrc()">{{ t.clear }}</button>
        <span class="lq-spacer"></span>
        <label class="lq-field">{{ t.laneLabel }}
          <select :value="dialog.lrcLane" @change="handlers.onLrcLane($event.target.value)">
            <option v-for="o in dialog.lrcLaneOptions" :key="o.value" :value="String(o.value)">{{ o.label }}</option>
          </select>
        </label>
        <label class="lq-field">{{ t.offsetLabel }}
          <input type="number" step="0.01" style="width:82px;" :value="dialog.lrcOffset" @input="handlers.onLrcOffset($event.target.value)" />
        </label>
        <label class="lq-field">{{ t.tailLabel }}
          <input type="number" min="1" step="1" style="width:74px;" :value="dialog.lrcTail" @input="handlers.onLrcTail($event.target.value)" />
        </label>
      </div>
      <div class="lq-stat">{{ dialog.lrcPreview }}</div>
    </div>

    <!-- 逐字对齐 -->
    <div v-show="tab === 'char'" class="lq-panel" data-panel="char">
      <div class="lq-row">
        <label class="lq-field">{{ t.voiceLayer }}
          <select :value="dialog.charLayer" :disabled="dialog.charLayerDisabled" @change="handlers.onLayerChange($event.target.value)">
            <option v-for="o in dialog.charLayerOptions" :key="o.value" :value="String(o.value)">{{ o.label }}</option>
          </select>
        </label>
        <label class="lq-field">{{ t.laneLabel }}
          <select :value="dialog.charLane" @change="handlers.onCharLane($event.target.value)">
            <option v-for="o in dialog.charLaneOptions" :key="o.value" :value="String(o.value)">{{ o.label }}</option>
          </select>
        </label>
        <label class="lq-field">{{ t.splitMode }}
          <select :value="dialog.charMode" @change="handlers.onCharMode($event.target.value)">
            <option value="char">{{ t.byChar }}</option>
            <option value="word">{{ t.byWord }}</option>
          </select>
        </label>
      </div>
      <textarea
        class="lq-textarea"
        spellcheck="false"
        :placeholder="t.charPlaceholder"
        :value="dialog.charText"
        @input="handlers.onCharInput($event.target.value)"
      ></textarea>
      <div class="lq-row">
        <button type="button" class="lq-btn" @click="handlers.onRealign()">{{ t.realign }}</button>
        <button type="button" class="lq-btn" @click="handlers.onRestore()">{{ t.restore }}</button>
        <button type="button" class="lq-btn" @click="handlers.onPickNote()">
          <i class="fa-solid fa-crosshairs"></i> {{ t.pickNote }}
        </button>
        <span class="lq-spacer"></span>
        <span class="lq-stat-inline">{{ dialog.charStat }}</span>
      </div>
      <div class="lq-list">
        <div v-if="!dialog.charRows.length" class="lq-list-empty">{{ t.listEmptyTip }}</div>
        <div
          v-for="r in dialog.charRows"
          :key="r.idx"
          class="lq-item"
          :class="{ 'is-active': r.active }"
          :data-idx="r.idx"
          @click="handlers.onSelect(r.idx)"
        >
          <span class="lq-item-idx">{{ r.idx + 1 }}</span>
          <span class="lq-item-ch">{{ r.ch }}</span>
          <span class="lq-item-note">{{ r.noteLabel }}</span>
          <button type="button" class="lq-step" data-dir="-1" :title="t.stepPrev" @click.stop="handlers.onStep(r.idx, -1)">−</button>
          <button type="button" class="lq-step" data-dir="1" :title="t.stepNext" @click.stop="handlers.onStep(r.idx, 1)">+</button>
        </div>
      </div>
      <div class="lq-hint">{{ t.alignHint }}</div>
    </div>

    <template #actions>
      <button class="popup-btn popup-btn-cancel" @click="handlers.onCancel()">{{ t.cancel }}</button>
      <button ref="writeBtn" class="popup-btn popup-btn-primary" @click="handlers.onWrite()">{{ t.write }}</button>
    </template>
  </AppDialogShell>
</template>

<script setup>
import { onMounted, ref } from 'vue';
import AppDialogShell from './AppDialogShell.vue';

const props = defineProps({ dialog: { type: Object, required: true } });

const t = props.dialog.t;
const handlers = props.dialog.handlers;
const tab = ref(props.dialog.tab);
const writeBtn = ref(null);

function setTab(next) {
  tab.value = next === 'char' ? 'char' : 'lrc';
  props.dialog.tab = tab.value;
  handlers.onTab(tab.value);
}

onMounted(() => {
  setTimeout(() => {
    // 与原实现一致: 打开后把焦点放进当前页签的输入框
    const el = document.querySelector('.lq-panel[data-panel="' + tab.value + '"] .lq-textarea');
    if (el) el.focus();
    else if (writeBtn.value) writeBtn.value.focus();
  }, 50);
});
</script>
