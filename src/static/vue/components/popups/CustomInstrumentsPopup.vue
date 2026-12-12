<template>
  <!--
    自定义音色列表弹窗 (Vue 静态外壳)
    结构与 id 与原 index.html 完全一致, 逻辑仍由原生模块驱动;
    Vue 只负责渲染, 模板保持静态, 避免与原生 DOM 操作互相覆盖。
  -->
  <Teleport to="body">
        <div class="popup" id="custom-instruments-popup" style="display:none;">
            <div class="popup-content settings-dialog" style="width:600px;max-width:94vw;display:flex;flex-direction:column;">
                <div class="settings-header">
                    <i class="fa-solid fa-wave-square"></i>
                    <h4>自定义音色</h4>
                    <button class="settings-close-btn" id="custom-inst-close" title="关闭">&times;</button>
                </div>
                <div class="settings-body">
                    <div class="ci-topbar">
                        <button class="popup-btn popup-btn-primary" id="custom-inst-import" type="button">
                            <i class="fa-solid fa-file-import" style="margin-right:5px;"></i>导入音色
                        </button>
                        <button class="popup-btn" id="ci-backup-export" type="button" title="把全部自定义音色打包为 zip 备份，浏览器数据丢失后可通过「导入音色备份」恢复">
                            <i class="fa-solid fa-box-archive" style="margin-right:5px;"></i>导出音色备份
                        </button>
                        <button class="popup-btn" id="ci-backup-import" type="button" title="从备份 zip 恢复自定义音色（同名同内容自动跳过，重名异内容会提示处理）">
                            <i class="fa-solid fa-box-open" style="margin-right:5px;"></i>导入音色备份
                        </button>
                        <span class="ci-topbar-hint">把一段音频（如某个乐器/人声/音效采样）变成一个可演奏音色</span>
                    </div>
                    <input type="file" id="ci-file-input" class="ci-sr-file" accept="audio/*">
                    <input type="file" id="ci-backup-file-input" class="ci-sr-file" accept=".zip,application/zip">
                    <div id="custom-inst-list" class="ci-list"></div>
                    <div id="custom-inst-empty" class="ci-empty" style="display:none;">
                        <i class="fa-solid fa-wave-square" style="font-size:34px;color:var(--text-tertiary);margin-bottom:10px;display:block;"></i>
                        还没有自定义音色。点击「导入音色」添加第一个吧。
                    </div>
                </div>
            </div>
        </div>
  </Teleport>
</template>
