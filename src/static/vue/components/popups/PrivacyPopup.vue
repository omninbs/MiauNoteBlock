<template>
  <!--
    隐私声明弹窗 (Vue 静态外壳)
    结构与 id 与原 index.html 完全一致, 逻辑仍由原生模块驱动;
    Vue 只负责渲染, 模板保持静态, 避免与原生 DOM 操作互相覆盖。
  -->
  <Teleport to="body">
        <div class="privacy-popup-mask" id="privacy-popup-mask" style="display:none;position:fixed;inset:0;z-index:100300;background:rgba(0,0,0,0.6);align-items:center;justify-content:center;padding:16px;">
            <div class="privacy-popup">
                <h3 class="privacy-popup-title">隐私声明</h3>
                <p id="privacy-popup-message" class="privacy-popup-body">MiauNoteBlock 隐私政策

    本政策同时适用于同一份程序的两种使用方式：在浏览器中在线访问网页版，以及将程序打包为离线软件后在本地打开。程序在技术上无法区分这两种方式，因此采用统一政策；两者的数据处理差异已在文中分别说明。

    一、我们不收集的信息
    本程序没有账号、登录或注册功能，不会收集您的姓名、邮箱、手机号、身份证号、通讯录、位置、相册等个人信息，也不会要求您提供任何身份凭证。程序不会读取您设备上与编曲无关的文件。

    二、您在程序中打开与导出的文件
    您选择的 MIDI、NBS 等文件仅在您的设备上（浏览器内存）被读取与编辑，不会上传到我们的服务器；导出的 NBS、音频、作品包等文件在本地生成，由您自行保存。您的作品内容不会被我们获取或留存。

    三、本地存储
    为记住您的偏好，程序会在您的设备上使用浏览器本地存储：
    - localStorage：界面语言、外观与功能开关、上次会话的自动保存数据（含乐谱与歌词标注）；
    - IndexedDB：您导入的自定义音色音频，以及（如使用）MIDI 音色库缓存。
    上述数据只保存在本机，可通过清理浏览器数据或程序内相应功能随时删除。

    四、在线访问时的访问统计
    在线访问网页版时，页面集成了第三方匿名访问统计服务（analytics.xozet.com），用于了解整体使用情况。它记录的是不针对个人身份的数据，例如页面访问量与访客数、访问来源、浏览器与操作系统类型、屏幕尺寸、访问时间与停留时长。该统计不用于广告投放，也不用于识别、追踪或定位您的个人身份。该第三方脚本可能使用 Cookie 或设备本地标识来区分独立访客，其数据处理遵循服务提供方的隐私规则。

    五、外部资源与网络请求
    - 在线访问时，图标字体等前端资源由服务器启动时从公共 CDN 下载并缓存，页面从本站加载；仅当缓存失败时才回退到公共 CDN。
    - 若管理员配置了 MIDI 音色库下载地址，程序会在您选择下载时由浏览器直连下载该文件，并缓存到本机以便离线复用。
    - 打包为离线软件后，音色样本与主要脚本已内嵌在程序中，无网络时上述外部请求不会成功，程序仍可完整离线使用；若离线软件在联网环境中打开，其行为与在线访问一致（包括上述匿名访问统计）。

    六、数据安全与第三方共享
    我们不会出售您的数据，也不会将数据分享给第三方用于营销。除上述匿名访问统计与公共 CDN 外，本程序不会向其他外部服务发送您的数据。

    七、未成年人
    本程序不针对特定年龄群体设计，不会有意收集未成年人的个人信息。

    八、政策更新
    若本政策发生变化，我们会在程序内更新本说明内容，必要时会重新征得您的同意。

    九、联系方式
    如对本政策有任何疑问，可通过下方邮箱与我们联系：3451392772@qq.com</p>
                <div class="privacy-popup-links">
                    <a href="https://fontawesome.com" target="_blank" rel="noopener noreferrer">Font Awesome</a>
                    <a href="https://github.com/kevincennis/TinySynth" target="_blank" rel="noopener noreferrer">TinySynth</a>
                    <a href="https://github.com/Tonejs/Midi" target="_blank" rel="noopener noreferrer">@tonejs/midi</a>
                    <a href="mailto:3451392772@qq.com">3451392772@qq.com</a>
                </div>
                <label class="privacy-language-label" for="privacy-language">语言
                    <select id="privacy-language" class="settings-control" aria-label="语言">
                            <option value="zh-CN">🇨🇳 简体中文</option>
                            <option value="en-US">🇺🇸 English (United States)</option>
                            <option value="es-ES">🇪🇸 Español</option>
                            <option value="pt-BR">🇧🇷 Português (Brasil)</option>
                            <option value="ru-RU">🇷🇺 Русский</option>
                            <option value="de-DE">🇩🇪 Deutsch</option>
                            <option value="fr-FR">🇫🇷 Français</option>
                            <option value="ja-JP">🇯🇵 日本語</option>
                            <option value="ko-KR">🇰🇷 한국어</option>
                            <option value="id-ID">🇮🇩 Bahasa Indonesia</option>
                    </select>
                </label>
                <button class="popup-btn popup-btn-primary" id="privacy-popup-agree" style="display:block;margin:12px auto 0;">同意</button>
            </div>
        </div>
  </Teleport>
</template>
