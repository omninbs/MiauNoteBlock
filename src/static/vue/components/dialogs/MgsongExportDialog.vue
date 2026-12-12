<template>
  <!--
    MusicGroove 曲谱导出向导
    表单、校验结果与摘要在模板里声明; 波形 canvas、BGM 解码、试听与导出全部留在原生侧,
    组件挂载后把画布与滚动条节点交给原生逻辑接管, 保证绘制与拖动行为与迁移前一致。
  -->
  <AppDialogShell
    :title="t.title"
    :icon="t.icon"
    :max-width="760"
    max-height="90vh"
    :preline="false"
    @cancel="handlers.onClose()"
  >
    <div class="mg-scroll">
      <!-- 文件名 -->
      <div class="mg-row" style="margin-top:0;">
        <span class="mg-label">{{ t.fileName }}</span>
        <input :value="nameText" type="text" class="mg-input mg-grow" @input="handlers.onNameInput($event.target.value)" />
      </div>

      <!-- 音轨选择 -->
      <div class="mg-card">
        <div class="mg-card-h"><i class="fa-solid fa-layer-group"></i><span>{{ t.layerSection }}</span></div>
        <div class="mg-row">
          <span class="mg-label">{{ t.layerLabel }}</span>
          <select class="mg-input mg-grow" :value="layer" :disabled="layerDisabled" @change="handlers.onLayerChange($event.target.value)">
            <option v-for="o in layerOptions" :key="o.value" :value="String(o.value)">{{ o.label }}</option>
          </select>
        </div>
        <div class="mg-hint mg-mt6">{{ t.layerHint }}</div>
      </div>

      <!-- 曲谱速度 -->
      <div class="mg-card">
        <div class="mg-card-h"><i class="fa-solid fa-gauge-high"></i><span>{{ t.tpsSection }}</span></div>
        <div class="mg-row">
          <span class="mg-label">tps</span>
          <input
            class="mg-input"
            style="width:120px;"
            type="number"
            step="0.001"
            min="0.001"
            max="1000"
            :value="tps"
            @focus="handlers.onTpsFocus()"
            @input="handlers.onTpsInput($event.target.value)"
            @change="handlers.onTpsChange($event.target.value)"
          />
          <span class="mg-hint">{{ tpsMs }}</span>
          <button type="button" class="mg-btn mg-btn-accent" @click="handlers.onApplyBpm()">{{ t.applyBpm }}</button>
          <div class="mg-prec">
            <span class="mg-hint">{{ t.precision }}</span>
            <select class="mg-input" style="width:72px;padding:4px 6px;font-size:12px;" :value="precision" @change="handlers.onPrecisionChange($event.target.value)">
              <option value="1">1x</option>
              <option value="2">2x</option>
              <option value="4">4x</option>
              <option value="8">8x</option>
            </select>
          </div>
        </div>
        <div class="mg-row">
          <span class="mg-label">BPM</span>
          <input class="mg-input" style="width:100px;" type="number" step="0.1" min="1" :value="bpm" @change="handlers.onBpmChange($event.target.value)" />
          <span class="mg-hint">{{ bpmHint }}</span>
        </div>
        <div class="mg-hint mg-mt6">{{ tpsHint }}</div>
      </div>

      <!-- 背景音乐 -->
      <div class="mg-card">
        <div class="mg-card-h"><i class="fa-solid fa-music"></i><span>{{ t.bgmSection }}</span></div>
        <div class="mg-row">
          <button type="button" class="mg-btn" @click="bgmFileEl.click()">{{ t.pickOgg }}</button>
          <span class="mg-hint">{{ bgmName }}</span>
          <button v-show="bgmHasFile" type="button" class="mg-btn" @click="handlers.onBgmClear()">{{ t.clear }}</button>
          <input ref="bgmFileEl" type="file" accept=".ogg,audio/ogg" style="display:none;" @change="onBgmFileChange" />
        </div>

        <div class="mg-row">
          <label class="mg-check">
            <input type="checkbox" :checked="bgmInclude" :disabled="!bgmHasFile" @change="handlers.onBgmInclude($event.target.checked)" />
            <span>{{ t.includeBgm }}</span>
          </label>
          <div class="mg-gain">
            <span class="mg-hint">{{ t.gain }}</span>
            <input
              type="range"
              min="0"
              max="2"
              step="0.01"
              :value="gain"
              style="width:110px;accent-color:var(--accent-primary,#4aa3ff);"
              @input="handlers.onGainInput($event.target.value)"
            />
            <span class="mg-hint mg-gain-val">{{ gainText }}</span>
          </div>
        </div>

        <!-- 波形与裁剪 -->
        <div v-show="bgmHasFile" class="mg-wave">
          <div class="mg-row" style="margin-bottom:6px;">
            <button type="button" class="mg-btn" :title="t.zoomOut" @click="handlers.onZoomOut()">−</button>
            <button type="button" class="mg-btn" :title="t.zoomIn" @click="handlers.onZoomIn()">+</button>
            <button type="button" class="mg-btn" :title="t.zoomFitTitle" @click="handlers.onZoomFit()">{{ t.zoomFit }}</button>
            <span class="mg-hint" style="margin-left:auto;">{{ waveZoomInfo }}</span>
          </div>
          <canvas ref="canvasEl" class="mg-canvas"></canvas>
          <div ref="scrollEl" class="mg-scrollbar">
            <div ref="scrollWinEl" class="mg-scrollbar-win" :style="{ left: scrollLeft + '%', width: scrollWidth + '%' }"></div>
          </div>
          <div class="mg-row">
            <span class="mg-hint">{{ t.startMs }}</span>
            <input class="mg-input" style="width:92px;" type="number" step="1" min="0" :value="trimStart" @change="handlers.onStartChange($event.target.value)" />
            <span class="mg-hint">{{ t.endMs }}</span>
            <input class="mg-input" style="width:92px;" type="number" step="1" min="0" :value="trimEnd" @change="handlers.onEndChange($event.target.value)" />
            <button type="button" class="mg-btn" @click="handlers.onToggleSelectionPlay()">{{ playSelLabel }}</button>
            <span class="mg-hint" style="margin-left:auto;">{{ trimInfo }}</span>
          </div>
        </div>

        <!-- 试听对齐 -->
        <div class="mg-row">
          <span class="mg-hint">{{ t.offsetLabel }}</span>
          <input class="mg-input" style="width:90px;" type="number" step="1" min="0" :value="offsetMs" @input="handlers.onOffsetInput($event.target.value)" @change="handlers.onOffsetChange($event.target.value)" />
          <button type="button" class="mg-btn" @click="handlers.onPreview()">
            <i class="fa-solid" :class="previewing ? 'fa-stop' : 'fa-play'" style="margin-right:4px;"></i>{{ previewing ? t.stop : t.preview }}
          </button>
        </div>
        <div class="mg-hint mg-mt6">{{ t.previewHint }}</div>
      </div>

      <!-- 校验 -->
      <div class="mg-card">
        <div class="mg-card-h"><i class="fa-solid fa-shield-halved"></i><span>{{ t.checkSection }}</span></div>
        <div class="mg-lines">
          <div v-for="(l, i) in errorLines" :key="i" :style="{ color: l.color, paddingLeft: l.indent ? '8px' : '0', marginTop: l.gap ? '4px' : '0' }">{{ l.text }}</div>
        </div>
        <div v-show="fixVisible" class="mg-fix">
          <button type="button" class="mg-btn mg-btn-accent" @click="handlers.onFixHigh()">{{ t.fixHigh }}</button>
          <button type="button" class="mg-btn mg-btn-accent" @click="handlers.onFixLow()">{{ t.fixLow }}</button>
        </div>
      </div>

      <!-- 摘要 -->
      <div class="mg-card">
        <div class="mg-card-h"><i class="fa-solid fa-clipboard-list"></i><span>{{ t.summarySection }}</span></div>
        <div class="mg-lines">
          <div v-for="(s, i) in summaryLines" :key="i">{{ s }}</div>
        </div>
      </div>
    </div>

    <template #actions>
      <button
        ref="exportBtn"
        class="popup-btn popup-btn-primary"
        :disabled="exportDisabled || exporting"
        :style="exportDisabled ? 'opacity:0.55;cursor:not-allowed;' : ''"
        @click="handlers.onExport()"
      >
        <i class="fa-solid" :class="exporting ? 'fa-spinner fa-spin' : 'fa-download'" style="margin-right:5px;"></i>{{ exportLabel }}
      </button>
      <button class="popup-btn popup-btn-cancel" @click="handlers.onClose()">{{ t.close }}</button>
    </template>
  </AppDialogShell>
</template>

<script setup>
import { onMounted, ref } from 'vue';
import AppDialogShell from './AppDialogShell.vue';

const props = defineProps({ dialog: { type: Object, required: true } });

const t = props.dialog.t;
const handlers = props.dialog.handlers;

const canvasEl = ref(null);
const scrollEl = ref(null);
const scrollWinEl = ref(null);
const bgmFileEl = ref(null);
const exportBtn = ref(null);

function onBgmFileChange(e) {
  const file = e.target.files && e.target.files[0];
  e.target.value = '';
  if (file) handlers.onBgmFile(file);
}

onMounted(() => {
  // 波形绘制、拖动裁剪与滚动条拖动都由原生侧接管这几个节点
  handlers.onMounted({
    canvas: canvasEl.value,
    scroll: scrollEl.value,
    scrollWin: scrollWinEl.value,
  });
});
</script>

<style scoped>
.mg-scroll {
  max-height: 72vh;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
}
.mg-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-top: 10px;
}
.mg-label {
  font-size: 12px;
  color: var(--text-secondary, #aaa);
  min-width: 88px;
  flex-shrink: 0;
}
.mg-input {
  padding: 6px 8px;
  font-size: 13px;
  border: 1px solid var(--ctrl-stroke-default, #444);
  border-radius: var(--radius-sm, 6px);
  background: var(--ctrl-fill-default, #1c1c1c);
  color: var(--text-primary, #fff);
  box-sizing: border-box;
}
.mg-grow {
  flex: 1;
  min-width: 180px;
}
.mg-hint {
  font-size: 11px;
  color: var(--text-tertiary, #888);
  line-height: 1.5;
}
.mg-mt6 {
  margin-top: 6px;
}
.mg-btn {
  padding: 4px 10px;
  font-size: 11px;
  border: 1px solid var(--ctrl-stroke-default, #555);
  border-radius: var(--radius-sm, 6px);
  background: var(--ctrl-fill-default, #1c1c1c);
  color: var(--text-secondary, #aaa);
  cursor: pointer;
  white-space: nowrap;
}
.mg-btn-accent {
  border-color: var(--accent-primary, #4aa3ff);
  background: rgba(74, 163, 255, 0.12);
  color: var(--accent-primary, #4aa3ff);
}
.mg-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.mg-prec {
  display: flex;
  align-items: center;
  gap: 6px;
}
.mg-check {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--text-primary, #fff);
  cursor: pointer;
}
.mg-gain {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-left: auto;
}
.mg-gain-val {
  min-width: 34px;
}
.mg-card {
  margin-top: 10px;
  padding: 10px 12px;
  border: 1px solid var(--ctrl-stroke-default, #3a3a3a);
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.02);
}
.mg-card-h {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 500;
  color: var(--text-primary, #fff);
  margin-bottom: 2px;
}
.mg-card-h i {
  opacity: 0.7;
  font-size: 11px;
}
.mg-lines {
  font-size: 12px;
  line-height: 1.7;
  color: var(--text-secondary, #aaa);
  margin-top: 4px;
}
.mg-fix {
  display: flex;
  gap: 6px;
  margin-top: 8px;
}
.mg-wave {
  margin-top: 8px;
}
.mg-canvas {
  display: block;
  width: 100%;
  height: 118px;
  border: 1px solid var(--ctrl-stroke-default, #3a3a3a);
  border-radius: 6px;
  background: rgba(0, 0, 0, 0.35);
  cursor: ew-resize;
  touch-action: none;
}
.mg-scrollbar {
  position: relative;
  height: 12px;
  margin-top: 6px;
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.08);
  cursor: pointer;
  touch-action: none;
}
.mg-scrollbar-win {
  position: absolute;
  top: 0;
  height: 100%;
  border-radius: 6px;
  background: rgba(74, 163, 255, 0.45);
  border: 1px solid rgba(74, 163, 255, 0.9);
  box-sizing: border-box;
  cursor: grab;
}
</style>
