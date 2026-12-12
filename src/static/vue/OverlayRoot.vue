<template>
  <!--
    浮层根: 按原 index.html 的注册顺序排列, 让「后出现者在上」的层级语义与迁移前一致。
    顶栏、工具浮层等页面内组件直接渲染(不 Teleport), 弹窗类组件各自 Teleport 到 body。
  -->
  <EditorTabs />
  <Toolbar />
  <FunctionsMenu />
  <ToolbarMoreMenu />
  <!-- 以下组件与原 index.html 一样排在 #main-content 之后:
       它们是浮在画布之上的面板与浮层, 放到画布之前会被画布盖住 -->
  <Teleport to="#vue-overlay-bottom">
  <LyricsOverlay />
  <FileInputs />
  <MobileFab />
  <MobileToolSwitcher />
  <AssistPanel />
  <PerformanceCountdown />
  <WelcomeScreen />
  <LandscapeDrawer />
  <TimbreSlotMenu />

  <!-- 静态弹窗外壳 -->
  <SettingsPopup />
  <TempoPopup />
  <AboutPopup />
  <OctavePopup />
  <PerformanceSetupPopup />
  <CustomInstrumentsPopup />
  <CustomInstFixPopup />
  <CustomInstInfoPopup />
  <MidiImportPopup />
  <MidiSubstitutePopup />
  <TaskProgressPopup />
  <PrivacyPopup />
  <SegmentSplitPopup />
  <!-- 纹理选择器必须排在 SettingsPopup 之后: 它的 Teleport 目标是设置面板内的容器 -->
  <NoteTexturePicker />
  <InstrumentMenu />
  <FindPanel />
  <ToastHost />
  <CenterPoptip />
  <!-- 通用对话框: 后挂载者在上, 与 .popup 共用同一层级语义 -->
  <AppDialogHost />
  </Teleport>
</template>

<script setup>
import EditorTabs from './components/EditorTabs.vue';
import Toolbar from './components/Toolbar.vue';
import FunctionsMenu from './components/FunctionsMenu.vue';
import ToolbarMoreMenu from './components/ToolbarMoreMenu.vue';
import LyricsOverlay from './components/LyricsOverlay.vue';
import FileInputs from './components/FileInputs.vue';
import MobileFab from './components/MobileFab.vue';
import MobileToolSwitcher from './components/MobileToolSwitcher.vue';
import AssistPanel from './components/AssistPanel.vue';
import PerformanceCountdown from './components/PerformanceCountdown.vue';
import WelcomeScreen from './components/WelcomeScreen.vue';
import LandscapeDrawer from './components/LandscapeDrawer.vue';
import TimbreSlotMenu from './components/TimbreSlotMenu.vue';
import NoteTexturePicker from './components/NoteTexturePicker.vue';
import SettingsPopup from './components/popups/SettingsPopup.vue';
import TempoPopup from './components/popups/TempoPopup.vue';
import AboutPopup from './components/popups/AboutPopup.vue';
import OctavePopup from './components/popups/OctavePopup.vue';
import PerformanceSetupPopup from './components/popups/PerformanceSetupPopup.vue';
import CustomInstrumentsPopup from './components/popups/CustomInstrumentsPopup.vue';
import CustomInstFixPopup from './components/popups/CustomInstFixPopup.vue';
import CustomInstInfoPopup from './components/popups/CustomInstInfoPopup.vue';
import MidiImportPopup from './components/popups/MidiImportPopup.vue';
import MidiSubstitutePopup from './components/popups/MidiSubstitutePopup.vue';
import TaskProgressPopup from './components/popups/TaskProgressPopup.vue';
import PrivacyPopup from './components/popups/PrivacyPopup.vue';
import SegmentSplitPopup from './components/popups/SegmentSplitPopup.vue';
import InstrumentMenu from './components/InstrumentMenu.vue';
import FindPanel from './components/FindPanel.vue';
import ToastHost from './components/ToastHost.vue';
import CenterPoptip from './components/CenterPoptip.vue';
import AppDialogHost from './components/dialogs/AppDialogHost.vue';
</script>
