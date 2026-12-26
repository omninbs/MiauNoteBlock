/* MiauNoteBlock interface locale selection. Only the supported, well-formed locales are accepted. */
(function() {
    'use strict';

    var STORAGE_KEY = 'webnbs_language';
    var SUPPORTED = ['zh-CN', 'en-US', 'es-ES', 'pt-BR', 'ru-RU', 'de-DE', 'fr-FR', 'ja-JP', 'ko-KR', 'id-ID'];
    // Keep both the Chinese source and the last rendered value. UI state is
    // updated frequently (counts, device names, etc.), so a plain source string
    // would otherwise leave dynamic content stuck on an old translation.
    var sourceText = new WeakMap();
    var current;

    var TEXT = {
        'zh-CN': {
            page_title: 'MiauNoteBlock - Minecraft 音符盒编辑器', language: '语言', settings: '设置', about: '关于', functions: '功能',
            privacy_title: '隐私声明', privacy_message: '本服务仅在当前会话中临时处理您选择的 MIDI 或 NBS 文件。文件内容不会被永久保存，也不会收集个人隐私信息。',
            agree: '同意', feedback: '反馈邮箱', open_source: '开源库', update_notes: '更新日志', close: '关闭', file: '文件', keyboard_piano: '钢琴键盘', midi_import: 'MIDI 导入'
        },
        'en-US': {
            page_title: 'MiauNoteBlock - Minecraft Note Block Editor', language: 'Language', settings: 'Settings', about: 'About', functions: 'Tools',
            privacy_title: 'Privacy Notice', privacy_message: 'This service processes the MIDI or NBS file you choose only for the current session. File contents are not stored permanently and no personal data is collected.',
            agree: 'Agree', feedback: 'Feedback', open_source: 'Open-source libraries', update_notes: "What's new", close: 'Close', file: 'File', keyboard_piano: 'Piano keyboard', midi_import: 'Import MIDI'
        },
        'pt-BR': {
            page_title: 'MiauNoteBlock - Editor de Blocos de Nota do Minecraft', language: 'Idioma', settings: 'Configurações', about: 'Sobre', functions: 'Ferramentas',
            privacy_title: 'Aviso de privacidade', privacy_message: 'Este serviço processa o arquivo MIDI ou NBS escolhido apenas durante a sessão atual. O conteúdo não é armazenado permanentemente e nenhum dado pessoal é coletado.',
            agree: 'Concordo', feedback: 'Contato', open_source: 'Bibliotecas de código aberto', update_notes: 'Novidades', close: 'Fechar', file: 'Arquivo', keyboard_piano: 'Teclado de piano', midi_import: 'Importar MIDI'
        },
        'id-ID': {
            page_title: 'MiauNoteBlock - Editor Blok Nada Minecraft', language: 'Bahasa', settings: 'Pengaturan', about: 'Tentang', functions: 'Alat',
            privacy_title: 'Pemberitahuan privasi', privacy_message: 'Layanan ini memproses berkas MIDI atau NBS yang Anda pilih hanya selama sesi saat ini. Isi berkas tidak disimpan secara permanen dan data pribadi tidak dikumpulkan.',
            agree: 'Setuju', feedback: 'Umpan balik', open_source: 'Pustaka sumber terbuka', update_notes: 'Catatan pembaruan', close: 'Tutup', file: 'Berkas', keyboard_piano: 'Keyboard piano', midi_import: 'Impor MIDI'
        }
    };

    var UI_TEXT = {
        'en-US': {
            '文件': 'File', '速度': 'Tempo', '撤销': 'Undo', '重做': 'Redo', '设置': 'Settings', '关于': 'About', '功能': 'Tools',
            '撤销 (Ctrl+Z)': 'Undo (Ctrl+Z)', '重做 (Ctrl+Y)': 'Redo (Ctrl+Y)', '速度 (Tick/秒)': 'Tempo (ticks/sec)',
            '更多': 'More', '钢琴键盘': 'Piano keyboard', '使用键盘触发钢琴': 'Use computer keyboard as piano', '折叠音轨列表': 'Collapse track list',
            '默认工具 (D)': 'Default tool (D)', '选择工具 (S)': 'Selection tool (S)', '橡皮擦 (E)': 'Eraser (E)', '画笔 (B)': 'Brush (B)', '演奏模式 (P)': 'Performance mode (P)',
            '播放/暂停 (Space)': 'Play/Pause (Space)', '开始录制 (Space)': 'Start recording (Space)', '停止 (Esc)': 'Stop (Esc)', '选择乐器': 'Select instrument',
            '缩放精度': 'Scale precision', '音调偏移': 'Pitch shift', '延音填充': 'Sustain fill', '清除延音': 'Clear sustain', '上下起伏': 'Arpeggio motion',
            '转8度内': 'Fold to 2 octaves', '音域处理': 'Range processing', '清除空轨道': 'Remove empty tracks', '新建文件': 'New file', '打开文件': 'Open file',
            '保存': 'Save', '导出 NBS': 'Export NBS', '取消': 'Cancel', '导入': 'Import', '基本设置': 'Basic', '音轨': 'Tracks', '音色拟合': 'Timbre fitting',
            '读取音符力度': 'Read note velocity', '音符吸附': 'Note snap', '歌曲精度:': 'Song precision:', '拍子:': 'Beat:', '延音处理:': 'Sustain handling:', '移除无音符轨道': 'Remove empty tracks',
            '全选': 'Select all', '取消选择': 'Deselect', '复制': 'Copy', '剪切': 'Cut', '粘贴': 'Paste', '删除': 'Delete', '更改乐器': 'Change instrument', '更改音量': 'Change volume',
            '静音': 'Mute', '取消静音': 'Unmute', '独奏': 'Solo', '取消独奏': 'Unsolo', '删除音轨': 'Delete track', '上移轨道': 'Move track up', '下移轨道': 'Move track down', '音量:': 'Volume:',
            '打开文件': 'Open file', '新建文件': 'New file', '历史文件': 'History', '暂无历史文件': 'No saved files', '更多...': 'More...', '加载': 'Load', '重命名': 'Rename', '关闭': 'Close',
            '展开/折叠钢琴键盘': 'Show/hide piano keyboard', '设置小键盘弹奏音域': 'Set numpad playing range', '超出范围': 'Out of range', '音符:': 'Notes:', '位置:': 'Position:',
            '片段分割': 'Segment split', '分割重复片段': 'Split repeated segments', '合并相同轨道（音色可不同）': 'Merge identical tracks (instruments may differ)',
            '颗粒度': 'Granularity', '小（1 小节）': 'Small (1 bar)', '中（2 小节）': 'Medium (2 bars)', '大（4 小节）': 'Large (4 bars)',
            '对 NBS 数据处理可能效果很差': 'Results on NBS data may be poor', '开始分割': 'Start split'
        },
        'pt-BR': {
            '文件': 'Arquivo', '速度': 'Andamento', '撤销': 'Desfazer', '重做': 'Refazer', '设置': 'Configurações', '关于': 'Sobre', '功能': 'Ferramentas',
            '撤销 (Ctrl+Z)': 'Desfazer (Ctrl+Z)', '重做 (Ctrl+Y)': 'Refazer (Ctrl+Y)', '速度 (Tick/秒)': 'Andamento (ticks/s)',
            '更多': 'Mais', '钢琴键盘': 'Teclado de piano', '使用键盘触发钢琴': 'Usar o teclado do computador como piano', '折叠音轨列表': 'Recolher lista de faixas',
            '默认工具 (D)': 'Ferramenta padrão (D)', '选择工具 (S)': 'Ferramenta de seleção (S)', '橡皮擦 (E)': 'Borracha (E)', '画笔 (B)': 'Pincel (B)', '演奏模式 (P)': 'Modo de apresentação (P)',
            '播放/暂停 (Space)': 'Reproduzir/Pausar (Espaço)', '开始录制 (Space)': 'Iniciar gravação (Espaço)', '停止 (Esc)': 'Parar (Esc)', '选择乐器': 'Selecionar instrumento',
            '缩放精度': 'Escalar precisão', '音调偏移': 'Transpor tom', '延音填充': 'Preencher sustain', '清除延音': 'Limpar sustain', '上下起伏': 'Movimento de arpejo',
            '转8度内': 'Dobrar para 2 oitavas', '音域处理': 'Processar extensão', '清除空轨道': 'Remover faixas vazias', '新建文件': 'Novo arquivo', '打开文件': 'Abrir arquivo',
            '保存': 'Salvar', '导出 NBS': 'Exportar NBS', '取消': 'Cancelar', '导入': 'Importar', '基本设置': 'Básico', '音轨': 'Faixas', '音色拟合': 'Ajuste de timbre',
            '读取音符力度': 'Ler velocidade das notas', '音符吸附': 'Quantizar notas', '歌曲精度:': 'Precisão da música:', '拍子:': 'Divisão:', '延音处理:': 'Sustain:', '移除无音符音轨': 'Remover faixas vazias',
            '全选': 'Selecionar tudo', '取消选择': 'Desmarcar', '复制': 'Copiar', '剪切': 'Recortar', '粘贴': 'Colar', '删除': 'Excluir', '更改乐器': 'Alterar instrumento', '更改音量': 'Alterar volume',
            '静音': 'Silenciar', '取消静音': 'Ativar som', '独奏': 'Solo', '取消独奏': 'Cancelar solo', '删除音轨': 'Excluir faixa', '上移轨道': 'Mover faixa para cima', '下移轨道': 'Mover faixa para baixo', '音量:': 'Volume:',
            '打开文件': 'Abrir arquivo', '新建文件': 'Novo arquivo', '历史文件': 'Histórico', '暂无历史文件': 'Nenhum arquivo salvo', '更多...': 'Mais...', '加载': 'Carregar', '重命名': 'Renomear', '关闭': 'Fechar',
            '展开/折叠钢琴键盘': 'Mostrar/ocultar teclado de piano', '设置小键盘弹奏音域': 'Definir extensão do teclado numérico', '超出范围': 'Fora da extensão', '音符:': 'Notas:', '位置:': 'Posição:',
            '片段分割': 'Divisão de segmentos', '分割重复片段': 'Dividir segmentos repetidos', '合并相同轨道（音色可不同）': 'Mesclar faixas idênticas (instrumentos podem diferir)',
            '颗粒度': 'Granularidade', '小（1 小节）': 'Pequeno (1 compasso)', '中（2 小节）': 'Médio (2 compassos)', '大（4 小节）': 'Grande (4 compassos)',
            '对 NBS 数据处理可能效果很差': 'Os resultados em dados NBS podem ser ruins', '开始分割': 'Iniciar divisão'
        },
        'id-ID': {
            '文件': 'Berkas', '速度': 'Tempo', '撤销': 'Urungkan', '重做': 'Ulangi', '设置': 'Pengaturan', '关于': 'Tentang', '功能': 'Alat',
            '撤销 (Ctrl+Z)': 'Urungkan (Ctrl+Z)', '重做 (Ctrl+Y)': 'Ulangi (Ctrl+Y)', '速度 (Tick/秒)': 'Tempo (tick/detik)',
            '更多': 'Lainnya', '钢琴键盘': 'Keyboard piano', '使用键盘触发钢琴': 'Gunakan keyboard komputer sebagai piano', '折叠音轨列表': 'Ciutkan daftar trek',
            '默认工具 (D)': 'Alat bawaan (D)', '选择工具 (S)': 'Alat pilih (S)', '橡皮擦 (E)': 'Penghapus (E)', '画笔 (B)': 'Kuas (B)', '演奏模式 (P)': 'Mode pertunjukan (P)',
            '播放/暂停 (Space)': 'Putar/Jeda (Spasi)', '开始录制 (Space)': 'Mulai merekam (Spasi)', '停止 (Esc)': 'Berhenti (Esc)', '选择乐器': 'Pilih instrumen',
            '缩放精度': 'Skalakan presisi', '音调偏移': 'Geser nada', '延音填充': 'Isi sustain', '清除延音': 'Hapus sustain', '上下起伏': 'Gerak arpeggio',
            '转8度内': 'Lipat ke 2 oktaf', '音域处理': 'Proses rentang nada', '清除空轨道': 'Hapus trek kosong', '新建文件': 'Berkas baru', '打开文件': 'Buka berkas',
            '保存': 'Simpan', '导出 NBS': 'Ekspor NBS', '取消': 'Batal', '导入': 'Impor', '基本设置': 'Dasar', '音轨': 'Trek', '音色拟合': 'Pencocokan timbre',
            '读取音符力度': 'Baca velocity not', '音符吸附': 'Kuantisasi not', '歌曲精度:': 'Presisi lagu:', '拍子:': 'Ketukan:', '延音处理:': 'Sustain:', '移除无音符音轨': 'Hapus trek kosong',
            '全选': 'Pilih semua', '取消选择': 'Batalkan pilihan', '复制': 'Salin', '剪切': 'Potong', '粘贴': 'Tempel', '删除': 'Hapus', '更改乐器': 'Ubah instrumen', '更改音量': 'Ubah volume',
            '静音': 'Bisukan', '取消静音': 'Bunyikan', '独奏': 'Solo', '取消独奏': 'Batalkan solo', '删除音轨': 'Hapus trek', '上移轨道': 'Naikkan trek', '下移轨道': 'Turunkan trek', '音量:': 'Volume:',
            '打开文件': 'Buka berkas', '新建文件': 'Berkas baru', '历史文件': 'Riwayat', '暂无历史文件': 'Belum ada berkas tersimpan', '更多...': 'Lainnya...', '加载': 'Muat', '重命名': 'Ubah nama', '关闭': 'Tutup',
            '展开/折叠钢琴键盘': 'Tampilkan/sembunyikan keyboard piano', '设置小键盘弹奏音域': 'Atur jangkauan keypad numerik', '超出范围': 'Di luar jangkauan', '音符:': 'Not:', '位置:': 'Posisi:',
            '片段分割': 'Pemisahan segmen', '分割重复片段': 'Pisahkan segmen berulang', '合并相同轨道（音色可不同）': 'Gabungkan trek serupa (instrumen boleh beda)',
            '颗粒度': 'Granularitas', '小（1 小节）': 'Kecil (1 bar)', '中（2 小节）': 'Sedang (2 bar)', '大（4 小节）': 'Besar (4 bar)',
            '对 NBS 数据处理可能效果很差': 'Hasil pada data NBS mungkin buruk', '开始分割': 'Mulai pisahkan'
        }
    };

    // 三视图 (NBS / 分段 / 钢琴窗) 文案: 其它语言缺省时回退英文
    Object.assign(UI_TEXT['en-US'], {
        '钢琴窗': 'Piano roll', '整曲': 'Whole song', '无片段': 'No segments',
        '选择片段': 'Select segment', '选择轨道': 'Select track', '层': 'Layer',
        '打开钢琴窗视图，直接编辑整曲': 'Open the piano roll view and edit the whole song'
    });

    // 启动加载层文案 (index.html 的 BootProgress 在 i18n 就绪后调用 t())
    Object.assign(UI_TEXT['en-US'], {
        '准备资源': 'Preparing resources',
        '加载核心数据': 'Loading core data',
        '加载语言包': 'Loading languages',
        '加载音频引擎': 'Loading audio engine',
        '加载渲染引擎': 'Loading render engine',
        '加载编辑器核心': 'Loading editor core',
        '加载编辑功能': 'Loading editing features',
        '加载移动端与文件': 'Loading mobile and file features',
        '加载导出与桥接': 'Loading export and bridges',
        '加载界面': 'Loading interface',
        '加载界面组件': 'Loading interface components',
        '正在初始化界面': 'Initialising interface',
        '准备完成': 'Ready'
    });

    // 片段浮动钢琴卷帘窗口 (segment_piano_window.js) 文案
    Object.assign(UI_TEXT['en-US'], {
        '片段轨道': 'Segment track', '同步主窗口': 'Sync main view',
        'Alt + 滚轮切换重叠音符': 'Alt + wheel to switch overlapping notes',
        '最小化': 'Minimize', '最大化': 'Maximize', '力度': 'Velocity',
        '1/2 小节': '1/2 bar', '1 小节': '1 bar', '播放模式': 'Playback mode', '网格吸附': 'Grid snap',
        '选择 (S)': 'Select (S)', '画笔 (B)': 'Brush (B)', '橡皮擦 (E)': 'Eraser (E)'
    });
    Object.assign(UI_TEXT['pt-BR'], {
        '片段轨道': 'Faixa de segmento', '同步主窗口': 'Sincronizar janela principal',
        'Alt + 滚轮切换重叠音符': 'Alt + rodinha para alternar notas sobrepostas',
        '最小化': 'Minimizar', '最大化': 'Maximizar', '力度': 'Velocidade',
        '1/2 小节': '1/2 compasso', '1 小节': '1 compasso', '播放模式': 'Modo de reprodução', '网格吸附': 'Ajuste à grade',
        '选择 (S)': 'Selecionar (S)', '画笔 (B)': 'Pincel (B)', '橡皮擦 (E)': 'Borracha (E)'
    });
    Object.assign(UI_TEXT['id-ID'], {
        '片段轨道': 'Trek segmen', '同步主窗口': 'Sinkron jendela utama',
        'Alt + 滚轮切换重叠音符': 'Alt + roda untuk ganti not bertumpuk',
        '最小化': 'Perkecil', '最大化': 'Perbesar', '力度': 'Velocity',
        '1/2 小节': '1/2 bar', '1 小节': '1 bar', '播放模式': 'Mode pemutaran', '网格吸附': 'Snap kisi',
        '选择 (S)': 'Pilih (S)', '画笔 (B)': 'Kuas (B)', '橡皮擦 (E)': 'Penghapus (E)'
    });

    // 钢琴窗「只看当前乐器」开关
    Object.assign(UI_TEXT['en-US'], {
        '只看当前乐器': 'Only current instrument', '显示所有乐器': 'Show all instruments'
    });
    Object.assign(UI_TEXT['pt-BR'], {
        '只看当前乐器': 'Somente o instrumento atual', '显示所有乐器': 'Mostrar todos os instrumentos'
    });
    Object.assign(UI_TEXT['id-ID'], {
        '只看当前乐器': 'Hanya instrumen saat ini', '显示所有乐器': 'Tampilkan semua instrumen'
    });

    // 自动音域转换模式 (所有钢琴卷帘共用)
    Object.assign(UI_TEXT['en-US'], {
        '自动音域转换': 'Auto range conversion',
        '自动音域转换：超出 Minecraft 标准音域时自动切换音色并调整音高': 'Auto range conversion: switch timbre and adjust pitch automatically when outside the Minecraft standard range'
    });
    Object.assign(UI_TEXT['pt-BR'], {
        '自动音域转换': 'Conversão automática de faixa',
        '自动音域转换：超出 Minecraft 标准音域时自动切换音色并调整音高': 'Conversão automática de faixa: troca o timbre e ajusta a altura automaticamente fora da faixa padrão do Minecraft'
    });
    Object.assign(UI_TEXT['id-ID'], {
        '自动音域转换': 'Konversi rentang otomatis',
        '自动音域转换：超出 Minecraft 标准音域时自动切换音色并调整音高': 'Konversi rentang otomatis: ganti timbre dan sesuaikan nada secara otomatis di luar rentang standar Minecraft'
    });

    // 其它语言的词条必须等 addLocale 建好字典后再补, 否则会静默丢失


    // Shared editor vocabulary used by settings, import dialogs, context menus and
    // dynamically-created controls. Keeping it here lets MutationObserver translate
    // UI added after the initial page load as well.
    Object.assign(UI_TEXT['en-US'], {
        '平滑翻页 (播放头居中)': 'Smooth follow (center playhead)', '音符播放高亮动画': 'Note playback highlight', '录制时显示音符动画 (关闭可提升录制性能)': 'Show note animation while recording',
        '音效优化 (混响/立体声)': 'Audio enhancement (reverb/stereo)', 'NBS 导出版本:': 'NBS export version:', '含铜号角乐器时自动 V6': 'Use V6 automatically for copper horn instruments',
        '关于 MiauNoteBlock': 'About MiauNoteBlock', '服务器提供者:': 'Server provider:', '调节速度': 'Adjust tempo', '基于 Web 的 Minecraft 音符盒编辑器': 'A web-based Minecraft note block editor',
        '支持 NBS 格式导入/导出, MIDI 导入, 钢琴卷帘编辑': 'Supports NBS import/export, MIDI import, and piano-roll editing', '版本:': 'Version:', '开发者:': 'Developer:', '反馈邮箱:': 'Feedback:',
        '演奏模式设置': 'Performance mode settings', '节拍器:': 'Metronome:', '启用': 'Enable', '延音录制': 'Sustain recording', '外部 MIDI 设备输入': 'External MIDI input', '未连接': 'Not connected',
        '开始演奏': 'Start performance', '文件:': 'File:', '类型:': 'Type:', '时长:': 'Duration:', '轨道:': 'Tracks:', '基本设置': 'Basic', '通道映射': 'Channel mapping',
        '打击乐': 'Percussion', '通道': 'Channel', '音色': 'Timbre', 'NBS 乐器': 'NBS instrument', '偏移前音域': 'Range before shift', '偏移后音域': 'Range after shift',
        '八度': 'Octave', '音调': 'Pitch', '试听': 'Preview', '名称': 'Name', '事件': 'Events', '预览': 'Preview', '旋律': 'Melody', '乐器': 'Instrument',
        'MIDI 音符': 'MIDI note', 'NBS 音高': 'NBS pitch', '音色槽 1': 'Timbre slot 1', '音色槽 2': 'Timbre slot 2', '音色槽 3': 'Timbre slot 3',
        '移除无音符轨道': 'Remove empty tracks', '自动命名轨道': 'Auto-name tracks', '命名依据:': 'Naming based on:', '通道号': 'Channel number', '音色名': 'Patch name',
        '音域处理:': 'Range processing:', '不启用': 'Disabled', '单独音符归一法': 'Per-note normalization',
        '整体八度偏移法': 'Whole-track octave shift', '整体音调偏移法': 'Whole-track chromatic shift', '优先大调': 'Prefer major', '优先小调': 'Prefer minor',
        '启用智能音色替代': 'Enable smart timbre substitution', '启用溢出强制归位 (Fallback)': 'Force fold overflow (fallback)', '音色替代': 'Timbre substitution',
        '选择轨道': 'Select tracks', '记住以上设置': 'Remember these settings', '音色替代设置': 'Timbre substitution settings', '应用音轨': 'Apply to tracks',
        '音色替代配置': 'Substitution configuration', '高音替代': 'High-note substitute', '低音替代': 'Low-note substitute', '恢复默认': 'Restore defaults', '应用': 'Apply',
        '竖琴': 'Harp', '低音提琴': 'Double bass', '大鼓': 'Bass drum', '小鼓': 'Snare drum', '击打声': 'Click', '吉他': 'Guitar', '长笛': 'Flute', '钟琴': 'Bell',
        '风铃': 'Chime', '木琴': 'Xylophone', '铁木琴': 'Iron xylophone', '牛铃': 'Cow bell', '迪吉里杜管': 'Didgeridoo', '芯片音': 'Bit', '班卓琴': 'Banjo',
        '电钢琴': 'Pling', '铜号角': 'Copper Horn', '斑驳的铜号角': 'Exposed Copper Horn', '锈蚀的铜号角': 'Weathered Copper Horn', '氧化的铜号角': 'Oxidized Copper Horn', '无': 'None'
    });
    Object.assign(UI_TEXT['pt-BR'], {
        '平滑翻页 (播放头居中)': 'Rolagem suave (cabeçote central)', '音符播放高亮动画': 'Destaque de nota ao tocar', '录制时显示音符动画 (关闭可提升录制性能)': 'Mostrar animação de notas ao gravar',
        '音效优化 (混响/立体声)': 'Aprimoramento de áudio (reverberação/estéreo)', 'NBS 导出版本:': 'Versão de exportação NBS:', '含铜号角乐器时自动 V6': 'Usar V6 automaticamente com instrumentos de trompa de cobre',
        '关于 MiauNoteBlock': 'Sobre o MiauNoteBlock', '服务器提供者:': 'Provedor do servidor:', '调节速度': 'Ajustar andamento', '基于 Web 的 Minecraft 音符盒编辑器': 'Editor web de blocos de nota do Minecraft',
        '支持 NBS 格式导入/导出, MIDI 导入, 钢琴卷帘编辑': 'Compatível com importação/exportação NBS, MIDI e editor piano roll', '版本:': 'Versão:', '开发者:': 'Desenvolvedor:', '反馈邮箱:': 'Contato:',
        '演奏模式设置': 'Configurações do modo de apresentação', '节拍器:': 'Metrônomo:', '启用': 'Ativar', '延音录制': 'Gravação de sustain', '外部 MIDI 设备输入': 'Entrada MIDI externa', '未连接': 'Desconectado',
        '开始演奏': 'Iniciar apresentação', '文件:': 'Arquivo:', '类型:': 'Tipo:', '时长:': 'Duração:', '轨道:': 'Faixas:', '通道映射': 'Mapeamento de canais',
        '打击乐': 'Percussão', '通道': 'Canal', '音色': 'Timbre', 'NBS 乐器': 'Instrumento NBS', '偏移前音域': 'Extensão antes do ajuste', '偏移后音域': 'Extensão após o ajuste',
        '八度': 'Oitava', '音调': 'Tom', '试听': 'Ouvir', '名称': 'Nome', '事件': 'Eventos', '预览': 'Prévia', '旋律': 'Melodia', '乐器': 'Instrumento',
        'MIDI 音符': 'Nota MIDI', 'NBS 音高': 'Tom NBS', '音色槽 1': 'Slot de timbre 1', '音色槽 2': 'Slot de timbre 2', '音色槽 3': 'Slot de timbre 3',
        '移除无音符轨道': 'Remover faixas sem notas', '自动命名轨道': 'Nomear faixas automaticamente', '命名依据:': 'Nomear por:', '通道号': 'Número do canal', '音色名': 'Nome do timbre',
        '音域处理:': 'Processamento de extensão:', '不启用': 'Desativado', '单独音符归一法': 'Normalização por nota',
        '整体八度偏移法': 'Deslocamento de oitava por faixa', '整体音调偏移法': 'Transposição cromática por faixa', '优先大调': 'Priorizar maior', '优先小调': 'Priorizar menor',
        '启用智能音色替代': 'Ativar substituição inteligente de timbre', '启用溢出强制归位 (Fallback)': 'Dobrar excedentes à força (reserva)', '音色替代': 'Substituição de timbre',
        '选择轨道': 'Selecionar faixas', '记住以上设置': 'Lembrar configurações', '音色替代设置': 'Configurações de substituição', '应用音轨': 'Aplicar às faixas',
        '音色替代配置': 'Configuração de substituição', '高音替代': 'Substituto agudo', '低音替代': 'Substituto grave', '恢复默认': 'Restaurar padrão', '应用': 'Aplicar',
        '竖琴': 'Harpa', '低音提琴': 'Contrabaixo', '大鼓': 'Bumbo', '小鼓': 'Caixa', '击打声': 'Clique', '吉他': 'Guitarra', '长笛': 'Flauta', '钟琴': 'Sino',
        '风铃': 'Carrilhão', '木琴': 'Xilofone', '铁木琴': 'Xilofone de ferro', '牛铃': 'Chocalho de vaca', '迪吉里杜管': 'Didgeridoo', '芯片音': 'Bit', '班卓琴': 'Banjo',
        '电钢琴': 'Pling', '铜号角': 'Trompa de cobre', '斑驳的铜号角': 'Trompa de cobre exposta', '锈蚀的铜号角': 'Trompa de cobre desgastada', '氧化的铜号角': 'Trompa de cobre oxidada', '无': 'Nenhum'
    });
    Object.assign(UI_TEXT['id-ID'], {
        '平滑翻页 (播放头居中)': 'Gulir halus (kepala putar di tengah)', '音符播放高亮动画': 'Sorotan not saat dimainkan', '录制时显示音符动画 (关闭可提升录制性能)': 'Tampilkan animasi not saat merekam',
        '音效优化 (混响/立体声)': 'Penyempurnaan audio (reverb/stereo)', 'NBS 导出版本:': 'Versi ekspor NBS:', '含铜号角乐器时自动 V6': 'Gunakan V6 otomatis untuk instrumen terompet tembaga',
        '关于 MiauNoteBlock': 'Tentang MiauNoteBlock', '服务器提供者:': 'Penyedia server:', '调节速度': 'Atur tempo', '基于 Web 的 Minecraft 音符盒编辑器': 'Editor blok nada Minecraft berbasis web',
        '支持 NBS 格式导入/导出, MIDI 导入, 钢琴卷帘编辑': 'Mendukung impor/ekspor NBS, impor MIDI, dan editor piano roll', '版本:': 'Versi:', '开发者:': 'Pengembang:', '反馈邮箱:': 'Umpan balik:',
        '演奏模式设置': 'Pengaturan mode pertunjukan', '节拍器:': 'Metronom:', '启用': 'Aktifkan', '延音录制': 'Rekam sustain', '外部 MIDI 设备输入': 'Input MIDI eksternal', '未连接': 'Tidak terhubung',
        '开始演奏': 'Mulai pertunjukan', '文件:': 'Berkas:', '类型:': 'Jenis:', '时长:': 'Durasi:', '轨道:': 'Trek:', '通道映射': 'Pemetaan kanal',
        '打击乐': 'Perkusi', '通道': 'Kanal', '音色': 'Timbre', 'NBS 乐器': 'Instrumen NBS', '偏移前音域': 'Rentang sebelum pergeseran', '偏移后音域': 'Rentang setelah pergeseran',
        '八度': 'Oktaf', '音调': 'Nada', '试听': 'Pratinjau', '名称': 'Nama', '事件': 'Peristiwa', '预览': 'Pratinjau', '旋律': 'Melodi', '乐器': 'Instrumen',
        'MIDI 音符': 'Not MIDI', 'NBS 音高': 'Nada NBS', '音色槽 1': 'Slot timbre 1', '音色槽 2': 'Slot timbre 2', '音色槽 3': 'Slot timbre 3',
        '移除无音符轨道': 'Hapus trek tanpa not', '自动命名轨道': 'Namai trek otomatis', '命名依据:': 'Dasar penamaan:', '通道号': 'Nomor kanal', '音色名': 'Nama timbre',
        '音域处理:': 'Pemrosesan rentang:', '不启用': 'Nonaktif', '单独音符归一法': 'Normalisasi per not',
        '整体八度偏移法': 'Geser oktaf per trek', '整体音调偏移法': 'Geser kromatik per trek', '优先大调': 'Prioritaskan mayor', '优先小调': 'Prioritaskan minor',
        '启用智能音色替代': 'Aktifkan penggantian timbre cerdas', '启用溢出强制归位 (Fallback)': 'Paksa lipat nada berlebih (cadangan)', '音色替代': 'Penggantian timbre',
        '选择轨道': 'Pilih trek', '记住以上设置': 'Ingat pengaturan', '音色替代设置': 'Pengaturan penggantian timbre', '应用音轨': 'Terapkan ke trek',
        '音色替代配置': 'Konfigurasi penggantian', '高音替代': 'Pengganti nada tinggi', '低音替代': 'Pengganti nada rendah', '恢复默认': 'Pulihkan bawaan', '应用': 'Terapkan',
        '竖琴': 'Harpa', '低音提琴': 'Kontrabas', '大鼓': 'Drum bas', '小鼓': 'Snare', '击打声': 'Klik', '吉他': 'Gitar', '长笛': 'Seruling', '钟琴': 'Lonceng',
        '风铃': 'Chime', '木琴': 'Xilofon', '铁木琴': 'Xilofon besi', '牛铃': 'Lonceng sapi', '迪吉里杜管': 'Didgeridoo', '芯片音': 'Bit', '班卓琴': 'Banjo',
        '电钢琴': 'Pling', '铜号角': 'Terompet Tembaga', '斑驳的铜号角': 'Terompet Tembaga Terpapar', '锈蚀的铜号角': 'Terompet Tembaga Lapuk', '氧化的铜号角': 'Terompet Tembaga Teroksidasi', '无': 'Tidak ada'
    });

    // Shared commands, menus and popovers. These strings are generated at runtime
    // by the editor, so they cannot rely on static HTML translation alone.
    Object.assign(UI_TEXT['en-US'], {
        '提示': 'Notice', '确认': 'Confirm', '输入': 'Input', '确定': 'OK', '导出': 'Export', '文件名:': 'File name:', '请输入文件名': 'Enter a file name',
        '作者和介绍 (可选)': 'Author and description (optional)', '作者:': 'Author:', '作者名 (可选)': 'Author name (optional)', '介绍:': 'Description:', '歌曲介绍 (可选)': 'Song description (optional)',
        '点击重命名音轨': 'Rename track', '选择这一轨的全部音符': 'Select all notes in this track', '拖动调整音轨顺序': 'Drag to reorder tracks', '删除这一条音轨': 'Delete this track',
        '设置音量': 'Set volume', '静音这一条音轨': 'Mute this track', '只试听这一条音轨': 'Solo this track', '添加新音轨': 'Add track', '更多音轨操作': 'More track actions',
        '展开音轨信息栏': 'Expand track panel', '折叠音轨信息栏': 'Collapse track panel', '展开/折叠钢琴键盘': 'Show/hide piano keyboard', '设置小键盘弹奏音域': 'Set numpad playing range',
        '弹奏音域设置': 'Playing range settings', '字母键盘': 'Letter keyboard', '小键盘': 'Numeric keypad', '八度偏移': 'Octave shift', '半音偏移': 'Semitone shift', '重置': 'Reset',
        '打开文件': 'Open file', '新建文件': 'New file', '历史文件': 'History', '暂无历史文件': 'No saved files', '更多...': 'More...',
        '修改音量': 'Change volume', '输入音量 (0-100):': 'Enter volume (0-100):', '删除轨道': 'Delete track', '上移轨道': 'Move track up', '下移轨道': 'Move track down',
        '请在画布中点击选择要录制的音轨': 'Click a track row on the canvas to select it for recording', '请先在画布中点击选择要录制的音轨！': 'Select a track row on the canvas before recording.',
        '浏览器不支持 MIDI 设备': 'This browser does not support MIDI devices', 'MIDI 设备访问被拒绝': 'MIDI device access was denied', '未检测到 MIDI 设备': 'No MIDI device detected',
        '停止录制': 'Stop recording', '开始演奏录制': 'Start performance recording', '播放/暂停试听': 'Play/pause preview', '平滑翻页: 开启': 'Smooth follow: on', '平滑翻页: 关闭': 'Smooth follow: off',
        '缩放精度': 'Scale precision', '将所有音符的时间位置 (tick) 按比例缩放：': 'Scale every note time position (tick) by a factor:', '选择缩放倍数：': 'Choose a scale factor:',
        '高级选项 · 奇数缩放': 'Advanced · odd scaling', '奇数缩放会让音符偏离节拍网格，节奏会对不齐。': 'Odd scaling pushes notes off the beat grid, so the rhythm will fall out of alignment.',
        '奇数缩放会让音符偏离节拍网格，节奏可能对不齐。是否继续？': 'Odd scaling pushes notes off the beat grid, so the rhythm may fall out of alignment. Continue?', '仍然应用': 'Apply anyway',
        '音符吸附': 'Note snap', '将音符吸附到最近的网格线上。': 'Snap notes to the nearest grid line.', '选择范围：': 'Choose scope:', '全部音符': 'All notes', '当前轨道': 'Current track', '选中音符': 'Selected notes', '选择拍子：': 'Choose beat:',
        '音调偏移': 'Pitch shift', '偏移方式:': 'Shift mode:', '按音调': 'Semitones', '按八度': 'Octaves', '偏移量:': 'Shift amount:', '正=向上, 负=向下': 'Positive = up, negative = down',
        '延音填充': 'Sustain fill', '清除延音': 'Clear sustain', '上下起伏': 'Arpeggio motion', '转8度内': 'Fold to 2 octaves',
        '当前没有音符，无法缩放': 'There are no notes to scale', '当前没有音符': 'There are no notes', '没有选中任何音符': 'No notes are selected', '没有需要吸附的音符': 'There are no notes to snap',
        '没有空轨可清除': 'There are no empty tracks to remove', '清除空轨': 'Remove empty tracks', '至少保留一条音轨。': 'Keep at least one track.',
        '未检测到旋律通道': 'No melodic channels detected', '未检测到打击乐音符': 'No percussion notes detected', '暂无 MIDI 音轨数据': 'No MIDI track data available',
        '加载': 'Load', '保存成功': 'Saved successfully', '警告': 'Warning', '保存': 'Save', '加载失败': 'Load failed', '导出失败': 'Export failed', '没有可导出的歌曲': 'There is no song to export',
        '演奏模式': 'Performance mode', '关闭': 'Close', '知道了': 'Got it', '应用': 'Apply'
        , '音轨': 'Track', '名称': 'Name', '乐器': 'Instrument', '音量': 'Volume', '声像': 'Pan', '混响': 'Reverb', '淡入': 'Fade in', '淡出': 'Fade out',
        '打开钢琴卷帘': 'Open piano roll', '复制片段': 'Duplicate clip', '删除片段': 'Delete clip', '回到开头': 'Back to start', '菜单': 'Menu',
        '音符超出范围': 'Notes out of range', '部分音符超出了 Minecraft 标准音域 (F#3 ~ F#5):': 'Some notes are outside the Minecraft standard range (F#3-F#5):',
        '超出范围的音符在 Minecraft 中播放可能音色异常。你可以在"功能"菜单中使用"转8度内"修正。': 'Notes outside the range may use an incorrect timbre in Minecraft. Use "Fold to 2 octaves" in Tools to correct them.',
        '按住琴键会按持续时长补齐音符': 'Holding a piano key fills notes for its duration', '提示: 在画布中点击音轨行可选择/取消选择，可多选': 'Tip: click track rows on the canvas to select or deselect them; multiple tracks are supported.',
        '勾选后可连接外部 MIDI 键盘/架子鼓进行输入': 'Enable this to use an external MIDI keyboard or drum pad.', '不保留': 'Do not keep', '全部保留': 'Keep all', '按轨道选择': 'Choose tracks',
        '选择需要应用音色替代的 MIDI 音轨。未选中的音轨中超出音域的音符将保留原状。右侧迷你图为该轨道音符预览（Y=音高，X=时间），点击可从该位置开始试听。': 'Choose MIDI tracks for timbre substitution. Out-of-range notes in unselected tracks stay unchanged. The mini roll previews pitch (Y) over time (X); click it to preview from that point.',
        '自定义主题色': 'Custom accent', '自定义': 'Custom', '选择颜色': 'Choose color', '轨道颜色': 'Track color',
        '十六进制': 'Hex', '色相': 'Hue', '饱和度': 'Saturation', '亮度': 'Lightness', '音色颜色': 'Timbre color',
        '为每个 NBS 音色配置高音/低音替代乐器。超出 MC 音域 (F#3~F#5) 的音符将切换到替代音色并使用等音高换算，保证实际播放音高不变。点击音色槽打开菜单试听当前音色，选择新音色后也会立即试听。': 'Configure high and low substitutes for each NBS timbre. Notes outside F#3-F#5 use an equivalent-pitch substitute so their actual pitch remains unchanged. Click a slot to preview and choose an instrument.',
        '目标为 Minecraft 原版音符盒标准音域 F#3-F#5。先应用偏移，再尝试音色替代，最后可选择强制归位。': 'Targets the Minecraft note-block range F#3-F#5. It shifts first, then tries timbre substitution, then can force-fold remaining notes.',
        '偏移转换': 'Pitch conversion', '同分偏移': 'Tie-break shift', '启用音色替代': 'Enable timbre substitution', '强制转音域内': 'Force fold into range', '全部': 'All', '不启用': 'Disabled', '单独音符归一法': 'Per-note normalization', '整体八度偏移法': 'Whole-track octave shift', '整体音调偏移法': 'Whole-track chromatic shift'
    });
    Object.assign(UI_TEXT['pt-BR'], {
        '提示': 'Aviso', '确认': 'Confirmar', '输入': 'Entrada', '确定': 'OK', '导出': 'Exportar', '文件名:': 'Nome do arquivo:', '请输入文件名': 'Digite um nome de arquivo',
        '作者和介绍 (可选)': 'Autor e descrição (opcional)', '作者:': 'Autor:', '作者名 (可选)': 'Nome do autor (opcional)', '介绍:': 'Descrição:', '歌曲介绍 (可选)': 'Descrição da música (opcional)',
        '点击重命名音轨': 'Renomear faixa', '选择这一轨的全部音符': 'Selecionar todas as notas desta faixa', '拖动调整音轨顺序': 'Arraste para reordenar faixas', '删除这一条音轨': 'Excluir esta faixa',
        '设置音量': 'Definir volume', '静音这一条音轨': 'Silenciar esta faixa', '只试听这一条音轨': 'Solar esta faixa', '添加新音轨': 'Adicionar faixa', '更多音轨操作': 'Mais ações de faixa',
        '展开音轨信息栏': 'Expandir painel de faixas', '折叠音轨信息栏': 'Recolher painel de faixas', '展开/折叠钢琴键盘': 'Mostrar/ocultar teclado de piano', '设置小键盘弹奏音域': 'Definir extensão do teclado numérico',
        '弹奏音域设置': 'Configurações de extensão para tocar', '字母键盘': 'Teclado de letras', '小键盘': 'Teclado numérico', '八度偏移': 'Deslocamento de oitava', '半音偏移': 'Deslocamento de semitom', '重置': 'Redefinir',
        '打开文件': 'Abrir arquivo', '新建文件': 'Novo arquivo', '历史文件': 'Histórico', '暂无历史文件': 'Nenhum arquivo salvo', '更多...': 'Mais...',
        '修改音量': 'Alterar volume', '输入音量 (0-100):': 'Digite o volume (0-100):', '删除轨道': 'Excluir faixa', '上移轨道': 'Mover faixa para cima', '下移轨道': 'Mover faixa para baixo',
        '请在画布中点击选择要录制的音轨': 'Clique em uma faixa no painel para selecioná-la para gravação', '请先在画布中点击选择要录制的音轨！': 'Selecione uma faixa no painel antes de gravar.',
        '浏览器不支持 MIDI 设备': 'Este navegador não oferece suporte a dispositivos MIDI', 'MIDI 设备访问被拒绝': 'O acesso ao dispositivo MIDI foi negado', '未检测到 MIDI 设备': 'Nenhum dispositivo MIDI detectado',
        '停止录制': 'Parar gravação', '开始演奏录制': 'Iniciar gravação de apresentação', '播放/暂停试听': 'Reproduzir/pausar prévia', '平滑翻页: 开启': 'Rolagem suave: ativada', '平滑翻页: 关闭': 'Rolagem suave: desativada',
        '缩放精度': 'Escalar precisão', '将所有音符的时间位置 (tick) 按比例缩放：': 'Escalone a posição temporal (tick) de todas as notas:', '选择缩放倍数：': 'Escolha um fator de escala:',
        '高级选项 · 奇数缩放': 'Avançado · escala ímpar', '奇数缩放会让音符偏离节拍网格，节奏会对不齐。': 'A escala ímpar tira as notas da grade de batida, então o ritmo fica desalinhado.',
        '奇数缩放会让音符偏离节拍网格，节奏可能对不齐。是否继续？': 'A escala ímpar tira as notas da grade de batida, então o ritmo pode ficar desalinhado. Continuar?', '仍然应用': 'Aplicar mesmo assim',
        '音符吸附': 'Quantizar notas', '将音符吸附到最近的网格线上。': 'Quantize notas para a linha de grade mais próxima.', '选择范围：': 'Escolha o escopo:', '全部音符': 'Todas as notas', '当前轨道': 'Faixa atual', '选中音符': 'Notas selecionadas', '选择拍子：': 'Escolha a divisão:',
        '音调偏移': 'Transpor tom', '偏移方式:': 'Modo de transposição:', '按音调': 'Semitons', '按八度': 'Oitavas', '偏移量:': 'Valor da transposição:', '正=向上, 负=向下': 'Positivo = sobe, negativo = desce',
        '延音填充': 'Preencher sustain', '清除延音': 'Limpar sustain', '上下起伏': 'Movimento de arpejo', '转8度内': 'Dobrar para 2 oitavas',
        '当前没有音符，无法缩放': 'Não há notas para escalar', '当前没有音符': 'Não há notas', '没有选中任何音符': 'Nenhuma nota selecionada', '没有需要吸附的音符': 'Não há notas para quantizar',
        '没有空轨可清除': 'Não há faixas vazias para remover', '清除空轨': 'Remover faixas vazias', '至少保留一条音轨。': 'Mantenha pelo menos uma faixa.',
        '未检测到旋律通道': 'Nenhum canal melódico detectado', '未检测到打击乐音符': 'Nenhuma nota de percussão detectada', '暂无 MIDI 音轨数据': 'Não há dados de faixa MIDI',
        '加载': 'Carregar', '保存成功': 'Salvo com sucesso', '警告': 'Aviso', '保存': 'Salvar', '加载失败': 'Falha ao carregar', '导出失败': 'Falha ao exportar', '没有可导出的歌曲': 'Não há música para exportar',
        '演奏模式': 'Modo de apresentação', '关闭': 'Fechar', '知道了': 'Entendi', '应用': 'Aplicar'
        , '音轨': 'Faixa', '名称': 'Nome', '乐器': 'Instrumento', '音量': 'Volume', '声像': 'Panorama', '混响': 'Reverberação', '淡入': 'Fade in', '淡出': 'Fade out',
        '打开钢琴卷帘': 'Abrir piano roll', '复制片段': 'Duplicar clipe', '删除片段': 'Excluir clipe', '回到开头': 'Voltar ao início', '菜单': 'Menu',
        '音符超出范围': 'Notas fora da extensão', '部分音符超出了 Minecraft 标准音域 (F#3 ~ F#5):': 'Algumas notas estão fora da extensão padrão do Minecraft (F#3-F#5):',
        '超出范围的音符在 Minecraft 中播放可能音色异常。你可以在"功能"菜单中使用"转8度内"修正。': 'Notas fora da extensão podem soar com timbre incorreto no Minecraft. Use "Dobrar para 2 oitavas" em Ferramentas para corrigir.',
        '按住琴键会按持续时长补齐音符': 'Segurar uma tecla preenche notas pela duração', '提示: 在画布中点击音轨行可选择/取消选择，可多选': 'Dica: clique nas faixas no painel para selecionar ou desmarcar; é possível selecionar várias.',
        '勾选后可连接外部 MIDI 键盘/架子鼓进行输入': 'Ative para usar um teclado MIDI ou pad de bateria externo.', '不保留': 'Não manter', '全部保留': 'Manter tudo', '按轨道选择': 'Escolher faixas',
        '选择需要应用音色替代的 MIDI 音轨。未选中的音轨中超出音域的音符将保留原状。右侧迷你图为该轨道音符预览（Y=音高，X=时间），点击可从该位置开始试听。': 'Escolha faixas MIDI para substituir o timbre. Notas fora da extensão em faixas não selecionadas permanecem inalteradas. Clique no mini piano roll para ouvir a partir daquele ponto.',
        '为每个 NBS 音色配置高音/低音替代乐器。超出 MC 音域 (F#3~F#5) 的音符将切换到替代音色并使用等音高换算，保证实际播放音高不变。点击音色槽打开菜单试听当前音色，选择新音色后也会立即试听。': 'Configure substitutos agudos e graves para cada timbre NBS. Notas fora de F#3-F#5 usam um substituto de mesmo tom, preservando a altura real.',
        '目标为 Minecraft 原版音符盒标准音域 F#3-F#5。先应用偏移，再尝试音色替代，最后可选择强制归位。': 'Tem como alvo a extensão F#3-F#5 dos blocos de nota do Minecraft. Primeiro desloca, depois tenta substituir o timbre e por fim pode dobrar o restante.',
        '偏移转换': 'Conversão de tom', '同分偏移': 'Desempate de transposição', '启用音色替代': 'Ativar substituição de timbre', '强制转音域内': 'Forçar dentro da extensão', '全部': 'Tudo', '不启用': 'Desativado', '单独音符归一法': 'Normalização por nota', '整体八度偏移法': 'Deslocamento de oitava por faixa', '整体音调偏移法': 'Transposição cromática por faixa'
    });
    Object.assign(UI_TEXT['id-ID'], {
        '提示': 'Pemberitahuan', '确认': 'Konfirmasi', '输入': 'Masukan', '确定': 'OK', '导出': 'Ekspor', '文件名:': 'Nama berkas:', '请输入文件名': 'Masukkan nama berkas',
        '作者和介绍 (可选)': 'Penulis dan deskripsi (opsional)', '作者:': 'Penulis:', '作者名 (可选)': 'Nama penulis (opsional)', '介绍:': 'Deskripsi:', '歌曲介绍 (可选)': 'Deskripsi lagu (opsional)',
        '点击重命名音轨': 'Ubah nama trek', '选择这一轨的全部音符': 'Pilih semua not di trek ini', '拖动调整音轨顺序': 'Seret untuk mengurutkan trek', '删除这一条音轨': 'Hapus trek ini',
        '设置音量': 'Atur volume', '静音这一条音轨': 'Bisukan trek ini', '只试听这一条音轨': 'Solo trek ini', '添加新音轨': 'Tambah trek', '更多音轨操作': 'Tindakan trek lainnya',
        '展开音轨信息栏': 'Buka panel trek', '折叠音轨信息栏': 'Ciutkan panel trek', '展开/折叠钢琴键盘': 'Tampilkan/sembunyikan keyboard piano', '设置小键盘弹奏音域': 'Atur jangkauan keypad numerik',
        '弹奏音域设置': 'Pengaturan jangkauan bermain', '字母键盘': 'Keyboard huruf', '小键盘': 'Keypad numerik', '八度偏移': 'Geser oktaf', '半音偏移': 'Geser semiton', '重置': 'Atur ulang',
        '打开文件': 'Buka berkas', '新建文件': 'Berkas baru', '历史文件': 'Riwayat', '暂无历史文件': 'Belum ada berkas tersimpan', '更多...': 'Lainnya...',
        '修改音量': 'Ubah volume', '输入音量 (0-100):': 'Masukkan volume (0-100):', '删除轨道': 'Hapus trek', '上移轨道': 'Naikkan trek', '下移轨道': 'Turunkan trek',
        '请在画布中点击选择要录制的音轨': 'Klik baris trek di kanvas untuk memilihnya sebagai tujuan rekam', '请先在画布中点击选择要录制的音轨！': 'Pilih baris trek di kanvas sebelum merekam.',
        '浏览器不支持 MIDI 设备': 'Browser ini tidak mendukung perangkat MIDI', 'MIDI 设备访问被拒绝': 'Akses perangkat MIDI ditolak', '未检测到 MIDI 设备': 'Tidak ada perangkat MIDI terdeteksi',
        '停止录制': 'Hentikan rekam', '开始演奏录制': 'Mulai rekam pertunjukan', '播放/暂停试听': 'Putar/jeda pratinjau', '平滑翻页: 开启': 'Gulir halus: aktif', '平滑翻页: 关闭': 'Gulir halus: nonaktif',
        '缩放精度': 'Skalakan presisi', '将所有音符的时间位置 (tick) 按比例缩放：': 'Skalakan posisi waktu (tick) semua not:', '选择缩放倍数：': 'Pilih faktor skala:',
        '高级选项 · 奇数缩放': 'Lanjutan · skala ganjil', '奇数缩放会让音符偏离节拍网格，节奏会对不齐。': 'Skala ganjil menggeser not dari kisi ketukan, sehingga ritme tidak sejajar.',
        '奇数缩放会让音符偏离节拍网格，节奏可能对不齐。是否继续？': 'Skala ganjil menggeser not dari kisi ketukan, sehingga ritme bisa tidak sejajar. Lanjutkan?', '仍然应用': 'Tetap terapkan',
        '音符吸附': 'Kuantisasi not', '将音符吸附到最近的网格线上。': 'Kuantisasi not ke garis kisi terdekat.', '选择范围：': 'Pilih cakupan:', '全部音符': 'Semua not', '当前轨道': 'Trek saat ini', '选中音符': 'Not terpilih', '选择拍子：': 'Pilih ketukan:',
        '音调偏移': 'Geser nada', '偏移方式:': 'Mode geser:', '按音调': 'Semiton', '按八度': 'Oktaf', '偏移量:': 'Nilai geser:', '正=向上, 负=向下': 'Positif = naik, negatif = turun',
        '延音填充': 'Isi sustain', '清除延音': 'Hapus sustain', '上下起伏': 'Gerak arpeggio', '转8度内': 'Lipat ke 2 oktaf',
        '当前没有音符，无法缩放': 'Tidak ada not untuk diskalakan', '当前没有音符': 'Tidak ada not', '没有选中任何音符': 'Tidak ada not dipilih', '没有需要吸附的音符': 'Tidak ada not untuk dikuantisasi',
        '没有空轨可清除': 'Tidak ada trek kosong untuk dihapus', '清除空轨': 'Hapus trek kosong', '至少保留一条音轨。': 'Sisakan setidaknya satu trek.',
        '未检测到旋律通道': 'Tidak ada kanal melodi terdeteksi', '未检测到打击乐音符': 'Tidak ada not perkusi terdeteksi', '暂无 MIDI 音轨数据': 'Tidak ada data trek MIDI',
        '加载': 'Muat', '保存成功': 'Berhasil disimpan', '警告': 'Peringatan', '保存': 'Simpan', '加载失败': 'Gagal memuat', '导出失败': 'Gagal mengekspor', '没有可导出的歌曲': 'Tidak ada lagu untuk diekspor',
        '演奏模式': 'Mode pertunjukan', '关闭': 'Tutup', '知道了': 'Mengerti', '应用': 'Terapkan'
        , '音轨': 'Trek', '名称': 'Nama', '乐器': 'Instrumen', '音量': 'Volume', '声像': 'Panorama', '混响': 'Reverb', '淡入': 'Fade in', '淡出': 'Fade out',
        '打开钢琴卷帘': 'Buka piano roll', '复制片段': 'Duplikat klip', '删除片段': 'Hapus klip', '回到开头': 'Kembali ke awal', '菜单': 'Menu',
        '音符超出范围': 'Not di luar rentang', '部分音符超出了 Minecraft 标准音域 (F#3 ~ F#5):': 'Beberapa not berada di luar rentang standar Minecraft (F#3-F#5):',
        '超出范围的音符在 Minecraft 中播放可能音色异常。你可以在"功能"菜单中使用"转8度内"修正。': 'Not di luar rentang mungkin memakai timbre yang salah di Minecraft. Gunakan "Lipat ke 2 oktaf" di Alat untuk memperbaikinya.',
        '按住琴键会按持续时长补齐音符': 'Menahan tuts akan mengisi not sesuai durasinya', '提示: 在画布中点击音轨行可选择/取消选择，可多选': 'Tip: klik baris trek di kanvas untuk memilih atau membatalkan pilihan; beberapa trek dapat dipilih.',
        '勾选后可连接外部 MIDI 键盘/架子鼓进行输入': 'Aktifkan untuk memakai keyboard MIDI atau drum pad eksternal.', '不保留': 'Jangan pertahankan', '全部保留': 'Pertahankan semua', '按轨道选择': 'Pilih trek',
        '选择需要应用音色替代的 MIDI 音轨。未选中的音轨中超出音域的音符将保留原状。右侧迷你图为该轨道音符预览（Y=音高，X=时间），点击可从该位置开始试听。': 'Pilih trek MIDI untuk penggantian timbre. Not di luar rentang pada trek yang tidak dipilih tidak diubah. Klik mini roll untuk pratinjau dari titik itu.',
        '为每个 NBS 音色配置高音/低音替代乐器。超出 MC 音域 (F#3~F#5) 的音符将切换到替代音色并使用等音高换算，保证实际播放音高不变。点击音色槽打开菜单试听当前音色，选择新音色后也会立即试听。': 'Atur pengganti nada tinggi dan rendah untuk setiap timbre NBS. Not di luar F#3-F#5 memakai pengganti dengan tinggi yang setara agar nada sebenarnya tidak berubah.',
        '目标为 Minecraft 原版音符盒标准音域 F#3-F#5。先应用偏移，再尝试音色替代，最后可选择强制归位。': 'Menargetkan rentang blok nada Minecraft F#3-F#5. Nada digeser terlebih dahulu, lalu dicoba penggantian timbre, dan sisanya dapat dipaksa dilipat.',
        '偏移转换': 'Konversi nada', '同分偏移': 'Pergeseran pemecah seri', '启用音色替代': 'Aktifkan penggantian timbre', '强制转音域内': 'Paksa lipat ke rentang', '全部': 'Semua', '不启用': 'Nonaktif', '单独音符归一法': 'Normalisasi per not', '整体八度偏移法': 'Geser oktaf per trek', '整体音调偏移法': 'Geser kromatik per trek'
    });

    // Static controls that are shared by the toolbar, floating menus, MIDI
    // dialog. Keeping these additions together prevents the same
    // visible label from being translated in one dialog but missed in another.
    Object.assign(UI_TEXT['en-US'], {
        '速度:': 'Tempo:', '速度 (Tick/秒):': 'Tempo (ticks/sec):', '音符:': 'Notes:', '音符': 'Notes', '音轨设置': 'Track settings',
        '音域': 'Range', '处理中': 'Processing', '计算中…': 'Calculating…', 'MC 音域 F#3~F#5 (MIDI 54~78)': 'Minecraft range F#3-F#5 (MIDI 54-78)',
        'MIDI 试听': 'MIDI preview', 'NBS 试听': 'NBS preview', 'NBS 音色': 'NBS timbre', 'QQ交流群:': 'QQ community:',
        '试听 MIDI 原音': 'Preview original MIDI', '试听 NBS 拟合音色': 'Preview fitted NBS timbre', '试听 NBS 组合音': 'Preview NBS timbre mix',
        '点击选择高音替代音色': 'Choose high-note substitute', '点击选择低音替代音色': 'Choose low-note substitute',
        '回到开头': 'Back to start', '恢复自动': 'Restore automatic', '忽略': 'Ignore', '自动(用拟合音色)': 'Automatic (use fitted timbre)',
        '范围:': 'Range:', '范围: -': 'Range: -', 'MIDI 信息': 'MIDI information', '轨道': 'Track', '语言:': 'Language:',
        '音域 F#3~F#5 (MIDI 54~78)': 'Range F#3-F#5 (MIDI 54-78)', '个音符': 'note(s)', '加载中…': 'Loading…', '音符: 0': 'Notes: 0',
        '处理中…': 'Processing…', '速度': 'Tempo', '加载': 'Load', '操作': 'Actions', '时间': 'Time', '大小': 'Size',
        '打开钢琴卷帘': 'Open piano roll', '复制片段': 'Duplicate clip', '删除片段': 'Delete clip', '重命名': 'Rename',
        '添加音轨': 'Add track', '新音轨名称:': 'New track name:', 'Clip 名称:': 'Clip name:', '重命名 Clip': 'Rename clip',
        '删除 Clip': 'Delete clip', '删除音轨': 'Delete track', '乐器': 'Instrument', '声像': 'Pan', '混响': 'Reverb', '淡入': 'Fade in', '淡出': 'Fade out'
        , '播放/暂停': 'Play/Pause', '停止': 'Stop', 'Minecraft 标准音域 MIDI 54~78 (NBS key 33~57, F#3~F#5)': 'Minecraft standard range: MIDI 54-78 (NBS keys 33-57, F#3-F#5)',
        '优先使用音色替代解决超限音符，替代无法完全覆盖时才动用整体偏移。仅在模式2/3可用，模式0/1下灰显无效': 'Prefer timbre substitution for out-of-range notes. Use whole-track shifting only when substitution cannot cover them all. Available only in modes 2 and 3.',
        '勾选后音色替代链用尽仍有超限时，强制对 MIDI 数值进行 ±12 取模归位。仅在模式2/3可用': 'When enabled, remaining out-of-range notes are folded by +/-12 semitones after all timbre substitutes are exhausted. Available only in modes 2 and 3.',
        '配置超出音域音符的音色替代方案': 'Configure timbre substitutes for out-of-range notes'
    });
    Object.assign(UI_TEXT['pt-BR'], {
        '速度:': 'Andamento:', '速度 (Tick/秒):': 'Andamento (ticks/s):', '音符:': 'Notas:', '音符': 'Notas', '音轨设置': 'Configurações da faixa',
        '音域': 'Extensão', '处理中': 'Processando', '计算中…': 'Calculando…', 'MC 音域 F#3~F#5 (MIDI 54~78)': 'Extensão do Minecraft F#3-F#5 (MIDI 54-78)',
        'MIDI 试听': 'Prévia MIDI', 'NBS 试听': 'Prévia NBS', 'NBS 音色': 'Timbre NBS', 'QQ交流群:': 'Comunidade QQ:',
        '试听 MIDI 原音': 'Ouvir MIDI original', '试听 NBS 拟合音色': 'Ouvir timbre NBS ajustado', '试听 NBS 组合音': 'Ouvir combinação NBS',
        '点击选择高音替代音色': 'Escolher substituto agudo', '点击选择低音替代音色': 'Escolher substituto grave',
        '回到开头': 'Voltar ao início', '恢复自动': 'Restaurar automático', '忽略': 'Ignorar', '自动(用拟合音色)': 'Automático (usar timbre ajustado)',
        '范围:': 'Extensão:', '范围: -': 'Extensão: -', 'MIDI 信息': 'Informações MIDI', '轨道': 'Faixa', '语言:': 'Idioma:',
        '音域 F#3~F#5 (MIDI 54~78)': 'Extensão F#3-F#5 (MIDI 54-78)', '个音符': 'nota(s)', '加载中…': 'Carregando…', '音符: 0': 'Notas: 0',
        '处理中…': 'Processando…', '速度': 'Andamento', '加载': 'Carregar', '操作': 'Ações', '时间': 'Tempo', '大小': 'Tamanho',
        '打开钢琴卷帘': 'Abrir piano roll', '复制片段': 'Duplicar clipe', '删除片段': 'Excluir clipe', '重命名': 'Renomear',
        '添加音轨': 'Adicionar faixa', '新音轨名称:': 'Nome da nova faixa:', 'Clip 名称:': 'Nome do clipe:', '重命名 Clip': 'Renomear clipe',
        '删除 Clip': 'Excluir clipe', '删除音轨': 'Excluir faixa', '乐器': 'Instrumento', '声像': 'Panorama', '混响': 'Reverberação', '淡入': 'Fade in', '淡出': 'Fade out'
        , '播放/暂停': 'Reproduzir/Pausar', '停止': 'Parar', 'Minecraft 标准音域 MIDI 54~78 (NBS key 33~57, F#3~F#5)': 'Extensão padrão do Minecraft: MIDI 54-78 (chaves NBS 33-57, F#3-F#5)',
        '优先使用音色替代解决超限音符，替代无法完全覆盖时才动用整体偏移。仅在模式2/3可用，模式0/1下灰显无效': 'Priorize a substituição de timbre para notas fora da extensão. Use o deslocamento de faixa inteira somente quando a substituição não cobrir tudo. Disponível apenas nos modos 2 e 3.',
        '勾选后音色替代链用尽仍有超限时，强制对 MIDI 数值进行 ±12 取模归位。仅在模式2/3可用': 'Quando ativado, as notas restantes fora da extensão são dobradas em +/-12 semitons após esgotar todos os substitutos. Disponível apenas nos modos 2 e 3.',
        '配置超出音域音符的音色替代方案': 'Configurar substitutos de timbre para notas fora da extensão'
    });
    Object.assign(UI_TEXT['id-ID'], {
        '速度:': 'Tempo:', '速度 (Tick/秒):': 'Tempo (tick/detik):', '音符:': 'Not:', '音符': 'Not', '音轨设置': 'Pengaturan trek',
        '音域': 'Rentang', '处理中': 'Memproses', '计算中…': 'Menghitung…', 'MC 音域 F#3~F#5 (MIDI 54~78)': 'Rentang Minecraft F#3-F#5 (MIDI 54-78)',
        'MIDI 试听': 'Pratinjau MIDI', 'NBS 试听': 'Pratinjau NBS', 'NBS 音色': 'Timbre NBS', 'QQ交流群:': 'Komunitas QQ:',
        '试听 MIDI 原音': 'Pratinjau MIDI asli', '试听 NBS 拟合音色': 'Pratinjau timbre NBS hasil pencocokan', '试听 NBS 组合音': 'Pratinjau gabungan NBS',
        '点击选择高音替代音色': 'Pilih pengganti nada tinggi', '点击选择低音替代音色': 'Pilih pengganti nada rendah',
        '回到开头': 'Kembali ke awal', '恢复自动': 'Pulihkan otomatis', '忽略': 'Abaikan', '自动(用拟合音色)': 'Otomatis (gunakan timbre hasil pencocokan)',
        '范围:': 'Rentang:', '范围: -': 'Rentang: -', 'MIDI 信息': 'Informasi MIDI', '轨道': 'Trek', '语言:': 'Bahasa:',
        '音域 F#3~F#5 (MIDI 54~78)': 'Rentang F#3-F#5 (MIDI 54-78)', '个音符': 'not', '加载中…': 'Memuat…', '音符: 0': 'Not: 0',
        '处理中…': 'Memproses…', '速度': 'Tempo', '加载': 'Muat', '操作': 'Tindakan', '时间': 'Waktu', '大小': 'Ukuran',
        '打开钢琴卷帘': 'Buka piano roll', '复制片段': 'Duplikat klip', '删除片段': 'Hapus klip', '重命名': 'Ubah nama',
        '添加音轨': 'Tambah trek', '新音轨名称:': 'Nama trek baru:', 'Clip 名称:': 'Nama klip:', '重命名 Clip': 'Ubah nama klip',
        '删除 Clip': 'Hapus klip', '删除音轨': 'Hapus trek', '乐器': 'Instrumen', '声像': 'Panorama', '混响': 'Reverb', '淡入': 'Fade in', '淡出': 'Fade out'
        , '播放/暂停': 'Putar/Jeda', '停止': 'Berhenti', 'Minecraft 标准音域 MIDI 54~78 (NBS key 33~57, F#3~F#5)': 'Rentang standar Minecraft: MIDI 54-78 (kunci NBS 33-57, F#3-F#5)',
        '优先使用音色替代解决超限音符，替代无法完全覆盖时才动用整体偏移。仅在模式2/3可用，模式0/1下灰显无效': 'Utamakan penggantian timbre untuk not di luar rentang. Gunakan pergeseran seluruh trek hanya jika penggantian tidak dapat mencakup semuanya. Hanya tersedia di mode 2 dan 3.',
        '勾选后音色替代链用尽仍有超限时，强制对 MIDI 数值进行 ±12 取模归位。仅在模式2/3可用': 'Jika diaktifkan, not di luar rentang yang tersisa akan dilipat sebesar +/-12 semiton setelah semua pengganti habis. Hanya tersedia di mode 2 dan 3.',
        '配置超出音域音符的音色替代方案': 'Atur pengganti timbre untuk not di luar rentang'
    });

    // New locales inherit the complete English runtime vocabulary first. This keeps
    // controls added by future editor updates readable until their local wording is
    // added, while the main editor and all instrument labels are localized here.
    var INSTRUMENT_KEYS = ['竖琴', '低音提琴', '大鼓', '小鼓', '击打声', '吉他', '长笛', '钟琴', '风铃', '木琴', '铁木琴', '牛铃', '迪吉里杜管', '芯片音', '班卓琴', '电钢琴', '铜号角', '斑驳的铜号角', '锈蚀的铜号角', '氧化的铜号角'];
    function addLocale(locale, labels, vocabulary, instruments) {
        TEXT[locale] = labels;
        UI_TEXT[locale] = Object.assign({}, UI_TEXT['en-US'], vocabulary);
        for (var i = 0; i < INSTRUMENT_KEYS.length; i++) UI_TEXT[locale][INSTRUMENT_KEYS[i]] = instruments[i];
    }

    addLocale('es-ES', {
        page_title: 'MiauNoteBlock - Editor de bloques de notas de Minecraft', language: 'Idioma', settings: 'Configuración', about: 'Acerca de', functions: 'Herramientas',
        privacy_title: 'Aviso de privacidad', privacy_message: 'Este servicio procesa el archivo MIDI o NBS que selecciones solo durante la sesión actual. El contenido no se guarda de forma permanente y no se recopilan datos personales.',
        agree: 'Aceptar', feedback: 'Comentarios', open_source: 'Bibliotecas de código abierto', update_notes: 'Novedades', close: 'Cerrar', file: 'Archivo', keyboard_piano: 'Teclado de piano', midi_import: 'Importar MIDI'
    }, {
        '文件': 'Archivo', '速度': 'Tempo', '撤销': 'Deshacer', '重做': 'Rehacer', '设置': 'Configuración', '关于': 'Acerca de', '功能': 'Herramientas', '更多': 'Más',
        '钢琴键盘': 'Teclado de piano', '使用键盘触发钢琴': 'Usar el teclado del ordenador como piano', '折叠音轨列表': 'Contraer lista de pistas',
        '默认工具 (D)': 'Herramienta predeterminada (D)', '选择工具 (S)': 'Herramienta de selección (S)', '橡皮擦 (E)': 'Borrador (E)', '画笔 (B)': 'Pincel (B)', '演奏模式 (P)': 'Modo de interpretación (P)',
        '播放/暂停 (Space)': 'Reproducir/Pausar (Espacio)', '开始录制 (Space)': 'Iniciar grabación (Espacio)', '停止 (Esc)': 'Detener (Esc)', '选择乐器': 'Seleccionar instrumento',
        '缩放精度': 'Escalar precisión', '音调偏移': 'Transposición', '延音填充': 'Rellenar sostenido', '清除延音': 'Borrar sostenido', '上下起伏': 'Movimiento de arpegio', '转8度内': 'Ajustar a 2 octavas', '音域处理': 'Procesar rango', '清除空轨道': 'Eliminar pistas vacías',
        '新建文件': 'Nuevo archivo', '打开文件': 'Abrir archivo', '保存': 'Guardar', '导出 NBS': 'Exportar NBS', '取消': 'Cancelar', '导入': 'Importar', '基本设置': 'Básico', '音轨': 'Pistas', '音色拟合': 'Ajuste de timbre',
        '读取音符力度': 'Leer velocidad de nota', '音符吸附': 'Ajustar notas', '歌曲精度:': 'Precisión de la canción:', '拍子:': 'Pulso:', '延音处理:': 'Sostenido:', '移除无音符音轨': 'Eliminar pistas vacías',
        '全选': 'Seleccionar todo', '取消选择': 'Deseleccionar', '复制': 'Copiar', '剪切': 'Cortar', '粘贴': 'Pegar', '删除': 'Eliminar', '更改乐器': 'Cambiar instrumento', '更改音量': 'Cambiar volumen',
        '静音': 'Silenciar', '取消静音': 'Activar sonido', '独奏': 'Solo', '取消独奏': 'Quitar solo', '删除音轨': 'Eliminar pista', '上移轨道': 'Subir pista', '下移轨道': 'Bajar pista', '音量:': 'Volumen:', '关闭': 'Cerrar'
    }, ['Arpa', 'Contrabajo', 'Bombo', 'Caja', 'Chasquido', 'Guitarra', 'Flauta', 'Campana', 'Campanillas', 'Xilófono', 'Xilófono de hierro', 'Cencerro', 'Didgeridoo', 'Bit', 'Banjo', 'Pling', 'Cuerno de cobre', 'Cuerno de cobre expuesto', 'Cuerno de cobre erosionado', 'Cuerno de cobre oxidado']);

    addLocale('ru-RU', {
        page_title: 'MiauNoteBlock - Редактор нотных блоков Minecraft', language: 'Язык', settings: 'Настройки', about: 'О программе', functions: 'Инструменты',
        privacy_title: 'Уведомление о конфиденциальности', privacy_message: 'Сервис обрабатывает выбранный MIDI- или NBS-файл только в текущем сеансе. Содержимое файла не хранится постоянно, персональные данные не собираются.',
        agree: 'Принять', feedback: 'Обратная связь', open_source: 'Библиотеки с открытым исходным кодом', update_notes: 'Что нового', close: 'Закрыть', file: 'Файл', keyboard_piano: 'Клавиатура пианино', midi_import: 'Импорт MIDI'
    }, {
        '文件': 'Файл', '速度': 'Темп', '撤销': 'Отменить', '重做': 'Повторить', '设置': 'Настройки', '关于': 'О программе', '功能': 'Инструменты', '更多': 'Ещё',
        '钢琴键盘': 'Клавиатура пианино', '使用键盘触发钢琴': 'Использовать клавиатуру компьютера как пианино', '折叠音轨列表': 'Свернуть список дорожек',
        '默认工具 (D)': 'Основной инструмент (D)', '选择工具 (S)': 'Инструмент выделения (S)', '橡皮擦 (E)': 'Ластик (E)', '画笔 (B)': 'Кисть (B)', '演奏模式 (P)': 'Режим исполнения (P)',
        '播放/暂停 (Space)': 'Воспроизвести/Пауза (Пробел)', '开始录制 (Space)': 'Начать запись (Пробел)', '停止 (Esc)': 'Стоп (Esc)', '选择乐器': 'Выбрать инструмент',
        '缩放精度': 'Масштаб точности', '音调偏移': 'Сдвиг высоты', '延音填充': 'Заполнить сустейн', '清除延音': 'Очистить сустейн', '上下起伏': 'Движение арпеджио', '转8度内': 'Свести к 2 октавам', '音域处理': 'Обработать диапазон', '清除空轨道': 'Удалить пустые дорожки',
        '新建文件': 'Новый файл', '打开文件': 'Открыть файл', '保存': 'Сохранить', '导出 NBS': 'Экспорт NBS', '取消': 'Отмена', '导入': 'Импорт', '基本设置': 'Основное', '音轨': 'Дорожки', '音色拟合': 'Подбор тембра',
        '读取音符力度': 'Читать силу ноты', '音符吸附': 'Привязка нот', '歌曲精度:': 'Точность песни:', '拍子:': 'Доля:', '延音处理:': 'Сустейн:', '移除无音符音轨': 'Удалить пустые дорожки',
        '全选': 'Выбрать всё', '取消选择': 'Снять выделение', '复制': 'Копировать', '剪切': 'Вырезать', '粘贴': 'Вставить', '删除': 'Удалить', '更改乐器': 'Изменить инструмент', '更改音量': 'Изменить громкость',
        '静音': 'Выключить звук', '取消静音': 'Включить звук', '独奏': 'Соло', '取消独奏': 'Убрать соло', '删除音轨': 'Удалить дорожку', '上移轨道': 'Переместить дорожку вверх', '下移轨道': 'Переместить дорожку вниз', '音量:': 'Громкость:', '关闭': 'Закрыть'
    }, ['Арфа', 'Контрабас', 'Большой барабан', 'Малый барабан', 'Щелчок', 'Гитара', 'Флейта', 'Колокол', 'Перезвон', 'Ксилофон', 'Железный ксилофон', 'Коровий колокольчик', 'Диджериду', 'Бит', 'Банджо', 'Плинг', 'Медный рог', 'Открытый медный рог', 'Потемневший медный рог', 'Окисленный медный рог']);

    addLocale('de-DE', {
        page_title: 'MiauNoteBlock - Minecraft-Notenblock-Editor', language: 'Sprache', settings: 'Einstellungen', about: 'Info', functions: 'Werkzeuge',
        privacy_title: 'Datenschutzhinweis', privacy_message: 'Dieser Dienst verarbeitet die ausgewählte MIDI- oder NBS-Datei nur während der aktuellen Sitzung. Der Dateiinhalt wird nicht dauerhaft gespeichert und es werden keine personenbezogenen Daten erfasst.',
        agree: 'Zustimmen', feedback: 'Feedback', open_source: 'Open-Source-Bibliotheken', update_notes: 'Neuigkeiten', close: 'Schließen', file: 'Datei', keyboard_piano: 'Klaviatur', midi_import: 'MIDI importieren'
    }, {
        '文件': 'Datei', '速度': 'Tempo', '撤销': 'Rückgängig', '重做': 'Wiederholen', '设置': 'Einstellungen', '关于': 'Info', '功能': 'Werkzeuge', '更多': 'Mehr',
        '钢琴键盘': 'Klaviatur', '使用键盘触发钢琴': 'Computertastatur als Klavier verwenden', '折叠音轨列表': 'Spurliste einklappen',
        '默认工具 (D)': 'Standardwerkzeug (D)', '选择工具 (S)': 'Auswahlwerkzeug (S)', '橡皮擦 (E)': 'Radierer (E)', '画笔 (B)': 'Pinsel (B)', '演奏模式 (P)': 'Spielmodus (P)',
        '播放/暂停 (Space)': 'Wiedergabe/Pause (Leertaste)', '开始录制 (Space)': 'Aufnahme starten (Leertaste)', '停止 (Esc)': 'Stopp (Esc)', '选择乐器': 'Instrument auswählen',
        '缩放精度': 'Rastergenauigkeit', '音调偏移': 'Tonhöhenverschiebung', '延音填充': 'Sustain füllen', '清除延音': 'Sustain löschen', '上下起伏': 'Arpeggio-Bewegung', '转8度内': 'Auf 2 Oktaven reduzieren', '音域处理': 'Tonumfang verarbeiten', '清除空轨道': 'Leere Spuren entfernen',
        '新建文件': 'Neue Datei', '打开文件': 'Datei öffnen', '保存': 'Speichern', '导出 NBS': 'NBS exportieren', '取消': 'Abbrechen', '导入': 'Importieren', '基本设置': 'Grundlagen', '音轨': 'Spuren', '音色拟合': 'Klangfarbenanpassung',
        '读取音符力度': 'Notenanschlag lesen', '音符吸附': 'Noten einrasten', '歌曲精度:': 'Songauflösung:', '拍子:': 'Takt:', '延音处理:': 'Sustain:', '移除无音符音轨': 'Leere Spuren entfernen',
        '全选': 'Alles auswählen', '取消选择': 'Auswahl aufheben', '复制': 'Kopieren', '剪切': 'Ausschneiden', '粘贴': 'Einfügen', '删除': 'Löschen', '更改乐器': 'Instrument ändern', '更改音量': 'Lautstärke ändern',
        '静音': 'Stummschalten', '取消静音': 'Stummschaltung aufheben', '独奏': 'Solo', '取消独奏': 'Solo aufheben', '删除音轨': 'Spur löschen', '上移轨道': 'Spur nach oben', '下移轨道': 'Spur nach unten', '音量:': 'Lautstärke:', '关闭': 'Schließen'
    }, ['Harfe', 'Kontrabass', 'Basstrommel', 'Snare Drum', 'Klick', 'Gitarre', 'Flöte', 'Glocke', 'Klangspiel', 'Xylophon', 'Eisenxylophon', 'Kuhglocke', 'Didgeridoo', 'Bit', 'Banjo', 'Pling', 'Kupferhorn', 'Freiliegendes Kupferhorn', 'Verwittertes Kupferhorn', 'Oxidiertes Kupferhorn']);

    addLocale('fr-FR', {
        page_title: 'MiauNoteBlock - Éditeur de blocs musicaux Minecraft', language: 'Langue', settings: 'Paramètres', about: 'À propos', functions: 'Outils',
        privacy_title: 'Avis de confidentialité', privacy_message: 'Ce service traite le fichier MIDI ou NBS choisi uniquement pendant la session en cours. Le contenu du fichier n’est pas conservé et aucune donnée personnelle n’est collectée.',
        agree: 'Accepter', feedback: 'Commentaires', open_source: 'Bibliothèques open source', update_notes: 'Nouveautés', close: 'Fermer', file: 'Fichier', keyboard_piano: 'Clavier de piano', midi_import: 'Importer un MIDI'
    }, {
        '文件': 'Fichier', '速度': 'Tempo', '撤销': 'Annuler', '重做': 'Rétablir', '设置': 'Paramètres', '关于': 'À propos', '功能': 'Outils', '更多': 'Plus',
        '钢琴键盘': 'Clavier de piano', '使用键盘触发钢琴': 'Utiliser le clavier de l’ordinateur comme piano', '折叠音轨列表': 'Réduire la liste des pistes',
        '默认工具 (D)': 'Outil par défaut (D)', '选择工具 (S)': 'Outil de sélection (S)', '橡皮擦 (E)': 'Gomme (E)', '画笔 (B)': 'Pinceau (B)', '演奏模式 (P)': 'Mode interprétation (P)',
        '播放/暂停 (Space)': 'Lecture/Pause (Espace)', '开始录制 (Space)': 'Démarrer l’enregistrement (Espace)', '停止 (Esc)': 'Arrêter (Échap)', '选择乐器': 'Choisir un instrument',
        '缩放精度': 'Précision de grille', '音调偏移': 'Décalage de hauteur', '延音填充': 'Remplir le sustain', '清除延音': 'Effacer le sustain', '上下起伏': 'Mouvement d’arpège', '转8度内': 'Ramener à 2 octaves', '音域处理': 'Traiter la tessiture', '清除空轨道': 'Supprimer les pistes vides',
        '新建文件': 'Nouveau fichier', '打开文件': 'Ouvrir un fichier', '保存': 'Enregistrer', '导出 NBS': 'Exporter NBS', '取消': 'Annuler', '导入': 'Importer', '基本设置': 'Base', '音轨': 'Pistes', '音色拟合': 'Ajustement de timbre',
        '读取音符力度': 'Lire la vélocité des notes', '音符吸附': 'Magnétisme des notes', '歌曲精度:': 'Précision du morceau :', '拍子:': 'Temps :', '延音处理:': 'Sustain :', '移除无音符音轨': 'Supprimer les pistes vides',
        '全选': 'Tout sélectionner', '取消选择': 'Désélectionner', '复制': 'Copier', '剪切': 'Couper', '粘贴': 'Coller', '删除': 'Supprimer', '更改乐器': 'Changer d’instrument', '更改音量': 'Changer le volume',
        '静音': 'Couper le son', '取消静音': 'Rétablir le son', '独奏': 'Solo', '取消独奏': 'Annuler le solo', '删除音轨': 'Supprimer la piste', '上移轨道': 'Monter la piste', '下移轨道': 'Descendre la piste', '音量:': 'Volume :', '关闭': 'Fermer'
    }, ['Harpe', 'Contrebasse', 'Grosse caisse', 'Caisse claire', 'Clic', 'Guitare', 'Flûte', 'Cloche', 'Carillon', 'Xylophone', 'Xylophone en fer', 'Cloche de vache', 'Didgeridoo', 'Bit', 'Banjo', 'Pling', 'Corne de cuivre', 'Corne de cuivre exposée', 'Corne de cuivre altérée', 'Corne de cuivre oxydée']);

    addLocale('ja-JP', {
        page_title: 'MiauNoteBlock - Minecraft 音符ブロックエディター', language: '言語', settings: '設定', about: '情報', functions: 'ツール',
        privacy_title: 'プライバシーに関するお知らせ', privacy_message: 'このサービスは、選択した MIDI または NBS ファイルを現在のセッション中にのみ処理します。ファイル内容を恒久的に保存したり、個人情報を収集したりすることはありません。',
        agree: '同意する', feedback: 'フィードバック', open_source: 'オープンソースライブラリ', update_notes: '更新情報', close: '閉じる', file: 'ファイル', keyboard_piano: 'ピアノ鍵盤', midi_import: 'MIDI をインポート'
    }, {
        '文件': 'ファイル', '速度': 'テンポ', '撤销': '元に戻す', '重做': 'やり直す', '设置': '設定', '关于': '情報', '功能': 'ツール', '更多': 'その他',
        '钢琴键盘': 'ピアノ鍵盤', '使用键盘触发钢琴': 'キーボードでピアノを鳴らす', '折叠音轨列表': 'トラック一覧を折りたたむ',
        '默认工具 (D)': '標準ツール (D)', '选择工具 (S)': '選択ツール (S)', '橡皮擦 (E)': '消しゴム (E)', '画笔 (B)': 'ブラシ (B)', '演奏模式 (P)': '演奏モード (P)',
        '播放/暂停 (Space)': '再生/一時停止 (Space)', '开始录制 (Space)': '録音を開始 (Space)', '停止 (Esc)': '停止 (Esc)', '选择乐器': '楽器を選択',
        '缩放精度': 'グリッド精度', '音调偏移': '音程シフト', '延音填充': 'サステインを補完', '清除延音': 'サステインを削除', '上下起伏': 'アルペジオの動き', '转8度内': '2 オクターブ内に収める', '音域处理': '音域を処理', '清除空轨道': '空のトラックを削除',
        '新建文件': '新規ファイル', '打开文件': 'ファイルを開く', '保存': '保存', '导出 NBS': 'NBS をエクスポート', '取消': 'キャンセル', '导入': 'インポート', '基本设置': '基本設定', '音轨': 'トラック', '音色拟合': '音色フィッティング',
        '读取音符力度': 'ノートベロシティを読み取る', '音符吸附': 'ノートスナップ', '歌曲精度:': '曲の精度:', '拍子:': '拍:', '延音处理:': 'サステイン:', '移除无音符音轨': '空のトラックを削除',
        '全选': 'すべて選択', '取消选择': '選択解除', '复制': 'コピー', '剪切': '切り取り', '粘贴': '貼り付け', '删除': '削除', '更改乐器': '楽器を変更', '更改音量': '音量を変更',
        '静音': 'ミュート', '取消静音': 'ミュート解除', '独奏': 'ソロ', '取消独奏': 'ソロ解除', '删除音轨': 'トラックを削除', '上移轨道': 'トラックを上へ', '下移轨道': 'トラックを下へ', '音量:': '音量:', '关闭': '閉じる'
    }, ['ハープ', 'コントラバス', 'バスドラム', 'スネアドラム', 'クリック', 'ギター', 'フルート', 'ベル', 'チャイム', 'シロフォン', '鉄のシロフォン', 'カウベル', 'ディジュリドゥ', 'ビット', 'バンジョー', 'プリング', '銅の角笛', '風化していない銅の角笛', '風化した銅の角笛', '酸化した銅の角笛']);

    addLocale('ko-KR', {
        page_title: 'MiauNoteBlock - Minecraft 노트 블록 편집기', language: '언어', settings: '설정', about: '정보', functions: '도구',
        privacy_title: '개인정보 보호 안내', privacy_message: '이 서비스는 선택한 MIDI 또는 NBS 파일을 현재 세션에서만 처리합니다. 파일 내용은 영구적으로 저장되지 않으며 개인 정보도 수집하지 않습니다.',
        agree: '동의', feedback: '피드백', open_source: '오픈 소스 라이브러리', update_notes: '새로운 기능', close: '닫기', file: '파일', keyboard_piano: '피아노 건반', midi_import: 'MIDI 가져오기'
    }, {
        '文件': '파일', '速度': '템포', '撤销': '실행 취소', '重做': '다시 실행', '设置': '설정', '关于': '정보', '功能': '도구', '更多': '더보기',
        '钢琴键盘': '피아노 건반', '使用键盘触发钢琴': '컴퓨터 키보드로 피아노 연주', '折叠音轨列表': '트랙 목록 접기',
        '默认工具 (D)': '기본 도구 (D)', '选择工具 (S)': '선택 도구 (S)', '橡皮擦 (E)': '지우개 (E)', '画笔 (B)': '브러시 (B)', '演奏模式 (P)': '연주 모드 (P)',
        '播放/暂停 (Space)': '재생/일시 정지 (Space)', '开始录制 (Space)': '녹음 시작 (Space)', '停止 (Esc)': '정지 (Esc)', '选择乐器': '악기 선택',
        '缩放精度': '격자 정밀도', '音调偏移': '음높이 이동', '延音填充': '서스테인 채우기', '清除延音': '서스테인 지우기', '上下起伏': '아르페지오 움직임', '转8度内': '2옥타브로 맞추기', '音域处理': '음역 처리', '清除空轨道': '빈 트랙 삭제',
        '新建文件': '새 파일', '打开文件': '파일 열기', '保存': '저장', '导出 NBS': 'NBS 내보내기', '取消': '취소', '导入': '가져오기', '基本设置': '기본 설정', '音轨': '트랙', '音色拟合': '음색 맞춤',
        '读取音符力度': '노트 벨로시티 읽기', '音符吸附': '노트 스냅', '歌曲精度:': '곡 정밀도:', '拍子:': '박자:', '延音处理:': '서스테인:', '移除无音符音轨': '빈 트랙 삭제',
        '全选': '모두 선택', '取消选择': '선택 해제', '复制': '복사', '剪切': '잘라내기', '粘贴': '붙여넣기', '删除': '삭제', '更改乐器': '악기 변경', '更改音量': '음량 변경',
        '静音': '음소거', '取消静音': '음소거 해제', '独奏': '솔로', '取消独奏': '솔로 해제', '删除音轨': '트랙 삭제', '上移轨道': '트랙 위로', '下移轨道': '트랙 아래로', '音量:': '음량:', '关闭': '닫기'
    }, ['하프', '더블 베이스', '베이스 드럼', '스네어 드럼', '클릭', '기타', '플루트', '종', '차임', '실로폰', '철 실로폰', '카우벨', '디저리두', '비트', '밴조', '플링', '구리 뿔피리', '노출된 구리 뿔피리', '풍화된 구리 뿔피리', '산화된 구리 뿔피리']);

    Object.assign(UI_TEXT['ja-JP'], {
        '只看当前乐器': '現在の楽器のみ', '显示所有乐器': 'すべての楽器を表示'
    });
    Object.assign(UI_TEXT['ko-KR'], {
        '只看当前乐器': '현재 악기만', '显示所有乐器': '모든 악기 표시'
    });
    Object.assign(UI_TEXT['es-ES'], {
        '只看当前乐器': 'Solo el instrumento actual', '显示所有乐器': 'Mostrar todos los instrumentos'
    });
    Object.assign(UI_TEXT['ru-RU'], {
        '只看当前乐器': 'Только текущий инструмент', '显示所有乐器': 'Показать все инструменты'
    });
    Object.assign(UI_TEXT['de-DE'], {
        '只看当前乐器': 'Nur aktuelles Instrument', '显示所有乐器': 'Alle Instrumente anzeigen'
    });
    Object.assign(UI_TEXT['fr-FR'], {
        '只看当前乐器': 'Instrument actuel uniquement', '显示所有乐器': 'Afficher tous les instruments'
    });
    Object.assign(UI_TEXT['ja-JP'], {
        '自动音域转换': '自動音域変換',
        '自动音域转换：超出 Minecraft 标准音域时自动切换音色并调整音高': '自動音域変換：Minecraft 標準音域を超えると音色を切り替えて音高を自動調整します'
    });
    Object.assign(UI_TEXT['ko-KR'], {
        '自动音域转换': '자동 음역 변환',
        '自动音域转换：超出 Minecraft 标准音域时自动切换音色并调整音高': '자동 음역 변환: Minecraft 표준 음역을 벗어나면 음색을 바꾸고 음높이를 자동으로 조정합니다'
    });
    Object.assign(UI_TEXT['es-ES'], {
        '自动音域转换': 'Conversión automática de rango',
        '自动音域转换：超出 Minecraft 标准音域时自动切换音色并调整音高': 'Conversión automática de rango: cambia el timbre y ajusta la altura automáticamente fuera del rango estándar de Minecraft'
    });
    Object.assign(UI_TEXT['ru-RU'], {
        '自动音域转换': 'Автопреобразование диапазона',
        '自动音域转换：超出 Minecraft 标准音域时自动切换音色并调整音高': 'Автопреобразование диапазона: автоматически меняет тембр и корректирует высоту за пределами стандартного диапазона Minecraft'
    });
    Object.assign(UI_TEXT['de-DE'], {
        '自动音域转换': 'Automatische Tonbereichsumwandlung',
        '自动音域转换：超出 Minecraft 标准音域时自动切换音色并调整音高': 'Automatische Tonbereichsumwandlung: wechselt Timbre und passt die Tonhöhe außerhalb des Minecraft-Standardbereichs automatisch an'
    });
    Object.assign(UI_TEXT['fr-FR'], {
        '自动音域转换': 'Conversion automatique de plage',
        '自动音域转换：超出 Minecraft 标准音域时自动切换音色并调整音高': 'Conversion automatique de plage : change le timbre et ajuste la hauteur automatiquement hors de la plage standard de Minecraft'
    });

    // 设置 → 显示 → 音符显示 → 音符纹理 (Vue 卡片选择器)
    Object.assign(UI_TEXT['en-US'], {
        '音符纹理': 'Note texture', '原版默认': 'Default', '低像素': 'Low pixel',
        '32×32 材质，细节丰富': '32×32 texture with richer detail',
        '12×12 材质，色块简洁': '12×12 texture with cleaner blocks'
    });
    Object.assign(UI_TEXT['pt-BR'], {
        '音符纹理': 'Textura da nota', '原版默认': 'Padrão original', '低像素': 'Baixa resolução',
        '32×32 材质，细节丰富': 'Textura 32×32 com mais detalhes',
        '12×12 材质，色块简洁': 'Textura 12×12 com blocos mais limpos'
    });
    Object.assign(UI_TEXT['id-ID'], {
        '音符纹理': 'Tekstur not', '原版默认': 'Bawaan asli', '低像素': 'Piksel rendah',
        '32×32 材质，细节丰富': 'Tekstur 32×32 dengan detail lebih kaya',
        '12×12 材质，色块简洁': 'Tekstur 12×12 dengan blok lebih bersih'
    });
    Object.assign(UI_TEXT['ja-JP'], {
        '音符纹理': '音符のテクスチャ', '原版默认': 'オリジナル', '低像素': '低ピクセル',
        '32×32 材质，细节丰富': '32×32 テクスチャで細部が豊か',
        '12×12 材质，色块简洁': '12×12 テクスチャで色面がすっきり'
    });
    Object.assign(UI_TEXT['ko-KR'], {
        '音符纹理': '음표 텍스처', '原版默认': '기본', '低像素': '저해상도',
        '32×32 材质，细节丰富': '32×32 텍스처로 세부 묘사가 풍부함',
        '12×12 材质，色块简洁': '12×12 텍스처로 색면이 단순함'
    });
    Object.assign(UI_TEXT['es-ES'], {
        '音符纹理': 'Textura de la nota', '原版默认': 'Original', '低像素': 'Baja resolución',
        '32×32 材质，细节丰富': 'Textura 32×32 con más detalle',
        '12×12 材质，色块简洁': 'Textura 12×12 con bloques más limpios'
    });
    Object.assign(UI_TEXT['ru-RU'], {
        '音符纹理': 'Текстура ноты', '原版默认': 'Оригинал', '低像素': 'Низкое разрешение',
        '32×32 材质，细节丰富': 'Текстура 32×32 с более богатыми деталями',
        '12×12 材质，色块简洁': 'Текстура 12×12 с более простыми блоками'
    });
    Object.assign(UI_TEXT['de-DE'], {
        '音符纹理': 'Notentextur', '原版默认': 'Original', '低像素': 'Niedrige Auflösung',
        '32×32 材质，细节丰富': '32×32-Textur mit mehr Details',
        '12×12 材质，色块简洁': '12×12-Textur mit schlichteren Flächen'
    });
    Object.assign(UI_TEXT['fr-FR'], {
        '音符纹理': 'Texture de note', '原版默认': 'Original', '低像素': 'Basse résolution',
        '32×32 材质，细节丰富': 'Texture 32×32 plus détaillée',
        '12×12 材质，色块简洁': 'Texture 12×12 aux aplats plus nets'
    });

    function normalize(locale) {
        if (typeof locale !== 'string') return null;
        var value = locale.replace(/_/g, '-').trim();
        for (var i = 0; i < SUPPORTED.length; i++) if (value.toLowerCase() === SUPPORTED[i].toLowerCase()) return SUPPORTED[i];
        var fallback = { zh: 'zh-CN', en: 'en-US', es: 'es-ES', pt: 'pt-BR', ru: 'ru-RU', de: 'de-DE', fr: 'fr-FR', ja: 'ja-JP', ko: 'ko-KR', id: 'id-ID' };
        return fallback[value.split('-')[0].toLowerCase()] || null;
    }

    function detect() {
        try { var stored = normalize(localStorage.getItem(STORAGE_KEY)); if (stored) return stored; } catch (ignore) {}
        var candidates = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language];
        for (var i = 0; i < candidates.length; i++) { var locale = normalize(candidates[i]); if (locale) return locale; }
        return 'en-US';
    }

    function t(key) { return (TEXT[current] && TEXT[current][key]) || TEXT['en-US'][key] || key; }

    // Dynamic UI often contains counts or track names. Translate the stable
    // surrounding text without attempting to translate user-provided names.
    // 动态句模式表 (中文源句 → 各语言译文)
    //
    // 设计目的: 表内有 300 多条正则, 每次调用重建会在播放等高频重译场景把主线程吃满.
    // 约定: 首次使用时构建一次并复用, 表内容与语言无关; 调用方只读, 不得修改.
    var _patternTable = null;
    function patternTable() {
        if (_patternTable) return _patternTable;
        _patternTable = {
            'en-US': [
                [/^音符:\s*(\d+)$/, 'Notes: $1'], [/^位置:\s*(\d+)$/, 'Position: $1'],
                // 背景视频体积提示 / 功能弹窗可视化控件
                [/^视频 ([\d.]+) MB · 自动静音循环 · 仅保存在本机$/, 'Video $1 MB · muted loop · stored locally only'],
                [/^视频 ([\d.]+) MB · 自动静音循环 · 仅保存在本机 · 体积较大，建议换成 10 秒内的短循环视频$/, 'Video $1 MB · muted loop · stored locally only · large file; a short loop under 10 s is recommended'],
                [/^视频 ([\d.]+) MB · 自动静音循环 · 仅保存在本机 · 本地存储空间不足，刷新后需重新选择$/, 'Video $1 MB · muted loop · stored locally only · browser storage full; reselect after reload'],
                [/^视频体积约 ([\d.]+) MB，超过 (\d+) MB 上限。\n请先用视频工具压缩或截取更短的循环片段。$/, 'The video is about $1 MB, over the $2 MB limit.\nCompress it or trim a shorter loop first.'],
                [/^留空 (\d+)$/, 'Gap $1'],
                [/^(\d+) 空位$/, '$1 gap(s)'],
                [/^示例 (.+)$/, 'Example $1'],
                [/^个半音$/, 'semitone(s)'], [/^个八度$/, 'octave(s)'],
                [/^已选择 (\d+) 个音符 · 只改变音高，不改变节奏$/, '$1 note(s) selected · pitch only, timing unchanged'],
                [/^已选择 (\d+) 个音符 · 按列选择每个音符要放置的音轨$/, '$1 note(s) selected · choose a track for each note by column'],
                [/^规律: (.+)$/, 'Pattern: $1'],
                [/^已选择: (.+)$/, 'Selected: $1'],
                [/^录制到:\s*(.+)$/, 'Recording to: $1'], [/^已选择\s*(\d+)\s*个音符$/, '$1 note(s) selected'],
                [/^已选择\s*(\d+)\s*个轨道$/, '$1 track(s) selected'], [/^长度\s*(\d+)\s*步\s*·\s*(\d+)\s*个音符$/, 'Length $1 steps · $2 note(s)'],
                [/^吸附到:\s*(.+)\s*\(每\s*(\d+)\s*tick\)$/, 'Snap to: $1 (every $2 ticks)'], [/^吸附网格:\s*(\d+)\s*tick$/, 'Snap grid: $1 ticks'],
                [/^已连接:\s*(.+)$/, 'Connected: $1'], [/^已连接\s+(.+)$/, 'Connected $1'], [/^MIDI 输入\s*(.+)$/, 'MIDI input $1'],
                [/^预计\s*(.+)$/, 'Estimated $1'], [/^已处理\s*(\d+)\s*个音符。$/, 'Processed $1 note(s).'],
                [/^当前只选中了\s*(\d+)\s*个音符。$/, 'Only $1 note(s) are selected.'],
                [/^已完成音域处理，调整了\s*(\d+)\s*个音符。$/, 'Range processing complete. Adjusted $1 note(s).'],
                [/^已处理\s*(\d+)\s*个音符，超出 Minecraft 标准音域的音符已按八度折叠。$/, 'Processed $1 note(s). Notes outside the Minecraft range were folded by octave.'],
                [/^范围: (.+?) \((\d+) 个八度\)$/, 'Range: $1 ($2 octaves)'],
                [/^通道 <b>(\d+)<\/b>$/, 'Channel <b>$1</b>'],
                [/^已选择:\s*(\d+)\s*$/, 'Selected: $1'], [/^已选择:\s*(\d+)\s*个音符$/, 'Selected: $1 note(s)'],
                // 音域处理模式提示 (textContent 拼接的完整字符串)
                [/^MC 音域 F#3~F#5 \(MIDI 54~78\) · 不进行音域转换$/, 'Minecraft range F#3-F#5 (MIDI 54-78) · No range conversion'],
                [/^MC 音域 F#3~F#5 \(MIDI 54~78\) · 超出音域的音符会按八度归一$/, 'Minecraft range F#3-F#5 (MIDI 54-78) · Out-of-range notes folded by octave'],
                [/^MC 音域 F#3~F#5 \(MIDI 54~78\) · 自动偏移、音色替代并强制归位$/, 'Minecraft range F#3-F#5 (MIDI 54-78) · Auto-shift, timbre substitution, and forced fold'],
                [/^MC 音域 F#3~F#5 \(MIDI 54~78\) · 自动偏移并按需使用音色替代$/, 'Minecraft range F#3-F#5 (MIDI 54-78) · Auto-shift with on-demand timbre substitution'],
                // 音色库状态 (名称与引擎名也需翻译)
                [/^(.+) 已就绪 \((\d+) 个预设(?:, (.+))?\)$/, function(m, name, n, extra) {
                    return translate(name) + ' ready (' + n + ' presets' + (extra ? ', ' + translate(extra) : '') + ')';
                }],
                [/^(.+) 音色库已就绪 \((\d+) 个预设\)$/, function(m, name, n) {
                    return translate(name) + ' soundfont ready (' + n + ' presets)';
                }],
                [/^(.+) 音色库已就绪 \((.+)\) \((\d+) 个预设\)$/, function(m, name, eng, n) {
                    return translate(name) + ' soundfont ready (' + translate(eng) + ') (' + n + ' presets)';
                }],
                [/^正在下载 (.+)\.\.\.$/, function(m, name) { return 'Downloading ' + translate(name) + '...'; }],
                // 默认音轨名
                [/^音轨 (\d+)$/, 'Track $1'],
                // 错误消息 (前缀 + 内部消息递归翻译)
                [/^加载失败: (.+)$/, function(m, msg) { return 'Load failed: ' + translate(msg); }],
                [/^保存失败: (.+)$/, function(m, msg) { return 'Save failed: ' + translate(msg); }],
                [/^导出失败: (.+)$/, function(m, msg) { return 'Export failed: ' + translate(msg); }],
                [/^MIDI 导入失败: (.+)$/, function(m, msg) { return 'MIDI import failed: ' + translate(msg); }],
                [/^MIDI 粘贴失败: (.+)$/, function(m, msg) { return 'MIDI paste failed: ' + translate(msg); }],
                [/^读取 MIDI 信息失败: (.+)$/, function(m, msg) { return 'Failed to read MIDI info: ' + translate(msg); }],
                [/^错误: (.+)$/, function(m, msg) { return 'Error: ' + translate(msg); }],
                [/^加载NBS文件失败: (.+)$/, function(m, msg) { return 'Failed to load NBS file: ' + translate(msg); }],
                [/^导出NBS失败: (.+)$/, function(m, msg) { return 'NBS export failed: ' + translate(msg); }],
                [/^导入MIDI失败: (.+)$/, function(m, msg) { return 'MIDI import failed: ' + translate(msg); }],
                [/^读取MIDI信息失败: (.+)$/, function(m, msg) { return 'Failed to read MIDI info: ' + translate(msg); }],
                [/^请求失败 \((\d+)\)$/, 'Request failed ($1)'],
                [/^请求失败: (.+)$/, function(m, msg) { return 'Request failed: ' + translate(msg); }],
                // 确认对话框与命名
                [/^将删除\s*(\d+)\s*个空轨 \(从\s*(\d+)\s*减到\s*(\d+)\)，是否继续？$/, 'Delete $1 empty track(s) (from $2 down to $3)? Continue?'],
                [/^删除音轨 "(.+)" 及其所有 Clip\?$/, 'Delete track "$1" and all its clips?'],
                [/^(.+) \(副本\)$/, '$1 (copy)'],
                [/^(.+) · (\d+) 音轨 · (\d+) 音符$/, '$1 · $2 track(s) · $3 note(s)'],
                // ============ 运行时补充正则 1 (en-US) ============
                // 通用动态句
                [/^已选择: (.+)$/, 'Selected: $1'], [/^乐器 (\d+)$/, 'Instrument $1'],
                [/^乐器 #(\d+)(.*)$/, function(m, num, rest) {
                    var s = 'Instrument #' + num;
                    if (rest) {
                        s += rest.replace(/\s*·\s*(立体声|单声道)\s*/g, function(mm, ch) { return ' · ' + translate(ch); })
                                .replace(/\s*·\s*基准\s*/g, ' · base ');
                    }
                    return s;
                }],
                [/^自定义音色 (\d+)$/, 'Custom instrument $1'], [/^自定义音色 #(\d+)$/, 'Custom instrument #$1'],
                [/^导入音色 (\d+)$/, 'Import instrument $1'], [/^(\d+) 轨道$/, '$1 track(s)'], [/^(\d+) 音符$/, '$1 note(s)'],
                [/^通道 (\d+) · (\d+) 音符$/, 'Channel $1 · $2 note(s)'], [/^鼓音符 (.+) · (.+)$/, 'Drum note $1 · $2'],
                [/^(.+)\(通道(\d+)\)$/, function(m, name, ch) { return translate(name) + ' (channel ' + ch + ')'; }], [/^(.+) \(超出范围\)$/, function(m, name) { return translate(name) + ' (out of range)'; }],
                [/^MIDI 文件格式损坏或数据不完整 \(轨道 (\d+)\)$/, 'MIDI file is corrupted or incomplete (track $1)'],
                [/^删除 Clip "(.+)"\?$/, 'Delete clip "$1"?'], [/^\(槽位 (\d+)\)$/, '(slot $1)'],
                // 自定义音色导入/修正流程
                [/^来源文件: (.+) \(([\d.]+) MB\)$/, 'Source file: $1 ($2 MB)'],
                [/^来源文件: (.+) \(([\d.]+) MB\) · 已按修正结果转换$/, 'Source file: $1 ($2 MB) · converted per correction'],
                [/^检测音高: (.+)$/, 'Detected pitch: $1'],
                [/^当前修正倍率 ×([\d.]+)。可点「试听」对比修正效果；满意后点下一步。$/, 'Current correction ratio ×$1. Click "Preview" to compare; click Next when satisfied.'],
                [/^播放修正后采样 · 倍率 ×([\d.]+) · 输出基准 (.+)$/, 'Corrected sample playback · ratio ×$1 · output base $2'],
                [/^已导入自定义音色「(.+)」，可在乐器选择中选用$/, 'Custom instrument "$1" imported. Select it in the instrument picker.'],
                [/^确定删除自定义音色「(.+)」吗？\n引用该音色的 NBS 文件中对应乐器将静音。$/, 'Delete custom instrument "$1"?\nInstruments referencing it in NBS files will be silent.'],
                // 消除重复音符
                [/^未发现重复音符。\n判定标准: 同一时间\(tick\) \+ 相同音色 \+ 相同音调，忽略音量差异。(?:\n\n提示: 有 (\d+) 个音符同一时间音调相同但音色不同 \(instrument 不同\))?(?:\n提示: 有 (\d+) 个音符同一时间音色相同但音调不同 \(key 不同\))?(?:\n提示: 有 (\d+) 个音符音色音调相同但时间不同 \(tick 不同\))?$/, function(m, k, i, t) {
                    var s = 'No duplicate notes found.\nCriterion: same tick, same instrument and same pitch, ignoring velocity.';
                    if (k) s += '\n\nHint: ' + k + ' note(s) share the same tick and pitch but differ in instrument';
                    if (i) s += '\nHint: ' + i + ' note(s) share the same tick and instrument but differ in pitch';
                    if (t) s += '\nHint: ' + t + ' note(s) share the same instrument and pitch but differ in tick';
                    return s;
                }],
                [/^将删除 (\d+) 个重复音符，是否继续？$/, 'Delete $1 duplicate note(s)? Continue?'],
                [/^已删除 (\d+) 个重复音符$/, 'Deleted $1 duplicate note(s)'],
                // 歌曲压缩
                [/^删除 (\d+) 个音符，保留 (\d+) 个。$/, 'Removed $1 note(s), kept $2.'],
                [/^压缩后上移填补了 (\d+) 个音符。$/, 'Moved $1 note(s) upward to fill the gaps.'],
                // 作品包 / 音色备份
                [/^作品包已导出，包含 (\d+) 个自定义音色音频。\n把 zip 分享给他人，导入后即可完整还原音色与歌曲。$/, 'Song pack exported with $1 custom-instrument audio file(s).\nShare the zip; importing it fully restores the instruments and song.'],
                [/^作品包导出失败: (.+)$/, function(m, msg) { return 'Song pack export failed: ' + translate(msg); }], [/^NBS 打包失败: (.+)$/, function(m, msg) { return 'NBS packing failed: ' + translate(msg); }],
                [/^已导出 (\d+) 个音色的备份。浏览器数据丢失后可随时导入恢复。$/, 'Backed up $1 instrument(s). You can import the backup anytime after losing browser data.'],
                [/^备份导出失败: (.+)$/, function(m, msg) { return 'Backup export failed: ' + translate(msg); }],
                [/^已存在同名音色「(.+)」，但音频内容不同。\n\n请选择处理方式：$/, 'An instrument named "$1" already exists, but the audio differs.\n\nChoose how to proceed:'],
                [/^音色备份导入完成（(\d+) 项）。$/, 'Instrument backup imported ($1 item(s)).'], [/^压缩包缺少 (.+)$/, 'The package is missing $1'],
                [/^无法识别的压缩包类型: (.+)$/, function(m, msg) { return 'Unrecognized package type: ' + translate(msg); }], [/^导入失败: (.+)$/, function(m, msg) { return 'Import failed: ' + translate(msg); }],
                [/^(.+) \(导入\)$/, '$1 (imported)'], [/^(.+) \(自定义音色\)$/, '$1 (custom instrument)']
            ],
            'ja-JP': [
                [/^音符:\s*(\d+)$/, '音符: $1'], [/^位置:\s*(\d+)$/, '位置: $1'],
                [/^录制到:\s*(.+)$/, '録音先: $1'], [/^已选择\s*(\d+)\s*个音符$/, '$1 ノートを選択中'],
                [/^已选择\s*(\d+)\s*个轨道$/, '$1 トラックを選択中'], [/^长度\s*(\d+)\s*步\s*·\s*(\d+)\s*个音符$/, '長さ $1 ステップ · $2 ノート'],
                [/^吸附到:\s*(.+)\s*\(每\s*(\d+)\s*tick\)$/, 'スナップ先: $1 (毎 $2 tick)'], [/^吸附网格:\s*(\d+)\s*tick$/, 'スナップグリッド: $1 tick'],
                [/^已连接:\s*(.+)$/, '接続済み: $1'], [/^已连接\s+(.+)$/, '接続済み $1'], [/^MIDI 输入\s*(.+)$/, 'MIDI 入力 $1'],
                [/^预计\s*(.+)$/, '推定: $1'], [/^已处理\s*(\d+)\s*个音符。$/, '$1 ノートを処理しました。'],
                [/^当前只选中了\s*(\d+)\s*个音符。$/, '現在 $1 ノートのみ選択されています。'],
                [/^已完成音域处理，调整了\s*(\d+)\s*个音符。$/, '音域処理が完了しました。$1 ノートを調整しました。'],
                [/^已处理\s*(\d+)\s*个音符，超出 Minecraft 标准音域的音符已按八度折叠。$/, '$1 ノートを処理しました。Minecraft 標準音域外のノートはオクターブ単位で折り返しました。'],
                [/^范围: (.+?) \((\d+) 个八度\)$/, '範囲: $1 ($2 オクターブ)'],
                [/^通道 <b>(\d+)<\/b>$/, 'チャンネル <b>$1</b>'],
                [/^已选择:\s*(\d+)\s*$/, '選択済み: $1'], [/^已选择:\s*(\d+)\s*个音符$/, '選択済み: $1 ノート'],
                // 音域处理模式提示 (整句)
                [/^MC 音域 F#3~F#5 \(MIDI 54~78\) · 不进行音域转换$/, 'Minecraft 音域 F#3-F#5 (MIDI 54-78) · 音域変換なし'],
                [/^MC 音域 F#3~F#5 \(MIDI 54~78\) · 超出音域的音符会按八度归一$/, 'Minecraft 音域 F#3-F#5 (MIDI 54-78) · 範囲外のノートはオクターブで折り返し'],
                [/^MC 音域 F#3~F#5 \(MIDI 54~78\) · 自动偏移、音色替代并强制归位$/, 'Minecraft 音域 F#3-F#5 (MIDI 54-78) · 自動シフト・音色置換・強制折り返し'],
                [/^MC 音域 F#3~F#5 \(MIDI 54~78\) · 自动偏移并按需使用音色替代$/, 'Minecraft 音域 F#3-F#5 (MIDI 54-78) · 自動シフト・必要に応じて音色置換'],
                // 音色库状态 (名称与引擎名也需翻译)
                [/^(.+) 已就绪 \((\d+) 个预设(?:, (.+))?\)$/, function(m, name, n, extra) {
                    return translate(name) + ' 準備完了 (' + n + ' プリセット' + (extra ? ', ' + translate(extra) : '') + ')';
                }],
                [/^(.+) 音色库已就绪 \((\d+) 个预设\)$/, function(m, name, n) {
                    return translate(name) + ' 音色ライブラリ準備完了 (' + n + ' プリセット)';
                }],
                [/^(.+) 音色库已就绪 \((.+)\) \((\d+) 个预设\)$/, function(m, name, eng, n) {
                    return translate(name) + ' 音色ライブラリ準備完了 (' + translate(eng) + ') (' + n + ' プリセット)';
                }],
                [/^正在下载 (.+)\.\.\.$/, function(m, name) { return translate(name) + ' をダウンロード中...'; }],
                // 默认音轨名
                [/^音轨 (\d+)$/, 'トラック $1'],
                // 错误消息 (前缀 + 内部消息递归翻译)
                [/^加载失败: (.+)$/, function(m, msg) { return '読み込みに失敗: ' + translate(msg); }],
                [/^保存失败: (.+)$/, function(m, msg) { return '保存に失敗: ' + translate(msg); }],
                [/^导出失败: (.+)$/, function(m, msg) { return 'エクスポートに失敗: ' + translate(msg); }],
                [/^MIDI 导入失败: (.+)$/, function(m, msg) { return 'MIDI インポートに失敗: ' + translate(msg); }],
                [/^MIDI 粘贴失败: (.+)$/, function(m, msg) { return 'MIDI 貼り付けに失敗: ' + translate(msg); }],
                [/^读取 MIDI 信息失败: (.+)$/, function(m, msg) { return 'MIDI 情報の読み取りに失敗: ' + translate(msg); }],
                [/^错误: (.+)$/, function(m, msg) { return 'エラー: ' + translate(msg); }],
                [/^加载NBS文件失败: (.+)$/, function(m, msg) { return 'NBS ファイルの読み込みに失敗: ' + translate(msg); }],
                [/^导出NBS失败: (.+)$/, function(m, msg) { return 'NBS エクスポートに失敗: ' + translate(msg); }],
                [/^导入MIDI失败: (.+)$/, function(m, msg) { return 'MIDI インポートに失敗: ' + translate(msg); }],
                [/^读取MIDI信息失败: (.+)$/, function(m, msg) { return 'MIDI 情報の読み取りに失敗: ' + translate(msg); }],
                [/^请求失败 \((\d+)\)$/, 'リクエストに失敗 ($1)'],
                [/^请求失败: (.+)$/, function(m, msg) { return 'リクエストに失敗: ' + translate(msg); }],
                // 確認ダイアログ・命名
                [/^将删除\s*(\d+)\s*个空轨 \(从\s*(\d+)\s*减到\s*(\d+)\)，是否继续？$/, '$1 個の空トラックを削除します (全 $2 → $3)。続行しますか?'],
                [/^删除音轨 "(.+)" 及其所有 Clip\?$/, 'トラック「$1」とそのすべての Clip を削除しますか?'],
                [/^(.+) \(副本\)$/, '$1 (コピー)'],
                [/^(.+) · (\d+) 音轨 · (\d+) 音符$/, '$1 · $2 トラック · $3 ノート'],
                // ============ 运行时补充正则 1 (ja-JP) ============
                [/^已选择: (.+)$/, '選択: $1'], [/^乐器 (\d+)$/, '楽器 $1'],
                [/^乐器 #(\d+)(.*)$/, function(m, num, rest) {
                    var s = '楽器 #' + num;
                    if (rest) {
                        s += rest.replace(/\s*·\s*(立体声|单声道)\s*/g, function(mm, ch) { return ' · ' + translate(ch); })
                                .replace(/\s*·\s*基准\s*/g, ' · 基準 ');
                    }
                    return s;
                }],
                [/^自定义音色 (\d+)$/, 'カスタム楽器 $1'], [/^自定义音色 #(\d+)$/, 'カスタム楽器 #$1'],
                [/^导入音色 (\d+)$/, 'インポート音色 $1'], [/^(\d+) 轨道$/, '$1 トラック'], [/^(\d+) 音符$/, '$1 ノート'],
                [/^通道 (\d+) · (\d+) 音符$/, 'チャンネル $1 · $2 ノート'], [/^鼓音符 (.+) · (.+)$/, 'ドラムノート $1 · $2'],
                [/^(.+)\(通道(\d+)\)$/, function(m, name, ch) { return translate(name) + '（チャンネル' + ch + '）'; }], [/^(.+) \(超出范围\)$/, function(m, name) { return translate(name) + '（範囲外）'; }],
                [/^MIDI 文件格式损坏或数据不完整 \(轨道 (\d+)\)$/, 'MIDI ファイルが破損または不完全です（トラック $1）'],
                [/^删除 Clip "(.+)"\?$/, 'Clip「$1」を削除しますか?'], [/^\(槽位 (\d+)\)$/, '（スロット $1）'],
                // 自定义音色导入/修正流程
                [/^来源文件: (.+) \(([\d.]+) MB\)$/, 'ソースファイル: $1 ($2 MB)'],
                [/^来源文件: (.+) \(([\d.]+) MB\) · 已按修正结果转换$/, 'ソースファイル: $1 ($2 MB) · 修正結果で変換済み'],
                [/^检测音高: (.+)$/, '検出ピッチ: $1'],
                [/^当前修正倍率 ×([\d.]+)。可点「试听」对比修正效果；满意后点下一步。$/, '現在の修正倍率 ×$1。「試聴」で効果を比較できます。問題なければ次へ進みます。'],
                [/^播放修正后采样 · 倍率 ×([\d.]+) · 输出基准 (.+)$/, '修正後サンプルの再生 · 倍率 ×$1 · 出力基準 $2'],
                [/^已导入自定义音色「(.+)」，可在乐器选择中选用$/, 'カスタム楽器「$1」をインポートしました。楽器選択で使用できます。'],
                [/^确定删除自定义音色「(.+)」吗？\n引用该音色的 NBS 文件中对应乐器将静音。$/, 'カスタム楽器「$1」を削除しますか?\nこれを参照する NBS ファイルの対応楽器は無音になります。'],
                // 消除重复音符
                [/^未发现重复音符。\n判定标准: 同一时间\(tick\) \+ 相同音色 \+ 相同音调，忽略音量差异。(?:\n\n提示: 有 (\d+) 个音符同一时间音调相同但音色不同 \(instrument 不同\))?(?:\n提示: 有 (\d+) 个音符同一时间音色相同但音调不同 \(key 不同\))?(?:\n提示: 有 (\d+) 个音符音色音调相同但时间不同 \(tick 不同\))?$/, function(m, k, i, t) {
                    var s = '重複ノートは見つかりませんでした。\n判定基準: 同一時間(tick) + 同一音色 + 同一音程、音量差は無視。';
                    if (k) s += '\n\nヒント: ' + k + ' ノートが同一時間・同一音程だが音色が異なります (instrument が異なる)';
                    if (i) s += '\nヒント: ' + i + ' ノートが同一時間・同一音色だが音程が異なります (key が異なる)';
                    if (t) s += '\nヒント: ' + t + ' ノートが同一音色・同一音程だが時間が異なります (tick が異なる)';
                    return s;
                }],
                [/^将删除 (\d+) 个重复音符，是否继续？$/, '重複ノート $1 個を削除します。続行しますか?'],
                [/^已删除 (\d+) 个重复音符$/, '$1 個の重複ノートを削除しました'],
                // 作品包 / 音色备份
                [/^作品包已导出，包含 (\d+) 个自定义音色音频。\n把 zip 分享给他人，导入后即可完整还原音色与歌曲。$/, '作品パックをエクスポートしました（カスタム楽器音声 $1 個を含む）。\nzip を共有すれば、インポート後に楽器と曲が完全に復元されます。'],
                [/^作品包导出失败: (.+)$/, function(m, msg) { return '作品パックのエクスポートに失敗: ' + translate(msg); }], [/^NBS 打包失败: (.+)$/, function(m, msg) { return 'NBS パッキングに失敗: ' + translate(msg); }],
                [/^已导出 (\d+) 个音色的备份。浏览器数据丢失后可随时导入恢复。$/, '$1 個の楽器バックアップをエクスポートしました。ブラウザデータが失われても、いつでもインポートして復元できます。'],
                [/^备份导出失败: (.+)$/, function(m, msg) { return 'バックアップのエクスポートに失敗: ' + translate(msg); }],
                [/^已存在同名音色「(.+)」，但音频内容不同。\n\n请选择处理方式：$/, '同名の楽器「$1」が既に存在しますが、音声内容が異なります。\n\n処理方法を選択してください:'],
                [/^音色备份导入完成（(\d+) 项）。$/, '楽器バックアップのインポートが完了しました（$1 項目）。'], [/^压缩包缺少 (.+)$/, 'パッケージに $1 がありません'],
                [/^无法识别的压缩包类型: (.+)$/, function(m, msg) { return '認識できないパッケージタイプ: ' + translate(msg); }], [/^导入失败: (.+)$/, function(m, msg) { return 'インポートに失敗: ' + translate(msg); }],
                [/^(.+) \(导入\)$/, '$1（インポート）'], [/^(.+) \(自定义音色\)$/, '$1（カスタム楽器）']
            ],
            'pt-BR': [
                [/^音符:\s*(\d+)$/, 'Notas: $1'], [/^位置:\s*(\d+)$/, 'Posição: $1'],
                [/^录制到:\s*(.+)$/, 'Gravando em: $1'], [/^已选择\s*(\d+)\s*个音符$/, '$1 nota(s) selecionada(s)'],
                [/^已选择\s*(\d+)\s*个轨道$/, '$1 faixa(s) selecionada(s)'], [/^长度\s*(\d+)\s*步\s*·\s*(\d+)\s*个音符$/, 'Duração $1 passos · $2 nota(s)'],
                [/^吸附到:\s*(.+)\s*\(每\s*(\d+)\s*tick\)$/, 'Quantizar em: $1 (a cada $2 ticks)'], [/^吸附网格:\s*(\d+)\s*tick$/, 'Grade: $1 ticks'],
                [/^已连接:\s*(.+)$/, 'Conectado: $1'], [/^已连接\s+(.+)$/, 'Conectado $1'], [/^MIDI 输入\s*(.+)$/, 'Entrada MIDI $1'],
                [/^预计\s*(.+)$/, 'Estimado: $1'], [/^已处理\s*(\d+)\s*个音符。$/, '$1 nota(s) processada(s).'],
                [/^当前只选中了\s*(\d+)\s*个音符。$/, 'Apenas $1 nota(s) está(ão) selecionada(s).'],
                [/^已完成音域处理，调整了\s*(\d+)\s*个音符。$/, 'Processamento de extensão concluído. $1 nota(s) ajustada(s).'],
                [/^已处理\s*(\d+)\s*个音符，超出 Minecraft 标准音域的音符已按八度折叠。$/, '$1 nota(s) processada(s). Notas fora da extensão do Minecraft foram dobradas por oitava.'],
                [/^范围: (.+?) \((\d+) 个八度\)$/, 'Extensão: $1 ($2 oitavas)'],
                [/^通道 <b>(\d+)<\/b>$/, 'Canal <b>$1</b>'],
                [/^已选择:\s*(\d+)\s*$/, 'Selecionado: $1'], [/^已选择:\s*(\d+)\s*个音符$/, 'Selecionado: $1 nota(s)'],
                // 音域处理模式提示 (整句)
                [/^MC 音域 F#3~F#5 \(MIDI 54~78\) · 不进行音域转换$/, 'Extensão do Minecraft F#3-F#5 (MIDI 54-78) · Sem conversão de extensão'],
                [/^MC 音域 F#3~F#5 \(MIDI 54~78\) · 超出音域的音符会按八度归一$/, 'Extensão do Minecraft F#3-F#5 (MIDI 54-78) · Notas fora da extensão dobradas por oitava'],
                [/^MC 音域 F#3~F#5 \(MIDI 54~78\) · 自动偏移、音色替代并强制归位$/, 'Extensão do Minecraft F#3-F#5 (MIDI 54-78) · Auto-shift, substituição de timbre e dobra forçada'],
                [/^MC 音域 F#3~F#5 \(MIDI 54~78\) · 自动偏移并按需使用音色替代$/, 'Extensão do Minecraft F#3-F#5 (MIDI 54-78) · Auto-shift com substituição de timbre sob demanda'],
                // 音色库状态 (名称与引擎名也需翻译)
                [/^(.+) 已就绪 \((\d+) 个预设(?:, (.+))?\)$/, function(m, name, n, extra) {
                    return translate(name) + ' pronto (' + n + ' presets' + (extra ? ', ' + translate(extra) : '') + ')';
                }],
                [/^(.+) 音色库已就绪 \((\d+) 个预设\)$/, function(m, name, n) {
                    return translate(name) + ' soundfont pronto (' + n + ' presets)';
                }],
                [/^(.+) 音色库已就绪 \((.+)\) \((\d+) 个预设\)$/, function(m, name, eng, n) {
                    return translate(name) + ' soundfont pronto (' + translate(eng) + ') (' + n + ' presets)';
                }],
                [/^正在下载 (.+)\.\.\.$/, function(m, name) { return 'Baixando ' + translate(name) + '...'; }],
                // 默认音轨名
                [/^音轨 (\d+)$/, 'Faixa $1'],
                // 错误消息 (前缀 + 内部消息递归翻译)
                [/^加载失败: (.+)$/, function(m, msg) { return 'Falha ao carregar: ' + translate(msg); }],
                [/^保存失败: (.+)$/, function(m, msg) { return 'Falha ao salvar: ' + translate(msg); }],
                [/^导出失败: (.+)$/, function(m, msg) { return 'Falha na exportação: ' + translate(msg); }],
                [/^MIDI 导入失败: (.+)$/, function(m, msg) { return 'Falha na importação MIDI: ' + translate(msg); }],
                [/^MIDI 粘贴失败: (.+)$/, function(m, msg) { return 'Falha ao colar MIDI: ' + translate(msg); }],
                [/^读取 MIDI 信息失败: (.+)$/, function(m, msg) { return 'Falha ao ler informações MIDI: ' + translate(msg); }],
                [/^错误: (.+)$/, function(m, msg) { return 'Erro: ' + translate(msg); }],
                [/^加载NBS文件失败: (.+)$/, function(m, msg) { return 'Falha ao carregar arquivo NBS: ' + translate(msg); }],
                [/^导出NBS失败: (.+)$/, function(m, msg) { return 'Falha na exportação NBS: ' + translate(msg); }],
                [/^导入MIDI失败: (.+)$/, function(m, msg) { return 'Falha na importação MIDI: ' + translate(msg); }],
                [/^读取MIDI信息失败: (.+)$/, function(m, msg) { return 'Falha ao ler informações MIDI: ' + translate(msg); }],
                [/^请求失败 \((\d+)\)$/, 'Falha na solicitação ($1)'],
                [/^请求失败: (.+)$/, function(m, msg) { return 'Falha na solicitação: ' + translate(msg); }],
                // 确认对话框与命名
                [/^将删除\s*(\d+)\s*个空轨 \(从\s*(\d+)\s*减到\s*(\d+)\)，是否继续？$/, 'Excluir $1 faixa(s) vazia(s) (de $2 para $3)? Continuar?'],
                [/^删除音轨 "(.+)" 及其所有 Clip\?$/, 'Excluir a faixa "$1" e todos os seus clipes?'],
                [/^(.+) \(副本\)$/, '$1 (cópia)'],
                [/^(.+) · (\d+) 音轨 · (\d+) 音符$/, '$1 · $2 faixa(s) · $3 nota(s)'],
                // ============ 运行时补充正则 1 (pt-BR) ============
                [/^已选择: (.+)$/, 'Selecionado: $1'], [/^乐器 (\d+)$/, 'Instrumento $1'],
                [/^乐器 #(\d+)(.*)$/, function(m, num, rest) {
                    var s = 'Instrumento #' + num;
                    if (rest) {
                        s += rest.replace(/\s*·\s*(立体声|单声道)\s*/g, function(mm, ch) { return ' · ' + translate(ch); })
                                .replace(/\s*·\s*基准\s*/g, ' · base ');
                    }
                    return s;
                }],
                [/^自定义音色 (\d+)$/, 'Instrumento personalizado $1'], [/^自定义音色 #(\d+)$/, 'Instrumento personalizado #$1'],
                [/^导入音色 (\d+)$/, 'Importar instrumento $1'], [/^(\d+) 轨道$/, '$1 faixa(s)'], [/^(\d+) 音符$/, '$1 nota(s)'],
                [/^通道 (\d+) · (\d+) 音符$/, 'Canal $1 · $2 nota(s)'], [/^鼓音符 (.+) · (.+)$/, 'Nota de bateria $1 · $2'],
                [/^(.+)\(通道(\d+)\)$/, function(m, name, ch) { return translate(name) + ' (canal ' + ch + ')'; }], [/^(.+) \(超出范围\)$/, function(m, name) { return translate(name) + ' (fora da extensão)'; }],
                [/^MIDI 文件格式损坏或数据不完整 \(轨道 (\d+)\)$/, 'Arquivo MIDI corrompido ou incompleto (faixa $1)'],
                [/^删除 Clip "(.+)"\?$/, 'Excluir o clipe "$1"?'], [/^\(槽位 (\d+)\)$/, '(slot $1)'],
                // 自定义音色导入/修正流程
                [/^来源文件: (.+) \(([\d.]+) MB\)$/, 'Arquivo de origem: $1 ($2 MB)'],
                [/^来源文件: (.+) \(([\d.]+) MB\) · 已按修正结果转换$/, 'Arquivo de origem: $1 ($2 MB) · convertido conforme correção'],
                [/^检测音高: (.+)$/, 'Altura detectada: $1'],
                [/^当前修正倍率 ×([\d.]+)。可点「试听」对比修正效果；满意后点下一步。$/, 'Fator de correção atual ×$1. Clique em "Prévia" para comparar; clique em Avançar quando estiver satisfeito.'],
                [/^播放修正后采样 · 倍率 ×([\d.]+) · 输出基准 (.+)$/, 'Reprodução da amostra corrigida · fator ×$1 · base de saída $2'],
                [/^已导入自定义音色「(.+)」，可在乐器选择中选用$/, 'Instrumento personalizado "$1" importado. Você pode selecioná-lo no seletor de instrumentos.'],
                [/^确定删除自定义音色「(.+)」吗？\n引用该音色的 NBS 文件中对应乐器将静音。$/, 'Excluir o instrumento personalizado "$1"?\nOs instrumentos que o referenciam em arquivos NBS ficarão sem som.'],
                // 消除重复音符
                [/^未发现重复音符。\n判定标准: 同一时间\(tick\) \+ 相同音色 \+ 相同音调，忽略音量差异。(?:\n\n提示: 有 (\d+) 个音符同一时间音调相同但音色不同 \(instrument 不同\))?(?:\n提示: 有 (\d+) 个音符同一时间音色相同但音调不同 \(key 不同\))?(?:\n提示: 有 (\d+) 个音符音色音调相同但时间不同 \(tick 不同\))?$/, function(m, k, i, t) {
                    var s = 'Nenhuma nota duplicada encontrada.\nCritério: mesmo tick + mesmo instrumento + mesma altura, ignorando a intensidade.';
                    if (k) s += '\n\nDica: ' + k + ' nota(s) têm o mesmo tick e altura, mas instrumentos diferentes';
                    if (i) s += '\nDica: ' + i + ' nota(s) têm o mesmo tick e instrumento, mas alturas diferentes';
                    if (t) s += '\nDica: ' + t + ' nota(s) têm o mesmo instrumento e altura, mas ticks diferentes';
                    return s;
                }],
                [/^将删除 (\d+) 个重复音符，是否继续？$/, 'Excluir $1 nota(s) duplicada(s)? Continuar?'],
                [/^已删除 (\d+) 个重复音符$/, '$1 nota(s) duplicada(s) excluída(s)'],
                // 作品包 / 音色备份
                [/^作品包已导出，包含 (\d+) 个自定义音色音频。\n把 zip 分享给他人，导入后即可完整还原音色与歌曲。$/, 'Pacote de música exportado com $1 arquivo(s) de áudio de instrumentos personalizados.\nCompartilhe o zip; ao importá-lo, os instrumentos e a música são totalmente restaurados.'],
                [/^作品包导出失败: (.+)$/, function(m, msg) { return 'Falha ao exportar o pacote de música: ' + translate(msg); }], [/^NBS 打包失败: (.+)$/, function(m, msg) { return 'Falha ao empacotar NBS: ' + translate(msg); }],
                [/^已导出 (\d+) 个音色的备份。浏览器数据丢失后可随时导入恢复。$/, 'Backup de $1 instrumento(s) exportado. Você pode importá-lo a qualquer momento após perder os dados do navegador.'],
                [/^备份导出失败: (.+)$/, function(m, msg) { return 'Falha ao exportar o backup: ' + translate(msg); }],
                [/^已存在同名音色「(.+)」，但音频内容不同。\n\n请选择处理方式：$/, 'Já existe um instrumento chamado "$1", mas o áudio é diferente.\n\nEscolha como prosseguir:'],
                [/^音色备份导入完成（(\d+) 项）。$/, 'Backup de instrumentos importado ($1 item(ns)).'], [/^压缩包缺少 (.+)$/, 'O pacote está sem $1'],
                [/^无法识别的压缩包类型: (.+)$/, function(m, msg) { return 'Tipo de pacote não reconhecido: ' + translate(msg); }], [/^导入失败: (.+)$/, function(m, msg) { return 'Falha na importação: ' + translate(msg); }],
                [/^(.+) \(导入\)$/, '$1 (importado)'], [/^(.+) \(自定义音色\)$/, '$1 (instrumento personalizado)']
            ],
            'id-ID': [
                [/^音符:\s*(\d+)$/, 'Not: $1'], [/^位置:\s*(\d+)$/, 'Posisi: $1'],
                [/^录制到:\s*(.+)$/, 'Rekam ke: $1'], [/^已选择\s*(\d+)\s*个音符$/, '$1 not dipilih'],
                [/^已选择\s*(\d+)\s*个轨道$/, '$1 trek dipilih'], [/^长度\s*(\d+)\s*步\s*·\s*(\d+)\s*个音符$/, 'Panjang $1 langkah · $2 not'],
                [/^吸附到:\s*(.+)\s*\(每\s*(\d+)\s*tick\)$/, 'Kuantisasi ke: $1 (setiap $2 tick)'], [/^吸附网格:\s*(\d+)\s*tick$/, 'Kisi: $1 tick'],
                [/^已连接:\s*(.+)$/, 'Terhubung: $1'], [/^已连接\s+(.+)$/, 'Terhubung $1'], [/^MIDI 输入\s*(.+)$/, 'Input MIDI $1'],
                [/^预计\s*(.+)$/, 'Perkiraan $1'], [/^已处理\s*(\d+)\s*个音符。$/, '$1 not diproses.'],
                [/^当前只选中了\s*(\d+)\s*个音符。$/, 'Hanya $1 not yang dipilih.'],
                [/^已完成音域处理，调整了\s*(\d+)\s*个音符。$/, 'Pemrosesan rentang selesai. $1 not disesuaikan.'],
                [/^已处理\s*(\d+)\s*个音符，超出 Minecraft 标准音域的音符已按八度折叠。$/, '$1 not diproses. Not di luar rentang Minecraft dilipat per oktaf.'],
                [/^范围: (.+?) \((\d+) 个八度\)$/, 'Rentang: $1 ($2 oktaf)'],
                [/^通道 <b>(\d+)<\/b>$/, 'Kanal <b>$1</b>'],
                [/^已选择:\s*(\d+)\s*$/, 'Terpilih: $1'], [/^已选择:\s*(\d+)\s*个音符$/, 'Terpilih: $1 not'],
                // 音域处理模式提示 (整句)
                [/^MC 音域 F#3~F#5 \(MIDI 54~78\) · 不进行音域转换$/, 'Rentang Minecraft F#3-F#5 (MIDI 54-78) · Tanpa konversi rentang'],
                [/^MC 音域 F#3~F#5 \(MIDI 54~78\) · 超出音域的音符会按八度归一$/, 'Rentang Minecraft F#3-F#5 (MIDI 54-78) · Not di luar rentang dilipat per oktaf'],
                [/^MC 音域 F#3~F#5 \(MIDI 54~78\) · 自动偏移、音色替代并强制归位$/, 'Rentang Minecraft F#3-F#5 (MIDI 54-78) · Geser otomatis, penggantian timbre, dan lipat paksa'],
                [/^MC 音域 F#3~F#5 \(MIDI 54~78\) · 自动偏移并按需使用音色替代$/, 'Rentang Minecraft F#3-F#5 (MIDI 54-78) · Geser otomatis dengan penggantian timbre sesuai kebutuhan'],
                // 音色库状态 (名称与引擎名也需翻译)
                [/^(.+) 已就绪 \((\d+) 个预设(?:, (.+))?\)$/, function(m, name, n, extra) {
                    return translate(name) + ' siap (' + n + ' preset' + (extra ? ', ' + translate(extra) : '') + ')';
                }],
                [/^(.+) 音色库已就绪 \((\d+) 个预设\)$/, function(m, name, n) {
                    return translate(name) + ' soundfont siap (' + n + ' preset)';
                }],
                [/^(.+) 音色库已就绪 \((.+)\) \((\d+) 个预设\)$/, function(m, name, eng, n) {
                    return translate(name) + ' soundfont siap (' + translate(eng) + ') (' + n + ' preset)';
                }],
                [/^正在下载 (.+)\.\.\.$/, function(m, name) { return 'Mengunduh ' + translate(name) + '...'; }],
                // 默认音轨名
                [/^音轨 (\d+)$/, 'Trek $1'],
                // 错误消息 (前缀 + 内部消息递归翻译)
                [/^加载失败: (.+)$/, function(m, msg) { return 'Gagal memuat: ' + translate(msg); }],
                [/^保存失败: (.+)$/, function(m, msg) { return 'Gagal menyimpan: ' + translate(msg); }],
                [/^导出失败: (.+)$/, function(m, msg) { return 'Gagal mengekspor: ' + translate(msg); }],
                [/^MIDI 导入失败: (.+)$/, function(m, msg) { return 'Gagal mengimpor MIDI: ' + translate(msg); }],
                [/^MIDI 粘贴失败: (.+)$/, function(m, msg) { return 'Gagal menempel MIDI: ' + translate(msg); }],
                [/^读取 MIDI 信息失败: (.+)$/, function(m, msg) { return 'Gagal membaca info MIDI: ' + translate(msg); }],
                [/^错误: (.+)$/, function(m, msg) { return 'Error: ' + translate(msg); }],
                [/^加载NBS文件失败: (.+)$/, function(m, msg) { return 'Gagal memuat berkas NBS: ' + translate(msg); }],
                [/^导出NBS失败: (.+)$/, function(m, msg) { return 'Gagal mengekspor NBS: ' + translate(msg); }],
                [/^导入MIDI失败: (.+)$/, function(m, msg) { return 'Gagal mengimpor MIDI: ' + translate(msg); }],
                [/^读取MIDI信息失败: (.+)$/, function(m, msg) { return 'Gagal membaca info MIDI: ' + translate(msg); }],
                [/^请求失败 \((\d+)\)$/, 'Permintaan gagal ($1)'],
                [/^请求失败: (.+)$/, function(m, msg) { return 'Permintaan gagal: ' + translate(msg); }],
                // 确认对话框与命名
                [/^将删除\s*(\d+)\s*个空轨 \(从\s*(\d+)\s*减到\s*(\d+)\)，是否继续？$/, 'Hapus $1 trek kosong (dari $2 menjadi $3)? Lanjutkan?'],
                [/^删除音轨 "(.+)" 及其所有 Clip\?$/, 'Hapus trek "$1" beserta semua Clip-nya?'],
                [/^(.+) \(副本\)$/, '$1 (salinan)'],
                [/^(.+) · (\d+) 音轨 · (\d+) 音符$/, '$1 · $2 trek · $3 not'],
                // ============ 运行时补充正则 1 (id-ID) ============
                [/^已选择: (.+)$/, 'Terpilih: $1'], [/^乐器 (\d+)$/, 'Instrumen $1'],
                [/^乐器 #(\d+)(.*)$/, function(m, num, rest) {
                    var s = 'Instrumen #' + num;
                    if (rest) {
                        s += rest.replace(/\s*·\s*(立体声|单声道)\s*/g, function(mm, ch) { return ' · ' + translate(ch); })
                                .replace(/\s*·\s*基准\s*/g, ' · dasar ');
                    }
                    return s;
                }],
                [/^自定义音色 (\d+)$/, 'Instrumen kustom $1'], [/^自定义音色 #(\d+)$/, 'Instrumen kustom #$1'],
                [/^导入音色 (\d+)$/, 'Impor instrumen $1'], [/^(\d+) 轨道$/, '$1 trek'], [/^(\d+) 音符$/, '$1 not'],
                [/^通道 (\d+) · (\d+) 音符$/, 'Kanal $1 · $2 not'], [/^鼓音符 (.+) · (.+)$/, 'Not drum $1 · $2'],
                [/^(.+)\(通道(\d+)\)$/, function(m, name, ch) { return translate(name) + ' (kanal ' + ch + ')'; }], [/^(.+) \(超出范围\)$/, function(m, name) { return translate(name) + ' (di luar rentang)'; }],
                [/^MIDI 文件格式损坏或数据不完整 \(轨道 (\d+)\)$/, 'Berkas MIDI rusak atau tidak lengkap (trek $1)'],
                [/^删除 Clip "(.+)"\?$/, 'Hapus klip "$1"?'], [/^\(槽位 (\d+)\)$/, '(slot $1)'],
                // 自定义音色导入/修正流程
                [/^来源文件: (.+) \(([\d.]+) MB\)$/, 'Berkas sumber: $1 ($2 MB)'],
                [/^来源文件: (.+) \(([\d.]+) MB\) · 已按修正结果转换$/, 'Berkas sumber: $1 ($2 MB) · dikonversi sesuai koreksi'],
                [/^检测音高: (.+)$/, 'Nada terdeteksi: $1'],
                [/^当前修正倍率 ×([\d.]+)。可点「试听」对比修正效果；满意后点下一步。$/, 'Faktor koreksi saat ini ×$1. Klik "Pratinjau" untuk membandingkan; klik Berikutnya jika sudah puas.'],
                [/^播放修正后采样 · 倍率 ×([\d.]+) · 输出基准 (.+)$/, 'Pemutaran sampel terkoreksi · faktor ×$1 · basis keluaran $2'],
                [/^已导入自定义音色「(.+)」，可在乐器选择中选用$/, 'Instrumen kustom "$1" diimpor. Anda dapat memilihnya di pemilih instrumen.'],
                [/^确定删除自定义音色「(.+)」吗？\n引用该音色的 NBS 文件中对应乐器将静音。$/, 'Hapus instrumen kustom "$1"?\nInstrumen yang merujuknya di berkas NBS akan senyap.'],
                // 消除重复音符
                [/^未发现重复音符。\n判定标准: 同一时间\(tick\) \+ 相同音色 \+ 相同音调，忽略音量差异。(?:\n\n提示: 有 (\d+) 个音符同一时间音调相同但音色不同 \(instrument 不同\))?(?:\n提示: 有 (\d+) 个音符同一时间音色相同但音调不同 \(key 不同\))?(?:\n提示: 有 (\d+) 个音符音色音调相同但时间不同 \(tick 不同\))?$/, function(m, k, i, t) {
                    var s = 'Tidak ada not duplikat yang ditemukan.\nKriteria: tick + instrumen + nada yang sama, mengabaikan kecepatan.';
                    if (k) s += '\n\nTips: ' + k + ' not memiliki tick dan nada sama tetapi instrumen berbeda';
                    if (i) s += '\nTips: ' + i + ' not memiliki tick dan instrumen sama tetapi nada berbeda';
                    if (t) s += '\nTips: ' + t + ' not memiliki instrumen dan nada sama tetapi tick berbeda';
                    return s;
                }],
                [/^将删除 (\d+) 个重复音符，是否继续？$/, 'Hapus $1 not duplikat? Lanjutkan?'],
                [/^已删除 (\d+) 个重复音符$/, '$1 not duplikat dihapus'],
                // 作品包 / 音色备份
                [/^作品包已导出，包含 (\d+) 个自定义音色音频。\n把 zip 分享给他人，导入后即可完整还原音色与歌曲。$/, 'Paket lagu diekspor dengan $1 berkas audio instrumen kustom.\nBagikan zip-nya; setelah diimpor, instrumen dan lagu akan dipulihkan sepenuhnya.'],
                [/^作品包导出失败: (.+)$/, function(m, msg) { return 'Gagal mengekspor paket lagu: ' + translate(msg); }], [/^NBS 打包失败: (.+)$/, function(m, msg) { return 'Gagal mengemas NBS: ' + translate(msg); }],
                [/^已导出 (\d+) 个音色的备份。浏览器数据丢失后可随时导入恢复。$/, 'Backup $1 instrumen diekspor. Anda dapat mengimpornya kapan saja setelah data peramban hilang.'],
                [/^备份导出失败: (.+)$/, function(m, msg) { return 'Gagal mengekspor cadangan: ' + translate(msg); }],
                [/^已存在同名音色「(.+)」，但音频内容不同。\n\n请选择处理方式：$/, 'Instrumen bernama "$1" sudah ada, tetapi audio berbeda.\n\nPilih cara melanjutkan:'],
                [/^音色备份导入完成（(\d+) 项）。$/, 'Backup instrumen diimpor ($1 item).'], [/^压缩包缺少 (.+)$/, 'Paket kehilangan $1'],
                [/^无法识别的压缩包类型: (.+)$/, function(m, msg) { return 'Jenis paket tidak dikenal: ' + translate(msg); }], [/^导入失败: (.+)$/, function(m, msg) { return 'Gagal mengimpor: ' + translate(msg); }],
                [/^(.+) \(导入\)$/, '$1 (diimpor)'], [/^(.+) \(自定义音色\)$/, '$1 (instrumen kustom)']
            ],
            // 以下语言仅补充「消除重复音符」相关动态句, 其余动态句仍回退 en-US
            'es-ES': [
                [/^未发现重复音符。\n判定标准: 同一时间\(tick\) \+ 相同音色 \+ 相同音调，忽略音量差异。(?:\n\n提示: 有 (\d+) 个音符同一时间音调相同但音色不同 \(instrument 不同\))?(?:\n提示: 有 (\d+) 个音符同一时间音色相同但音调不同 \(key 不同\))?(?:\n提示: 有 (\d+) 个音符音色音调相同但时间不同 \(tick 不同\))?$/, function(m, k, i, t) {
                    var s = 'No se encontraron notas duplicadas.\nCriterio: mismo tick + mismo instrumento + misma altura, ignorando la velocidad.';
                    if (k) s += '\n\nSugerencia: ' + k + ' nota(s) comparten el mismo tick y altura pero distinto instrumento';
                    if (i) s += '\nSugerencia: ' + i + ' nota(s) comparten el mismo tick e instrumento pero distinta altura';
                    if (t) s += '\nSugerencia: ' + t + ' nota(s) comparten el mismo instrumento y altura pero distinto tick';
                    return s;
                }],
                [/^将删除 (\d+) 个重复音符，是否继续？$/, '¿Eliminar $1 nota(s) duplicada(s)? ¿Continuar?'],
                [/^已删除 (\d+) 个重复音符$/, '$1 nota(s) duplicada(s) eliminada(s)']
            ],
            'ru-RU': [
                [/^未发现重复音符。\n判定标准: 同一时间\(tick\) \+ 相同音色 \+ 相同音调，忽略音量差异。(?:\n\n提示: 有 (\d+) 个音符同一时间音调相同但音色不同 \(instrument 不同\))?(?:\n提示: 有 (\d+) 个音符同一时间音色相同但音调不同 \(key 不同\))?(?:\n提示: 有 (\d+) 个音符音色音调相同但时间不同 \(tick 不同\))?$/, function(m, k, i, t) {
                    var s = 'Дубликаты нот не найдены.\nКритерий: тот же tick + тот же инструмент + та же высота, разница громкости игнорируется.';
                    if (k) s += '\n\nПодсказка: ' + k + ' нот(ы) имеют тот же tick и высоту, но другой инструмент';
                    if (i) s += '\nПодсказка: ' + i + ' нот(ы) имеют тот же tick и инструмент, но другую высоту';
                    if (t) s += '\nПодсказка: ' + t + ' нот(ы) имеют тот же инструмент и высоту, но другой tick';
                    return s;
                }],
                [/^将删除 (\d+) 个重复音符，是否继续？$/, 'Удалить $1 дублирующихся нот? Продолжить?'],
                [/^已删除 (\d+) 个重复音符$/, '$1 дублирующихся нот удалено']
            ],
            'de-DE': [
                [/^未发现重复音符。\n判定标准: 同一时间\(tick\) \+ 相同音色 \+ 相同音调，忽略音量差异。(?:\n\n提示: 有 (\d+) 个音符同一时间音调相同但音色不同 \(instrument 不同\))?(?:\n提示: 有 (\d+) 个音符同一时间音色相同但音调不同 \(key 不同\))?(?:\n提示: 有 (\d+) 个音符音色音调相同但时间不同 \(tick 不同\))?$/, function(m, k, i, t) {
                    var s = 'Keine doppelten Noten gefunden.\nKriterium: gleicher Tick + gleiches Instrument + gleiche Tonhöhe, Lautstärke wird ignoriert.';
                    if (k) s += '\n\nHinweis: ' + k + ' Note(n) haben den gleichen Tick und dieselbe Tonhöhe, aber ein anderes Instrument';
                    if (i) s += '\nHinweis: ' + i + ' Note(n) haben den gleichen Tick und dasselbe Instrument, aber eine andere Tonhöhe';
                    if (t) s += '\nHinweis: ' + t + ' Note(n) haben dasselbe Instrument und dieselbe Tonhöhe, aber einen anderen Tick';
                    return s;
                }],
                [/^将删除 (\d+) 个重复音符，是否继续？$/, '$1 doppelte Note(n) löschen? Fortfahren?'],
                [/^已删除 (\d+) 个重复音符$/, '$1 doppelte Note(n) gelöscht']
            ],
            'fr-FR': [
                [/^未发现重复音符。\n判定标准: 同一时间\(tick\) \+ 相同音色 \+ 相同音调，忽略音量差异。(?:\n\n提示: 有 (\d+) 个音符同一时间音调相同但音色不同 \(instrument 不同\))?(?:\n提示: 有 (\d+) 个音符同一时间音色相同但音调不同 \(key 不同\))?(?:\n提示: 有 (\d+) 个音符音色音调相同但时间不同 \(tick 不同\))?$/, function(m, k, i, t) {
                    var s = 'Aucune note en double trouvée.\nCritère : même tick + même instrument + même hauteur, la vélocité est ignorée.';
                    if (k) s += '\n\nAstuce : ' + k + ' note(s) partagent le même tick et la même hauteur mais un instrument différent';
                    if (i) s += '\nAstuce : ' + i + ' note(s) partagent le même tick et le même instrument mais une hauteur différente';
                    if (t) s += '\nAstuce : ' + t + ' note(s) partagent le même instrument et la même hauteur mais un tick différent';
                    return s;
                }],
                [/^将删除 (\d+) 个重复音符，是否继续？$/, 'Supprimer $1 note(s) en double ? Continuer ?'],
                [/^已删除 (\d+) 个重复音符$/, '$1 note(s) en double supprimée(s)']
            ],
            'ko-KR': [
                [/^未发现重复音符。\n判定标准: 同一时间\(tick\) \+ 相同音色 \+ 相同音调，忽略音量差异。(?:\n\n提示: 有 (\d+) 个音符同一时间音调相同但音色不同 \(instrument 不同\))?(?:\n提示: 有 (\d+) 个音符同一时间音色相同但音调不同 \(key 不同\))?(?:\n提示: 有 (\d+) 个音符音色音调相同但时间不同 \(tick 不同\))?$/, function(m, k, i, t) {
                    var s = '중복 노트를 찾지 못했습니다.\n기준: 같은 tick + 같은 악기 + 같은 음높이, 음량 차이는 무시';
                    if (k) s += '\n\n힌트: ' + k + '개 노트가 같은 tick과 음높이지만 악기가 다릅니다';
                    if (i) s += '\n힌트: ' + i + '개 노트가 같은 tick과 악기지만 음높이가 다릅니다';
                    if (t) s += '\n힌트: ' + t + '개 노트가 같은 악기와 음높이지만 tick이 다릅니다';
                    return s;
                }],
                [/^将删除 (\d+) 个重复音符，是否继续？$/, '중복 노트 $1개를 삭제할까요? 계속하시겠습니까?'],
                [/^已删除 (\d+) 个重复音符$/, '중복 노트 $1개를 삭제했습니다']
            ]
        };
        return _patternTable;
    }

    // 动态句翻译: 按当前语言匹配中文源句, 未命中时回退 en-US
    //
    // 设计目的: 播放时 "位置: 57" 这类句子每秒重译十几次, 逐条跑 300 条正则代价极高.
    // 约定: 纯 ASCII 文本不可能命中任何模式, 直接返回; 结果按原文缓存 (上限 2000 条).
    var _patternCache = {};
    var _patternCacheSize = 0;
    function translatePattern(text) {
        var cached = _patternCache[text];
        if (cached !== undefined) return cached;
        if (!/[\u3400-\u9fff]/.test(text)) return text;
        var patterns = patternTable();
        var out = text;
        var list = patterns[current] || [];
        for (var i = 0; i < list.length && out === text; i++) {
            if (list[i][0].test(text)) out = text.replace(list[i][0], list[i][1]);
        }
        // 兜底: 当前语言未覆盖的动态句回退到 en-US, 避免中文泄漏到非中文界面
        var fallback = patterns['en-US'] || [];
        for (var j = 0; j < fallback.length && out === text; j++) {
            if (fallback[j][0].test(text)) out = text.replace(fallback[j][0], fallback[j][1]);
        }
        if (_patternCacheSize >= 2000) {
            _patternCache = {};
            _patternCacheSize = 0;
        }
        _patternCache[text] = out;
        _patternCacheSize++;
        return out;
    }

    function translate(text) {
        // zh-CN 是源语言，键本身就是中文，不翻译
        if (current === 'zh-CN') return text;
        var dictionary = UI_TEXT[current] || {};
        // 本地词典缺失时回退到英文 (en-US), 避免中文泄漏到非中文界面
        return dictionary[text] || UI_TEXT['en-US'][text] || translatePattern(text);
    }

    // 是否位于 data-i18n-skip 祖先内
    //
    // 设计目的: 播放进度/歌词/fps 等高频或用户自撰文本不该参与翻译, 否则每次 DOM
    // 写入都会换来一次无意义的词条查找与回写, 这是观察器的主要成本来源.
    // 约定: 文本节点从父元素开始找, 元素自身带标记也算命中; 无 closest 时逐级上溯.
    function insideI18nSkip(node) {
        if (!node) return false;
        var element = node.nodeType === 1 ? node : node.parentElement;
        if (!element) return false;
        try {
            if (element.closest) return !!element.closest('[data-i18n-skip]');
        } catch (ignore) {}
        // 兜底: 老旧环境没有 closest 或选择器报错时手工上溯
        while (element) {
            if (element.hasAttribute && element.hasAttribute('data-i18n-skip')) return true;
            element = element.parentElement;
        }
        return false;
    }

    // 翻译单个文本节点 (记录原文, 避免二次翻译污染)
    //
    // 设计目的: 播放时只有少数节点在变, 必须能按节点重译, 而不是每次重扫整页.
    // 约定: 带 data-i18n-skip 的子树整体跳过; 原文保存在 sourceText 中,
    // 当前值与原文/上次渲染值都不同时视为新原文.
    function translateTextNode(node) {
        if (insideI18nSkip(node)) return;
        var parent = node.parentElement;
        if (!parent || parent.tagName === 'SCRIPT' || parent.tagName === 'STYLE') return;
        var name = node.nodeValue;
        var entry = sourceText.get(node);
        if (!entry || (name !== entry.source && name !== entry.rendered)) {
            entry = { source: name, rendered: name };
            sourceText.set(node, entry);
        }
        var leading = (entry.source.match(/^\s*/) || [''])[0];
        var trailing = (entry.source.match(/\s*$/) || [''])[0];
        var rendered = leading + translate(entry.source.trim()) + trailing;
        entry.rendered = rendered;
        if (node.nodeValue !== rendered) node.nodeValue = rendered;
    }

    // 全量重译: 只用于切换语言
    function translateStaticText() {
        var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
        while (walker.nextNode()) translateTextNode(walker.currentNode);
    }

    // 只重译 root 子树内的文本 (MutationObserver 增量使用)
    //
    // 设计目的: 动态控件往往只插入一个小片段, 不该为它重扫整页.
    // 约定: root 可以是文本节点或元素节点; 其他节点类型直接忽略.
    function translateSubtree(root) {
        if (!root) return;
        if (insideI18nSkip(root)) return;
        if (root.nodeType === 3) {
            translateTextNode(root);
            return;
        }
        if (root.nodeType !== 1) return;
        var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
        while (walker.nextNode()) translateTextNode(walker.currentNode);
    }

    function translateAttributes() {
        var dictionary = UI_TEXT[current] || {};
        var enDictionary = UI_TEXT['en-US'] || {};
        var attributes = ['title', 'data-tip', 'placeholder', 'aria-label'];
        for (var a = 0; a < attributes.length; a++) {
            var attribute = attributes[a];
            var elements = document.querySelectorAll('[' + attribute + ']');
            for (var i = 0; i < elements.length; i++) {
                var element = elements[i];
                if (insideI18nSkip(element)) continue;
                var dataKey = 'i18n' + attribute.charAt(0).toUpperCase() + attribute.slice(1).replace(/-([a-z])/g, function(_, letter) { return letter.toUpperCase(); });
                var renderedKey = dataKey + 'Rendered';
                var currentValue = element.getAttribute(attribute);
                var original = element.dataset[dataKey];
                var previousRendered = element.dataset[renderedKey];
                if (original === undefined || (currentValue !== original && currentValue !== previousRendered)) {
                    original = currentValue;
                    element.dataset[dataKey] = original;
                }
                var translated = (current === 'zh-CN') ? original : (dictionary[original] || enDictionary[original] || translatePattern(original));
                if (element.getAttribute(attribute) !== translated) element.setAttribute(attribute, translated);
                element.dataset[renderedKey] = translated;
            }
        }
    }

    // 观察器句柄: 非空表示正在观察; 停止时必须置空, 供 isObserving 判定
    var _observer = null;

    // 开始监听 DOM 变化并增量翻译
    //
    // 设计目的: 播放时进度/歌词/fps 每秒十几次改文本, 同步全量重扫会让主线程饱和,
    // 所以只处理变化或新插入的节点; 文档级观察器必须带句柄, 才能被外部关掉.
    // 约定: 幂等; 无 MutationObserver 或无 body 时静默不观察; 只观察 body 子树.
    function startObserving() {
        if (_observer) return;
        if (typeof MutationObserver === 'undefined' || !document.body) return;
        _observer = new MutationObserver(function(mutations) {
            // 源语言是原文, 正常路径下观察器已停止, 这里只做兜底
            if (current === 'zh-CN') return;
            var attrDirty = false;
            for (var i = 0; i < mutations.length; i++) {
                var mutation = mutations[i];
                if (mutation.type === 'attributes') {
                    attrDirty = true;
                    continue;
                }
                if (mutation.type === 'characterData') {
                    translateTextNode(mutation.target);
                    continue;
                }
                for (var j = 0; j < mutation.addedNodes.length; j++) {
                    var added = mutation.addedNodes[j];
                    if (added.nodeType === 1) attrDirty = true;
                    translateSubtree(added);
                }
            }
            if (attrDirty) translateAttributes();
        });
        _observer.observe(document.body, {
            childList: true,
            subtree: true,
            characterData: true,
            attributes: true,
            attributeFilter: ['title', 'data-tip', 'placeholder', 'aria-label']
        });
    }

    // 停止监听并释放句柄
    //
    // 设计目的: 文档级观察器是持续副作用, 必须能从外部 (测试/嵌入页/切回源语言) 关掉.
    // 约定: 幂等; 未观察时调用无副作用; 之后可以再次 startObserving.
    function stopObserving() {
        if (!_observer) return;
        _observer.disconnect();
        _observer = null;
    }

    // 是否正在观察 DOM 变化
    //
    // 设计目的: 让外部确认 start/stop 是否生效, 而不必窥探内部句柄.
    // 约定: 只反映句柄状态, 与当前语言无关.
    function isObserving() {
        return !!_observer;
    }

    // 兼容旧入口: 观察器安装统一委托给 startObserving
    function observeTranslations() {
        startObserving();
    }

    function setText(selector, value) { var element = document.querySelector(selector); if (element) element.textContent = value; }
    function setTitle(selector, value) { var element = document.querySelector(selector); if (element) element.title = value; }

    function apply(locale, persist) {
        // 先停观察: 本函数的批量写入不该再触发一轮增量翻译, 末尾按目标语言重启
        stopObserving();
        // 模式翻译结果与语言强相关, 换语言必须整体丢弃, 否则先前的语言会永久胜出
        _patternCache = {};
        _patternCacheSize = 0;
        current = normalize(locale) || 'en-US';
        document.documentElement.lang = current;
        document.title = t('page_title');
        translateStaticText();
        translateAttributes();
        setText('#settings-popup .settings-header h4', t('settings'));
        setText('#about-popup .settings-header h4', t('about') + ' MiauNoteBlock');
        setText('.privacy-popup-title', t('privacy_title'));
        setText('#privacy-popup-agree', t('agree'));
        // 注: 隐私政策正文 (#privacy-popup-message) 固定为简体中文完整文本, 不做多语言替换
        setTitle('#btn-settings', t('settings'));
        setTitle('#btn-about', t('about'));
        setTitle('#btn-functions', t('functions'));
        setTitle('#btn-file', t('file'));
        setTitle('#btn-keyboard-piano', t('keyboard_piano'));
        setText('#midi-popup .settings-header h4', t('midi_import'));
        var settingLabel = document.querySelector('label[for="settings-language"]');
        if (settingLabel) settingLabel.textContent = t('language') + ':';
        var privacyLabel = document.querySelector('label[for="privacy-language"]');
        if (privacyLabel && privacyLabel.firstChild) privacyLabel.firstChild.nodeValue = t('language') + ' ';
        var selects = document.querySelectorAll('#settings-language, #privacy-language');
        for (var i = 0; i < selects.length; i++) selects[i].value = current;
        if (persist) try { localStorage.setItem(STORAGE_KEY, current); } catch (ignore) {}
        // 源语言是原文, 不需要观察; 其他语言恢复增量翻译
        if (current === 'zh-CN') stopObserving(); else startObserving();
        document.dispatchEvent(new CustomEvent('webnbs:languagechange', { detail: { locale: current } }));
    }

    function bindSelect(id) {
        var select = document.getElementById(id);
        if (!select || select.dataset.i18nBound) return;
        select.dataset.i18nBound = '1';
        select.addEventListener('change', function() { apply(this.value, true); });
    }

    // 初始化: 绑定语言选择并应用检测到的语言, 观察器生命周期由 apply 管理
    function init() {
        bindSelect('settings-language');
        bindSelect('privacy-language');
        apply(detect(), false);
    }

    // ============ 运行时补充词条 (en-US) ============
    // 编辑器动态生成的 UI 文本。新增词条在 addLocale 之后追加,
    // 其他语言通过 translate() 的英文回退获得兜底, ja-JP 提供本地翻译。
    Object.assign(UI_TEXT['en-US'], {
        '一个格子多个音符': 'Multiple notes in one cell', '上一个音符的音调和音色': 'The pitch and timbre of the previous note',
        '下载': 'Download', '下载 MIDI 音色库': 'Download MIDI soundfont', '下载/解析失败, 将使用内置合成器': 'Download/parse failed; using built-in synthesizer',
        '例子 (1XXX2X3XXXXX1XX6):<br>': 'Example (1XXX2X3XXXXX1XX6):<br>', '例子 (留空长度 = 2)：<br>': 'Example (empty sustain = 2):<br>',
        '保存 NBS': 'Save NBS', '保存失败': 'Save failed', '保存失败:': 'Save failed:', '保存本地数据失败:': 'Failed to save local data:',
        '全部音符中筛选': 'Filter from all notes', '共享状态': 'Shared state', '关闭残留': 'Dismiss leftover', '击掌声': 'Click',
        '分': 'min', '刚关闭菜单': 'Menu just closed',
        '勾选要从当前选择中移除的音色': 'Check timbres to remove from the current selection',
        '填充的音符使用<b>上一个</b>原音符的音调和音色；最后一个音符会延长 4 个 tick 位置。': 'Filled notes use the <b>previous</b> note\'s pitch and timbre; the last note is extended by 4 ticks.',
        '处理失败': 'Processing failed', '处理完成': 'Processing complete', '存储空间不足, 部分数据可能未保存': 'Storage full; some data may not be saved',
        '导入失败': 'Import failed', '导出失败:': 'Export failed:', '将删除': 'Will be deleted', '已处理': 'Processed',
        '已完成音域处理，调整了': 'Range processing complete. Adjusted', '已恢复默认替代配置': 'Restored default substitution settings',
        '已清理': 'Cleaned up', '已连接': 'Connected', '已连接:': 'Connected:', '已选择': 'Selected', '已选择:': 'Selected:',
        '平移': 'Pan', '当前无选择, 将先全选再筛选。勾选要排除的音色': 'No selection; will select all first, then filter. Check timbres to exclude.',
        '当前没有可处理的音符。': 'There are no notes to process.',
        '当前编辑内容会被清空，是否新建空文件？': 'The current edits will be cleared. Create a new empty file?',
        '必须': 'Required', '恢复默认替代': 'Restore default substitution',
        '您有未保存的编辑内容，确定要离开吗？数据已自动保存到本地。': 'You have unsaved edits. Leave anyway? Data is auto-saved locally.',
        '打开菜单': 'Open menu', '操作失败': 'Operation failed', '放置音符': 'Place note',
        '文件数据不存在，可能已被清理': 'File data does not exist; it may have been cleaned up', '文件数据不完整': 'File data is incomplete',
        '无效': 'Invalid', '无法保存文件': 'Could not save file', '无法加载文件': 'Could not load file', '无法加载本地文件': 'Could not load local file',
        '无法导入 MIDI': 'Could not import MIDI', '无法导出文件': 'Could not export file', '无法解析': 'Could not parse',
        '无法试听：NBS 音频引擎未就绪。': 'Cannot preview: NBS audio engine is not ready.',
        '无法读取 MIDI 信息': 'Could not read MIDI info', '无法读取 MIDI 信息: 返回数据异常': 'Could not read MIDI info: invalid response',
        '无音符': 'No notes', '暂不': 'Not now', '未下载 (播放 MIDI 音符时按设置提示)': 'Not downloaded (prompt per settings when playing MIDI notes)',
        '未加载歌曲': 'No song loaded', '未命名': 'Untitled', '未知错误': 'Unknown error', '未选中有效音符': 'No valid note selected',
        '未配置 MIDI 音色库下载地址 (服务端 config.yaml)': 'MIDI soundfont URL is not configured (server config.yaml)',
        '本次导入中已提示过的通道': 'Channels already prompted in this import',
        '正在下载': 'Downloading', '正在处理...': 'Processing...', '正在解析...': 'Parsing...', '正在解析音色库...': 'Parsing soundfont...',
        '永远差一格/有偏差': 'Always off by one / off-pitch', '没有添加任何音符 (可能选中区间已满)': 'No notes were added (the selection may be full)',
        '浏览器不支持 Web MIDI，且 TinySynth 未加载，无法试听。': 'Web MIDI is unsupported and TinySynth is not loaded; cannot preview.',
        '浏览器不支持 Web MIDI，且 TinySynth 未加载，无法试听原音色。': 'Web MIDI is unsupported and TinySynth is not loaded; cannot preview the original timbre.',
        '清理孤儿文件失败:': 'Failed to clean up orphan files:', '清理自动保存数据后重试成功': 'Retry succeeded after cleaning auto-saved data',
        '清理配额失败:': 'Failed to clean up quota:', '清除音色库缓存': 'Clear soundfont cache',
        '确定清除已下载的 MIDI 音色库缓存吗？清除后需重新下载。': 'Clear the downloaded MIDI soundfont cache? You will need to download it again.',
        '确实选择了图片': 'Image is selected', '秒': 's', '自动': 'Automatic',
        '规律使用“|”分隔，数字代表相对于选择区域的第几条音轨。<br>': 'Use "|" to separate values; each number is the track position relative to the selection.<br>',
        '规律格式错误，请使用“|”分隔正整数，例如 1|2|1|3。': 'Invalid pattern. Use "|" to separate positive integers, e.g. 1|2|1|3.',
        '解析返回空数据': 'Parse returned empty data', '试听失败': 'Preview failed', '试听此轨道': 'Preview this track', '该轨道没有音符事件': 'This track has no note events',
        '请先在钢琴卷帘上选择至少 1 个音符再使用上下起伏。': 'Select at least 1 note in the piano roll before using Arpeggio motion.',
        '请先在钢琴卷帘上选择至少 1 个音符再使用清除延音。': 'Select at least 1 note in the piano roll before clearing sustain.',
        '请先选择要偏移的音符': 'Select the notes to shift first', '请先选择音符': 'Select notes first',
        '请选择多个音符 (至少 2 个)。\n\n当前只选中了 1 个音符。': 'Select multiple notes (at least 2).\n\nOnly 1 note is currently selected.',
        '读取 MIDI 信息失败:': 'Failed to read MIDI info:', '配额超限, 已清理': 'Quota exceeded; cleaned up',
        '错误:': 'Error:', '间隔': 'Interval', '音色替代配置已保存': 'Substitution settings saved',
        '音色替代配置已恢复为默认。': 'Substitution settings restored to defaults.', '音频上下文未就绪，无法试听。': 'Audio context is not ready; cannot preview.',
        '预计': 'Estimated', '鼓': 'Drums', '鼓音符': 'Drum note', '鼠标放在哪格, 松手就落在哪格': 'The note lands on the cell where you release'
    });

    // ============ 运行时补充词条 2 (en-US) ============
    // 新增功能 (MIDI 音色库/音色替代/音域处理) 的错误消息与弹窗文本。
    // 多数为拼接文本, 由 translatePattern 处理; 这里的完整片段供
    // translateStaticText 的文本节点直接命中。
    Object.assign(UI_TEXT['en-US'], {
        '请求失败': 'Request failed', '网络错误': 'Network error', '请求超时': 'Request timeout',
        '文件损坏': 'Corrupted file', '磁盘已满': 'Disk is full', '编码错误': 'Encoding error',
        '播放失败': 'Playback failed', '暂停失败': 'Pause failed', '停止失败': 'Stop failed',
        '读取文件失败': 'Failed to read file', '添加音符失败': 'Failed to add note', '更新音符失败': 'Failed to update note',
        '删除音符失败': 'Failed to delete note', '批量操作失败': 'Batch operation failed', '设置速度失败': 'Failed to set tempo',
        '加载NBS文件失败:': 'Failed to load NBS file:', '导出NBS失败:': 'NBS export failed:', '导入MIDI失败:': 'MIDI import failed:',
        '读取MIDI信息失败:': 'Failed to read MIDI info:',
        'NBS: 意外的文件结束': 'NBS: unexpected end of file', 'MIDI: 意外的文件结束': 'MIDI: unexpected end of file',
        'NBS: 字符串超出文件范围': 'NBS: string out of file range',
        '无效的 MIDI 文件：缺少 MThd 头': 'Invalid MIDI file: missing MThd header',
        'MIDI 文件格式损坏或数据不完整 (轨道': 'MIDI file corrupted or incomplete (track',
        '缺少 sdta 块': 'Missing sdta chunk', '缺少 pdta 块': 'Missing pdta chunk',
        '不是 RIFF 文件': 'Not a RIFF file', '不是 SoundFont 文件 (form=': 'Not a SoundFont file (form=',
        'AudioContext 不可用': 'AudioContext unavailable',
        'MIDI 音色库': 'MIDI soundfont', '内置解析器': 'Built-in parser',
        '音色覆盖提示': 'Timbre override notice',
        '当前使用拟合音色。你手动选择了具体乐器后，': 'currently uses the fitted timbre. Once you manually pick a specific instrument, ',
        '该通道将不再跟随拟合结果改变': 'this channel will no longer follow the fitting result',
        '，即后续在"音色拟合"标签页中调整的组合音色不会应用到这个通道。': ', and timbre combinations adjusted in the "Timbre fitting" tab will not be applied to this channel.',
        '归一化': 'Normalized', '无偏移': 'No shift',
        '• 间隔 0：': '• Gap 0: ', '• 间隔 1：': '• Gap 1: ', '• 间隔 2：': '• Gap 2: ',
        '(无空位)': '(no gap)',
        '(超出范围)': '(out of range)', '+ 添加音轨': '+ Add track',
        '用“|”分隔正整数，如 1|2|1|3': 'Use "|" to separate positive integers, e.g. 1|2|1|3',
        '及其所有 Clip?': 'and all its clips?'
    });

    // ============ 运行时补充词条 3 (en-US) ============
    // 新增功能 (创作辅助/音频导出/自定义音色/消除重复音符/作品包备份) 的静态文案。
    // 动态拼接语句由 translatePattern 整串匹配, 这里提供整句/整块静态命中,
    // 其他语言经 translate() 的英文回退获得兜底。
    Object.assign(UI_TEXT['en-US'], {
        // 创作辅助面板
        '创作辅助': 'Creation helper', '默认工具': 'Default tool', '选择工具': 'Select tool', '橡皮擦': 'Eraser', '画笔': 'Brush', '工具': 'Tool', '下一个': 'Next',
        '普通放置': 'Normal placement', '延音放置': 'Sustain placement', '音符音量': 'Note velocity', '预览显示': 'Preview display',
        '延音长度 N': 'Sustain length N', '覆盖逻辑': 'Overwrite logic', '直接覆盖': 'Overwrite directly', '缩小长度': 'Shrink length',
        '禁止覆盖': 'Never overwrite', '留空长度 K': 'Empty length K', '是否淡出': 'Fade out', '最小音量': 'Min velocity',
        '带音量延音': 'Sustain with volume', '自定义淡出': 'Custom fade', '使用音色数据': 'Use timbre data', '无': 'None',
        '淡出样式': 'Fade style', '线性': 'Linear', '缓入': 'Ease in', '缓出': 'Ease out', '二次缓入': 'Quadratic ease in', '二次缓出': 'Quadratic ease out',
        '区域清除': 'Area clear', '连续清除': 'Continuous clear', '清除半径 R': 'Clear radius R', '区域形状': 'Area shape', '圆形': 'Circle', '正方形': 'Square',
        '同类判定 (AND)': 'Same-category match (AND)', '数量限制': 'Count limit', '该工具暂无创作辅助功能': 'No creation-helper options for this tool',
        // 查找/替换
        '查找音符 (Ctrl+F)': 'Find notes (Ctrl+F)', '查找音符': 'Find notes', '查找': 'Find', '替换': 'Replace', '单个': 'Single', '范围': 'Range', '数值': 'Value',
        '清空条件 (匹配全部)': 'Clear conditions (match all)', '全部选择': 'Select all', '替换为': 'Replace with', '替换当前': 'Replace current', '全部替换': 'Replace all',
        '不限': 'No limit', '不变': 'Unchanged',
        // 音频导出弹窗
        '导出为音频': 'Export as audio', '格式': 'Format', '码率': 'Bitrate', '风格': 'Style',
        '同步应用到实时播放（可在主界面 ▶ 播放试听效果）': 'Apply to live playback (press ▶ in the main view to audition)',
        '准备渲染…': 'Preparing to render…', '开始渲染…': 'Rendering…', '渲染完成': 'Render complete', '渲染中…': 'Rendering…', '编码 MP3…': 'Encoding MP3…',
        'MP3 编码库未加载': 'MP3 encoder library not loaded', '渲染并导出音频': 'Render and export audio',
        '音频已导出：': 'Audio exported:', '导出完成': 'Export complete', '音频导出失败：': 'Audio export failed:', '音频导出': 'Export audio',
        // 音效风格预设
        '原声': 'Original', '演唱会': 'Concert', '大厅': 'Hall', '俱乐部': 'Club', '摇滚': 'Rock', '复古': 'Retro', '纯净': 'Clean',
        '无任何处理, 最接近 NBS 原始输出': 'No processing; closest to the raw NBS output',
        '中频增强 + 轻房间混响 + 轻压缩, 伴奏欢唱感': 'Mid boost + light room reverb + light compression, sing-along feel',
        '大厅/现场感混响 + 压缩靠前, 现场 PA 感': 'Hall/live reverb with upfront compression, PA feel',
        '古典大空间混响, 柔和, 高频略收': 'Classic large-space reverb, soft, slightly rolled-off highs',
        '低频增强 + 偏干 + 短混响, 节奏清晰': 'Bass boost + dry + short reverb, rhythmic clarity',
        '中频提升 + 结实压缩, 乐队感': 'Mid lift + punchy compression, band feel',
        '温和高频衰减 + 轻度饱和, 磁带感': 'Gentle high-end roll-off + light saturation, tape feel',
        '平直 EQ + 轻压缩提升清晰度': 'Flat EQ + light compression for clarity',
        // 自定义音色
        '自定义音色': 'Custom instrument', '导入音色': 'Import instrument', '导出音色备份': 'Export instrument backup', '导入音色备份': 'Import instrument backup',
        '把一段音频（如某个乐器/人声/音效采样）变成一个可演奏音色': 'Turn an audio clip (an instrument, voice or SFX sample) into a playable instrument',
        '还没有自定义音色。点击「导入音色」添加第一个吧。': 'No custom instruments yet. Click "Import instrument" to add your first.',
        '无法创建音频上下文': 'Could not create the audio context', '无法创建 AudioContext': 'Could not create an AudioContext',
        '无法解码该音频文件，请尝试 mp3/wav/ogg 等格式': 'Could not decode this audio file. Try mp3/wav/ogg.',
        '无法解码该音频文件，请尝试其它格式': 'Could not decode this audio file. Try another format.',
        '正在检测音高…': 'Detecting pitch…', '音频修正': 'Pitch correction', '请输入名称': 'Enter a name',
        '该名称已存在（不能与内置及已有自定义音色重复）': 'This name already exists (cannot collide with built-in or existing custom instruments)',
        '保存失败，请重试': 'Save failed. Please retry.', '输入新的音色名称:': 'Enter a new instrument name:', '音色名称': 'Instrument name',
        '该名称已存在，请换一个': 'This name already exists. Choose another.', '删除音色': 'Delete instrument',
        '半音': 'Semitones', '音分': 'Cents', '修正后基准:': 'Corrected base:', '以 F#3 为参照, 音频原样(1x)播放时的音高': 'Pitch of the raw (1x) sample, referenced to F#3',
        '自动调整': 'Auto-tune', '重新检测': 'Re-detect', '拖动滑块或点「自动调整」修正音准, 拖动后自动试听修正结果': 'Drag the slider or click "Auto-tune" to fix the pitch; the result previews automatically',
        '实时监视: 播放时显示波形与频率': 'Live monitor: shows waveform and frequency while playing',
        '下一步: 设置音色信息': 'Next: configure instrument info', '设置音色信息': 'Configure instrument info', '图标颜色': 'Icon color',
        '基准音高': 'Base pitch', '音频原样播放对应的音高': 'Pitch of the raw playback', '试听(低7)': 'Preview (low 7)', '试听(高7)': 'Preview (high 7)',
        '‹ 上一步': '‹ Back', '完成': 'Done', '输入音色名称': 'Enter an instrument name', '低 7 个半音试听': 'Preview 7 semitones lower', '高 7 个半音试听': 'Preview 7 semitones higher',
        '■ 停止': '■ Stop', '▶ 试听': '▶ Preview', '立体声': 'Stereo', '单声道': 'Mono',
        '更换颜色': 'Change color', '试听 MIDI 原音': 'Preview original MIDI timbre', '试听 NBS 组合音': 'Preview NBS layering',
        '点击选择高音替代音色': 'Click to choose a substitute for high notes', '点击选择低音替代音色': 'Click to choose a substitute for low notes',
        // 消除重复音符
        '消除重复音符': 'Remove duplicate notes', '没有可去重的音符': 'No notes to deduplicate',
        '重排序音符': 'Reorder notes',
        '合并并消除伪延音': 'Merge and remove pseudo-sustain',
        '将间隔很近的重复音符合并为长音并删除多余音符。关闭后忽略一切跨小节关联，逐个时间点独立处理音符（推荐关闭，开启可能导致质量严重下降）。': 'Merges closely spaced repeated notes into a sustained note and removes the extras. When off, all cross-bar relations are ignored and each time point is processed independently (recommended off; enabling may severely degrade quality).',
        '该开关针对每个引擎分别保存，当前仅作用于所选引擎。': 'This switch is saved per engine and currently affects only the selected engine.',
        '删除重复音符后，将下方相邻轨道中孤立的连续音符向上移动填补空洞': 'After removing duplicates, isolated consecutive notes in the track below move up to fill the gaps',
        '删除同一时间中音色和音调完全相同的重复音符；勾选「重排序音符」可将删除后孤立的连续音符上移填补空洞': 'Removes notes with the same tick, instrument and pitch; enable "Reorder notes" to move isolated consecutive notes up and fill the gaps',
        '未发现重复音符。\n判定标准: 同一时间(tick) + 相同音色 + 相同音调，忽略音量差异。': 'No duplicate notes found.\nCriterion: same tick, same instrument and same pitch, ignoring velocity.',
        // 歌曲压缩
        '歌曲压缩': 'Song compression', '压缩等级': 'Compression level', '算法模型': 'Algorithm model',
        '近乎无损': 'Near-lossless', '高质量': 'High quality', '中等质量': 'Medium quality', '较低质量': 'Lower quality', '最低质量': 'Lowest quality',
        '压缩方式': 'Compression mode', '仅删除重复音符': 'Remove duplicates only', '使用压缩算法': 'Use compression algorithm',
        '轻度压缩': 'Light compression', '中度压缩': 'Medium compression', '较强压缩': 'Strong compression', '最强压缩': 'Maximum compression',
        '只删除同一时间点、同一音色、同一音高完全重复的音符，几乎不影响质量。': 'Removes only notes that are exact duplicates at the same tick, instrument and pitch; quality is almost unaffected.',
        '在去重的基础上按「压缩等级」进一步删除存在感低的音符，压缩率更高。': 'Beyond deduplication, removes low-presence notes according to the compression level for a higher compression ratio.',
        '只删除完全重复的音符，几乎不影响质量。': 'Removes only exact duplicate notes; quality is almost unaffected.',
        '按所选「压缩等级」删除存在感低的音符，压缩率更高，质量损失随等级增加。': 'Removes low-presence notes at the selected compression level; the ratio rises and quality loss grows with the level.',
        '最强压缩：可能过度删除音符，歌曲听感可能明显受损': 'Maximum compression: notes may be over-removed and the song may sound noticeably degraded',
        '务实启发式（快速）': 'Pragmatic heuristic (fast)', '感知引擎（智能）': 'Perceptual engine (smart)',
        '压缩': 'Compress', '歌曲太短，无法压缩': 'Song too short to compress', '未删除任何音符': 'No notes removed',
        '最低质量：可能过度删除音符，歌曲听感可能明显受损': 'Lowest quality: notes may be over-deleted and the song may sound noticeably degraded',
        '预计删除': 'Estimated removal', '保留': 'Kept',
        '正在计算…': 'Calculating…', '正在压缩': 'Compressing',
        '减轻处理的轨道': 'Tracks with lighter processing', '不被处理的轨道': 'Tracks excluded from processing',
        '选择': 'Select', '未选择任何轨道': 'No tracks selected',
        '选择减轻处理的轨道': 'Select tracks for lighter processing',
        '选择不被处理的轨道': 'Select tracks excluded from processing',
        '在画布中点击音轨行进行选择/取消，可多选。': 'Click track rows on the canvas to select or deselect. Multi-select is supported.',
        '三种模型删除策略不同，保留的音符互有差异；存在感引擎按物理可闻性判定，最贴近实际听感。': 'The three models keep different notes; the presence engine judges by physical audibility, closest to what actually sounds.',
        '务实启发式（快速）：按规则快速打分（根音/三音/五音、八度重复、节拍、力度、时值），速度快、结果稳定。': 'Pragmatic heuristic (fast): quick rule-based scoring (root/third/fifth, octave duplicates, beat, velocity, duration) — fast and stable.',
        '感知引擎（智能）：按声部角色、节拍、时值、力度、掩蔽与打击乐密度综合打分，更贴近听感，速度稍慢。': 'Perceptual engine (smart): scores by voice role, beat, duration, velocity, masking and percussion density — closer to perceived quality, slightly slower.',
        '存在感引擎（物理）': 'Presence engine (physical)',
        '存在感引擎（物理）：按音符在合成音频中的实际可闻贡献（能量叠加、掩蔽场、可闻余量）判定删除，不依赖调性，结果可预测。': 'Presence engine (physical): removes notes by their actual audibility in the rendered audio (energy summation, masking field, audible margin) — no tonality dependence, predictable results.',
        '存在感引擎按物理可闻性判定删除，最贴近实际听感，对混乱/无调性输入同样稳定。': 'The presence engine removes notes by physical audibility, making it the closest to what actually sounds — stable even on chaotic/atonal input.',
        // 导出 NBS 弹窗
        '标准 .nbs 只保存音色引用（不含音频），在其它设备/播放器上这些音色会静音。': 'A standard .nbs file stores only instrument references (no audio), so those instruments will be silent on other devices/players.',
        '导出自定义音色作品包 (zip)：歌曲 + 使用到的音色音频一起打包，完整携带音色': 'Export custom instrument pack (zip): the song and the instrument audio it uses are packed together for full portability',
        // 作品包 / 音色备份
        '作品包': 'Song pack', '打包作品包…': 'Packing the song pack…',
        'ZIP 打包库未加载，暂时无法导出作品包。请刷新页面重试。': 'ZIP library not loaded; cannot export the song pack. Refresh the page and retry.',
        '当前没有自定义音色可备份。': 'No custom instruments to back up.', '音色备份': 'Instrument backup',
        'ZIP 打包库未加载，暂时无法导出备份。请刷新页面重试。': 'ZIP library not loaded; cannot export the backup. Refresh the page and retry.',
        '备份完成': 'Backup complete', '备份失败': 'Backup failed', '同名音色冲突': 'Name conflict',
        '「替换」会用新音频覆盖本地同名音色；「重命名」则作为新音色导入。': '"Replace" overwrites the local instrument with the new audio; "Rename" imports it as a new instrument.',
        '重命名导入': 'Rename and import', '替换现有音色': 'Replace existing instrument', '新名称': 'New name',
        '导入备份': 'Import backup', '导入作品包': 'Import song pack',
        '作品包导入完成，自定义音色已装载并重映射。': 'Song pack imported; custom instruments loaded and remapped.',
        '作品包导入完成，歌曲已载入。': 'Song pack imported; the song has been loaded.',
        '无法识别的压缩包类型': 'Unrecognized archive type', '缺少 metadata.json，不是有效的作品包/备份文件': 'Missing metadata.json; not a valid song pack/backup file',
        'metadata.json 解析失败': 'Failed to parse metadata.json', '解析压缩包…': 'Parsing the archive…',
        'ZIP 解析库未加载，无法导入 zip 文件。请刷新页面重试。': 'ZIP library not loaded; cannot import zip files. Refresh the page and retry.',
        '缺少自定义音色': 'Missing custom instruments', '— 请选择替换音色 —': '— Choose a replacement instrument —',
        '跳过（该音色静音）': 'Skip (instrument stays silent)',
        '「替换」会把歌曲中该音色的音符改用到所选音色；「跳过」则让这些音符静音（仍保留在歌曲中）。': '"Replace" reassigns notes of that instrument to the chosen one; "Skip" leaves them silent (notes stay in the song).',
        '替换并加载': 'Replace and load', '稍后导入': 'Import later',
        '把全部自定义音色打包为 zip 备份，浏览器数据丢失后可通过「导入音色备份」恢复': 'Pack all custom instruments into a zip backup; after browser data loss, restore them via "Import instrument backup"',
        '从备份 zip 恢复自定义音色（同名同内容自动跳过，重名异内容会提示处理）': 'Restore custom instruments from a backup zip (same name and content are skipped; same name with different content prompts for action)',
        // 其他
        '解析响应失败': 'Failed to parse the response', '删除 Clip': 'Delete clip', '重命名 Clip': 'Rename clip', 'Clip 名称:': 'Clip name:',
        '新音轨名称:': 'New track name:', '添加音轨': 'Add track',
        // 音频修正/导入剩余静态句
        '未能检测到稳定音高（可能非单音或过短）。可手动用下方滑块设定，或换一段更清晰的单音采样。': 'No stable pitch detected (may be non-monophonic or too short). Set it manually with the slider below, or use a cleaner monophonic sample.',
        '变速渲染失败，请重试': 'Pitch-shift rendering failed. Please retry.',
        '请输入一个新的名称：': 'Enter a new name:'
    });

    // ============ ja-JP 完整本地化 ============
    // ja-JP 通过 addLocale 只覆盖了少量词条, 其余继承英文。这里为全部
    // 中文键提供日语翻译, 使日语界面不显示英文/中文。
    Object.assign(UI_TEXT['ja-JP'], {
        '文件': 'ファイル', '速度': 'テンポ', '撤销': '元に戻す', '重做': 'やり直す', '设置': '設定', '关于': '情報', '功能': 'ツール',
        '撤销 (Ctrl+Z)': '元に戻す (Ctrl+Z)', '重做 (Ctrl+Y)': 'やり直す (Ctrl+Y)', '速度 (Tick/秒)': 'テンポ (tick/秒)',
        '更多': 'その他', '钢琴键盘': 'ピアノ鍵盤', '使用键盘触发钢琴': 'キーボードでピアノを鳴らす', '折叠音轨列表': 'トラック一覧を折りたたむ',
        '默认工具 (D)': '標準ツール (D)', '选择工具 (S)': '選択ツール (S)', '橡皮擦 (E)': '消しゴム (E)', '画笔 (B)': 'ブラシ (B)', '演奏模式 (P)': '演奏モード (P)',
        '播放/暂停 (Space)': '再生/一時停止 (Space)', '开始录制 (Space)': '録音を開始 (Space)', '停止 (Esc)': '停止 (Esc)', '选择乐器': '楽器を選択',
        '缩放精度': 'グリッド精度', '音调偏移': '音程シフト', '延音填充': 'サステインを補完', '清除延音': 'サステインを削除', '上下起伏': 'アルペジオの動き',
        '转8度内': '2 オクターブ内に収める', '音域处理': '音域を処理', '清除空轨道': '空のトラックを削除', '新建文件': '新規ファイル', '打开文件': 'ファイルを開く',
        '保存': '保存', '导出 NBS': 'NBS をエクスポート', '取消': 'キャンセル', '导入': 'インポート', '基本设置': '基本設定', '音轨': 'トラック', '音色拟合': '音色フィッティング',
        '读取音符力度': 'ノートベロシティを読み取る', '音符吸附': 'ノートスナップ', '歌曲精度:': '曲の精度:', '拍子:': '拍:', '延音处理:': 'サステイン:', '移除无音符轨道': '空のトラックを削除',
        '全选': 'すべて選択', '取消选择': '選択解除', '复制': 'コピー', '剪切': '切り取り', '粘贴': '貼り付け', '删除': '削除', '更改乐器': '楽器を変更', '更改音量': '音量を変更',
        '静音': 'ミュート', '取消静音': 'ミュート解除', '独奏': 'ソロ', '取消独奏': 'ソロ解除', '删除音轨': 'トラックを削除', '上移轨道': 'トラックを上へ', '下移轨道': 'トラックを下へ', '音量:': '音量:',
        '历史文件': '履歴', '暂无历史文件': '保存済みファイルはありません', '更多...': 'その他...', '加载': '読み込み', '重命名': '名前を変更', '关闭': '閉じる',
        '展开/折叠钢琴键盘': 'ピアノ鍵盤の表示/非表示', '设置小键盘弹奏音域': 'テンキー演奏音域の設定', '超出范围': '範囲外', '音符:': '音符:', '位置:': '位置:',
        '平滑翻页 (播放头居中)': 'スムーズ追従 (再生ヘッド中央)', '音符播放高亮动画': 'ノート再生ハイライト', '录制时显示音符动画 (关闭可提升录制性能)': '録音中にノートアニメを表示 (オフで録音性能向上)',
        '音效优化 (混响/立体声)': 'オーディオ強化 (リバーブ/ステレオ)', 'NBS 导出版本:': 'NBS エクスポート版:', '含铜号角乐器时自动 V6': '銅の角笛があるとき自動で V6 に',
        '关于 MiauNoteBlock': 'MiauNoteBlock について', '服务器提供者:': 'サーバー提供者:', '调节速度': 'テンポを調整', '基于 Web 的 Minecraft 音符盒编辑器': 'Web ベースの Minecraft 音符ブロックエディター',
        '支持 NBS 格式导入/导出, MIDI 导入, 钢琴卷帘编辑': 'NBS のインポート/エクスポート、MIDI インポート、ピアノロール編集に対応', '版本:': 'バージョン:', '开发者:': '開発者:', '反馈邮箱:': 'フィードバック:',
        '演奏模式设置': '演奏モード設定', '节拍器:': 'メトロノーム:', '启用': '有効', '延音录制': 'サステイン録音', '外部 MIDI 设备输入': '外部 MIDI デバイス入力', '未连接': '未接続',
        '开始演奏': '演奏を開始', '文件:': 'ファイル:', '类型:': 'タイプ:', '时长:': '長さ:', '轨道:': 'トラック:', '通道映射': 'チャンネルマッピング',
        '打击乐': '打楽器', '通道': 'チャンネル', '音色': '音色', 'NBS 乐器': 'NBS 楽器', '偏移前音域': 'シフト前の音域', '偏移后音域': 'シフト後の音域',
        '八度': 'オクターブ', '音调': '音程', '试听': '試聴', '名称': '名前', '事件': 'イベント', '预览': 'プレビュー', '旋律': 'メロディ', '乐器': '楽器',
        'MIDI 音符': 'MIDI ノート', 'NBS 音高': 'NBS 音高', '音色槽 1': '音色スロット 1', '音色槽 2': '音色スロット 2', '音色槽 3': '音色スロット 3',
        '移除无音符轨道': 'ノートのないトラックを削除', '自动命名轨道': 'トラック名を自動付与', '命名依据:': '命名基準:', '通道号': 'チャンネル番号', '音色名': '音色名',
        '音域处理:': '音域処理:', '不启用': '無効', '单独音符归一法': '音符ごとの正規化',
        '整体八度偏移法': 'トラック全体のオクターブ移動', '整体音调偏移法': 'トラック全体の半音移動', '优先大调': '長調を優先', '优先小调': '短調を優先',
        '启用智能音色替代': 'スマート音色置換を有効にする', '启用溢出强制归位 (Fallback)': 'はみ出しの強制折り返し (フォールバック)', '音色替代': '音色置換',
        '选择轨道': 'トラックを選択', '记住以上设置': '設定を記憶', '音色替代设置': '音色置換設定', '应用音轨': 'トラックに適用',
        '音色替代配置': '置換設定', '高音替代': '高音の代替', '低音替代': '低音の代替', '恢复默认': '初期設定に戻す', '应用': '適用',
        '竖琴': 'ハープ', '低音提琴': 'コントラバス', '大鼓': 'バスドラム', '小鼓': 'スネアドラム', '击打声': 'クリック', '吉他': 'ギター', '长笛': 'フルート', '钟琴': 'ベル',
        '风铃': 'チャイム', '木琴': 'シロフォン', '铁木琴': '鉄のシロフォン', '牛铃': 'カウベル', '迪吉里杜管': 'ディジュリドゥ', '芯片音': 'ビット', '班卓琴': 'バンジョー',
        '电钢琴': 'プリング', '铜号角': '銅の角笛', '斑驳的铜号角': '風化していない銅の角笛', '锈蚀的铜号角': '風化した銅の角笛', '氧化的铜号角': '酸化した銅の角笛', '无': 'なし',
        '提示': '通知', '确认': '確認', '输入': '入力', '确定': 'OK', '导出': 'エクスポート', '文件名:': 'ファイル名:', '请输入文件名': 'ファイル名を入力してください',
        '作者和介绍 (可选)': '作者と紹介 (任意)', '作者:': '作者:', '作者名 (可选)': '作者名 (任意)', '介绍:': '紹介:', '歌曲介绍 (可选)': '曲の紹介 (任意)',
        '点击重命名音轨': 'トラック名を変更', '选择这一轨的全部音符': 'このトラックの全ノートを選択', '拖动调整音轨顺序': 'ドラッグでトラック順を変更', '删除这一条音轨': 'このトラックを削除',
        '设置音量': '音量を設定', '静音这一条音轨': 'このトラックをミュート', '只试听这一条音轨': 'このトラックのみソロ試聴', '添加新音轨': 'トラックを追加', '更多音轨操作': 'その他のトラック操作',
        '展开音轨信息栏': 'トラックパネルを展開', '折叠音轨信息栏': 'トラックパネルを折りたたむ',
        '弹奏音域设置': '演奏音域の設定', '字母键盘': '文字キーボード', '小键盘': 'テンキー', '八度偏移': 'オクターブシフト', '半音偏移': '半音シフト', '重置': 'リセット',
        '修改音量': '音量を変更', '输入音量 (0-100):': '音量を入力 (0-100):', '删除轨道': 'トラックを削除', '上移轨道': 'トラックを上へ', '下移轨道': 'トラックを下へ',
        '请在画布中点击选择要录制的音轨': 'キャンバスで録音するトラック行をクリックして選択してください', '请先在画布中点击选择要录制的音轨！': '録音前にキャンバスでトラック行を選択してください。',
        '浏览器不支持 MIDI 设备': 'このブラウザは MIDI デバイスをサポートしていません', 'MIDI 设备访问被拒绝': 'MIDI デバイスへのアクセスが拒否されました', '未检测到 MIDI 设备': 'MIDI デバイスが見つかりません',
        '停止录制': '録音を停止', '开始演奏录制': '演奏録音を開始', '播放/暂停试听': '試聴を再生/一時停止', '平滑翻页: 开启': 'スムーズ追従: オン', '平滑翻页: 关闭': 'スムーズ追従: オフ',
        '缩放精度': 'グリッド精度', '将所有音符的时间位置 (tick) 按比例缩放：': '全ノートの時間位置 (tick) を比率で拡大縮小:', '选择缩放倍数：': '倍率を選択:',
        '高级选项 · 奇数缩放': '詳細オプション · 奇数倍', '奇数缩放会让音符偏离节拍网格，节奏会对不齐。': '奇数倍にするとノートが拍のグリッドから外れ、リズムがずれます。',
        '奇数缩放会让音符偏离节拍网格，节奏可能对不齐。是否继续？': '奇数倍にするとノートが拍のグリッドから外れ、リズムがずれる可能性があります。続行しますか？', '仍然应用': 'それでも適用',
        '音符吸附': 'ノートスナップ', '将音符吸附到最近的网格线上。': 'ノートを最寄りのグリッド線にスナップします。', '选择范围：': '範囲を選択:', '全部音符': '全ノート', '当前轨道': '現在のトラック', '选中音符': '選択中のノート', '选择拍子：': '拍を選択:',
        '音调偏移': '音程シフト', '偏移方式:': 'シフト方式:', '按音调': '半音', '按八度': 'オクターブ', '偏移量:': 'シフト量:', '正=向上, 负=向下': '正 = 上へ, 負 = 下へ',
        '延音填充': 'サステインを補完', '清除延音': 'サステインを削除', '上下起伏': 'アルペジオの動き', '转8度内': '2 オクターブ内に収める',
        '当前没有音符，无法缩放': '拡大縮小するノートがありません', '当前没有音符': 'ノートがありません', '没有选中任何音符': 'ノートが選択されていません', '没有需要吸附的音符': 'スナップするノートがありません',
        '没有空轨可清除': '削除する空トラックがありません', '清除空轨': '空トラックを削除', '至少保留一条音轨。': '少なくとも 1 本のトラックを残してください。',
        '未检测到旋律通道': 'メロディチャンネルが見つかりません', '未检测到打击乐音符': '打楽器ノートが見つかりません', '暂无 MIDI 音轨数据': 'MIDI トラックデータがありません',
        '加载': '読み込み', '保存成功': '保存しました', '警告': '警告', '保存': '保存', '加载失败': '読み込みに失敗', '导出失败': 'エクスポートに失敗', '没有可导出的歌曲': 'エクスポートできる曲がありません',
        '演奏模式': '演奏モード', '关闭': '閉じる', '知道了': '了解', '应用': '適用',
        '音轨': 'トラック', '名称': '名前', '乐器': '楽器', '音量': '音量', '声像': 'パン', '混响': 'リバーブ', '淡入': 'フェードイン', '淡出': 'フェードアウト',
        '打开钢琴卷帘': 'ピアノロールを開く', '复制片段': 'クリップを複製', '删除片段': 'クリップを削除', '回到开头': '先頭に戻る', '菜单': 'メニュー',
        '音符超出范围': '範囲外のノート', '部分音符超出了 Minecraft 标准音域 (F#3 ~ F#5):': '一部のノートが Minecraft 標準音域 (F#3~F#5) を超えています:',
        '超出范围的音符在 Minecraft 中播放可能音色异常。你可以在"功能"菜单中使用"转8度内"修正。': '範囲外のノートは Minecraft で音色が異常になる可能性があります。「ツール」メニューの「2 オクターブ内に収める」で修正できます。',
        '按住琴键会按持续时长补齐音符': '鍵盤を押している間、その長さのノートを埋めます', '提示: 在画布中点击音轨行可选择/取消选择，可多选': 'ヒント: キャンバスのトラック行をクリックして選択/解除できます。複数選択可能です。',
        '勾选后可连接外部 MIDI 键盘/架子鼓进行输入': '外部 MIDI キーボードやドラムパッドを接続して入力できます。', '不保留': '保持しない', '全部保留': 'すべて保持', '按轨道选择': 'トラックを選択',
        '选择需要应用音色替代的 MIDI 音轨。未选中的音轨中超出音域的音符将保留原状。右侧迷你图为该轨道音符预览（Y=音高，X=时间），点击可从该位置开始试听。': '音色置換を適用する MIDI トラックを選択してください。選択していないトラックの範囲外ノートはそのまま残ります。右のミニロールは音高 (Y) と時間 (X) のプレビューです。クリックでその位置から試聴します。',
        '为每个 NBS 音色配置高音/低音替代乐器。超出 MC 音域 (F#3~F#5) 的音符将切换到替代音色并使用等音高换算，保证实际播放音高不变。点击音色槽打开菜单试听当前音色，选择新音色后也会立即试听。': '各 NBS 音色に高音/低音の代替楽器を設定します。MC 音域 (F#3~F#5) を超えるノートは等音高の代替音色に切り替わり、実際の音高は変わりません。音色スロットをクリックしてメニューを開き、試聴して選択できます。',
        '目标为 Minecraft 原版音符盒标准音域 F#3-F#5。先应用偏移，再尝试音色替代，最后可选择强制归位。': 'Minecraft 音符ブロック標準音域 F#3-F#5 を目標にします。まずシフトを適用し、次に音色置換を試し、最後に強制折り返しを選択できます。',
        '偏移转换': '音程変換', '同分偏移': '同点シフト', '启用音色替代': '音色置換を有効', '强制转音域内': '音域内に強制折り返し', '全部': 'すべて', '不启用': '無効', '单独音符归一法': '音符ごとの正規化', '整体八度偏移法': 'トラック全体のオクターブ移動', '整体音调偏移法': 'トラック全体の半音移動',
        '速度:': 'テンポ:', '速度 (Tick/秒):': 'テンポ (tick/秒):', '音符': 'ノート', '音轨设置': 'トラック設定',
        '音域': '音域', '处理中': '処理中', '计算中…': '計算中...', 'MC 音域 F#3~F#5 (MIDI 54~78)': 'MC 音域 F#3-F#5 (MIDI 54-78)',
        'MIDI 试听': 'MIDI 試聴', 'NBS 试听': 'NBS 試聴', 'NBS 音色': 'NBS 音色', 'QQ交流群:': 'QQ コミュニティ:',
        '试听 MIDI 原音': 'MIDI 原音を試聴', '试听 NBS 拟合音色': 'NBS フィッティング音色を試聴', '试听 NBS 组合音': 'NBS 組合せ音を試聴',
        '点击选择高音替代音色': '高音の代替音色を選択', '点击选择低音替代音色': '低音の代替音色を選択',
        '恢复自动': '自動に戻す', '忽略': '無視', '自动(用拟合音色)': '自動 (フィッティング音色を使用)',
        '范围:': '範囲:', '范围: -': '範囲: -', 'MIDI 信息': 'MIDI 情報', '语言:': '言語:',
        '音域 F#3~F#5 (MIDI 54~78)': '音域 F#3-F#5 (MIDI 54-78)', '个音符': 'ノート', '加载中…': '読み込み中...', '音符: 0': '音符: 0',
        '处理中…': '処理中...', '操作': '操作', '时间': '時間', '大小': 'サイズ',
        '新音轨名称:': '新しいトラック名:', 'Clip 名称:': 'クリップ名:', '重命名 Clip': 'クリップ名を変更',
        '删除 Clip': 'クリップを削除', '播放/暂停': '再生/一時停止', '停止': '停止',
        'Minecraft 标准音域 MIDI 54~78 (NBS key 33~57, F#3~F#5)': 'Minecraft 標準音域: MIDI 54-78 (NBS key 33-57, F#3-F#5)',
        '优先使用音色替代解决超限音符，替代无法完全覆盖时才动用整体偏移。仅在模式2/3可用，模式0/1下灰显无效': '範囲外ノートはまず音色置換で解決し、置換でカバーしきれない場合のみ全体シフトを使います。モード 2/3 でのみ使用可能です。',
        '勾选后音色替代链用尽仍有超限时，强制对 MIDI 数值进行 ±12 取模归位。仅在模式2/3可用': '音色置換チェーンを使い切っても範囲外のノートが残る場合、MIDI 値を ±12 で折り返します。モード 2/3 でのみ使用可能です。',
        '配置超出音域音符的音色替代方案': '範囲外ノートの音色置換を設定',
        '一个格子多个音符': '1 マスに複数ノート', '上一个音符的音调和音色': '直前のノートの音程と音色',
        '下载': 'ダウンロード', '下载 MIDI 音色库': 'MIDI 音色ライブラリをダウンロード', '下载/解析失败, 将使用内置合成器': 'ダウンロード/解析に失敗。内蔵シンセを使用します',
        '例子 (1XXX2X3XXXXX1XX6):<br>': '例 (1XXX2X3XXXXX1XX6):<br>', '例子 (留空长度 = 2)：<br>': '例 (空き長さ = 2)：<br>',
        '保存 NBS': 'NBS を保存', '保存失败': '保存に失敗', '保存失败:': '保存に失敗:', '保存本地数据失败:': 'ローカルデータの保存に失敗:',
        '全部音符中筛选': '全ノートから絞り込み', '共享状态': '共有状態', '关闭残留': '残りを閉じる', '击掌声': 'クリック',
        '分': '分', '刚关闭菜单': 'メニューを閉じた直後',
        '勾选要从当前选择中移除的音色': '現在の選択から除外する音色をチェック',
        '填充的音符使用<b>上一个</b>原音符的音调和音色；最后一个音符会延长 4 个 tick 位置。': '埋めたノートは<b>直前の</b>ノートの音程と音色を使います。最後のノートは 4 tick 延長されます。',
        '处理失败': '処理に失敗', '处理完成': '処理が完了', '存储空间不足, 部分数据可能未保存': 'ストレージ不足。一部のデータが保存されない可能性があります',
        '导入失败': 'インポートに失敗', '导出失败:': 'エクスポートに失敗:', '将删除': '削除されます', '已处理': '処理済み',
        '已完成音域处理，调整了': '音域処理が完了しました。調整したノート数:', '已恢复默认替代配置': '音色置換設定を初期状態に戻しました',
        '已清理': 'クリーンアップ済み', '已连接': '接続済み', '已连接:': '接続済み:', '已选择': '選択済み', '已选择:': '選択済み:',
        '平移': 'パン', '当前无选择, 将先全选再筛选。勾选要排除的音色': '選択がないため、まず全選択してから絞り込みます。除外する音色をチェックしてください。',
        '当前没有可处理的音符。': '処理できるノートがありません。',
        '当前编辑内容会被清空，是否新建空文件？': '現在の編集内容は消去されます。新しい空ファイルを作成しますか?',
        '必须': '必須', '恢复默认替代': '音色置換を初期化',
        '您有未保存的编辑内容，确定要离开吗？数据已自动保存到本地。': '未保存の編集があります。このまま離れますか? データはローカルに自動保存されています。',
        '打开菜单': 'メニューを開く', '操作失败': '操作に失敗', '放置音符': 'ノートを置く',
        '文件数据不存在，可能已被清理': 'ファイルデータが存在しません。クリーンアップされた可能性があります', '文件数据不完整': 'ファイルデータが不完全です',
        '无效': '無効', '无法保存文件': 'ファイルを保存できません', '无法加载文件': 'ファイルを読み込めません', '无法加载本地文件': 'ローカルファイルを読み込めません',
        '无法导入 MIDI': 'MIDI をインポートできません', '无法导出文件': 'ファイルをエクスポートできません', '无法解析': '解析できません',
        '无法试听：NBS 音频引擎未就绪。': '試聴できません: NBS オーディオエンジンが準備できていません。',
        '无法读取 MIDI 信息': 'MIDI 情報を読み取れません', '无法读取 MIDI 信息: 返回数据异常': 'MIDI 情報を読み取れません: 応答データが異常です',
        '无音符': 'ノートなし', '暂不': '後で', '未下载 (播放 MIDI 音符时按设置提示)': '未ダウンロード (MIDI ノート再生時に設定に応じて通知)',
        '未加载歌曲': '曲が読み込まれていません', '未命名': '無題', '未知错误': '不明なエラー', '未选中有效音符': '有効なノートが選択されていません',
        '未配置 MIDI 音色库下载地址 (服务端 config.yaml)': 'MIDI 音色ライブラリのダウンロード URL が設定されていません (サーバー config.yaml)',
        '本次导入中已提示过的通道': '今回のインポートで通知済みのチャンネル',
        '正在下载': 'ダウンロード中', '正在处理...': '処理中...', '正在解析...': '解析中...', '正在解析音色库...': '音色ライブラリを解析中...',
        '永远差一格/有偏差': '常に 1 マスずれる/ずれがある', '没有添加任何音符 (可能选中区间已满)': 'ノートが追加されませんでした (選択区間が埋まっている可能性があります)',
        '浏览器不支持 Web MIDI，且 TinySynth 未加载，无法试听。': 'Web MIDI 未対応かつ TinySynth が読み込まれていないため試聴できません。',
        '浏览器不支持 Web MIDI，且 TinySynth 未加载，无法试听原音色。': 'Web MIDI 未対応かつ TinySynth が読み込まれていないため、元の音色を試聴できません。',
        '清理孤儿文件失败:': '孤立ファイルのクリーンアップに失敗:', '清理自动保存数据后重试成功': '自動保存データのクリーンアップ後に再試行して成功',
        '清理配额失败:': 'クォータのクリーンアップに失敗:', '清除音色库缓存': '音色ライブラリのキャッシュを消去',
        '确定清除已下载的 MIDI 音色库缓存吗？清除后需重新下载。': 'ダウンロード済みの MIDI 音色ライブラリのキャッシュを消去しますか? 消去後は再ダウンロードが必要です。',
        '确实选择了图片': '画像が選択されています', '秒': '秒', '自动': '自動',
        '规律使用“|”分隔，数字代表相对于选择区域的第几条音轨。<br>': '「|」で区切ります。数字は選択領域からのトラック位置を表します。<br>',
        '规律格式错误，请使用“|”分隔正整数，例如 1|2|1|3。': 'パターンの形式が正しくありません。「|」で正の整数を区切ってください。例: 1|2|1|3。',
        '解析返回空数据': '解析結果が空でした', '试听失败': '試聴に失敗', '试听此轨道': 'このトラックを試聴', '该轨道没有音符事件': 'このトラックにはノートイベントがありません',
        '请先在钢琴卷帘上选择至少 1 个音符再使用上下起伏。': 'アルペジオの動きを使うには、先にピアノロールで 1 つ以上のノートを選択してください。',
        '请先在钢琴卷帘上选择至少 1 个音符再使用清除延音。': 'サステイン削除を使うには、先にピアノロールで 1 つ以上のノートを選択してください。',
        '请先选择要偏移的音符': '先にシフトするノートを選択してください', '请先选择音符': '先にノートを選択してください',
        '请选择多个音符 (至少 2 个)。\n\n当前只选中了 1 个音符。': '複数のノート (2 つ以上) を選択してください。\n\n現在は 1 つのノートのみ選択されています。',
        '读取 MIDI 信息失败:': 'MIDI 情報の読み取りに失敗:', '配额超限, 已清理': 'クォータ超過。クリーンアップしました',
        '错误:': 'エラー:', '间隔': '間隔', '音色替代配置已保存': '音色置換設定を保存しました',
        '音色替代配置已恢复为默认。': '音色置換設定を初期状態に戻しました。', '音频上下文未就绪，无法试听。': 'オーディオコンテキストが準備できていないため試聴できません。',
        '预计': '推定', '鼓': 'ドラム', '鼓音符': 'ドラムノート', '鼠标放在哪格, 松手就落在哪格': 'マウスを置いたマスにノートが置かれます'
    });

    // ============ 补充缺失词条 (en-US) ============
    Object.assign(UI_TEXT['en-US'], {
        '通用': 'General', '个性化': 'Personalization', '清除': 'Clear', '平铺': 'Tile', '拉伸': 'Stretch',
        '缩放适配': 'Scale to fit', '普通半透明': 'Plain semi-transparent', '毛玻璃': 'Frosted glass', '亚克力': 'Acrylic',
        '未下载': 'Not downloaded', '条件选择': 'Conditional select', '粘贴失败': 'Paste failed',
        '立即下载': 'Download now', '清除缓存': 'Clear cache', '重命名轨道': 'Rename track',
        '背景图片:': 'Background image:', '背景模式:': 'Background mode:', '表面材质:': 'Surface material:',
        '网格材质:': 'Grid material:', '播放时询问': 'Ask when playing', '自动后台下载': 'Auto background download',
        '开源地址:': 'Open source:', '背景透明度:': 'Background transparency:', '面板透明度:': 'Panel transparency:',
        '网格透明度:': 'Grid transparency:', '音色库状态:': 'Soundfont status:', '音轨栏透明度:': 'Track panel transparency:',
        '不使用 (内置合成器)': 'Off (built-in synthesizer)', 'MIDI 音色库:': 'MIDI soundfont:',
        'MIDI 粘贴失败:': 'MIDI paste failed:', 'MIDI 导入失败:': 'MIDI import failed:',
        'MIDI 中没有可导入的音符': 'No notes to import from the MIDI file',
        '音色库下载失败, 将使用内置合成器': 'Soundfont download failed; using built-in synthesizer',
        '音符音量透明度 (音量越低越透明)': 'Note volume transparency (lower volume = more transparent)',
        '加载失败:': 'Load failed:', '长度': 'Length', '录制到:': 'Recording to:',
        '吸附到:': 'Snap to:', '吸附网格:': 'Snap grid:',
        '未开启吸附，默认到各子': 'Snap disabled, defaulting to subdivisions',
        '隐私声明': 'Privacy Notice', '同意': 'Agree', '语言': 'Language', 'MIDI 导入': 'Import MIDI',
        '请先在钢琴卷帘上选择至少 2 个音符再使用延音填充。\n\n使用方法:\n1. 框选一段范围的音符\n2. 点击"延音填充"\n3. 选择间隔参数': 'Select at least 2 notes in the piano roll before using Sustain fill.\n\nHow to use:\n1. Select a range of notes\n2. Click "Sustain fill"\n3. Choose an interval',
        '播放 MIDI 音符需要音色库 (SF3/SF2) 才能获得真实音色。是否现在下载？下载后可离线使用，解析期间仍可用内置合成器播放。': 'Playing MIDI notes requires a soundfont (SF3/SF2) for authentic timbres. Download now? It can be used offline after download; the built-in synthesizer remains available during parsing.',
        '提示: 背景图片覆盖整个网页; 透明度 100% 完全透明, 0% 不透明; 表面材质控制工具栏, 网格材质单独控制音符网格区域; 面板透明度控制工具栏透明程度, 音轨栏透明度单独控制左侧音轨信息栏': 'Tip: the background image covers the entire page. Transparency 100% = fully transparent, 0% = opaque. Surface material controls the toolbar; grid material controls the note grid area separately. Panel transparency controls toolbar opacity; track panel transparency controls the left track info panel.',
        // innerHTML 拆分后的文本片段
        '功能说明：': 'How it works: ',
        '按行处理选中的多个音符，在每行中从选择区间的开始点往后填充。': 'Processes selected notes row by row, filling forward from the start of the selection range.',
        '填充的音符使用': 'Filled notes use ',
        '上一个': 'the previous',
        '原音符的音调和音色；最后一个音符会延长 4 个 tick 位置。': ' note\'s pitch and timbre; the last note is extended by 4 ticks.',
        '无空位': 'no gap',
        '(1 个空位)': '(1 gap)',
        '(2 个空位)': '(2 gaps)',
        '间隔 (空位数量)：': 'Interval (gap count):',
        '0 = 紧贴无空位；推荐 1-3': '0 = no gaps; recommended 1-3',
        '按音轨处理选中的音符，把同一音轨里连续重复的音符截短，并在每组音符之间保留固定的空 tick 数。': 'Processes selected notes per track, shortening consecutive duplicate notes and keeping a fixed number of empty ticks between groups.',
        '留空长度 (空 tick 数)：': 'Gap length (empty ticks):',
        '0 = 只删除同 tick 的完全重复音符；推荐 1-3': '0 = only remove exact duplicates on the same tick; recommended 1-3',
        '将选中的音符按时间顺序依次分配到不同音轨，形成跨音轨的起伏规律。': 'Distributes selected notes across tracks in time order, creating a cross-track arpeggio pattern.',
        '例如': 'e.g.',
        '：第1个音符放到第1轨，第2个放到第2轨，第3个回到第1轨，第4个放到第3轨，然后循环。': ': note 1 goes to track 1, note 2 to track 2, note 3 back to track 1, note 4 to track 3, then loops.',
        '规律：': 'Pattern:',
        '用"|"分隔正整数，如 1|2|1|3': 'Separate positive integers with "|", e.g. 1|2|1|3',
        '选择延音轨道': 'Select sustain tracks',
        '勾选需要应用延音的 MIDI 轨道（多选）。右侧迷你图为该轨道音符预览（Y=音高，X=时间），点击可从该位置开始试听。': 'Check MIDI tracks to apply sustain (multi-select). The mini roll on the right previews pitch (Y) over time (X); click to preview from that point.',
        // 音域处理模式提示
        '不进行音域转换': 'No range conversion',
        '超出音域的音符会按八度归一': 'Out-of-range notes folded by octave',
        '自动偏移、音色替代并强制归位': 'Auto-shift, timbre substitution, and forced fold',
        '自动偏移并按需使用音色替代': 'Auto-shift with on-demand timbre substitution',
        // 音符时值
        '1/2音符': '1/2 note', '1/4音符': '1/4 note', '1/8音符': '1/8 note', '1/16音符': '1/16 note', '1/32音符': '1/32 note',
        // 其他
        '更新日志': "What's new",
        '音色库已就绪': 'soundfont ready',
        '个预设)': 'presets)',
        '已就绪 (': 'ready ('
    });

    // ============ 补充缺失词条 (ja-JP) ============
    Object.assign(UI_TEXT['ja-JP'], {
        '通用': '一般', '个性化': 'パーソナライズ', '清除': 'クリア', '平铺': 'タイル', '拉伸': 'ストレッチ',
        '缩放适配': 'スケールフィット', '普通半透明': '通常の半透明', '毛玻璃': 'すりガラス', '亚克力': 'アクリル',
        '未下载': '未ダウンロード', '条件选择': '条件選択', '粘贴失败': '貼り付けに失敗',
        '立即下载': '今すぐダウンロード', '清除缓存': 'キャッシュを消去', '重命名轨道': 'トラック名を変更',
        '背景图片:': '背景画像:', '背景模式:': '背景モード:', '表面材质:': '表面素材:',
        '网格材质:': 'グリッド素材:', '播放时询问': '再生時に確認', '自动后台下载': '自動バックグラウンドダウンロード',
        '开源地址:': 'オープンソース:', '背景透明度:': '背景の透明度:', '面板透明度:': 'パネルの透明度:',
        '网格透明度:': 'グリッドの透明度:', '音色库状态:': '音色ライブラリの状態:', '音轨栏透明度:': 'トラックパネルの透明度:',
        '不使用 (内置合成器)': '使用しない (内蔵シンセ)', 'MIDI 音色库:': 'MIDI 音色ライブラリ:',
        'MIDI 粘贴失败:': 'MIDI の貼り付けに失敗:', 'MIDI 导入失败:': 'MIDI のインポートに失敗:',
        'MIDI 中没有可导入的音符': 'MIDI にインポート可能なノートがありません',
        '音色库下载失败, 将使用内置合成器': '音色ライブラリのダウンロードに失敗。内蔵シンセを使用します',
        '音符音量透明度 (音量越低越透明)': 'ノート音量の透明度 (音量が低いほど透明)',
        '加载失败:': '読み込みに失敗:', '长度': '長さ', '录制到:': '録音先:',
        '吸附到:': 'スナップ先:', '吸附网格:': 'スナップグリッド:',
        '未开启吸附，默认到各子': 'スナップ無効、サブディビジョンにデフォルト',
        '隐私声明': 'プライバシーに関するお知らせ', '同意': '同意する', '语言': '言語', 'MIDI 导入': 'MIDI をインポート',
        '请先在钢琴卷帘上选择至少 2 个音符再使用延音填充。\n\n使用方法:\n1. 框选一段范围的音符\n2. 点击"延音填充"\n3. 选择间隔参数': 'サステイン補完を使うには、先にピアノロールで 2 つ以上のノートを選択してください。\n\n使い方:\n1. ノートの範囲を選択\n2.「サステインを補完」をクリック\n3. 間隔パラメータを選択',
        '播放 MIDI 音符需要音色库 (SF3/SF2) 才能获得真实音色。是否现在下载？下载后可离线使用，解析期间仍可用内置合成器播放。': 'MIDI ノートの再生には音色ライブラリ (SF3/SF2) が必要です。今すぐダウンロードしますか? ダウンロード後はオフラインで使用可能です。解析中も内蔵シンセで再生できます。',
        '提示: 背景图片覆盖整个网页; 透明度 100% 完全透明, 0% 不透明; 表面材质控制工具栏, 网格材质单独控制音符网格区域; 面板透明度控制工具栏透明程度, 音轨栏透明度单独控制左侧音轨信息栏': 'ヒント: 背景画像はページ全体をカバーします。透明度 100% = 完全に透明、0% = 不透明。表面素材はツールバーを、グリッド素材はノートグリッド領域を個別に制御します。パネルの透明度はツールバーの不透明度を、トラックパネルの透明度は左側のトラック情報パネルを個別に制御します。',
        // innerHTML 拆分后的文本片段
        '功能说明：': '使い方：',
        '按行处理选中的多个音符，在每行中从选择区间的开始点往后填充。': '選択したノートを行ごとに処理し、選択範囲の先頭から前方に向かって埋めます。',
        '填充的音符使用': '埋めるノートは',
        '上一个': '直前の',
        '原音符的音调和音色；最后一个音符会延长 4 个 tick 位置。': 'ノートの音程と音色を使います。最後のノートは 4 tick 延長されます。',
        '无空位': '空きなし',
        '(1 个空位)': '(1 空き)',
        '(2 个空位)': '(2 空き)',
        '间隔 (空位数量)：': '間隔 (空き数):',
        '0 = 紧贴无空位；推荐 1-3': '0 = 空きなし; 推奨 1-3',
        '按音轨处理选中的音符，把同一音轨里连续重复的音符截短，并在每组音符之间保留固定的空 tick 数。': '選択したノートをトラックごとに処理し、同じトラック内の連続重複ノートを短くし、各グループ間に固定の空 tick を確保します。',
        '留空长度 (空 tick 数)：': '空き長さ (空 tick 数):',
        '0 = 只删除同 tick 的完全重复音符；推荐 1-3': '0 = 同 tick の完全重複のみ削除; 推奨 1-3',
        '将选中的音符按时间顺序依次分配到不同音轨，形成跨音轨的起伏规律。': '選択したノートを時間順に異なるトラックに振り分け、トラックをまたぐアルペジオパターンを作ります。',
        '例如': '例',
        '：第1个音符放到第1轨，第2个放到第2轨，第3个回到第1轨，第4个放到第3轨，然后循环。': ': ノート 1 はトラック 1、ノート 2 はトラック 2、ノート 3 はトラック 1 に戻り、ノート 4 はトラック 3、以降ループします。',
        '规律：': 'パターン:',
        '用"|"分隔正整数，如 1|2|1|3': '「|」で正の整数を区切ります。例: 1|2|1|3',
        '选择延音轨道': 'サステイントラックを選択',
        '勾选需要应用延音的 MIDI 轨道（多选）。右侧迷你图为该轨道音符预览（Y=音高，X=时间），点击可从该位置开始试听。': 'サステインを適用する MIDI トラックにチェックを入れてください (複数選択可)。右のミニロールは音高 (Y) と時間 (X) のプレビューです。クリックでその位置から試聴します。',
        // 音域处理模式提示
        '不进行音域转换': '音域変換なし',
        '超出音域的音符会按八度归一': '範囲外のノートはオクターブで折り返し',
        '自动偏移、音色替代并强制归位': '自動シフト・音色置換・強制折り返し',
        '自动偏移并按需使用音色替代': '自動シフト・必要に応じて音色置換',
        // 音符时值
        '1/2音符': '1/2音符', '1/4音符': '1/4音符', '1/8音符': '1/8音符', '1/16音符': '1/16音符', '1/32音符': '1/32音符',
        // 其他
        '更新日志': '更新情報',
        '音色库已就绪': '音色ライブラリ準備完了',
        '个预设)': 'プリセット)',
        '已就绪 (': '準備完了 ('
    });

    // ============ 运行时补充词条 2 (ja-JP) ============
    // 与 en-US 补充词条 2 对应: 新增功能的错误消息与弹窗文本。
    Object.assign(UI_TEXT['ja-JP'], {
        '请求失败': 'リクエストに失敗', '网络错误': 'ネットワークエラー', '请求超时': 'リクエストがタイムアウト',
        '文件损坏': 'ファイルが破損しています', '磁盘已满': 'ディスク容量が不足しています', '编码错误': 'エンコードエラー',
        '立体声': 'ステレオ', '单声道': 'モノラル',
        '播放失败': '再生に失敗', '暂停失败': '一時停止に失敗', '停止失败': '停止に失敗',
        '读取文件失败': 'ファイルの読み込みに失敗', '添加音符失败': 'ノートの追加に失敗', '更新音符失败': 'ノートの更新に失敗',
        '删除音符失败': 'ノートの削除に失敗', '批量操作失败': '一括操作に失敗', '设置速度失败': 'テンポの設定に失敗',
        '加载NBS文件失败:': 'NBS ファイルの読み込みに失敗:', '导出NBS失败:': 'NBS エクスポートに失敗:', '导入MIDI失败:': 'MIDI インポートに失敗:',
        '读取MIDI信息失败:': 'MIDI 情報の読み取りに失敗:',
        'NBS: 意外的文件结束': 'NBS: 予期しないファイルの終端', 'MIDI: 意外的文件结束': 'MIDI: 予期しないファイルの終端',
        'NBS: 字符串超出文件范围': 'NBS: 文字列がファイルの範囲外です',
        '无效的 MIDI 文件：缺少 MThd 头': '無効な MIDI ファイル: MThd ヘッダーがありません',
        'MIDI 文件格式损坏或数据不完整 (轨道': 'MIDI ファイルが破損しているか不完全です (トラック',
        '缺少 sdta 块': 'sdta チャンクがありません', '缺少 pdta 块': 'pdta チャンクがありません',
        '不是 RIFF 文件': 'RIFF ファイルではありません', '不是 SoundFont 文件 (form=': 'SoundFont ファイルではありません (form=',
        'AudioContext 不可用': 'AudioContext を利用できません',
        'MIDI 音色库': 'MIDI 音色ライブラリ', '内置解析器': '内蔵パーサー',
        '音色覆盖提示': '音色上書きの注意',
        '当前使用拟合音色。你手动选择了具体乐器后，': '現在フィッティング音色を使用中です。具体的な楽器を手動で選択すると、',
        '该通道将不再跟随拟合结果改变': 'このチャンネルはフィッティング結果に追従しなくなります',
        '，即后续在"音色拟合"标签页中调整的组合音色不会应用到这个通道。': '、以降は「音色フィッティング」タブで調整した組み合わせ音色はこのチャンネルに適用されません。',
        '归一化': '正規化', '无偏移': 'シフトなし',
        '• 间隔 0：': '• 間隔 0: ', '• 间隔 1：': '• 間隔 1: ', '• 间隔 2：': '• 間隔 2: ',
        '(无空位)': '(空きなし)',
        '(超出范围)': '(範囲外)', '+ 添加音轨': '+ トラックを追加',
        '用“|”分隔正整数，如 1|2|1|3': '「|」で正の整数を区切ります。例: 1|2|1|3',
        '及其所有 Clip?': 'とそのすべての Clip?'
    });

    // ============ 消除重复音符: 各语言静态词条 ============
    // en-US 的对应词条已在运行时补充词条 3 中提供, 这里补齐其余语言,
    // 避免非英语界面回退到英文。
    Object.assign(UI_TEXT['ja-JP'], {
        '消除重复音符': '重複ノートを削除', '没有可去重的音符': '削除できる重複ノートはありません',
        '重排序音符': 'ノートを並べ直す',
        '合并并消除伪延音': '疑似持続音の統合と削除',
        '将间隔很近的重复音符合并为长音并删除多余音符。关闭后忽略一切跨小节关联，逐个时间点独立处理音符（推荐关闭，开启可能导致质量严重下降）。': '近接した繰り返しノートをロングトーンに統合し、余分なノートを削除します。オフにすると小節をまたぐ関連をすべて無視し、各時点を独立に処理します（オフ推奨。オンにすると品質が大きく低下する場合があります）。',
        '该开关针对每个引擎分别保存，当前仅作用于所选引擎。': 'このスイッチはエンジンごとに保存され、現在は選択中のエンジンにのみ作用します。',
        '删除重复音符后，将下方相邻轨道中孤立的连续音符向上移动填补空洞': '重複ノートを削除した後、下の隣接トラックで孤立した連続ノートを上へ移動して空きを埋めます',
        '删除同一时间中音色和音调完全相同的重复音符；勾选「重排序音符」可将删除后孤立的连续音符上移填补空洞': '同じ時間・音色・音程が完全に一致する重複ノートを削除します。「ノートを並べ直す」をオンにすると、削除後に孤立した連続ノートを上へ移動して空きを埋めます',
        '未发现重复音符。\n判定标准: 同一时间(tick) + 相同音色 + 相同音调，忽略音量差异。': '重複ノートは見つかりませんでした。\n判定基準: 同一時間(tick) + 同一音色 + 同一音程、音量差は無視。',
        // 歌曲压缩
        '歌曲压缩': '曲の圧縮', '压缩等级': '圧縮レベル', '算法模型': 'アルゴリズムモデル',
        '近乎无损': 'ほぼロスレス', '高质量': '高品質', '中等质量': '中品質', '较低质量': '低品質', '最低质量': '最低品質',
        '压缩方式': '圧縮方式', '仅删除重复音符': '重複ノートのみ削除', '使用压缩算法': '圧縮アルゴリズムを使う',
        '轻度压缩': '軽度圧縮', '中度压缩': '中度圧縮', '较强压缩': '強めの圧縮', '最强压缩': '最大圧縮',
        '只删除同一时间点、同一音色、同一音高完全重复的音符，几乎不影响质量。': '同じ時点・同じ音色・同じ音高で完全に重複したノートだけを削除します。品質への影響はほとんどありません。',
        '在去重的基础上按「压缩等级」进一步删除存在感低的音符，压缩率更高。': '重複除去に加えて「圧縮レベル」に従い存在感の低いノートを削除し、圧縮率を高めます。',
        '只删除完全重复的音符，几乎不影响质量。': '完全に重複したノートだけを削除します。品質への影響はほとんどありません。',
        '按所选「压缩等级」删除存在感低的音符，压缩率更高，质量损失随等级增加。': '選択した「圧縮レベル」で存在感の低いノートを削除します。レベルが上がるほど圧縮率と品質損失が増えます。',
        '最强压缩：可能过度删除音符，歌曲听感可能明显受损': '最大圧縮：ノートを削除しすぎる可能性があり、聴感が明らかに損なわれることがあります',
        '务实启发式（快速）': '実用的ヒューリスティック（高速）', '感知引擎（智能）': '知覚エンジン（スマート）',
        '压缩': '圧縮', '歌曲太短，无法压缩': '曲が短すぎて圧縮できません', '未删除任何音符': '削除された音符はありません',
        '最低质量：可能过度删除音符，歌曲听感可能明显受损': '最低品質: ノートが削除されすぎて、聴感が著しく損なわれる可能性があります',
        '预计删除': '削除見込み', '保留': '保持',
        '正在计算…': '計算中…', '正在压缩': '圧縮中',
        '减轻处理的轨道': '軽減処理するトラック', '不被处理的轨道': '処理しないトラック',
        '选择': '選択', '未选择任何轨道': 'トラックが選択されていません',
        '选择减轻处理的轨道': '軽減処理するトラックを選択',
        '选择不被处理的轨道': '処理しないトラックを選択',
        '在画布中点击音轨行进行选择/取消，可多选。': 'キャンバス内のトラック行をクリックして選択/解除できます（複数選択可）。',
        '三种模型删除策略不同，保留的音符互有差异；存在感引擎按物理可闻性判定，最贴近实际听感。': '3つのモデルは残すノートが異なります。存在感エンジンは物理的な可聴性で判定し、実際の聴感に最も近いです。',
        '务实启发式（快速）：按规则快速打分（根音/三音/五音、八度重复、节拍、力度、时值），速度快、结果稳定。': '実用的ヒューリスティック（高速）：ルールベースの簡易採点（根音/三度/五度、オクターブ重複、拍、ベロシティ、長さ）で高速かつ安定。',
        '感知引擎（智能）：按声部角色、节拍、时值、力度、掩蔽与打击乐密度综合打分，更贴近听感，速度稍慢。': '知覚エンジン（スマート）：声部の役割、拍、長さ、ベロシティ、マスキング、打楽器密度で総合採点し、聴感に近いがやや低速。',
        '存在感エンジン（物理）': '存在感エンジン（物理）',
        '存在感エンジン（物理）：合成音声での実際の可聴貢献度（エネルギー重ね合わせ、マスキング場、可聴マージン）で削除を判定。調性に依存せず、結果は予測可能。': '存在感エンジン（物理）：合成音声での実際の可聴貢献度（エネルギー重ね合わせ、マスキング場、可聴マージン）で削除を判定。調性に依存せず、結果は予測可能。',
        '存在感エンジンは物理的な可聴性で削除を判定し、実際の聴感に最も近く、混沌とした/無調の入力でも安定。': '存在感エンジンは物理的な可聴性で削除を判定し、実際の聴感に最も近く、混沌とした/無調の入力でも安定。',
    });
    Object.assign(UI_TEXT['pt-BR'], {
        '消除重复音符': 'Remover notas duplicadas', '没有可去重的音符': 'Nenhuma nota para desduplicar',
        '重排序音符': 'Reordenar notas',
        '合并并消除伪延音': 'Mesclar e remover pseudo-sustain',
        '将间隔很近的重复音符合并为长音并删除多余音符。关闭后忽略一切跨小节关联，逐个时间点独立处理音符（推荐关闭，开启可能导致质量严重下降）。': 'Mescla notas repetidas muito próximas em uma nota sustentada e remove as excedentes. Quando desativado, ignora todas as relações entre compassos e processa cada instante de forma independente (recomendado desativado; ativar pode degradar gravemente a qualidade).',
        '该开关针对每个引擎分别保存，当前仅作用于所选引擎。': 'Este interruptor é salvo por mecanismo e atualmente afeta apenas o mecanismo selecionado.',
        '删除重复音符后，将下方相邻轨道中孤立的连续音符向上移动填补空洞': 'Após excluir as duplicadas, move para cima as notas consecutivas isoladas da faixa adjacente abaixo para preencher as lacunas',
        '删除同一时间中音色和音调完全相同的重复音符；勾选「重排序音符」可将删除后孤立的连续音符上移填补空洞': 'Remove notas com o mesmo tick, instrumento e altura; marque "Reordenar notas" para mover para cima as notas consecutivas isoladas e preencher as lacunas',
        '未发现重复音符。\n判定标准: 同一时间(tick) + 相同音色 + 相同音调，忽略音量差异。': 'Nenhuma nota duplicada encontrada.\nCritério: mesmo tick + mesmo instrumento + mesma altura, ignorando a intensidade.',
        // 歌曲压缩
        '歌曲压缩': 'Compressão da música', '压缩等级': 'Nível de compressão', '算法模型': 'Modelo de algoritmo',
        '近乎无损': 'Quase sem perdas', '高质量': 'Alta qualidade', '中等质量': 'Qualidade média', '较低质量': 'Qualidade baixa', '最低质量': 'Qualidade mínima',
        '压缩方式': 'Modo de compressão', '仅删除重复音符': 'Remover apenas duplicadas', '使用压缩算法': 'Usar algoritmo de compressão',
        '轻度压缩': 'Compressão leve', '中度压缩': 'Compressão média', '较强压缩': 'Compressão forte', '最强压缩': 'Compressão máxima',
        '只删除同一时间点、同一音色、同一音高完全重复的音符，几乎不影响质量。': 'Remove apenas notas exatamente duplicadas no mesmo tick, instrumento e tom; a qualidade quase não é afetada.',
        '在去重的基础上按「压缩等级」进一步删除存在感低的音符，压缩率更高。': 'Além da deduplicação, remove notas de baixa presença conforme o nível de compressão para obter uma taxa maior.',
        '只删除完全重复的音符，几乎不影响质量。': 'Remove apenas notas exatamente duplicadas; a qualidade quase não é afetada.',
        '按所选「压缩等级」删除存在感低的音符，压缩率更高，质量损失随等级增加。': 'Remove notas de baixa presença no nível de compressão escolhido; a taxa sobe e a perda de qualidade aumenta com o nível.',
        '最强压缩：可能过度删除音符，歌曲听感可能明显受损': 'Compressão máxima: pode remover notas em excesso e a música pode soar visivelmente degradada',
        '务实启发式（快速）': 'Heurística pragmática (rápida)', '感知引擎（智能）': 'Motor perceptual (inteligente)',
        '压缩': 'Comprimir', '歌曲太短，无法压缩': 'Música curta demais para comprimir', '未删除任何音符': 'Nenhuma nota removida',
        '最低质量：可能过度删除音符，歌曲听感可能明显受损': 'Qualidade mínima: as notas podem ser removidas em excesso e a música pode soar bastante degradada',
        '预计删除': 'Remoção estimada', '保留': 'Mantidas',
        '正在计算…': 'Calculando…', '正在压缩': 'Comprimindo',
        '减轻处理的轨道': 'Faixas com processamento reduzido', '不被处理的轨道': 'Faixas sem processamento',
        '选择': 'Selecionar', '未选择任何轨道': 'Nenhuma faixa selecionada',
        '选择减轻处理的轨道': 'Selecionar faixas com processamento reduzido',
        '选择不被处理的轨道': 'Selecionar faixas sem processamento',
        '在画布中点击音轨行进行选择/取消，可多选。': 'Clique nas linhas de faixa na tela para selecionar ou desselecionar. É possível selecionar várias.',
        '三种模型删除策略不同，保留的音符互有差异；存在感引擎按物理可闻性判定，最贴近实际听感。': 'Os três modelos mantêm notas diferentes; o motor de presença julga pela audibilidade física, o mais próximo do que realmente soa.',
        '务实启发式（快速）：按规则快速打分（根音/三音/五音、八度重复、节拍、力度、时值），速度快、结果稳定。': 'Heurística pragmática (rápida): pontua com regras simples (fundamental/terça/quinta, duplicatas de oitava, tempo, intensidade, duração) — rápida e estável.',
        '感知引擎（智能）：按声部角色、节拍、时值、力度、掩蔽与打击乐密度综合打分，更贴近听感，速度稍慢。': 'Motor perceptual (inteligente): pontua por papel da voz, tempo, duração, intensidade, mascaramento e densidade de percussão — mais próximo da audição, um pouco mais lento.',
        '存在感引擎（物理）': 'Motor de presença (físico)',
        '存在感引擎（物理）：按音符在合成音频中的实际可闻贡献（能量叠加、掩蔽场、可闻余量）判定删除，不依赖调性，结果可预测。': 'Motor de presença (físico): remove notas pela contribuição realmente audível no áudio renderizado (soma de energia, campo de mascaramento, margem de audibilidade) — sem depender de tonalidade, resultado previsível.',
        '存在感引擎按物理可闻性判定删除，最贴近实际听感，对混乱/无调性输入同样稳定。': 'O motor de presença remove pela audibilidade física, o mais próximo do que realmente soa — estável mesmo em entradas caóticas/atonais.',
    });
    Object.assign(UI_TEXT['id-ID'], {
        '消除重复音符': 'Hapus not duplikat', '没有可去重的音符': 'Tidak ada not untuk dihapus duplikatnya',
        '重排序音符': 'Susun ulang not',
        '合并并消除伪延音': 'Gabungkan dan hapus pseudo-sustain',
        '将间隔很近的重复音符合并为长音并删除多余音符。关闭后忽略一切跨小节关联，逐个时间点独立处理音符（推荐关闭，开启可能导致质量严重下降）。': 'Menggabungkan not berulang yang berdekatan menjadi nada panjang dan menghapus kelebihannya. Saat nonaktif, semua hubungan antar-bar diabaikan dan setiap titik waktu diproses secara independen (disarankan nonaktif; mengaktifkan dapat menurunkan kualitas secara serius).',
        '该开关针对每个引擎分别保存，当前仅作用于所选引擎。': 'Tombol ini disimpan per mesin dan saat ini hanya memengaruhi mesin yang dipilih.',
        '删除重复音符后，将下方相邻轨道中孤立的连续音符向上移动填补空洞': 'Setelah menghapus not duplikat, not berurutan yang terisolasi di trek bersebelahan di bawah dipindahkan ke atas untuk mengisi celah',
        '删除同一时间中音色和音调完全相同的重复音符；勾选「重排序音符」可将删除后孤立的连续音符上移填补空洞': 'Hapus not dengan tick, instrumen, dan nada yang sama; aktifkan "Susun ulang not" untuk memindahkan not berurutan yang terisolasi ke atas dan mengisi celah',
        '未发现重复音符。\n判定标准: 同一时间(tick) + 相同音色 + 相同音调，忽略音量差异。': 'Tidak ada not duplikat ditemukan.\nKriteria: tick + instrumen + nada yang sama, abaikan perbedaan kecepatan.',
        // 歌曲压缩
        '歌曲压缩': 'Kompresi lagu', '压缩等级': 'Tingkat kompresi', '算法模型': 'Model algoritma',
        '近乎无损': 'Hampir tanpa kehilangan', '高质量': 'Kualitas tinggi', '中等质量': 'Kualitas sedang', '较低质量': 'Kualitas rendah', '最低质量': 'Kualitas terendah',
        '压缩方式': 'Mode kompresi', '仅删除重复音符': 'Hapus hanya not duplikat', '使用压缩算法': 'Gunakan algoritma kompresi',
        '轻度压缩': 'Kompresi ringan', '中度压缩': 'Kompresi sedang', '较强压缩': 'Kompresi kuat', '最强压缩': 'Kompresi maksimum',
        '只删除同一时间点、同一音色、同一音高完全重复的音符，几乎不影响质量。': 'Hanya menghapus not yang benar-benar duplikat pada tick, instrumen, dan nada yang sama; kualitas hampir tidak terpengaruh.',
        '在去重的基础上按「压缩等级」进一步删除存在感低的音符，压缩率更高。': 'Selain deduplikasi, menghapus not berpresensi rendah sesuai tingkat kompresi untuk rasio yang lebih tinggi.',
        '只删除完全重复的音符，几乎不影响质量。': 'Hanya menghapus not yang benar-benar duplikat; kualitas hampir tidak terpengaruh.',
        '按所选「压缩等级」删除存在感低的音符，压缩率更高，质量损失随等级增加。': 'Menghapus not berpresensi rendah pada tingkat kompresi terpilih; rasio naik dan kehilangan kualitas bertambah seiring tingkat.',
        '最强压缩：可能过度删除音符，歌曲听感可能明显受损': 'Kompresi maksimum: not mungkin terhapus berlebihan dan lagu bisa terdengar jelas menurun',
        '务实启发式（快速）': 'Heuristik pragmatis (cepat)', '感知引擎（智能）': 'Mesin persepsi (cerdas)',
        '压缩': 'Kompres', '歌曲太短，无法压缩': 'Lagu terlalu pendek untuk dikompres', '未删除任何音符': 'Tidak ada not yang dihapus',
        '最低质量：可能过度删除音符，歌曲听感可能明显受损': 'Kualitas terendah: not bisa terhapus berlebihan dan lagu bisa terdengar sangat rusak',
        '预计删除': 'Perkiraan dihapus', '保留': 'Dipertahankan',
        '正在计算…': 'Menghitung…', '正在压缩': 'Mengompresi',
        '减轻处理的轨道': 'Trek dengan pemrosesan ringan', '不被处理的轨道': 'Trek tanpa pemrosesan',
        '选择': 'Pilih', '未选择任何轨道': 'Tidak ada trek dipilih',
        '选择减轻处理的轨道': 'Pilih trek dengan pemrosesan ringan',
        '选择不被处理的轨道': 'Pilih trek tanpa pemrosesan',
        '在画布中点击音轨行进行选择/取消，可多选。': 'Klik baris trek di kanvas untuk memilih atau membatalkan. Bisa pilih banyak.',
        '三种模型删除策略不同，保留的音符互有差异；存在感引擎按物理可闻性判定，最贴近实际听感。': 'Ketiga model menyimpan not yang berbeda; mesin kehadiran menilai berdasarkan keterdengaran fisik, paling dekat dengan yang sebenarnya terdengar.',
        '务实启发式（快速）：按规则快速打分（根音/三音/五音、八度重复、节拍、力度、时值），速度快、结果稳定。': 'Heuristik pragmatis (cepat): menilai dengan aturan sederhana (nada dasar/ters/kuint, duplikat oktaf, ketukan, velocity, durasi) — cepat dan stabil.',
        '感知引擎（智能）：按声部角色、节拍、时值、力度、掩蔽与打击乐密度综合打分，更贴近听感，速度稍慢。': 'Mesin persepsi (cerdas): menilai dari peran suara, ketukan, durasi, velocity, masking, dan kerapatan perkusi — lebih mendekati pendengaran, sedikit lebih lambat.',
        '存在感引擎（物理）': 'Mesin kehadiran (fisik)',
        '存在感引擎（物理）：按音符在合成音频中的实际可闻贡献（能量叠加、掩蔽场、可闻余量）判定删除，不依赖调性，结果可预测。': 'Mesin kehadiran (fisik): menghapus not berdasarkan kontribusi yang benar-benar terdengar pada audio (penjumlahan energi, medan masking, margin keterdengaran) — tanpa bergantung tonalitas, hasil dapat diprediksi.',
        '存在感引擎按物理可闻性判定删除，最贴近实际听感，对混乱/无调性输入同样稳定。': 'Mesin kehadiran menghapus berdasarkan keterdengaran fisik, paling dekat dengan yang benar-benar terdengar — stabil bahkan pada input yang kacau/atonal.',
    });
    Object.assign(UI_TEXT['es-ES'], {
        '消除重复音符': 'Eliminar notas duplicadas', '没有可去重的音符': 'No hay notas para desduplicar',
        '重排序音符': 'Reordenar notas',
        '合并并消除伪延音': 'Combinar y eliminar pseudo-sustain',
        '将间隔很近的重复音符合并为长音并删除多余音符。关闭后忽略一切跨小节关联，逐个时间点独立处理音符（推荐关闭，开启可能导致质量严重下降）。': 'Combina notas repetidas muy próximas en una nota sostenida y elimina las sobrantes. Si se desactiva, ignora todas las relaciones entre compases y procesa cada instante de forma independiente (recomendado desactivado; activarlo puede degradar gravemente la calidad).',
        '该开关针对每个引擎分别保存，当前仅作用于所选引擎。': 'Este interruptor se guarda por motor y actualmente solo afecta al motor seleccionado.',
        '删除重复音符后，将下方相邻轨道中孤立的连续音符向上移动填补空洞': 'Tras eliminar los duplicados, las notas consecutivas aisladas de la pista adyacente inferior suben para rellenar los huecos',
        '删除同一时间中音色和音调完全相同的重复音符；勾选「重排序音符」可将删除后孤立的连续音符上移填补空洞': 'Elimina notas con el mismo tick, instrumento y altura; activa "Reordenar notas" para subir las notas consecutivas aisladas y rellenar los huecos',
        '未发现重复音符。\n判定标准: 同一时间(tick) + 相同音色 + 相同音调，忽略音量差异。': 'No se encontraron notas duplicadas.\nCriterio: mismo tick + mismo instrumento + misma altura, ignorando la velocidad.',
        // 歌曲压缩
        '歌曲压缩': 'Compresión de canción', '压缩等级': 'Nivel de compresión', '算法模型': 'Modelo de algoritmo',
        '近乎无损': 'Casi sin pérdidas', '高质量': 'Alta calidad', '中等质量': 'Calidad media', '较低质量': 'Calidad baja', '最低质量': 'Calidad mínima',
        '压缩方式': 'Modo de compresión', '仅删除重复音符': 'Eliminar solo duplicadas', '使用压缩算法': 'Usar algoritmo de compresión',
        '轻度压缩': 'Compresión ligera', '中度压缩': 'Compresión media', '较强压缩': 'Compresión fuerte', '最强压缩': 'Compresión máxima',
        '只删除同一时间点、同一音色、同一音高完全重复的音符，几乎不影响质量。': 'Elimina solo notas exactamente duplicadas en el mismo tick, instrumento y tono; la calidad casi no se ve afectada.',
        '在去重的基础上按「压缩等级」进一步删除存在感低的音符，压缩率更高。': 'Además de la deduplicación, elimina notas de baja presencia según el nivel de compresión para lograr mayor tasa.',
        '只删除完全重复的音符，几乎不影响质量。': 'Elimina solo notas exactamente duplicadas; la calidad casi no se ve afectada.',
        '按所选「压缩等级」删除存在感低的音符，压缩率更高，质量损失随等级增加。': 'Elimina notas de baja presencia con el nivel de compresión elegido; la tasa sube y la pérdida de calidad crece con el nivel.',
        '最强压缩：可能过度删除音符，歌曲听感可能明显受损': 'Compresión máxima: puede eliminar notas en exceso y la canción puede sonar claramente degradada',
        '务实启发式（快速）': 'Heurística pragmática (rápida)', '感知引擎（智能）': 'Motor perceptual (inteligente)',
        '压缩': 'Comprimir', '歌曲太短，无法压缩': 'La canción es demasiado corta para comprimir', '未删除任何音符': 'No se eliminó ninguna nota',
        '最低质量：可能过度删除音符，歌曲听感可能明显受损': 'Calidad mínima: podrían eliminarse demasiadas notas y la canción podría sonar muy degradada',
        '预计删除': 'Eliminación estimada', '保留': 'Conservadas',
        '正在计算…': 'Calculando…', '正在压缩': 'Comprimiendo',
        '减轻处理的轨道': 'Pistas con procesamiento reducido', '不被处理的轨道': 'Pistas sin procesar',
        '选择': 'Seleccionar', '未选择任何轨道': 'Ninguna pista seleccionada',
        '选择减轻处理的轨道': 'Seleccionar pistas con procesamiento reducido',
        '选择不被处理的轨道': 'Seleccionar pistas sin procesar',
        '在画布中点击音轨行进行选择/取消，可多选。': 'Haz clic en las filas de pista del lienzo para seleccionar o deseleccionar. Se permite selección múltiple.',
        '三种模型删除策略不同，保留的音符互有差异；存在感引擎按物理可闻性判定，最贴近实际听感。': 'Los tres modelos conservan notas diferentes; el motor de presencia juzga por audibilidad física, lo más cercano a lo que realmente suena.',
        '务实启发式（快速）：按规则快速打分（根音/三音/五音、八度重复、节拍、力度、时值），速度快、结果稳定。': 'Heurística pragmática (rápida): puntúa con reglas simples (fundamental/tercera/quinta, duplicados de octava, pulso, intensidad, duración) — rápida y estable.',
        '感知引擎（智能）：按声部角色、节拍、时值、力度、掩蔽与打击乐密度综合打分，更贴近听感，速度稍慢。': 'Motor perceptual (inteligente): puntúa por rol de la voz, pulso, duración, intensidad, enmascaramiento y densidad de percusión — más fiel al oído, algo más lento.',
        '存在感引擎（物理）': 'Motor de presencia (físico)',
        '存在感引擎（物理）：按音符在合成音频中的实际可闻贡献（能量叠加、掩蔽场、可闻余量）判定删除，不依赖调性，结果可预测。': 'Motor de presencia (físico): elimina notas por su contribución realmente audible en el audio (suma de energía, campo de enmascaramiento, margen de audibilidad) — sin depender de la tonalidad, resultado predecible.',
        '存在感引擎按物理可闻性判定删除，最贴近实际听感，对混乱/无调性输入同样稳定。': 'El motor de presencia elimina por audibilidad física, el más cercano a lo que realmente suena — estable incluso en entradas caóticas/atonales.',
    });
    Object.assign(UI_TEXT['ru-RU'], {
        '消除重复音符': 'Удалить дубликаты нот', '没有可去重的音符': 'Нет нот для удаления дубликатов',
        '重排序音符': 'Переставить ноты',
        '合并并消除伪延音': 'Объединять и удалять псевдосустейн',
        '将间隔很近的重复音符合并为长音并删除多余音符。关闭后忽略一切跨小节关联，逐个时间点独立处理音符（推荐关闭，开启可能导致质量严重下降）。': 'Объединяет близко расположенные повторяющиеся ноты в длинную ноту и удаляет лишние. Если выключено, все связи между тактами игнорируются, и каждый момент обрабатывается независимо (рекомендуется выключено; включение может серьёзно ухудшить качество).',
        '该开关针对每个引擎分别保存，当前仅作用于所选引擎。': 'Этот переключатель сохраняется отдельно для каждого движка и сейчас влияет только на выбранный движок.',
        '删除重复音符后，将下方相邻轨道中孤立的连续音符向上移动填补空洞': 'После удаления дубликатов изолированные последовательные ноты на соседней дорожке снизу сдвигаются вверх, заполняя пустоты',
        '删除同一时间中音色和音调完全相同的重复音符；勾选「重排序音符」可将删除后孤立的连续音符上移填补空洞': 'Удаляет ноты с одинаковым tick, инструментом и высотой; включите «Переставить ноты», чтобы сдвинуть изолированные последовательные ноты вверх и заполнить пустоты',
        '未发现重复音符。\n判定标准: 同一时间(tick) + 相同音色 + 相同音调，忽略音量差异。': 'Дубликаты нот не найдены.\nКритерий: тот же tick + тот же инструмент + та же высота, разница громкости игнорируется.',
        // 歌曲压缩
        '歌曲压缩': 'Сжатие песни', '压缩等级': 'Уровень сжатия', '算法模型': 'Модель алгоритма',
        '近乎无损': 'Почти без потерь', '高质量': 'Высокое качество', '中等质量': 'Среднее качество', '较低质量': 'Низкое качество', '最低质量': 'Минимальное качество',
        '压缩方式': 'Режим сжатия', '仅删除重复音符': 'Удалять только дубликаты', '使用压缩算法': 'Использовать алгоритм сжатия',
        '轻度压缩': 'Лёгкое сжатие', '中度压缩': 'Среднее сжатие', '较强压缩': 'Сильное сжатие', '最强压缩': 'Максимальное сжатие',
        '只删除同一时间点、同一音色、同一音高完全重复的音符，几乎不影响质量。': 'Удаляет только полностью совпадающие ноты (тот же тик, инструмент и высота); качество почти не страдает.',
        '在去重的基础上按「压缩等级」进一步删除存在感低的音符，压缩率更高。': 'Помимо удаления дубликатов убирает малозаметные ноты согласно уровню сжатия для более высокой степени сжатия.',
        '只删除完全重复的音符，几乎不影响质量。': 'Удаляет только полностью совпадающие ноты; качество почти не страдает.',
        '按所选「压缩等级」删除存在感低的音符，压缩率更高，质量损失随等级增加。': 'Удаляет малозаметные ноты на выбранном уровне сжатия; степень сжатия растёт, а потеря качества увеличивается с уровнем.',
        '最强压缩：可能过度删除音符，歌曲听感可能明显受损': 'Максимальное сжатие: возможна избыточная очистка нот, звучание может заметно ухудшиться',
        '务实启发式（快速）': 'Прагматическая эвристика (быстро)', '感知引擎（智能）': 'Перцептивный движок (умный)',
        '压缩': 'Сжать', '歌曲太短，无法压缩': 'Песня слишком короткая для сжатия', '未删除任何音符': 'Ни одной ноты не удалено',
        '最低质量：可能过度删除音符，歌曲听感可能明显受损': 'Минимальное качество: возможны чрезмерные удаления нот, звучание может заметно ухудшиться',
        '预计删除': 'Ожидаемое удаление', '保留': 'Останется',
        '正在计算…': 'Вычисление…', '正在压缩': 'Сжатие…',
        '减轻处理的轨道': 'Дорожки с облегчённой обработкой', '不被处理的轨道': 'Дорожки без обработки',
        '选择': 'Выбрать', '未选择任何轨道': 'Дорожки не выбраны',
        '选择减轻处理的轨道': 'Выбрать дорожки с облегчённой обработкой',
        '选择不被处理的轨道': 'Выбрать дорожки без обработки',
        '在画布中点击音轨行进行选择/取消，可多选。': 'Щёлкайте по строкам дорожек на холсте, чтобы выбрать или снять выбор. Можно выбрать несколько.',
        '三种模型删除策略不同，保留的音符互有差异；存在感引擎按物理可闻性判定，最贴近实际听感。': 'Три движка сохраняют разные ноты; движок присутствия судит по физической слышимости, ближе всего к реальному звучанию.',
        '务实启发式（快速）：按规则快速打分（根音/三音/五音、八度重复、节拍、力度、时值），速度快、结果稳定。': 'Прагматическая эвристика (быстро): оценка по простым правилам (основной тон/терция/квинта, дубли октав, доля, velocity, длительность) — быстро и стабильно.',
        '感知引擎（智能）：按声部角色、节拍、时值、力度、掩蔽与打击乐密度综合打分，更贴近听感，速度稍慢。': 'Перцептивный движок (умный): оценка по роли голоса, доле, длительности, velocity, маскировке и плотности перкуссии — ближе к восприятию, чуть медленнее.',
        '存在感引擎（物理）': 'Движок присутствия (физический)',
        '存在感引擎（物理）：按音符在合成音频中的实际可闻贡献（能量叠加、掩蔽场、可闻余量）判定删除，不依赖调性，结果可预测。': 'Движок присутствия (физический): удаляет ноты по реальной слышимости в синтезированном аудио (сумма энергий, маскирующее поле, запас слышимости) — без опоры на тональность, результат предсказуем.',
        '存在感引擎按物理可闻性判定删除，最贴近实际听感，对混乱/无调性输入同样稳定。': 'Движок присутствия удаляет по физической слышимости, ближе всего к реальному звучанию — стабилен даже на хаотичных/атональных данных.',
    });
    Object.assign(UI_TEXT['de-DE'], {
        '消除重复音符': 'Doppelte Noten entfernen', '没有可去重的音符': 'Keine Noten zum Entfernen von Duplikaten',
        '重排序音符': 'Noten neu anordnen',
        '合并并消除伪延音': 'Pseudo-Sustain zusammenführen und entfernen',
        '将间隔很近的重复音符合并为长音并删除多余音符。关闭后忽略一切跨小节关联，逐个时间点独立处理音符（推荐关闭，开启可能导致质量严重下降）。': 'Führt eng benachbarte wiederholte Noten zu einem gehaltenen Ton zusammen und entfernt die überzähligen. Wenn deaktiviert, werden alle taktübergreifenden Beziehungen ignoriert und jeder Zeitpunkt unabhängig verarbeitet (deaktiviert empfohlen; Aktivierung kann die Qualität stark verschlechtern).',
        '该开关针对每个引擎分别保存，当前仅作用于所选引擎。': 'Dieser Schalter wird pro Engine gespeichert und wirkt derzeit nur auf die ausgewählte Engine.',
        '删除重复音符后，将下方相邻轨道中孤立的连续音符向上移动填补空洞': 'Nach dem Entfernen der Duplikate werden isolierte aufeinanderfolgende Noten der darunterliegenden Spur nach oben verschoben, um die Lücken zu füllen',
        '删除同一时间中音色和音调完全相同的重复音符；勾选「重排序音符」可将删除后孤立的连续音符上移填补空洞': 'Entfernt Noten mit gleichem Tick, Instrument und gleicher Tonhöhe; aktivieren Sie „Noten neu anordnen“, um isolierte aufeinanderfolgende Noten nach oben zu verschieben und die Lücken zu füllen',
        '未发现重复音符。\n判定标准: 同一时间(tick) + 相同音色 + 相同音调，忽略音量差异。': 'Keine doppelten Noten gefunden.\nKriterium: gleicher Tick + gleiches Instrument + gleiche Tonhöhe, Lautstärke wird ignoriert.',
        // 歌曲压缩
        '歌曲压缩': 'Song-Kompression', '压缩等级': 'Kompressionstufe', '算法模型': 'Algorithmus-Modell',
        '近乎无损': 'Nahezu verlustfrei', '高质量': 'Hohe Qualität', '中等质量': 'Mittlere Qualität', '较低质量': 'Niedrigere Qualität', '最低质量': 'Minimale Qualität',
        '压缩方式': 'Kompressionsmodus', '仅删除重复音符': 'Nur Duplikate entfernen', '使用压缩算法': 'Kompressionsalgorithmus verwenden',
        '轻度压缩': 'Leichte Kompression', '中度压缩': 'Mittlere Kompression', '较强压缩': 'Starke Kompression', '最强压缩': 'Maximale Kompression',
        '只删除同一时间点、同一音色、同一音高完全重复的音符，几乎不影响质量。': 'Entfernt nur exakt doppelte Noten (gleicher Tick, gleiches Instrument, gleiche Tonhöhe); die Qualität bleibt nahezu unverändert.',
        '在去重的基础上按「压缩等级」进一步删除存在感低的音符，压缩率更高。': 'Entfernt zusätzlich zur Deduplizierung je nach Kompressionsstufe unauffällige Noten für eine höhere Kompressionsrate.',
        '只删除完全重复的音符，几乎不影响质量。': 'Entfernt nur exakt doppelte Noten; die Qualität bleibt nahezu unverändert.',
        '按所选「压缩等级」删除存在感低的音符，压缩率更高，质量损失随等级增加。': 'Entfernt unauffällige Noten in der gewählten Kompressionsstufe; Rate steigt und der Qualitätsverlust wächst mit der Stufe.',
        '最强压缩：可能过度删除音符，歌曲听感可能明显受损': 'Maximale Kompression: Noten können übermäßig entfernt werden, der Klang kann deutlich leiden',
        '务实启发式（快速）': 'Pragmatische Heuristik (schnell)', '感知引擎（智能）': 'Perzeptiver Motor (intelligent)',
        '压缩': 'Komprimieren', '歌曲太短，无法压缩': 'Song zu kurz zum Komprimieren', '未删除任何音符': 'Keine Noten entfernt',
        '最低质量：可能过度删除音符，歌曲听感可能明显受损': 'Minimale Qualität: Noten könnten übermäßig entfernt werden, der Klang kann deutlich leiden',
        '预计删除': 'Geschätzte Löschung', '保留': 'Behalten',
        '正在计算…': 'Berechne…', '正在压缩': 'Komprimiere…',
        '减轻处理的轨道': 'Spuren mit reduzierter Verarbeitung', '不被处理的轨道': 'Spuren ohne Verarbeitung',
        '选择': 'Auswählen', '未选择任何轨道': 'Keine Spuren ausgewählt',
        '选择减轻处理的轨道': 'Spuren mit reduzierter Verarbeitung auswählen',
        '选择不被处理的轨道': 'Spuren ohne Verarbeitung auswählen',
        '在画布中点击音轨行进行选择/取消，可多选。': 'Klicken Sie im Canvas auf Spurzeilen, um aus- oder abzuwählen. Mehrfachauswahl möglich.',
        '三种模型删除策略不同，保留的音符互有差异；存在感引擎按物理可闻性判定，最贴近实际听感。': 'Die drei Modelle behalten unterschiedliche Noten; die Präsenz-Engine beurteilt nach physischer Hörbarkeit, am nächsten am tatsächlichen Klang.',
        '务实启发式（快速）：按规则快速打分（根音/三音/五音、八度重复、节拍、力度、时值），速度快、结果稳定。': 'Pragmatische Heuristik (schnell): Bewertung nach einfachen Regeln (Grundton/Terz/Quinte, Oktav-Dubletten, Takt, Anschlagstärke, Dauer) — schnell und stabil.',
        '感知引擎（智能）：按声部角色、节拍、时值、力度、掩蔽与打击乐密度综合打分，更贴近听感，速度稍慢。': 'Perzeptive Engine (intelligent): Bewertung nach Stimmlage, Takt, Dauer, Anschlagstärke, Verdeckung und Perkussionsdichte — näher am Höreindruck, etwas langsamer.',
        '存在感引擎（物理）': 'Präsenz-Engine (physikalisch)',
        '存在感引擎（物理）：按音符在合成音频中的实际可闻贡献（能量叠加、掩蔽场、可闻余量）判定删除，不依赖调性，结果可预测。': 'Präsenz-Engine (physikalisch): löscht Noten nach ihrem tatsächlichen Hörbeitrag im Audio (Energiesumme, Verdeckungsfeld, Hörbarkeitsreserve) — ohne Abhängigkeit von der Tonalität, vorhersehbare Ergebnisse.',
        '存在感引擎按物理可闻性判定删除，最贴近实际听感，对混乱/无调性输入同样稳定。': 'Die Präsenz-Engine löscht nach physischer Hörbarkeit, am nächsten am tatsächlichen Klang — stabil auch bei chaotischen/atonalen Eingaben.',
    });
    Object.assign(UI_TEXT['fr-FR'], {
        '消除重复音符': 'Supprimer les notes en double', '没有可去重的音符': 'Aucune note à dédupliquer',
        '重排序音符': 'Réorganiser les notes',
        '合并并消除伪延音': 'Fusionner et supprimer le pseudo-sustain',
        '将间隔很近的重复音符合并为长音并删除多余音符。关闭后忽略一切跨小节关联，逐个时间点独立处理音符（推荐关闭，开启可能导致质量严重下降）。': 'Fusionne les notes répétées très proches en une note tenue et supprime les notes excédentaires. Désactivé, toutes les relations entre mesures sont ignorées et chaque instant est traité indépendamment (désactivé recommandé ; l’activer peut dégrader gravement la qualité).',
        '该开关针对每个引擎分别保存，当前仅作用于所选引擎。': 'Ce commutateur est enregistré par moteur et n’affecte actuellement que le moteur sélectionné.',
        '删除重复音符后，将下方相邻轨道中孤立的连续音符向上移动填补空洞': 'Après suppression des doublons, les notes consécutives isolées de la piste adjacente inférieure remontent pour combler les vides',
        '删除同一时间中音色和音调完全相同的重复音符；勾选「重排序音符」可将删除后孤立的连续音符上移填补空洞': 'Supprime les notes ayant le même tick, instrument et hauteur ; activez « Réorganiser les notes » pour faire remonter les notes consécutives isolées et combler les vides',
        '未发现重复音符。\n判定标准: 同一时间(tick) + 相同音色 + 相同音调，忽略音量差异。': 'Aucune note en double trouvée.\nCritère : même tick + même instrument + même hauteur, la vélocité est ignorée.',
        // 歌曲压缩
        '歌曲压缩': 'Compression de chanson', '压缩等级': 'Niveau de compression', '算法模型': "Modèle d'algorithme",
        '近乎无损': 'Quasi sans perte', '高质量': 'Haute qualité', '中等质量': 'Qualité moyenne', '较低质量': 'Qualité inférieure', '最低质量': 'Qualité minimale',
        '压缩方式': 'Mode de compression', '仅删除重复音符': 'Supprimer uniquement les doublons', '使用压缩算法': "Utiliser l'algorithme de compression",
        '轻度压缩': 'Compression légère', '中度压缩': 'Compression moyenne', '较强压缩': 'Compression forte', '最强压缩': 'Compression maximale',
        '只删除同一时间点、同一音色、同一音高完全重复的音符，几乎不影响质量。': 'Ne supprime que les notes exactement dupliquées (même tick, même instrument, même hauteur) ; la qualité reste quasiment intacte.',
        '在去重的基础上按「压缩等级」进一步删除存在感低的音符，压缩率更高。': 'Au-delà de la déduplication, supprime les notes peu perceptibles selon le niveau de compression pour un meilleur taux.',
        '只删除完全重复的音符，几乎不影响质量。': 'Ne supprime que les notes exactement dupliquées ; la qualité reste quasiment intacte.',
        '按所选「压缩等级」删除存在感低的音符，压缩率更高，质量损失随等级增加。': 'Supprime les notes peu perceptibles au niveau de compression choisi ; le taux augmente et la perte de qualité aussi.',
        '最强压缩：可能过度删除音符，歌曲听感可能明显受损': 'Compression maximale : des notes peuvent être supprimées à l’excès et le rendu peut être nettement dégradé',
        '务实启发式（快速）': 'Heuristique pragmatique (rapide)', '感知引擎（智能）': 'Moteur perceptuel (intelligent)',
        '压缩': 'Compresser', '歌曲太短，无法压缩': 'Chanson trop courte pour compression', '未删除任何音符': 'Aucune note supprimée',
        '最低质量：可能过度删除音符，歌曲听感可能明显受损': 'Qualité minimale : trop de notes risquent d\'être supprimées, le rendu peut être nettement dégradé',
        '预计删除': 'Suppression estimée', '保留': 'Conservées',
        '正在计算…': 'Calcul en cours…', '正在压缩': 'Compression en cours…',
        '减轻处理的轨道': 'Pistes à traitement réduit', '不被处理的轨道': 'Pistes non traitées',
        '选择': 'Sélectionner', '未选择任何轨道': 'Aucune piste sélectionnée',
        '选择减轻处理的轨道': 'Sélectionner les pistes à traitement réduit',
        '选择不被处理的轨道': 'Sélectionner les pistes non traitées',
        '在画布中点击音轨行进行选择/取消，可多选。': 'Cliquez sur les lignes de piste du canevas pour sélectionner ou désélectionner. Sélection multiple possible.',
        '三种模型删除策略不同，保留的音符互有差异；存在感引擎按物理可闻性判定，最贴近实际听感。': 'Les trois moteurs conservent des notes différentes ; le moteur de présence juge par l’audibilité physique, au plus près de ce qui s’entend réellement.',
        '务实启发式（快速）：按规则快速打分（根音/三音/五音、八度重复、节拍、力度、时值），速度快、结果稳定。': 'Heuristique pragmatique (rapide) : notation par règles simples (fondamentale/tierce/quinte, doublons d’octave, temps, vélocité, durée) — rapide et stable.',
        '感知引擎（智能）：按声部角色、节拍、时值、力度、掩蔽与打击乐密度综合打分，更贴近听感，速度稍慢。': 'Moteur perceptuel (intelligent) : notation par rôle de voix, temps, durée, vélocité, masquage et densité de percussions — plus proche de l’écoute, un peu plus lent.',
        '存在感引擎（物理）': 'Moteur de présence (physique)',
        '存在感引擎（物理）：按音符在合成音频中的实际可闻贡献（能量叠加、掩蔽场、可闻余量）判定删除，不依赖调性，结果可预测。': 'Moteur de présence (physique) : supprime les notes selon leur contribution réellement audible dans l’audio (somme d’énergie, champ de masquage, marge d’audibilité) — sans dépendance à la tonalité, résultats prévisibles.',
        '存在感引擎按物理可闻性判定删除，最贴近实际听感，对混乱/无调性输入同样稳定。': 'Le moteur de présence supprime selon l’audibilité physique, le plus proche de ce qu’on entend vraiment — stable même sur des entrées chaotiques/atonales.',
    });
    Object.assign(UI_TEXT['ko-KR'], {
        '消除重复音符': '중복 노트 제거', '没有可去重的音符': '중복 제거할 노트가 없습니다',
        '重排序音符': '노트 재정렬',
        '合并并消除伪延音': '의사 서스테인 병합 및 제거',
        '将间隔很近的重复音符合并为长音并删除多余音符。关闭后忽略一切跨小节关联，逐个时间点独立处理音符（推荐关闭，开启可能导致质量严重下降）。': '간격이 매우 가까운 반복 노트를 긴 음으로 병합하고 남는 노트를 제거합니다. 끄면 마디 간의 모든 연관을 무시하고 각 시점을 독립적으로 처리합니다 (끄는 것을 권장하며, 켜면 품질이 크게 저하될 수 있습니다).',
        '该开关针对每个引擎分别保存，当前仅作用于所选引擎。': '이 스위치는 엔진별로 저장되며 현재 선택한 엔진에만 적용됩니다.',
        '删除重复音符后，将下方相邻轨道中孤立的连续音符向上移动填补空洞': '중복 노트를 삭제한 뒤 아래 인접 트랙에서 고립된 연속 노트를 위로 이동해 빈 곳을 채웁니다',
        '删除同一时间中音色和音调完全相同的重复音符；勾选「重排序音符」可将删除后孤立的连续音符上移填补空洞': '같은 tick, 악기, 음높이의 중복 노트를 삭제합니다. "노트 재정렬"을 켜면 삭제 후 고립된 연속 노트를 위로 이동해 빈 곳을 채웁니다',
        '未发现重复音符。\n判定标准: 同一时间(tick) + 相同音色 + 相同音调，忽略音量差异。': '중복 노트를 찾지 못했습니다.\n기준: 같은 tick + 같은 악기 + 같은 음높이, 음량 차이는 무시.',
        // 歌曲压缩
        '歌曲压缩': '노래 압축', '压缩等级': '압축 수준', '算法模型': '알고리즘 모델',
        '近乎无损': '거의 무손실', '高质量': '고품질', '中等质量': '중간 품질', '较低质量': '낮은 품질', '最低质量': '최저 품질',
        '压缩方式': '압축 방식', '仅删除重复音符': '중복 음표만 삭제', '使用压缩算法': '압축 알고리즘 사용',
        '轻度压缩': '약한 압축', '中度压缩': '중간 압축', '较强压缩': '강한 압축', '最强压缩': '최대 압축',
        '只删除同一时间点、同一音色、同一音高完全重复的音符，几乎不影响质量。': '같은 시점·같은 악기·같은 음높이로 완전히 중복된 음표만 삭제하며 품질에는 거의 영향이 없습니다.',
        '在去重的基础上按「压缩等级」进一步删除存在感低的音符，压缩率更高。': '중복 제거에 더해 「압축 수준」에 따라 존재감이 낮은 음표를 삭제하여 압축률을 높입니다.',
        '只删除完全重复的音符，几乎不影响质量。': '완전히 중복된 음표만 삭제하며 품질에는 거의 영향이 없습니다.',
        '按所选「压缩等级」删除存在感低的音符，压缩率更高，质量损失随等级增加。': '선택한 「압축 수준」에서 존재감이 낮은 음표를 삭제합니다. 수준이 높을수록 압축률과 품질 손실이 커집니다.',
        '最强压缩：可能过度删除音符，歌曲听感可能明显受损': '최대 압축: 음표가 과도하게 삭제될 수 있고 곡의 청감이 크게 손상될 수 있습니다',
        '务实启发式（快速）': '실용적 휴리스틱 (빠름)', '感知引擎（智能）': '지각 엔진 (스마트)',
        '压缩': '압축', '歌曲太短，无法压缩': '노래가 너무 짧아 압축할 수 없습니다', '未删除任何音符': '삭제된 노트가 없습니다',
        '最低质量：可能过度删除音符，歌曲听感可能明显受损': '최저 품질: 노트가 과도하게 삭제되어 청감이 크게 손상될 수 있습니다',
        '预计删除': '예상 삭제', '保留': '유지',
        '正在计算…': '계산 중…', '正在压缩': '압축 중',
        '减轻处理的轨道': '축소 처리할 트랙', '不被处理的轨道': '처리하지 않을 트랙',
        '选择': '선택', '未选择任何轨道': '선택된 트랙 없음',
        '选择减轻处理的轨道': '축소 처리할 트랙 선택',
        '选择不被处理的轨道': '처리하지 않을 트랙 선택',
        '在画布中点击音轨行进行选择/取消，可多选。': '캔버스에서 트랙 행을 클릭해 선택/해제할 수 있습니다. 여러 개 선택 가능.',
        '三种模型删除策略不同，保留的音符互有差异；存在感引擎按物理可闻性判定，最贴近实际听感。': '세 엔진은 남기는 노트가 다릅니다. 존재감 엔진은 물리적 가청성으로 판단해 실제로 들리는 것에 가장 가깝습니다.',
        '务实启发式（快速）：按规则快速打分（根音/三音/五音、八度重复、节拍、力度、时值），速度快、结果稳定。': '실용적 휴리스틱(빠름): 규칙 기반 간단 채점(근음/3도/5도, 옥타브 중복, 박자, 벨로시티, 길이) — 빠르고 안정적.',
        '感知引擎（智能）：按声部角色、节拍、时值、力度、掩蔽与打击乐密度综合打分，更贴近听感，速度稍慢。': '지각 엔진(스마트): 성부 역할, 박자, 길이, 벨로시티, 마스킹, 타악기 밀도로 종합 채점 — 청감에 더 가깝지만 조금 느림.',
        '存在感引擎（物理）': '존재감 엔진 (물리)',
        '存在感引擎（物理）：按音符在合成音频中的实际可闻贡献（能量叠加、掩蔽场、可闻余量）判定删除，不依赖调性，结果可预测。': '존재감 엔진(물리): 합성 오디오에서 실제로 들리는 기여도(에너지 중첩, 마스킹 필드, 가청 여유)에 따라 노트를 삭제 — 조성 의존 없음, 예측 가능한 결과.',
        '存在感引擎按物理可闻性判定删除，最贴近实际听感，对混乱/无调性输入同样稳定。': '존재감 엔진은 물리적 가청성으로 삭제를 판단해 실제 청감에 가장 가깝습니다 — 혼란·무조성 입력에서도 안정적.',
    });

    // ============ 设置项文案 (八度数字 / 点击次数 / 方块名) 各语言补充 ============
    // 对应 index.html 三个设置 checkbox 的完整文本节点(整段文本作为 key)
    var _noteExtraI18n = {
        'en-US': {
            '音调文字显示八度数字': 'Keyboard labels show octave number',
            '流式歌词': 'Streaming lyrics',
            '音符上显示音符盒点击次数': 'Show note-block click count on notes',
            '音符上显示方块名': 'Show block name on notes'
        },
        'ja-JP': {
            '音调文字显示八度数字': '鍵盤ラベルにオクターブ数字を表示',
            '流式歌词': 'ストリーミング歌詞',
            '音符上显示音符盒点击次数': '音符に音符ブロックのクリック回数を表示',
            '音符上显示方块名': '音符にブロック名を表示'
        },
        'ko-KR': {
            '音调文字显示八度数字': '키보드 라벨에 옥타브 숫자 표시',
            '流式歌词': '스트리밍 가사',
            '音符上显示音符盒点击次数': '노트에 노트 블록 클릭 횟수 표시',
            '音符上显示方块名': '노트에 블록 이름 표시'
        },
        'pt-BR': {
            '音调文字显示八度数字': 'Rótulos do teclado mostram o número da oitava',
            '流式歌词': 'Letras em streaming',
            '音符上显示音符盒点击次数': 'Mostrar o número de cliques do bloco musical nas notas',
            '音符上显示方块名': 'Mostrar o nome do bloco nas notas'
        },
        'id-ID': {
            '音调文字显示八度数字': 'Label keyboard menampilkan angka oktaf',
            '流式歌词': 'Lirik streaming',
            '音符上显示音符盒点击次数': 'Tampilkan jumlah klik blok nada pada not',
            '音符上显示方块名': 'Tampilkan nama blok pada not'
        },
        'es-ES': {
            '音调文字显示八度数字': 'Las etiquetas del teclado muestran el número de octava',
            '流式歌词': 'Letras en streaming',
            '音符上显示音符盒点击次数': 'Mostrar el número de clics del bloque musical en las notas',
            '音符上显示方块名': 'Mostrar el nombre del bloque en las notas'
        },
        'ru-RU': {
            '音调文字显示八度数字': 'Показывать октаву на подписях клавиш',
            '流式歌词': 'Потоковая лирика',
            '音符上显示音符盒点击次数': 'Показывать количество кликов музыкального блока на нотах',
            '音符上显示方块名': 'Показывать название блока на нотах'
        },
        'de-DE': {
            '音调文字显示八度数字': 'Tastaturbeschriftungen zeigen Oktavnummer',
            '流式歌词': 'Fließende Songtexte',
            '音符上显示音符盒点击次数': 'Klickanzahl des Notenblocks auf Noten anzeigen',
            '音符上显示方块名': 'Blocknamen auf Noten anzeigen'
        },
        'fr-FR': {
            '音调文字显示八度数字': 'Les libellés du clavier affichent l\'octave',
            '流式歌词': 'Paroles en streaming',
            '音符上显示音符盒点击次数': 'Afficher le nombre de clics du bloc de notes sur les notes',
            '音符上显示方块名': 'Afficher le nom du bloc sur les notes'
        }
    };
    var _nl;
    for (_nl in _noteExtraI18n) {
        if (Object.prototype.hasOwnProperty.call(_noteExtraI18n, _nl)) Object.assign(UI_TEXT[_nl], _noteExtraI18n[_nl]);
    }

    // ============ 设置弹窗补充词条 (es/ru/de/fr/ko) 完整补齐 ============
    // 对应 index.html 设置弹窗 ($settings-popup) 静态文本节点(整段文本作为 key)。
    // 这些词条在 en/ja 已有译文，其余语言缺失，此处补齐。
    var _settingsExtraI18n = {
        'es-ES': {
            '平滑翻页 (播放头居中)': 'Desplazamiento suave (reproducción centrada)',
            '音符播放高亮动画': 'Animación de resaltado de notas al reproducir',
            '录制时显示音符动画 (关闭可提升录制性能)': 'Mostrar animación de notas al grabar (desactivar mejora el rendimiento de grabación)',
            '音效优化 (混响/立体声)': 'Mejora de audio (reverb/estéreo)',
            '音符音量透明度 (音量越低越透明)': 'Transparencia del volumen de las notas (menor volumen = más transparente)',
            'NBS 导出版本:': 'Versión de exportación NBS:',
            '含铜号角乐器时自动 V6': 'Usar V6 automáticamente con instrumentos de cuerno de cobre',
            '关于 MiauNoteBlock': 'Acerca de MiauNoteBlock',
            '服务器提供者:': 'Proveedor del servidor:',
            '通用': 'General', '个性化': 'Personalización', '清除': 'Borrar', '平铺': 'Mosaico', '拉伸': 'Estirar',
            '缩放适配': 'Ajustar escala', '普通半透明': 'Semitransparente normal', '毛玻璃': 'Vidrio esmerilado', '亚克力': 'Acrílico',
            '背景图片:': 'Imagen de fondo:', '背景透明度:': 'Transparencia de fondo:', '背景模式:': 'Modo de fondo:',
            '表面材质:': 'Material de superficie:', '面板透明度:': 'Transparencia del panel:', '音轨栏透明度:': 'Transparencia del panel de pistas:',
            '网格材质:': 'Material de la cuadrícula:', '网格透明度:': 'Transparencia de la cuadrícula:',
            '播放时询问': 'Preguntar al reproducir', '自动后台下载': 'Descarga automática en segundo plano',
            '不使用 (内置合成器)': 'Desactivado (sintetizador integrado)', 'MIDI 音色库:': 'Banco de sonidos MIDI:',
            '未下载': 'No descargado', '立即下载': 'Descargar ahora', '清除缓存': 'Borrar caché', '音色库状态:': 'Estado del banco de sonidos:',
            '语言': 'Idioma',
            '提示: 背景图片覆盖整个网页; 透明度 100% 完全透明, 0% 不透明; 表面材质控制工具栏, 网格材质单独控制音符网格区域; 面板透明度控制工具栏透明程度, 音轨栏透明度单独控制左侧音轨信息栏': 'Sugerencia: la imagen de fondo cubre toda la página; 100 % de transparencia = totalmente transparente, 0 % = opaco. El material de superficie controla la barra de herramientas; el material de la cuadrícula controla solo la zona de la cuadrícula de notas. La transparencia del panel controla la opacidad de la barra de herramientas, y la transparencia del panel de pistas controla la barra de información de pistas de la izquierda.'
        },
        'ru-RU': {
            '平滑翻页 (播放头居中)': 'Плавное следование (плейхед по центру)',
            '音符播放高亮动画': 'Анимация подсветки нот при воспроизведении',
            '录制时显示音符动画 (关闭可提升录制性能)': 'Показывать анимацию нот при записи (отключение повышает производительность записи)',
            '音效优化 (混响/立体声)': 'Улучшение звука (реверберация/стерео)',
            '音符音量透明度 (音量越低越透明)': 'Прозрачность по громкости ноты (тише = прозрачнее)',
            'NBS 导出版本:': 'Версия экспорта NBS:',
            '含铜号角乐器时自动 V6': 'Автоматически переключаться на V6 при наличии медных горнов',
            '关于 MiauNoteBlock': 'О MiauNoteBlock',
            '服务器提供者:': 'Провайдер сервера:',
            '通用': 'Общие', '个性化': 'Персонализация', '清除': 'Очистить', '平铺': 'Замостить', '拉伸': 'Растянуть',
            '缩放适配': 'Вписать по размеру', '普通半透明': 'Обычный полупрозрачный', '毛玻璃': 'Матовое стекло', '亚克力': 'Акрил',
            '背景图片:': 'Фоновая картинка:', '背景透明度:': 'Прозрачность фона:', '背景模式:': 'Режим фона:',
            '表面材质:': 'Материал поверхности:', '面板透明度:': 'Прозрачность панели:', '音轨栏透明度:': 'Прозрачность панели дорожек:',
            '网格材质:': 'Материал сетки:', '网格透明度:': 'Прозрачность сетки:',
            '播放时询问': 'Спрашивать при воспроизведении', '自动后台下载': 'Автоскачивание в фоне',
            '不使用 (内置合成器)': 'Не использовать (встроенный синтезатор)', 'MIDI 音色库:': 'MIDI-звуковые банки:',
            '未下载': 'Не загружено', '立即下载': 'Скачать сейчас', '清除缓存': 'Очистить кэш', '音色库状态:': 'Состояние звукового банка:',
            '语言': 'Язык',
            '提示: 背景图片覆盖整个网页; 透明度 100% 完全透明, 0% 不透明; 表面材质控制工具栏, 网格材质单独控制音符网格区域; 面板透明度控制工具栏透明程度, 音轨栏透明度单独控制左侧音轨信息栏': 'Подсказка: фоновая картинка покрывает всю страницу; прозрачность 100 % — полностью прозрачно, 0 % — непрозрачно; материал поверхности управляет панелью инструментов, материал сетки отдельно управляет областью нотной сетки; прозрачность панели управляет степенью прозрачности панели инструментов, а прозрачность панели дорожек отдельно управляет левой информационной панелью дорожек.'
        },
        'de-DE': {
            '平滑翻页 (播放头居中)': 'Sanftes Scrollen (Wiedergabekopf mittig)',
            '音符播放高亮动画': 'Noten-Highlight-Animation bei der Wiedergabe',
            '录制时显示音符动画 (关闭可提升录制性能)': 'Notenanimation während der Aufnahme anzeigen (deaktivieren verbessert Aufnahmeleistung)',
            '音效优化 (混响/立体声)': 'Audioverbesserung (Hall/Stereo)',
            '音符音量透明度 (音量越低越透明)': 'Notentransparenz nach Lautstärke (leiser = transparenter)',
            'NBS 导出版本:': 'NBS-Exportversion:',
            '含铜号角乐器时自动 V6': 'Automatisch V6 bei Kupferhorn-Instrumenten verwenden',
            '关于 MiauNoteBlock': 'Über MiauNoteBlock',
            '服务器提供者:': 'Serveranbieter:',
            '通用': 'Allgemein', '个性化': 'Personalisierung', '清除': 'Löschen', '平铺': 'Kacheln', '拉伸': 'Strecken',
            '缩放适配': 'Skalieren', '普通半透明': 'Normales halbtransparentes', '毛玻璃': 'Mattglas', '亚克力': 'Acryl',
            '背景图片:': 'Hintergrundbild:', '背景透明度:': 'Hintergrundtransparenz:', '背景模式:': 'Hintergrundmodus:',
            '表面材质:': 'Oberflächenmaterial:', '面板透明度:': 'Transparenz des Bedienfelds:', '音轨栏透明度:': 'Transparenz der Spurspalte:',
            '网格材质:': 'Rastermaterial:', '网格透明度:': 'Rastertransparenz:',
            '播放时询问': 'Beim Abspielen fragen', '自动后台下载': 'Automatischer Hintergrunddownload',
            '不使用 (内置合成器)': 'Deaktiviert (integrierter Synthesizer)', 'MIDI 音色库:': 'MIDI-Soundfont:',
            '未下载': 'Nicht heruntergeladen', '立即下载': 'Jetzt herunterladen', '清除缓存': 'Cache löschen', '音色库状态:': 'Soundfont-Status:',
            '语言': 'Sprache',
            '提示: 背景图片覆盖整个网页; 透明度 100% 完全透明, 0% 不透明; 表面材质控制工具栏, 网格材质单独控制音符网格区域; 面板透明度控制工具栏透明程度, 音轨栏透明度单独控制左侧音轨信息栏': 'Tipp: Das Hintergrundbild bedeckt die gesamte Seite. 100 % Transparenz = vollständig transparent, 0 % = undurchsichtig. Das Oberflächenmaterial steuert die Werkzeugleiste; das Rastermaterial steuert den Notenrasterbereich. Die Transparenz des Bedienfelds steuert die Deckkraft der Werkzeugleiste; die Transparenz der Spurspalte steuert die linke Spurinformationsleiste.'
        },
        'fr-FR': {
            '平滑翻页 (播放头居中)': 'Défilement fluide (curseur de lecture centré)',
            '音符播放高亮动画': 'Animation de surbrillance des notes à la lecture',
            '录制时显示音符动画 (关闭可提升录制性能)': 'Afficher l’animation des notes à l’enregistrement (désactiver améliore les performances)',
            '音效优化 (混响/立体声)': 'Amélioration audio (réverb/stéréo)',
            '音符音量透明度 (音量越低越透明)': 'Transparence du volume des notes (volume plus bas = plus transparent)',
            'NBS 导出版本:': 'Version d’exportation NBS :',
            '含铜号角乐器时自动 V6': 'Utiliser V6 automatiquement avec les instruments à cor de cuivre',
            '关于 MiauNoteBlock': 'À propos de MiauNoteBlock',
            '服务器提供者:': 'Fournisseur du serveur :',
            '通用': 'Général', '个性化': 'Personnalisation', '清除': 'Effacer', '平铺': 'Mosaïque', '拉伸': 'Étirer',
            '缩放适配': 'Ajuster à l’échelle', '普通半透明': 'Semi-transparent normal', '毛玻璃': 'Verre dépoli', '亚克力': 'Acrylique',
            '背景图片:': 'Image de fond :', '背景透明度:': 'Transparence du fond :', '背景模式:': 'Mode de fond :',
            '表面材质:': 'Matériau de surface :', '面板透明度:': 'Transparence du panneau :', '音轨栏透明度:': 'Transparence de la colonne des pistes :',
            '网格材质:': 'Matériau de la grille :', '网格透明度:': 'Transparence de la grille :',
            '播放时询问': 'Demander à la lecture', '自动后台下载': 'Téléchargement automatique en arrière-plan',
            '不使用 (内置合成器)': 'Désactivé (synthétiseur intégré)', 'MIDI 音色库:': 'Banque de sons MIDI :',
            '未下载': 'Non téléchargé', '立即下载': 'Télécharger maintenant', '清除缓存': 'Vider le cache', '音色库状态:': 'État de la banque de sons :',
            '语言': 'Langue',
            '提示: 背景图片覆盖整个网页; 透明度 100% 完全透明, 0% 不透明; 表面材质控制工具栏, 网格材质单独控制音符网格区域; 面板透明度控制工具栏透明程度, 音轨栏透明度单独控制左侧音轨信息栏': 'Astuce : l’image de fond couvre toute la page. Transparence 100 % = totalement transparent, 0 % = opaque. Le matériau de surface contrôle la barre d’outils ; le matériau de la grille contrôle séparément la zone de la grille de notes. La transparence du panneau contrôle l’opacité de la barre d’outils, et la transparence de la colonne des pistes contrôle la barre d’informations des pistes à gauche.'
        },
        'ko-KR': {
            '平滑翻页 (播放头居中)': '부드러운 이동 (재생 헤드 중앙)',
            '音符播放高亮动画': '재생 시 노트 강조 애니메이션',
            '录制时显示音符动画 (关闭可提升录制性能)': '녹음 시 노트 애니메이션 표시 (끄면 녹음 성능 향상)',
            '音效优化 (混响/立体声)': '오디오 강화 (리버브/스테레오)',
            '音符音量透明度 (音量越低越透明)': '노트 음량 투명도 (음량이 낮을수록 투명)',
            'NBS 导出版本:': 'NBS 내보내기 버전:',
            '含铜号角乐器时自动 V6': '구리 호른 악기가 있으면 자동으로 V6 사용',
            '关于 MiauNoteBlock': 'MiauNoteBlock 정보',
            '服务器提供者:': '서버 제공자:',
            '通用': '일반', '个性化': '개인화', '清除': '지우기', '平铺': '바둑판식 반복', '拉伸': '늘리기',
            '缩放适配': '크기에 맞춤', '普通半透明': '일반 반투명', '毛玻璃': '매트 글라스', '亚克力': '아크릴',
            '背景图片:': '배경 이미지:', '背景透明度:': '배경 투명도:', '背景模式:': '배경 모드:',
            '表面材质:': '표면 재질:', '面板透明度:': '패널 투명도:', '音轨栏透明度:': '트랙 표시줄 투명도:',
            '网格材质:': '그리드 재질:', '网格透明度:': '그리드 투명도:',
            '播放时询问': '재생할 때 확인', '自动后台下载': '자동 백그라운드 다운로드',
            '不使用 (内置合成器)': '사용 안 함 (내장 신디사이저)', 'MIDI 音色库:': 'MIDI 사운드폰트:',
            '未下载': '미다운로드', '立即下载': '지금 다운로드', '清除缓存': '캐시 지우기', '音色库状态:': '사운드폰트 상태:',
            '语言': '언어',
            '提示: 背景图片覆盖整个网页; 透明度 100% 完全透明, 0% 不透明; 表面材质控制工具栏, 网格材质单独控制音符网格区域; 面板透明度控制工具栏透明程度, 音轨栏透明度单独控制左侧音轨信息栏': '팁: 배경 이미지는 전체 페이지를 덮습니다. 투명도 100%이면 완전 투명, 0%이면 불투명입니다. 표면 재질은 툴바를 제어하고, 그리드 재질은 노트 그리드 영역을 별도로 제어합니다. 패널 투명도는 툴바의 투명도를, 트랙 표시줄 투명도는 왼쪽 트랙 정보 표시줄을 별도로 제어합니다.'
        },
        'pt-BR': {
            '通用': 'Geral', '个性化': 'Personalização', '清除': 'Limpar', '平铺': 'Lado a lado', '拉伸': 'Esticar',
            '缩放适配': 'Ajustar escala', '普通半透明': 'Semitransparente comum', '毛玻璃': 'Vidro fosco', '亚克力': 'Acrílico',
            '背景图片:': 'Imagem de fundo:', '背景透明度:': 'Transparência do fundo:', '背景模式:': 'Modo de fundo:',
            '表面材质:': 'Material da superfície:', '面板透明度:': 'Transparência do painel:', '音轨栏透明度:': 'Transparência da coluna de faixas:',
            '网格材质:': 'Material da grade:', '网格透明度:': 'Transparência da grade:',
            '播放时询问': 'Perguntar ao reproduzir', '自动后台下载': 'Download automático em segundo plano',
            '不使用 (内置合成器)': 'Desativado (sintetizador integrado)', 'MIDI 音色库:': 'Banco de sons MIDI:',
            '未下载': 'Não baixado', '立即下载': 'Baixar agora', '清除缓存': 'Limpar cache', '音色库状态:': 'Estado do banco de sons:',
            '音符音量透明度 (音量越低越透明)': 'Transparência do volume das notas (volume menor = mais transparente)',
            '语言': 'Idioma',
            '提示: 背景图片覆盖整个网页; 透明度 100% 完全透明, 0% 不透明; 表面材质控制工具栏, 网格材质单独控制音符网格区域; 面板透明度控制工具栏透明程度, 音轨栏透明度单独控制左侧音轨信息栏': 'Dica: a imagem de fundo cobre a página inteira. Transparência 100% = totalmente transparente, 0% = opaco. O material da superfície controla a barra de ferramentas; o material da grade controla separadamente a área da grade de notas. A transparência do painel controla a opacidade da barra de ferramentas e a transparência da coluna de faixas controla a barra de informações de faixas à esquerda.'
        },
        'id-ID': {
            '通用': 'Umum', '个性化': 'Personalisasi', '清除': 'Bersihkan', '平铺': 'Berpetak', '拉伸': 'Regangkan',
            '缩放适配': 'Sesuaikan ukuran', '普通半透明': 'Biasa semi-transparan', '毛玻璃': 'Kaca buram', '亚克力': 'Akrilik',
            '背景图片:': 'Gambar latar:', '背景透明度:': 'Transparansi latar:', '背景模式:': 'Mode latar:',
            '表面材质:': 'Material permukaan:', '面板透明度:': 'Transparansi panel:', '音轨栏透明度:': 'Transparansi kolom track:',
            '网格材质:': 'Material grid:', '网格透明度:': 'Transparansi grid:',
            '播放时询问': 'Tanyakan saat memutar', '自动后台下载': 'Unduhan latar otomatis',
            '不使用 (内置合成器)': 'Tidak digunakan (sintesis bawaan)', 'MIDI 音色库:': 'Bank suara MIDI:',
            '未下载': 'Belum diunduh', '立即下载': 'Unduh sekarang', '清除缓存': 'Bersihkan cache', '音色库状态:': 'Status bank suara:',
            '音符音量透明度 (音量越低越透明)': 'Transparansi volume not (volume lebih rendah = lebih transparan)',
            '语言': 'Bahasa',
            '提示: 背景图片覆盖整个网页; 透明度 100% 完全透明, 0% 不透明; 表面材质控制工具栏, 网格材质单独控制音符网格区域; 面板透明度控制工具栏透明程度, 音轨栏透明度单独控制左侧音轨信息栏': 'Tips: gambar latar menutupi seluruh halaman. Transparansi 100% = transparan penuh, 0% = tidak transparan. Material permukaan mengontrol toolbar; material grid mengontrol area grid not secara terpisah. Transparansi panel mengontrol tingkat transparansi toolbar, dan transparansi kolom track mengontrol bilah info track di kiri.'
        }
    };
    for (_nl in _settingsExtraI18n) {
        if (Object.prototype.hasOwnProperty.call(_settingsExtraI18n, _nl)) Object.assign(UI_TEXT[_nl], _settingsExtraI18n[_nl]);
    }

    // ============ 设置弹窗「分组标题 + 改写文案」补充词条 (9 种非中文语言) ============
    // 对应 index.html 设置弹窗 ($settings-popup) 中新增的分组标题与改写后的设置项文案。
    // 旧词条(如「平滑翻页 (播放头居中)」)已不再出现在 DOM 中, 保留无害; 此处只补充新 key。
    // 「文件」分组标题与工具栏「文件」按钮文案相同, 沿用既有译文, 故未重复列出。
    var _settingsGroupI18n = {
        'en-US': {
            '播放': 'Playback', '显示': 'Display', '性能': 'Performance',
            '跟随播放指示器': 'Follow playhead',
            '音符播放高亮': 'Note playback highlight',
            '音符触发时轨道高亮': 'Track highlight on note trigger',
            '高亮跟随音色颜色': 'Highlight follows timbre color',
            '根据音量调整位置': 'Adjust position by volume',
            '根据音调调整位置': 'Adjust position by pitch',
            '音量映射透明度': 'Volume-mapped transparency',
            '音调标注八度': 'Octave labels on keys',
            '音符显示点击次数': 'Show click count on notes',
            '音符显示音色方块': 'Show timbre block on notes',
            '画面帧率': 'Frame rate',
            '空间音效': 'Spatial audio'
        },
        'ja-JP': {
            '播放': '再生', '显示': '表示', '性能': 'パフォーマンス',
            '跟随播放指示器': '再生ヘッドに追従',
            '音符播放高亮': 'ノート再生ハイライト',
            '音符触发时轨道高亮': 'ノート発音時にトラックをハイライト',
            '高亮跟随音色颜色': 'ハイライトを音色の色に合わせる',
            '根据音量调整位置': '音量に応じて位置を調整',
            '根据音调调整位置': '音程に応じて位置を調整',
            '音量映射透明度': '音量に応じた透明度',
            '音调标注八度': '鍵盤ラベルにオクターブ表示',
            '音符显示点击次数': '音符にクリック回数を表示',
            '音符显示音色方块': '音符に音色ブロックを表示',
            '画面帧率': 'フレームレート',
            '空间音效': '空間オーディオ'
        },
        'ko-KR': {
            '播放': '재생', '显示': '표시', '性能': '성능',
            '跟随播放指示器': '재생 헤드 따라가기',
            '音符播放高亮': '노트 재생 하이라이트',
            '音符触发时轨道高亮': '노트 발음 시 트랙 하이라이트',
            '高亮跟随音色颜色': '하이라이트를 음색 색상으로',
            '根据音量调整位置': '음량에 따라 위치 조정',
            '根据音调调整位置': '음높이에 따라 위치 조정',
            '音量映射透明度': '음량에 따른 투명도',
            '音调标注八度': '건반 라벨에 옥타브 표시',
            '音符显示点击次数': '노트에 클릭 횟수 표시',
            '音符显示音色方块': '노트에 음색 블록 표시',
            '画面帧率': '프레임 레이트',
            '空间音效': '공간 음향'
        },
        'pt-BR': {
            '播放': 'Reprodução', '显示': 'Exibição', '性能': 'Desempenho',
            '跟随播放指示器': 'Seguir cursor de reprodução',
            '音符播放高亮': 'Destaque de nota ao reproduzir',
            '音符触发时轨道高亮': 'Destacar a faixa ao disparar a nota',
            '高亮跟随音色颜色': 'Destaque na cor do timbre',
            '根据音量调整位置': 'Ajustar posição pelo volume',
            '根据音调调整位置': 'Ajustar posição pela altura',
            '音量映射透明度': 'Transparência mapeada pelo volume',
            '音调标注八度': 'Rótulos de oitava nas teclas',
            '音符显示点击次数': 'Mostrar contagem de cliques nas notas',
            '音符显示音色方块': 'Mostrar bloco de timbre nas notas',
            '画面帧率': 'Taxa de quadros',
            '空间音效': 'Áudio espacial'
        },
        'id-ID': {
            '播放': 'Pemutaran', '显示': 'Tampilan', '性能': 'Performa',
            '跟随播放指示器': 'Ikuti kepala putar',
            '音符播放高亮': 'Sorotan not saat diputar',
            '音符触发时轨道高亮': 'Sorot trek saat not dipicu',
            '高亮跟随音色颜色': 'Sorotan mengikuti warna timbre',
            '根据音量调整位置': 'Sesuaikan posisi menurut volume',
            '根据音调调整位置': 'Sesuaikan posisi menurut nada',
            '音量映射透明度': 'Transparansi mengikuti volume',
            '音调标注八度': 'Label oktaf pada tuts',
            '音符显示点击次数': 'Tampilkan jumlah klik pada not',
            '音符显示音色方块': 'Tampilkan blok timbre pada not',
            '画面帧率': 'Laju bingkai',
            '空间音效': 'Audio spasial'
        },
        'es-ES': {
            '播放': 'Reproducción', '显示': 'Visualización', '性能': 'Rendimiento',
            '跟随播放指示器': 'Seguir el cursor de reproducción',
            '音符播放高亮': 'Resaltado de notas al reproducir',
            '音符触发时轨道高亮': 'Resaltar la pista al sonar la nota',
            '高亮跟随音色颜色': 'El resaltado sigue el color del timbre',
            '根据音量调整位置': 'Ajustar la posición según el volumen',
            '根据音调调整位置': 'Ajustar la posición según el tono',
            '音量映射透明度': 'Transparencia según el volumen',
            '音调标注八度': 'Etiquetas de octava en las teclas',
            '音符显示点击次数': 'Mostrar el número de clics en las notas',
            '音符显示音色方块': 'Mostrar el bloque de timbre en las notas',
            '画面帧率': 'Tasa de fotogramas',
            '空间音效': 'Audio espacial'
        },
        'ru-RU': {
            '播放': 'Воспроизведение', '显示': 'Отображение', '性能': 'Производительность',
            '跟随播放指示器': 'Следовать за плейхедом',
            '音符播放高亮': 'Подсветка нот при воспроизведении',
            '音符触发时轨道高亮': 'Подсветка дорожки при срабатывании ноты',
            '高亮跟随音色颜色': 'Подсветка по цвету тембра',
            '根据音量调整位置': 'Позиция по громкости',
            '根据音调调整位置': 'Позиция по высоте тона',
            '音量映射透明度': 'Прозрачность по громкости',
            '音调标注八度': 'Октава на подписях клавиш',
            '音符显示点击次数': 'Показывать число кликов на нотах',
            '音符显示音色方块': 'Показывать блок тембра на нотах',
            '画面帧率': 'Частота кадров',
            '空间音效': 'Пространственный звук'
        },
        'de-DE': {
            '播放': 'Wiedergabe', '显示': 'Anzeige', '性能': 'Leistung',
            '跟随播放指示器': 'Wiedergabekopf folgen',
            '音符播放高亮': 'Noten-Highlight bei Wiedergabe',
            '音符触发时轨道高亮': 'Spur-Highlight beim Auslösen einer Note',
            '高亮跟随音色颜色': 'Highlight folgt der Klangfarbe',
            '根据音量调整位置': 'Position nach Lautstärke',
            '根据音调调整位置': 'Position nach Tonhöhe',
            '音量映射透明度': 'Transparenz nach Lautstärke',
            '音调标注八度': 'Oktavbeschriftung auf Tasten',
            '音符显示点击次数': 'Klickanzahl auf Noten anzeigen',
            '音符显示音色方块': 'Klangblock auf Noten anzeigen',
            '画面帧率': 'Bildrate',
            '空间音效': 'Räumlicher Klang'
        },
        'fr-FR': {
            '播放': 'Lecture', '显示': 'Affichage', '性能': 'Performances',
            '跟随播放指示器': 'Suivre la tête de lecture',
            '音符播放高亮': 'Surbrillance des notes à la lecture',
            '音符触发时轨道高亮': 'Surligner la piste au déclenchement de la note',
            '高亮跟随音色颜色': 'La surbrillance suit la couleur du timbre',
            '根据音量调整位置': 'Position selon le volume',
            '根据音调调整位置': 'Position selon la hauteur',
            '音量映射透明度': 'Transparence selon le volume',
            '音调标注八度': 'Octave sur les étiquettes des touches',
            '音符显示点击次数': 'Afficher le nombre de clics sur les notes',
            '音符显示音色方块': 'Afficher le bloc de timbre sur les notes',
            '画面帧率': 'Fréquence d’images',
            '空间音效': 'Audio spatial'
        }
    };
    for (_nl in _settingsGroupI18n) {
        if (Object.prototype.hasOwnProperty.call(_settingsGroupI18n, _nl)) Object.assign(UI_TEXT[_nl], _settingsGroupI18n[_nl]);
    }

    // ============ 时间栏视图 (音符缩略 map) 高度档位词条 (9 种非中文语言) ============
    var _timelineBarI18n = {
        'en-US': { '时间栏视图高度': 'Timeline preview height', '小': 'Small', '中': 'Medium', '大': 'Large' },
        'ja-JP': { '时间栏视图高度': 'タイムライン表示の高さ', '小': '小', '中': '中', '大': '大' },
        'ko-KR': { '时间栏视图高度': '타임라인 보기 높이', '小': '작게', '中': '보통', '大': '크게' },
        'pt-BR': { '时间栏视图高度': 'Altura da visualização da linha do tempo', '小': 'Pequeno', '中': 'Médio', '大': 'Grande' },
        'id-ID': { '时间栏视图高度': 'Tinggi pratinjau timeline', '小': 'Kecil', '中': 'Sedang', '大': 'Besar' },
        'es-ES': { '时间栏视图高度': 'Altura de vista de la línea de tiempo', '小': 'Pequeño', '中': 'Mediano', '大': 'Grande' },
        'ru-RU': { '时间栏视图高度': 'Высота панели времени', '小': 'Малая', '中': 'Средняя', '大': 'Большая' },
        'de-DE': { '时间栏视图高度': 'Höhe der Zeitleistenansicht', '小': 'Klein', '中': 'Mittel', '大': 'Groß' },
        'fr-FR': { '时间栏视图高度': 'Hauteur de la vue chronologie', '小': 'Petit', '中': 'Moyen', '大': 'Grand' }
    };
    for (_nl in _timelineBarI18n) {
        if (Object.prototype.hasOwnProperty.call(_timelineBarI18n, _nl)) Object.assign(UI_TEXT[_nl], _timelineBarI18n[_nl]);
    }

    // ============ 时间栏位置 / 地图纵轴模式 词条 (9 种非中文语言) ============
    var _timelinePosI18n = {
        'en-US': { '时间栏位置（NBS）': 'Timeline position (NBS)', '时间栏位置（片段）': 'Timeline position (Segment)', '时间栏地图显示': 'Timeline map view', '片段音符预览': 'Segment note preview', '顶部': 'Top', '底部': 'Bottom', '根据轨道位置': 'By track position', '根据音调大小': 'By pitch', '根据物理音调': 'By physical pitch' },
        'ja-JP': { '时间栏位置（NBS）': 'タイムライン位置（NBS）', '时间栏位置（片段）': 'タイムライン位置（セグメント）', '时间栏地图显示': 'タイムラインマップ表示', '片段音符预览': 'セグメント音符プレビュー', '顶部': '上部', '底部': '下部', '根据轨道位置': 'トラック位置で表示', '根据音调大小': '音の高さで表示', '根据物理音调': '実際の音高で表示' },
        'ko-KR': { '时间栏位置（NBS）': '타임라인 위치 (NBS)', '时间栏位置（片段）': '타임라인 위치 (세그먼트)', '时间栏地图显示': '타임라인 지도 보기', '片段音符预览': '세그먼트 음표 미리보기', '顶部': '상단', '底部': '하단', '根据轨道位置': '트랙 위치 기준', '根据音调大小': '음 높이 기준', '根据物理音调': '실제 음높이 기준' },
        'pt-BR': { '时间栏位置（NBS）': 'Posição da linha do tempo (NBS)', '时间栏位置（片段）': 'Posição da linha do tempo (Segmento)', '时间栏地图显示': 'Vista do mapa da linha do tempo', '片段音符预览': 'Prévia das notas do segmento', '顶部': 'Superior', '底部': 'Inferior', '根据轨道位置': 'Por posição da trilha', '根据音调大小': 'Pela altura do tom', '根据物理音调': 'Pela altura física' },
        'id-ID': { '时间栏位置（NBS）': 'Posisi timeline (NBS)', '时间栏位置（片段）': 'Posisi timeline (Segmen)', '时间栏地图显示': 'Tampilan peta timeline', '片段音符预览': 'Pratinjau nada segmen', '顶部': 'Atas', '底部': 'Bawah', '根据轨道位置': 'Berdasarkan posisi trek', '根据音调大小': 'Berdasarkan nada', '根据物理音调': 'Berdasarkan nada fisik' },
        'es-ES': { '时间栏位置（NBS）': 'Posición de la línea de tiempo (NBS)', '时间栏位置（片段）': 'Posición de la línea de tiempo (Segmento)', '时间栏地图显示': 'Vista del mapa de la línea de tiempo', '片段音符预览': 'Vista previa de notas del segmento', '顶部': 'Superior', '底部': 'Inferior', '根据轨道位置': 'Por posición de pista', '根据音调大小': 'Según el tono', '根据物理音调': 'Según el tono físico' },
        'ru-RU': { '时间栏位置（NBS）': 'Положение панели времени (NBS)', '时间栏位置（片段）': 'Положение панели времени (Сегмент)', '时间栏地图显示': 'Вид карты панели времени', '片段音符预览': 'Просмотр нот сегмента', '顶部': 'Сверху', '底部': 'Снизу', '根据轨道位置': 'По позиции дорожки', '根据音调大小': 'По высоте звука', '根据物理音调': 'По физической высоте звука' },
        'de-DE': { '时间栏位置（NBS）': 'Zeitleistenposition (NBS)', '时间栏位置（片段）': 'Zeitleistenposition (Segment)', '时间栏地图显示': 'Zeitleisten-Kartenansicht', '片段音符预览': 'Segment-Notenvorschau', '顶部': 'Oben', '底部': 'Unten', '根据轨道位置': 'Nach Spurposition', '根据音调大小': 'Nach Tonhöhe', '根据物理音调': 'Nach physikalischer Tonhöhe' },
        'fr-FR': { '时间栏位置（NBS）': 'Position de la chronologie (NBS)', '时间栏位置（片段）': 'Position de la chronologie (Segment)', '时间栏地图显示': 'Vue de la carte de la chronologie', '片段音符预览': 'Aperçu des notes du segment', '顶部': 'Haut', '底部': 'Bas', '根据轨道位置': 'Par position de piste', '根据音调大小': 'Par hauteur', '根据物理音调': 'Par hauteur physique' }
    };
    for (_nl in _timelinePosI18n) {
        if (Object.prototype.hasOwnProperty.call(_timelinePosI18n, _nl)) Object.assign(UI_TEXT[_nl], _timelinePosI18n[_nl]);
    }

    // ============ 显示标签页 (音符显示 / 琴键) + 时间栏右键菜单 词条 ============
    var _displayTabI18n = {
        'en-US': {
            '音符显示': 'Note display', '琴键': 'Keys', '显示内容': 'Display content',
            '音符透明度跟随音量': 'Note opacity follows velocity', '显示八度序号': 'Show octave number',
            '显示音符序号': 'Show note number', '标记超出音域的音符': 'Mark notes out of pitch range',
            '音色图标': 'Instrument icon', '音调文字': 'Pitch text', '方块名': 'Block name',
            '颜色': 'Color', '大小': 'Size', '位置': 'Position',
            '左上角': 'Top left', '右上角': 'Top right', '左下角': 'Bottom left', '右下角': 'Bottom right',
            '使用降调记号': 'Use flat notation', '文字颜色': 'Text color', '色相': 'Hue', '十六进制': 'Hex',
            '打开编辑器后可预览音符显示效果': 'Open the editor to preview note display',
            '播放时跟随进度条': 'Follow playhead while playing', '按页': 'By page', '按刻': 'By tick', '按帧': 'By frame',
            '在区间时开始播放': 'Start playing at region', '在区间后停止播放': 'Stop after region',
            '创建区间': 'Create region', '清除区间': 'Clear region'
        },
        'ja-JP': {
            '音符显示': '音符表示', '琴键': '鍵盤', '显示内容': '表示内容',
            '音符透明度跟随音量': '音符の透明度を音量に追従', '显示八度序号': 'オクターブ番号を表示',
            '显示音符序号': '音符番号を表示', '标记超出音域的音符': '音域外の音符をマーク',
            '音色图标': '音色アイコン', '音调文字': '音程テキスト', '方块名': 'ブロック名',
            '颜色': '色', '大小': 'サイズ', '位置': '位置',
            '左上角': '左上', '右上角': '右上', '左下角': '左下', '右下角': '右下',
            '使用降调记号': 'フラット記号を使用', '文字颜色': '文字色', '色相': '色相', '十六进制': '16 進数',
            '打开编辑器后可预览音符显示效果': 'エディタを開くと音符表示をプレビューできます',
            '播放时跟随进度条': '再生時に再生位置に追従', '按页': 'ページ単位', '按刻': 'ティック単位', '按帧': 'フレーム単位',
            '在区间时开始播放': '範囲の開始位置から再生', '在区间后停止播放': '範囲の終了後に停止',
            '创建区间': '範囲を作成', '清除区间': '範囲をクリア'
        },
        'ko-KR': {
            '音符显示': '음표 표시', '琴键': '건반', '显示内容': '표시 내용',
            '音符透明度跟随音量': '음표 투명도가 음량을 따름', '显示八度序号': '옥타브 번호 표시',
            '显示音符序号': '음표 번호 표시', '标记超出音域的音符': '음역을 벗어난 음표 표시',
            '音色图标': '음색 아이콘', '音调文字': '음높이 텍스트', '方块名': '블록 이름',
            '颜色': '색상', '大小': '크기', '位置': '위치',
            '左上角': '왼쪽 위', '右上角': '오른쪽 위', '左下角': '왼쪽 아래', '右下角': '오른쪽 아래',
            '使用降调记号': '플랫 표기 사용', '文字颜色': '글자 색', '色相': '색조', '十六进制': '16진수',
            '打开编辑器后可预览音符显示效果': '편집기를 열면 음표 표시를 미리 볼 수 있습니다',
            '播放时跟随进度条': '재생 시 재생 위치 따라가기', '按页': '페이지 단위', '按刻': '틱 단위', '按帧': '프레임 단위',
            '在区间时开始播放': '구간에서 재생 시작', '在区间后停止播放': '구간 이후 정지',
            '创建区间': '구간 만들기', '清除区间': '구간 지우기'
        },
        'pt-BR': {
            '音符显示': 'Exibição de notas', '琴键': 'Teclas', '显示内容': 'Conteúdo exibido',
            '音符透明度跟随音量': 'Opacidade da nota conforme a velocidade', '显示八度序号': 'Mostrar número da oitava',
            '显示音符序号': 'Mostrar número da nota', '标记超出音域的音符': 'Marcar notas fora da extensão',
            '音色图标': 'Ícone do instrumento', '音调文字': 'Texto do tom', '方块名': 'Nome do bloco',
            '颜色': 'Cor', '大小': 'Tamanho', '位置': 'Posição',
            '左上角': 'Superior esquerdo', '右上角': 'Superior direito', '左下角': 'Inferior esquerdo', '右下角': 'Inferior direito',
            '使用降调记号': 'Usar notação bemol', '文字颜色': 'Cor do texto', '色相': 'Matiz', '十六进制': 'Hexadecimal',
            '打开编辑器后可预览音符显示效果': 'Abra o editor para visualizar a exibição das notas',
            '播放时跟随进度条': 'Seguir o indicador durante a reprodução', '按页': 'Por página', '按刻': 'Por tick', '按帧': 'Por quadro',
            '在区间时开始播放': 'Iniciar no intervalo', '在区间后停止播放': 'Parar após o intervalo',
            '创建区间': 'Criar intervalo', '清除区间': 'Limpar intervalo'
        },
        'id-ID': {
            '音符显示': 'Tampilan not', '琴键': 'Tuts', '显示内容': 'Isi tampilan',
            '音符透明度跟随音量': 'Opasitas not mengikuti volume', '显示八度序号': 'Tampilkan nomor oktaf',
            '显示音符序号': 'Tampilkan nomor not', '标记超出音域的音符': 'Tandai not di luar jangkauan nada',
            '音色图标': 'Ikon timbre', '音调文字': 'Teks nada', '方块名': 'Nama blok',
            '颜色': 'Warna', '大小': 'Ukuran', '位置': 'Posisi',
            '左上角': 'Kiri atas', '右上角': 'Kanan atas', '左下角': 'Kiri bawah', '右下角': 'Kanan bawah',
            '使用降调记号': 'Gunakan notasi mol', '文字颜色': 'Warna teks', '色相': 'Hue', '十六进制': 'Hex',
            '打开编辑器后可预览音符显示效果': 'Buka editor untuk pratinjau tampilan not',
            '播放时跟随进度条': 'Ikuti posisi putar saat diputar', '按页': 'Per halaman', '按刻': 'Per tick', '按帧': 'Per frame',
            '在区间时开始播放': 'Mulai di rentang', '在区间后停止播放': 'Berhenti setelah rentang',
            '创建区间': 'Buat rentang', '清除区间': 'Hapus rentang'
        },
        'es-ES': {
            '音符显示': 'Visualización de notas', '琴键': 'Teclas', '显示内容': 'Contenido mostrado',
            '音符透明度跟随音量': 'La opacidad de la nota sigue la velocidad', '显示八度序号': 'Mostrar número de octava',
            '显示音符序号': 'Mostrar número de nota', '标记超出音域的音符': 'Marcar notas fuera de rango',
            '音色图标': 'Icono de instrumento', '音调文字': 'Texto del tono', '方块名': 'Nombre del bloque',
            '颜色': 'Color', '大小': 'Tamaño', '位置': 'Posición',
            '左上角': 'Arriba a la izquierda', '右上角': 'Arriba a la derecha', '左下角': 'Abajo a la izquierda', '右下角': 'Abajo a la derecha',
            '使用降调记号': 'Usar notación de bemoles', '文字颜色': 'Color del texto', '色相': 'Matiz', '十六进制': 'Hexadecimal',
            '打开编辑器后可预览音符显示效果': 'Abre el editor para previsualizar la visualización de notas',
            '播放时跟随进度条': 'Seguir el cursor al reproducir', '按页': 'Por página', '按刻': 'Por tick', '按帧': 'Por fotograma',
            '在区间时开始播放': 'Iniciar en el intervalo', '在区间后停止播放': 'Detener tras el intervalo',
            '创建区间': 'Crear intervalo', '清除区间': 'Borrar intervalo'
        },
        'ru-RU': {
            '音符显示': 'Отображение нот', '琴键': 'Клавиши', '显示内容': 'Отображаемое содержимое',
            '音符透明度跟随音量': 'Прозрачность ноты по громкости', '显示八度序号': 'Показывать номер октавы',
            '显示音符序号': 'Показывать номер ноты', '标记超出音域的音符': 'Отмечать ноты вне диапазона',
            '音色图标': 'Значок инструмента', '音调文字': 'Текст высоты тона', '方块名': 'Название блока',
            '颜色': 'Цвет', '大小': 'Размер', '位置': 'Положение',
            '左上角': 'Слева сверху', '右上角': 'Справа сверху', '左下角': 'Слева снизу', '右下角': 'Справа снизу',
            '使用降调记号': 'Использовать бемоли', '文字颜色': 'Цвет текста', '色相': 'Оттенок', '十六进制': 'Hex',
            '打开编辑器后可预览音符显示效果': 'Откройте редактор, чтобы увидеть предпросмотр нот',
            '播放时跟随进度条': 'Следовать за курсором при воспроизведении', '按页': 'По странице', '按刻': 'По тику', '按帧': 'По кадру',
            '在区间时开始播放': 'Начинать в диапазоне', '在区间后停止播放': 'Останавливать после диапазона',
            '创建区间': 'Создать диапазон', '清除区间': 'Очистить диапазон'
        },
        'de-DE': {
            '音符显示': 'Notendarstellung', '琴键': 'Tasten', '显示内容': 'Angezeigte Inhalte',
            '音符透明度跟随音量': 'Notentransparenz folgt der Anschlagstärke', '显示八度序号': 'Oktavnummer anzeigen',
            '显示音符序号': 'Notennummer anzeigen', '标记超出音域的音符': 'Noten außerhalb des Tonumfangs markieren',
            '音色图标': 'Klangsymbol', '音调文字': 'Tonhöhentext', '方块名': 'Blockname',
            '颜色': 'Farbe', '大小': 'Größe', '位置': 'Position',
            '左上角': 'Oben links', '右上角': 'Oben rechts', '左下角': 'Unten links', '右下角': 'Unten rechts',
            '使用降调记号': 'B-Notation verwenden', '文字颜色': 'Textfarbe', '色相': 'Farbton', '十六进制': 'Hex',
            '打开编辑器后可预览音符显示效果': 'Editor öffnen, um die Notendarstellung in der Vorschau zu sehen',
            '播放时跟随进度条': 'Beim Abspielen dem Abspielkopf folgen', '按页': 'Pro Seite', '按刻': 'Pro Tick', '按帧': 'Pro Frame',
            '在区间时开始播放': 'Im Bereich starten', '在区间后停止播放': 'Nach dem Bereich stoppen',
            '创建区间': 'Bereich erstellen', '清除区间': 'Bereich löschen'
        },
        'fr-FR': {
            '音符显示': 'Affichage des notes', '琴键': 'Touches', '显示内容': 'Contenu affiché',
            '音符透明度跟随音量': 'Opacité des notes selon la vélocité', '显示八度序号': 'Afficher le numéro d\'octave',
            '显示音符序号': 'Afficher le numéro de note', '标记超出音域的音符': 'Marquer les notes hors tessiture',
            '音色图标': 'Icône d\'instrument', '音调文字': 'Texte de hauteur', '方块名': 'Nom du bloc',
            '颜色': 'Couleur', '大小': 'Taille', '位置': 'Position',
            '左上角': 'En haut à gauche', '右上角': 'En haut à droite', '左下角': 'En bas à gauche', '右下角': 'En bas à droite',
            '使用降调记号': 'Utiliser les bémols', '文字颜色': 'Couleur du texte', '色相': 'Teinte', '十六进制': 'Hexadécimal',
            '打开编辑器后可预览音符显示效果': 'Ouvrez l\'éditeur pour prévisualiser l\'affichage des notes',
            '播放时跟随进度条': 'Suivre la tête de lecture', '按页': 'Par page', '按刻': 'Par tick', '按帧': 'Par image',
            '在区间时开始播放': 'Démarrer dans la région', '在区间后停止播放': 'Arrêter après la région',
            '创建区间': 'Créer une région', '清除区间': 'Effacer la région'
        }
    };
    for (_nl in _displayTabI18n) {
        if (Object.prototype.hasOwnProperty.call(_displayTabI18n, _nl)) Object.assign(UI_TEXT[_nl], _displayTabI18n[_nl]);
    }

    // 设置标签页名称与音符序号折叠块标题
    var _settingsTabNameI18n = {
        'en-US': { '编辑器': 'Editor', '片段模式': 'Segment mode', '音符序号': 'Note number', '进度条': 'Progress bar' },
        'ja-JP': { '编辑器': 'エディタ', '片段模式': 'セグメントモード', '音符序号': '音符番号', '进度条': 'プログレスバー' },
        'ko-KR': { '编辑器': '편집기', '片段模式': '세그먼트 모드', '音符序号': '음표 번호', '进度条': '진행 표시줄' },
        'pt-BR': { '编辑器': 'Editor', '片段模式': 'Modo de segmento', '音符序号': 'Número da nota', '进度条': 'Barra de progresso' },
        'id-ID': { '编辑器': 'Editor', '片段模式': 'Mode segmen', '音符序号': 'Nomor not', '进度条': 'Bilah kemajuan' },
        'es-ES': { '编辑器': 'Editor', '片段模式': 'Modo de segmento', '音符序号': 'Número de nota', '进度条': 'Barra de progreso' },
        'ru-RU': { '编辑器': 'Редактор', '片段模式': 'Режим сегментов', '音符序号': 'Номер ноты', '进度条': 'Индикатор выполнения' },
        'de-DE': { '编辑器': 'Editor', '片段模式': 'Segmentmodus', '音符序号': 'Notennummer', '进度条': 'Fortschrittsbalken' },
        'fr-FR': { '编辑器': 'Éditeur', '片段模式': 'Mode segment', '音符序号': 'Numéro de note', '进度条': 'Barre de progression' }
    };
    for (_nl in _settingsTabNameI18n) {
        if (Object.prototype.hasOwnProperty.call(_settingsTabNameI18n, _nl)) Object.assign(UI_TEXT[_nl], _settingsTabNameI18n[_nl]);
    }

    // ============ 钢琴卷帘门设置 / 本地缓存清理 词条 (先补英文, 其它语言回退英文) ============
    var _spwStorageI18n = {
        'en-US': {
            '钢琴卷帘门': 'Piano roll window', '钢琴窗': 'Piano roll', '显示时间栏': 'Show timeline',
            '显示进度条地图': 'Show minimap', '显示力度控制器': 'Show velocity',
            '清理本地缓存': 'Clear local cache', '已保存到浏览器': 'Saved to browser',
            '当前总占用': 'Total usage', '历史歌曲数据': 'Project data',
            '自定义音色音频': 'Custom instrument audio', '音色库文件': 'Soundfont files',
            '设置与元数据': 'Settings & metadata', '按时间清理工程': 'Clean projects by age',
            '不清理工程': 'Keep all projects', '清理 7 天前的工程': 'Clean projects older than 7 days',
            '清理 1 个月前的工程': 'Clean projects older than 1 month',
            '清理全部工程': 'Clean all projects', '其它缓存': 'Other cache',
            '没有符合该时间范围的工程': 'No projects in this range',
            '将删除': 'Will delete', '个工程': 'project(s)',
            '当前打开的工程会保留': 'the open project is kept', '音符': 'note(s)',
            '没有需要清理的内容': 'Nothing to clean', '清理': 'Clean',
            '清理后无法恢复，请先导出需要保留的作品。': 'This cannot be undone. Export anything you want to keep first.',
            '本地缓存占用已超过 100 MB，可勾选下方内容进行清理，或选择忽略。': 'Local cache usage exceeds 100 MB. Choose what to clean below, or ignore.',
            '本地缓存占用提醒': 'Local cache usage', '忽略': 'Ignore', '立即清理': 'Clean now',
            '背景图片': 'Background image',
            '清理后自定义音色会被移除，内置音色不受影响。': 'Custom instruments will be removed. Built-in instruments are unaffected.',
            '清理后需要重新下载音色库，且可能导致 MIDI 音色不准确或丢失。': 'The soundfont must be downloaded again; MIDI timbre may become inaccurate or missing.'
        }
    };
    for (_nl in _spwStorageI18n) {
        if (Object.prototype.hasOwnProperty.call(_spwStorageI18n, _nl)) Object.assign(UI_TEXT[_nl], _spwStorageI18n[_nl]);
    }

    // ============ 钢琴卷帘门 (原「片段钢琴窗口」) 分组标题 词条 ============
    var _pianoRollWindowI18n = {
        'ja-JP': { '钢琴卷帘门': 'ピアノロール', '钢琴窗': 'ピアノロール' },
        'ko-KR': { '钢琴卷帘门': '피아노 롤', '钢琴窗': '피아노 롤' },
        'es-ES': { '钢琴卷帘门': 'Ventana de piano roll', '钢琴窗': 'Piano roll' },
        'id-ID': { '钢琴卷帘门': 'Jendela piano roll', '钢琴窗': 'Piano roll' },
        'pt-BR': { '钢琴卷帘门': 'Janela de piano roll', '钢琴窗': 'Piano roll' },
        'ru-RU': { '钢琴卷帘门': 'Окно пиано-ролла', '钢琴窗': 'Пиано-ролл' },
        'de-DE': { '钢琴卷帘门': 'Klavierrollen-Fenster', '钢琴窗': 'Klavierrolle' },
        'fr-FR': { '钢琴卷帘门': 'Fenêtre piano roll', '钢琴窗': 'Piano roll' }
    };
    for (_nl in _pianoRollWindowI18n) {
        if (Object.prototype.hasOwnProperty.call(_pianoRollWindowI18n, _nl)) Object.assign(UI_TEXT[_nl], _pianoRollWindowI18n[_nl]);
    }

    // ============ MIDI 声部分离 词条 (先补英文) ============
    var _voiceSepI18n = {
        'en-US': {
            '声部分离': 'Voice separation',
            '分离混在同一条轨道里的声部': 'Split voices packed into one track',
            '忽略 MIDI 元数据，直接算法处理': 'Ignore MIDI metadata, use the algorithm',
            '右手': 'Right hand', '左手': 'Left hand',
            '高声部': 'Upper voice', '低声部': 'Lower voice',
            '打击乐': 'Percussion', '其他': 'Other'
        }
    };
    for (_nl in _voiceSepI18n) {
        if (Object.prototype.hasOwnProperty.call(_voiceSepI18n, _nl)) Object.assign(UI_TEXT[_nl], _voiceSepI18n[_nl]);
    }

    // ============ 弹窗排版重排后的分组标题 / 选项文案 (9 种非中文语言) ============
    var _dialogLayoutI18n = {
        'en-US': {
            '时间栏与片段': 'Timeline & Segments', '界面': 'Interface', 'NBS 导出版本': 'NBS export version',
            '含铜号角乐器时自动选用 V6': 'Automatically uses V6 when copper horn instruments are present',
            '背景': 'Background', '面板与材质': 'Panels & materials', '网格': 'Grid', 'MIDI 音色库': 'MIDI soundfont',
            '音色库': 'Soundfont', '轨道处理': 'Track handling', '音域处理': 'Pitch range', '节奏与精度': 'Timing & precision',
            '延音与清理': 'Sustain & cleanup', '音色库状态': 'Soundfont status',
            '背景图片': 'Background image', '背景透明度': 'Background opacity', '背景模式': 'Background mode',
            '表面材质': 'Surface material', '面板透明度': 'Panel opacity', '音轨栏透明度': 'Track panel opacity',
            '网格材质': 'Grid material', '网格透明度': 'Grid opacity', '清除': 'Clear', '立即下载': 'Download now', '清除缓存': 'Clear cache'
        },
        'ja-JP': {
            '时间栏与片段': 'タイムラインとセグメント', '界面': 'インターフェース', 'NBS 导出版本': 'NBS 書き出しバージョン',
            '含铜号角乐器时自动选用 V6': '銅管ホーンを含む場合は自動で V6 を使用',
            '背景': '背景', '面板与材质': 'パネルと素材', '网格': 'グリッド', 'MIDI 音色库': 'MIDI サウンドフォント',
            '音色库': 'サウンドフォント', '轨道处理': 'トラック処理', '音域处理': '音域処理', '节奏与精度': 'タイミングと精度',
            '延音与清理': 'サステインと整理', '音色库状态': 'サウンドフォントの状態',
            '背景图片': '背景画像', '背景透明度': '背景の不透明度', '背景模式': '背景モード',
            '表面材质': '表面素材', '面板透明度': 'パネルの不透明度', '音轨栏透明度': 'トラック欄の不透明度',
            '网格材质': 'グリッド素材', '网格透明度': 'グリッドの不透明度', '清除': 'クリア', '立即下载': '今すぐダウンロード', '清除缓存': 'キャッシュを削除'
        },
        'ko-KR': {
            '时间栏与片段': '타임라인 및 세그먼트', '界面': '인터페이스', 'NBS 导出版本': 'NBS 내보내기 버전',
            '含铜号角乐器时自动选用 V6': '구리 호른 악기가 있으면 자동으로 V6 사용',
            '背景': '배경', '面板与材质': '패널 및 재질', '网格': '그리드', 'MIDI 音色库': 'MIDI 사운드폰트',
            '音色库': '사운드폰트', '轨道处理': '트랙 처리', '音域处理': '음역 처리', '节奏与精度': '타이밍 및 정밀도',
            '延音与清理': '서스테인 및 정리', '音色库状态': '사운드폰트 상태',
            '背景图片': '배경 이미지', '背景透明度': '배경 불투명도', '背景模式': '배경 모드',
            '表面材质': '표면 재질', '面板透明度': '패널 불투명도', '音轨栏透明度': '트랙 패널 불투명도',
            '网格材质': '그리드 재질', '网格透明度': '그리드 불투명도', '清除': '지우기', '立即下载': '지금 다운로드', '清除缓存': '캐시 지우기'
        },
        'pt-BR': {
            '时间栏与片段': 'Linha do tempo e segmentos', '界面': 'Interface', 'NBS 导出版本': 'Versão de exportação NBS',
            '含铜号角乐器时自动选用 V6': 'Usa V6 automaticamente quando há trompas de cobre',
            '背景': 'Fundo', '面板与材质': 'Painéis e materiais', '网格': 'Grade', 'MIDI 音色库': 'Soundfont MIDI',
            '音色库': 'Soundfont', '轨道处理': 'Tratamento de faixas', '音域处理': 'Extensão tonal', '节奏与精度': 'Ritmo e precisão',
            '延音与清理': 'Sustentação e limpeza', '音色库状态': 'Estado do soundfont',
            '背景图片': 'Imagem de fundo', '背景透明度': 'Opacidade do fundo', '背景模式': 'Modo do fundo',
            '表面材质': 'Material da superfície', '面板透明度': 'Opacidade do painel', '音轨栏透明度': 'Opacidade da barra de faixas',
            '网格材质': 'Material da grade', '网格透明度': 'Opacidade da grade', '清除': 'Limpar', '立即下载': 'Baixar agora', '清除缓存': 'Limpar cache'
        },
        'id-ID': {
            '时间栏与片段': 'Timeline & segmen', '界面': 'Antarmuka', 'NBS 导出版本': 'Versi ekspor NBS',
            '含铜号角乐器时自动选用 V6': 'Otomatis memakai V6 bila ada instrumen copper horn',
            '背景': 'Latar', '面板与材质': 'Panel & material', '网格': 'Kisi', 'MIDI 音色库': 'Soundfont MIDI',
            '音色库': 'Soundfont', '轨道处理': 'Penanganan trek', '音域处理': 'Rentang nada', '节奏与精度': 'Waktu & presisi',
            '延音与清理': 'Sustain & pembersihan', '音色库状态': 'Status soundfont',
            '背景图片': 'Gambar latar', '背景透明度': 'Opasitas latar', '背景模式': 'Mode latar',
            '表面材质': 'Material permukaan', '面板透明度': 'Opasitas panel', '音轨栏透明度': 'Opasitas bilah trek',
            '网格材质': 'Material kisi', '网格透明度': 'Opasitas kisi', '清除': 'Hapus', '立即下载': 'Unduh sekarang', '清除缓存': 'Hapus cache'
        },
        'es-ES': {
            '时间栏与片段': 'Línea de tiempo y segmentos', '界面': 'Interfaz', 'NBS 导出版本': 'Versión de exportación NBS',
            '含铜号角乐器时自动选用 V6': 'Usa V6 automáticamente si hay trompas de cobre',
            '背景': 'Fondo', '面板与材质': 'Paneles y materiales', '网格': 'Cuadrícula', 'MIDI 音色库': 'Soundfont MIDI',
            '音色库': 'Soundfont', '轨道处理': 'Gestión de pistas', '音域处理': 'Rango tonal', '节奏与精度': 'Ritmo y precisión',
            '延音与清理': 'Sostenido y limpieza', '音色库状态': 'Estado del soundfont',
            '背景图片': 'Imagen de fondo', '背景透明度': 'Opacidad del fondo', '背景模式': 'Modo de fondo',
            '表面材质': 'Material de superficie', '面板透明度': 'Opacidad del panel', '音轨栏透明度': 'Opacidad de la barra de pistas',
            '网格材质': 'Material de cuadrícula', '网格透明度': 'Opacidad de cuadrícula', '清除': 'Limpiar', '立即下载': 'Descargar ahora', '清除缓存': 'Borrar caché'
        },
        'ru-RU': {
            '时间栏与片段': 'Панель времени и сегменты', '界面': 'Интерфейс', 'NBS 导出版本': 'Версия экспорта NBS',
            '含铜号角乐器时自动选用 V6': 'Автоматически использует V6 при наличии медных горнов',
            '背景': 'Фон', '面板与材质': 'Панели и материалы', '网格': 'Сетка', 'MIDI 音色库': 'MIDI-банк',
            '音色库': 'Банк тембров', '轨道处理': 'Обработка дорожек', '音域处理': 'Диапазон', '节奏与精度': 'Ритм и точность',
            '延音与清理': 'Сустейн и очистка', '音色库状态': 'Состояние банка',
            '背景图片': 'Фоновое изображение', '背景透明度': 'Прозрачность фона', '背景模式': 'Режим фона',
            '表面材质': 'Материал поверхности', '面板透明度': 'Прозрачность панели', '音轨栏透明度': 'Прозрачность панели дорожек',
            '网格材质': 'Материал сетки', '网格透明度': 'Прозрачность сетки', '清除': 'Очистить', '立即下载': 'Скачать сейчас', '清除缓存': 'Очистить кэш'
        },
        'de-DE': {
            '时间栏与片段': 'Zeitleiste & Segmente', '界面': 'Oberfläche', 'NBS 导出版本': 'NBS-Exportversion',
            '含铜号角乐器时自动选用 V6': 'Verwendet automatisch V6 bei Kupferhorn-Instrumenten',
            '背景': 'Hintergrund', '面板与材质': 'Bedienfelder & Materialien', '网格': 'Raster', 'MIDI 音色库': 'MIDI-Soundfont',
            '音色库': 'Soundfont', '轨道处理': 'Spurverarbeitung', '音域处理': 'Tonumfang', '节奏与精度': 'Timing & Genauigkeit',
            '延音与清理': 'Sustain & Aufräumen', '音色库状态': 'Soundfont-Status',
            '背景图片': 'Hintergrundbild', '背景透明度': 'Hintergrunddeckkraft', '背景模式': 'Hintergrundmodus',
            '表面材质': 'Oberflächenmaterial', '面板透明度': 'Panel-Deckkraft', '音轨栏透明度': 'Deckkraft der Spurtleiste',
            '网格材质': 'Rastermaterial', '网格透明度': 'Rasterdeckkraft', '清除': 'Entfernen', '立即下载': 'Jetzt herunterladen', '清除缓存': 'Cache leeren'
        },
        'fr-FR': {
            '时间栏与片段': 'Chronologie et segments', '界面': 'Interface', 'NBS 导出版本': "Version d'export NBS",
            '含铜号角乐器时自动选用 V6': 'Utilise automatiquement V6 en présence de cors en cuivre',
            '背景': 'Arrière-plan', '面板与材质': 'Panneaux et matériaux', '网格': 'Grille', 'MIDI 音色库': 'Soundfont MIDI',
            '音色库': 'Soundfont', '轨道处理': 'Gestion des pistes', '音域处理': 'Ambitus', '节奏与精度': 'Rythme et précision',
            '延音与清理': 'Sustain et nettoyage', '音色库状态': 'État du soundfont',
            '背景图片': "Image d'arrière-plan", '背景透明度': "Opacité de l'arrière-plan", '背景模式': "Mode d'arrière-plan",
            '表面材质': 'Matériau de surface', '面板透明度': 'Opacité du panneau', '音轨栏透明度': 'Opacité de la barre de pistes',
            '网格材质': 'Matériau de grille', '网格透明度': 'Opacité de la grille', '清除': 'Effacer', '立即下载': 'Télécharger', '清除缓存': 'Vider le cache'
        }
    };
    for (_nl in _dialogLayoutI18n) {
        if (Object.prototype.hasOwnProperty.call(_dialogLayoutI18n, _nl)) Object.assign(UI_TEXT[_nl], _dialogLayoutI18n[_nl]);
    }

    // ============ 导出 NBS 弹窗: 版本选择与锁定提示 (9 种非中文语言) ============
    var _exportVersionI18n = {
        'en-US': { 'NBS 版本': 'NBS version', '作品使用了铜号角或自定义音色，仅 V6 可以完整保存，版本已锁定为 V6。': 'This project uses copper horns or custom instruments. Only V6 can store them completely, so the version is locked to V6.' },
        'ja-JP': { 'NBS 版本': 'NBS バージョン', '作品使用了铜号角或自定义音色，仅 V6 可以完整保存，版本已锁定为 V6。': '銅管ホーンまたはカスタム音色を使用しているため、完全に保存できるのは V6 のみです。バージョンは V6 に固定されています。' },
        'ko-KR': { 'NBS 版本': 'NBS 버전', '作品使用了铜号角或自定义音色，仅 V6 可以完整保存，版本已锁定为 V6。': '구리 호른 또는 사용자 지정 악기를 사용하므로 V6에서만 완전히 저장할 수 있습니다. 버전이 V6으로 고정됩니다.' },
        'pt-BR': { 'NBS 版本': 'Versão do NBS', '作品使用了铜号角或自定义音色，仅 V6 可以完整保存，版本已锁定为 V6。': 'Este projeto usa trompas de cobre ou instrumentos personalizados. Somente o V6 pode armazená-los completamente, então a versão está fixada em V6.' },
        'id-ID': { 'NBS 版本': 'Versi NBS', '作品使用了铜号角或自定义音色，仅 V6 可以完整保存，版本已锁定为 V6。': 'Proyek ini memakai copper horn atau instrumen khusus. Hanya V6 yang dapat menyimpannya secara lengkap, jadi versi dikunci ke V6.' },
        'es-ES': { 'NBS 版本': 'Versión de NBS', '作品使用了铜号角或自定义音色，仅 V6 可以完整保存，版本已锁定为 V6。': 'Este proyecto usa trompas de cobre o instrumentos personalizados. Solo V6 puede guardarlos por completo, así que la versión está fijada en V6.' },
        'ru-RU': { 'NBS 版本': 'Версия NBS', '作品使用了铜号角或自定义音色，仅 V6 可以完整保存，版本已锁定为 V6。': 'В проекте используются медные горны или пользовательские инструменты. Полностью сохранить их может только V6, поэтому версия закреплена на V6.' },
        'de-DE': { 'NBS 版本': 'NBS-Version', '作品使用了铜号角或自定义音色，仅 V6 可以完整保存，版本已锁定为 V6。': 'Dieses Projekt verwendet Kupferhörner oder eigene Instrumente. Nur V6 kann sie vollständig speichern, daher ist die Version auf V6 festgelegt.' },
        'fr-FR': { 'NBS 版本': 'Version NBS', '作品使用了铜号角或自定义音色，仅 V6 可以完整保存，版本已锁定为 V6。': 'Ce projet utilise des cors en cuivre ou des instruments personnalisés. Seule la V6 peut les enregistrer complètement, la version est donc verrouillée sur V6.' }
    };
    for (_nl in _exportVersionI18n) {
        if (Object.prototype.hasOwnProperty.call(_exportVersionI18n, _nl)) Object.assign(UI_TEXT[_nl], _exportVersionI18n[_nl]);
    }

    // ============ 片段编辑 (真剪辑型) 词条 (9 种非中文语言) ============
    var _segmentsI18n = {
        'en-US': {
            '片段编辑': 'Segment editing',
            '片段编辑：拖动片段可移动，拖动左右端点可剪裁，片段之间允许留空隙': 'Segment editing: drag a segment to move it, drag either edge to trim, gaps between segments are allowed',
            '分割': 'Split', '左剪裁': 'Trim left', '右剪裁': 'Trim right', '合并全部': 'Merge all',
            '在播放头处分割选中片段': 'Split the selected segment at the playhead',
            '把选中片段的起点裁到播放头': 'Trim the start of the selected segment to the playhead',
            '把选中片段的终点裁到播放头': 'Trim the end of the selected segment to the playhead',
            '把所有片段首尾相接合并为一个完整片段': 'Join all segments end to end into one complete segment',
            '个片段': 'segments', '本作品包含': 'This project contains',
            '合并后导出：把片段首尾相接，消除空隙': 'Merge before export: join segments end to end and remove gaps',
            '保留片段：导出为 ZIP（歌曲 + segments.json 分割信息）': 'Keep segments: export a ZIP (song + segments.json split points)',
            '「保留片段」会同时保留片段之间的空隙；ZIP 内记录每段的分割位置，重新导入可还原。': '"Keep segments" preserves the gaps between segments; the ZIP records each split point so it can be restored on import.',
            '已还原片段分割': 'Restored segment split points',
            '请先把播放头移到选中片段内部': 'Move the playhead inside the selected segment first',
            '请选中片段，并把播放头放在片段内部': 'Select a segment and place the playhead inside it',
            '请先选中一个片段': 'Select a segment first',
            '请先复制一个片段': 'Copy a segment first',
            '当前只有一个片段，无需合并': 'There is only one segment, nothing to merge',
            '片段': 'Segment'
        },
        'ja-JP': {
            '片段编辑': 'セグメント編集',
            '片段编辑：拖动片段可移动，拖动左右端点可剪裁，片段之间允许留空隙': 'セグメント編集：セグメントをドラッグして移動、左右の端をドラッグしてトリム、セグメント間の隙間も許可されます',
            '分割': '分割', '左剪裁': '左トリム', '右剪裁': '右トリム', '合并全部': 'すべて結合',
            '在播放头处分割选中片段': '選択中のセグメントを再生ヘッドで分割',
            '把选中片段的起点裁到播放头': '選択中のセグメントの開始位置を再生ヘッドまでトリム',
            '把选中片段的终点裁到播放头': '選択中のセグメントの終了位置を再生ヘッドまでトリム',
            '把所有片段首尾相接合并为一个完整片段': 'すべてのセグメントを連結して 1 つに結合',
            '个片段': 'セグメント', '本作品包含': 'この作品には',
            '合并后导出：把片段首尾相接，消除空隙': '結合して書き出し：セグメントを連結し隙間をなくす',
            '保留片段：导出为 ZIP（歌曲 + segments.json 分割信息）': 'セグメントを保持：ZIP で書き出し（曲 + segments.json の分割情報）',
            '「保留片段」会同时保留片段之间的空隙；ZIP 内记录每段的分割位置，重新导入可还原。': '「セグメントを保持」ではセグメント間の隙間も保持されます。ZIP に各分割位置を記録するため、再インポート時に復元できます。',
            '已还原片段分割': 'セグメントの分割位置を復元しました',
            '请先把播放头移到选中片段内部': '先に再生ヘッドを選択中のセグメント内へ移動してください',
            '请选中片段，并把播放头放在片段内部': 'セグメントを選択し、再生ヘッドをその内側に置いてください',
            '请先选中一个片段': '先にセグメントを選択してください',
            '请先复制一个片段': '先にセグメントをコピーしてください',
            '当前只有一个片段，无需合并': 'セグメントが 1 つだけなので結合できません',
            '片段': 'セグメント'
        },
        'ko-KR': {
            '片段编辑': '세그먼트 편집',
            '片段编辑：拖动片段可移动，拖动左右端点可剪裁，片段之间允许留空隙': '세그먼트 편집: 세그먼트를 드래그해 이동하고, 양쪽 끝을 드래그해 자를 수 있으며, 세그먼트 사이에 빈 공간을 둘 수 있습니다',
            '分割': '분할', '左剪裁': '왼쪽 자르기', '右剪裁': '오른쪽 자르기', '合并全部': '모두 병합',
            '在播放头处分割选中片段': '선택한 세그먼트를 재생 헤드에서 분할',
            '把选中片段的起点裁到播放头': '선택한 세그먼트의 시작을 재생 헤드까지 자르기',
            '把选中片段的终点裁到播放头': '선택한 세그먼트의 끝을 재생 헤드까지 자르기',
            '把所有片段首尾相接合并为一个完整片段': '모든 세그먼트를 이어 붙여 하나로 병합',
            '个片段': '개 세그먼트', '本作品包含': '이 작품에는',
            '合并后导出：把片段首尾相接，消除空隙': '병합 후 내보내기: 세그먼트를 이어 붙이고 빈 공간 제거',
            '保留片段：导出为 ZIP（歌曲 + segments.json 分割信息）': '세그먼트 유지: ZIP으로 내보내기 (곡 + segments.json 분할 정보)',
            '「保留片段」会同时保留片段之间的空隙；ZIP 内记录每段的分割位置，重新导入可还原。': '"세그먼트 유지"는 세그먼트 사이의 빈 공간도 유지합니다. ZIP에 각 분할 위치를 기록하므로 다시 가져올 때 복원됩니다.',
            '已还原片段分割': '세그먼트 분할 위치를 복원했습니다',
            '请先把播放头移到选中片段内部': '먼저 재생 헤드를 선택한 세그먼트 안으로 이동하세요',
            '请选中片段，并把播放头放在片段内部': '세그먼트를 선택하고 재생 헤드를 그 안에 두세요',
            '请先选中一个片段': '먼저 세그먼트를 선택하세요',
            '请先复制一个片段': '먼저 세그먼트를 복사하세요',
            '当前只有一个片段，无需合并': '세그먼트가 하나뿐이라 병합할 필요가 없습니다',
            '片段': '세그먼트'
        },
        'pt-BR': {
            '片段编辑': 'Edição de segmentos',
            '片段编辑：拖动片段可移动，拖动左右端点可剪裁，片段之间允许留空隙': 'Edição de segmentos: arraste um segmento para movê-lo, arraste as bordas para cortar; espaços entre segmentos são permitidos',
            '分割': 'Dividir', '左剪裁': 'Cortar à esquerda', '右剪裁': 'Cortar à direita', '合并全部': 'Mesclar tudo',
            '在播放头处分割选中片段': 'Dividir o segmento selecionado na cabeça de reprodução',
            '把选中片段的起点裁到播放头': 'Cortar o início do segmento selecionado até a cabeça de reprodução',
            '把选中片段的终点裁到播放头': 'Cortar o fim do segmento selecionado até a cabeça de reprodução',
            '把所有片段首尾相接合并为一个完整片段': 'Unir todos os segmentos em um único segmento completo',
            '个片段': 'segmentos', '本作品包含': 'Este projeto contém',
            '合并后导出：把片段首尾相接，消除空隙': 'Mesclar antes de exportar: unir os segmentos e remover os espaços',
            '保留片段：导出为 ZIP（歌曲 + segments.json 分割信息）': 'Manter segmentos: exportar um ZIP (música + pontos de divisão em segments.json)',
            '「保留片段」会同时保留片段之间的空隙；ZIP 内记录每段的分割位置，重新导入可还原。': '"Manter segmentos" preserva os espaços entre os segmentos; o ZIP registra cada ponto de divisão para ser restaurado na importação.',
            '已还原片段分割': 'Pontos de divisão restaurados',
            '请先把播放头移到选中片段内部': 'Mova a cabeça de reprodução para dentro do segmento selecionado',
            '请选中片段，并把播放头放在片段内部': 'Selecione um segmento e coloque a cabeça de reprodução dentro dele',
            '请先选中一个片段': 'Selecione um segmento primeiro',
            '请先复制一个片段': 'Copie um segmento primeiro',
            '当前只有一个片段，无需合并': 'Há apenas um segmento, nada para mesclar',
            '片段': 'Segmento'
        },
        'id-ID': {
            '片段编辑': 'Pengeditan segmen',
            '片段编辑：拖动片段可移动，拖动左右端点可剪裁，片段之间允许留空隙': 'Pengeditan segmen: seret segmen untuk memindahkannya, seret ujung kiri/kanan untuk memotong; celah antar segmen diperbolehkan',
            '分割': 'Pisahkan', '左剪裁': 'Pangkas kiri', '右剪裁': 'Pangkas kanan', '合并全部': 'Gabungkan semua',
            '在播放头处分割选中片段': 'Pisahkan segmen terpilih pada playhead',
            '把选中片段的起点裁到播放头': 'Pangkas awal segmen terpilih hingga playhead',
            '把选中片段的终点裁到播放头': 'Pangkas akhir segmen terpilih hingga playhead',
            '把所有片段首尾相接合并为一个完整片段': 'Gabungkan semua segmen menjadi satu segmen utuh',
            '个片段': 'segmen', '本作品包含': 'Karya ini berisi',
            '合并后导出：把片段首尾相接，消除空隙': 'Gabungkan sebelum ekspor: sambung segmen dan hilangkan celah',
            '保留片段：导出为 ZIP（歌曲 + segments.json 分割信息）': 'Pertahankan segmen: ekspor ZIP (lagu + titik pisah di segments.json)',
            '「保留片段」会同时保留片段之间的空隙；ZIP 内记录每段的分割位置，重新导入可还原。': '"Pertahankan segmen" juga mempertahankan celah antar segmen; ZIP mencatat setiap titik pisah agar dapat dipulihkan saat diimpor.',
            '已还原片段分割': 'Titik pisah segmen dipulihkan',
            '请先把播放头移到选中片段内部': 'Pindahkan playhead ke dalam segmen terpilih terlebih dahulu',
            '请选中片段，并把播放头放在片段内部': 'Pilih segmen dan letakkan playhead di dalamnya',
            '请先选中一个片段': 'Pilih segmen terlebih dahulu',
            '请先复制一个片段': 'Salin segmen terlebih dahulu',
            '当前只有一个片段，无需合并': 'Hanya ada satu segmen, tidak perlu digabung',
            '片段': 'Segmen'
        },
        'es-ES': {
            '片段编辑': 'Edición de segmentos',
            '片段编辑：拖动片段可移动，拖动左右端点可剪裁，片段之间允许留空隙': 'Edición de segmentos: arrastra un segmento para moverlo, arrastra los bordes para recortar; se permiten huecos entre segmentos',
            '分割': 'Dividir', '左剪裁': 'Recortar izquierda', '右剪裁': 'Recortar derecha', '合并全部': 'Unir todo',
            '在播放头处分割选中片段': 'Dividir el segmento seleccionado en el cursor de reproducción',
            '把选中片段的起点裁到播放头': 'Recortar el inicio del segmento seleccionado hasta el cursor',
            '把选中片段的终点裁到播放头': 'Recortar el final del segmento seleccionado hasta el cursor',
            '把所有片段首尾相接合并为一个完整片段': 'Unir todos los segmentos en uno completo',
            '个片段': 'segmentos', '本作品包含': 'Esta obra contiene',
            '合并后导出：把片段首尾相接，消除空隙': 'Unir antes de exportar: juntar segmentos y eliminar huecos',
            '保留片段：导出为 ZIP（歌曲 + segments.json 分割信息）': 'Conservar segmentos: exportar ZIP (canción + puntos de división en segments.json)',
            '「保留片段」会同时保留片段之间的空隙；ZIP 内记录每段的分割位置，重新导入可还原。': '"Conservar segmentos" mantiene los huecos entre segmentos; el ZIP registra cada punto de división para restaurarlo al importar.',
            '已还原片段分割': 'Puntos de división restaurados',
            '请先把播放头移到选中片段内部': 'Mueve primero el cursor dentro del segmento seleccionado',
            '请选中片段，并把播放头放在片段内部': 'Selecciona un segmento y coloca el cursor dentro de él',
            '请先选中一个片段': 'Selecciona un segmento primero',
            '请先复制一个片段': 'Copia un segmento primero',
            '当前只有一个片段，无需合并': 'Solo hay un segmento, no hay nada que unir',
            '片段': 'Segmento'
        },
        'ru-RU': {
            '片段编辑': 'Редактирование фрагментов',
            '片段编辑：拖动片段可移动，拖动左右端点可剪裁，片段之间允许留空隙': 'Редактирование фрагментов: перетащите фрагмент для перемещения, потяните за края для обрезки; промежутки между фрагментами допускаются',
            '分割': 'Разделить', '左剪裁': 'Обрезать слева', '右剪裁': 'Обрезать справа', '合并全部': 'Объединить всё',
            '在播放头处分割选中片段': 'Разделить выбранный фрагмент в позиции курсора',
            '把选中片段的起点裁到播放头': 'Обрезать начало выбранного фрагмента до курсора',
            '把选中片段的终点裁到播放头': 'Обрезать конец выбранного фрагмента до курсора',
            '把所有片段首尾相接合并为一个完整片段': 'Соединить все фрагменты в один целый',
            '个片段': 'фрагментов', '本作品包含': 'В этой работе',
            '合并后导出：把片段首尾相接，消除空隙': 'Объединить перед экспортом: соединить фрагменты и убрать промежутки',
            '保留片段：导出为 ZIP（歌曲 + segments.json 分割信息）': 'Сохранить фрагменты: экспорт в ZIP (песня + точки разделения в segments.json)',
            '「保留片段」会同时保留片段之间的空隙；ZIP 内记录每段的分割位置，重新导入可还原。': '«Сохранить фрагменты» сохраняет промежутки между ними; ZIP записывает точки разделения, которые восстанавливаются при импорте.',
            '已还原片段分割': 'Точки разделения восстановлены',
            '请先把播放头移到选中片段内部': 'Сначала переместите курсор внутрь выбранного фрагмента',
            '请选中片段，并把播放头放在片段内部': 'Выберите фрагмент и поместите курсор внутрь него',
            '请先选中一个片段': 'Сначала выберите фрагмент',
            '请先复制一个片段': 'Сначала скопируйте фрагмент',
            '当前只有一个片段，无需合并': 'Есть только один фрагмент, объединять нечего',
            '片段': 'Фрагмент'
        },
        'de-DE': {
            '片段编辑': 'Segmentbearbeitung',
            '片段编辑：拖动片段可移动，拖动左右端点可剪裁，片段之间允许留空隙': 'Segmentbearbeitung: Segment ziehen zum Verschieben, an den Kanten ziehen zum Trimmen; Lücken zwischen Segmenten sind erlaubt',
            '分割': 'Teilen', '左剪裁': 'Links trimmen', '右剪裁': 'Rechts trimmen', '合并全部': 'Alle zusammenfügen',
            '在播放头处分割选中片段': 'Ausgewähltes Segment am Abspielkopf teilen',
            '把选中片段的起点裁到播放头': 'Anfang des ausgewählten Segments bis zum Abspielkopf trimmen',
            '把选中片段的终点裁到播放头': 'Ende des ausgewählten Segments bis zum Abspielkopf trimmen',
            '把所有片段首尾相接合并为一个完整片段': 'Alle Segmente zu einem vollständigen Segment zusammenfügen',
            '个片段': 'Segmente', '本作品包含': 'Dieses Werk enthält',
            '合并后导出：把片段首尾相接，消除空隙': 'Vor dem Export zusammenfügen: Segmente verbinden und Lücken entfernen',
            '保留片段：导出为 ZIP（歌曲 + segments.json 分割信息）': 'Segmente behalten: als ZIP exportieren (Song + Teilungspunkte in segments.json)',
            '「保留片段」会同时保留片段之间的空隙；ZIP 内记录每段的分割位置，重新导入可还原。': '„Segmente behalten“ bewahrt die Lücken zwischen den Segmenten; die ZIP zeichnet alle Teilungspunkte auf und stellt sie beim Import wieder her.',
            '已还原片段分割': 'Teilungspunkte wiederhergestellt',
            '请先把播放头移到选中片段内部': 'Bewege den Abspielkopf zuerst in das ausgewählte Segment',
            '请选中片段，并把播放头放在片段内部': 'Wähle ein Segment und setze den Abspielkopf hinein',
            '请先选中一个片段': 'Wähle zuerst ein Segment aus',
            '请先复制一个片段': 'Kopiere zuerst ein Segment',
            '当前只有一个片段，无需合并': 'Es gibt nur ein Segment, nichts zu verbinden',
            '片段': 'Segment'
        },
        'fr-FR': {
            '片段编辑': 'Édition de segments',
            '片段编辑：拖动片段可移动，拖动左右端点可剪裁，片段之间允许留空隙': 'Édition de segments : faites glisser un segment pour le déplacer, glissez ses bords pour le découper ; les espaces entre segments sont autorisés',
            '分割': 'Diviser', '左剪裁': 'Rogner à gauche', '右剪裁': 'Rogner à droite', '合并全部': 'Tout fusionner',
            '在播放头处分割选中片段': 'Diviser le segment sélectionné à la tête de lecture',
            '把选中片段的起点裁到播放头': 'Rogner le début du segment sélectionné jusqu’à la tête de lecture',
            '把选中片段的终点裁到播放头': 'Rogner la fin du segment sélectionné jusqu’à la tête de lecture',
            '把所有片段首尾相接合并为一个完整片段': 'Réunir tous les segments en un seul segment complet',
            '个片段': 'segments', '本作品包含': 'Cette œuvre contient',
            '合并后导出：把片段首尾相接，消除空隙': 'Fusionner avant l’export : réunir les segments et supprimer les espaces',
            '保留片段：导出为 ZIP（歌曲 + segments.json 分割信息）': 'Conserver les segments : exporter un ZIP (morceau + points de découpe dans segments.json)',
            '「保留片段」会同时保留片段之间的空隙；ZIP 内记录每段的分割位置，重新导入可还原。': '« Conserver les segments » conserve les espaces entre les segments ; le ZIP enregistre chaque point de découpe pour les restaurer à l’import.',
            '已还原片段分割': 'Points de découpe restaurés',
            '请先把播放头移到选中片段内部': 'Déplacez d’abord la tête de lecture dans le segment sélectionné',
            '请选中片段，并把播放头放在片段内部': 'Sélectionnez un segment et placez la tête de lecture à l’intérieur',
            '请先选中一个片段': 'Sélectionnez d’abord un segment',
            '请先复制一个片段': 'Copiez d’abord un segment',
            '当前只有一个片段，无需合并': 'Il n’y a qu’un segment, rien à fusionner',
            '片段': 'Segment'
        }
    };
    for (_nl in _segmentsI18n) {
        if (Object.prototype.hasOwnProperty.call(_segmentsI18n, _nl)) Object.assign(UI_TEXT[_nl], _segmentsI18n[_nl]);
    }

    // ============ 片段编辑分轴缩放词条 (9 种非中文语言) ============
    var _segZoomI18n = {
        'en-US': {
            '横向放大 (Ctrl+=)': 'Zoom in horizontally (Ctrl+=)',
            '横向缩小 (Ctrl+-)': 'Zoom out horizontally (Ctrl+-)',
            '纵向放大 (Alt+=)': 'Zoom in vertically (Alt+=)',
            '纵向缩小 (Alt+-)': 'Zoom out vertically (Alt+-)',
            '重置缩放 (Ctrl+0)': 'Reset zoom (Ctrl+0)'
        },
        'ja-JP': {
            '横向放大 (Ctrl+=)': '横方向を拡大 (Ctrl+=)',
            '横向缩小 (Ctrl+-)': '横方向を縮小 (Ctrl+-)',
            '纵向放大 (Alt+=)': '縦方向を拡大 (Alt+=)',
            '纵向缩小 (Alt+-)': '縦方向を縮小 (Alt+-)',
            '重置缩放 (Ctrl+0)': 'ズームをリセット (Ctrl+0)'
        },
        'ko-KR': {
            '横向放大 (Ctrl+=)': '가로 확대 (Ctrl+=)',
            '横向缩小 (Ctrl+-)': '가로 축소 (Ctrl+-)',
            '纵向放大 (Alt+=)': '세로 확대 (Alt+=)',
            '纵向缩小 (Alt+-)': '세로 축소 (Alt+-)',
            '重置缩放 (Ctrl+0)': '확대/축소 초기화 (Ctrl+0)'
        },
        'pt-BR': {
            '横向放大 (Ctrl+=)': 'Ampliar na horizontal (Ctrl+=)',
            '横向缩小 (Ctrl+-)': 'Reduzir na horizontal (Ctrl+-)',
            '纵向放大 (Alt+=)': 'Ampliar na vertical (Alt+=)',
            '纵向缩小 (Alt+-)': 'Reduzir na vertical (Alt+-)',
            '重置缩放 (Ctrl+0)': 'Redefinir zoom (Ctrl+0)'
        },
        'id-ID': {
            '横向放大 (Ctrl+=)': 'Perbesar horizontal (Ctrl+=)',
            '横向缩小 (Ctrl+-)': 'Perkecil horizontal (Ctrl+-)',
            '纵向放大 (Alt+=)': 'Perbesar vertikal (Alt+=)',
            '纵向缩小 (Alt+-)': 'Perkecil vertikal (Alt+-)',
            '重置缩放 (Ctrl+0)': 'Atur ulang zoom (Ctrl+0)'
        },
        'es-ES': {
            '横向放大 (Ctrl+=)': 'Ampliar horizontalmente (Ctrl+=)',
            '横向缩小 (Ctrl+-)': 'Reducir horizontalmente (Ctrl+-)',
            '纵向放大 (Alt+=)': 'Ampliar verticalmente (Alt+=)',
            '纵向缩小 (Alt+-)': 'Reducir verticalmente (Alt+-)',
            '重置缩放 (Ctrl+0)': 'Restablecer zoom (Ctrl+0)'
        },
        'ru-RU': {
            '横向放大 (Ctrl+=)': 'Увеличить по горизонтали (Ctrl+=)',
            '横向缩小 (Ctrl+-)': 'Уменьшить по горизонтали (Ctrl+-)',
            '纵向放大 (Alt+=)': 'Увеличить по вертикали (Alt+=)',
            '纵向缩小 (Alt+-)': 'Уменьшить по вертикали (Alt+-)',
            '重置缩放 (Ctrl+0)': 'Сбросить масштаб (Ctrl+0)'
        },
        'de-DE': {
            '横向放大 (Ctrl+=)': 'Horizontal vergrößern (Ctrl+=)',
            '横向缩小 (Ctrl+-)': 'Horizontal verkleinern (Ctrl+-)',
            '纵向放大 (Alt+=)': 'Vertikal vergrößern (Alt+=)',
            '纵向缩小 (Alt+-)': 'Vertikal verkleinern (Alt+-)',
            '重置缩放 (Ctrl+0)': 'Zoom zurücksetzen (Ctrl+0)'
        },
        'fr-FR': {
            '横向放大 (Ctrl+=)': 'Agrandir horizontalement (Ctrl+=)',
            '横向缩小 (Ctrl+-)': 'Réduire horizontalement (Ctrl+-)',
            '纵向放大 (Alt+=)': 'Agrandir verticalement (Alt+=)',
            '纵向缩小 (Alt+-)': 'Réduire verticalement (Alt+-)',
            '重置缩放 (Ctrl+0)': 'Réinitialiser le zoom (Ctrl+0)'
        }
    };
    for (_nl in _segZoomI18n) {
        if (Object.prototype.hasOwnProperty.call(_segZoomI18n, _nl)) Object.assign(UI_TEXT[_nl], _segZoomI18n[_nl]);
    }

    // ============ 多轨片段编辑补充词条 ============
    var _segMoreI18n = {
        'en-US': { '合并片段': 'Merge segments', '导出片段为 NBS': 'Export segment as NBS' },
        'ja-JP': { '合并片段': 'セグメントを結合', '导出片段为 NBS': 'セグメントを NBS として書き出す' },
        'ko-KR': { '合并片段': '세그먼트 병합', '导出片段为 NBS': '세그먼트를 NBS로 내보내기' },
        'pt-BR': { '合并片段': 'Mesclar segmentos', '导出片段为 NBS': 'Exportar segmento como NBS' },
        'id-ID': { '合并片段': 'Gabungkan segmen', '导出片段为 NBS': 'Ekspor segmen sebagai NBS' },
        'es-ES': { '合并片段': 'Combinar segmentos', '导出片段为 NBS': 'Exportar segmento como NBS' },
        'ru-RU': { '合并片段': 'Объединить фрагменты', '导出片段为 NBS': 'Экспортировать фрагмент как NBS' },
        'de-DE': { '合并片段': 'Segmente zusammenführen', '导出片段为 NBS': 'Segment als NBS exportieren' },
        'fr-FR': { '合并片段': 'Fusionner les segments', '导出片段为 NBS': 'Exporter le segment en NBS' }
    };
    for (_nl in _segMoreI18n) {
        if (Object.prototype.hasOwnProperty.call(_segMoreI18n, _nl)) Object.assign(UI_TEXT[_nl], _segMoreI18n[_nl]);
    }

    // ============ 多文件标签页 / 批量导出 词条 (9 种非中文语言) ============
    var _tabsI18n = {
        'en-US': {
            '标签页': 'Tabs', '新建标签页': 'New tab', '全部标签页': 'All tabs',
            '保存当前文件': 'Save current file', '保存全部文件': 'Save all files',
            '批量导出…': 'Batch export…', '批量导出': 'Batch export',
            '将导出全部标签页（共': 'This will export all tabs (total',
            '个文件': 'files',
            '打包为一个 ZIP 下载（推荐，避免同时下载多个文件）': 'Download as a single ZIP (recommended, avoids multiple downloads)',
            '逐个下载（每个文件单独下载）': 'Download one by one (each file separately)',
            'ZIP 内每个文件为 <歌曲名>.nbs；含歌词或片段分割时会附带对应的 json 文件。': 'Each file inside the ZIP is <song name>.nbs; matching json files are included when lyrics or segment splits exist.',
            '分割 (Ctrl+B)': 'Split (Ctrl+B)', '左剪裁 (Q)': 'Trim left (Q)', '右剪裁 (E)': 'Trim right (E)',
            '复制片段 (Ctrl+C)': 'Copy segment (Ctrl+C)', '粘贴片段 (Ctrl+V)': 'Paste segment (Ctrl+V)',
            '删除片段 (Delete)': 'Delete segment (Delete)', '合并全部片段': 'Merge all segments',
            '退出片段编辑': 'Exit segment editing'
        },
        'ja-JP': {
            '标签页': 'タブ', '新建标签页': '新しいタブ', '全部标签页': 'すべてのタブ',
            '保存当前文件': '現在のファイルを保存', '保存全部文件': 'すべてのファイルを保存',
            '批量导出…': '一括書き出し…', '批量导出': '一括書き出し',
            '将导出全部标签页（共': 'すべてのタブを書き出します（合計',
            '个文件': 'ファイル）',
            '打包为一个 ZIP 下载（推荐，避免同时下载多个文件）': '1 つの ZIP でダウンロード（推奨・複数ファイルの同時ダウンロードを回避）',
            '逐个下载（每个文件单独下载）': '1 つずつダウンロード（各ファイルを個別に）',
            'ZIP 内每个文件为 <歌曲名>.nbs；含歌词或片段分割时会附带对应的 json 文件。': 'ZIP 内の各ファイルは <曲名>.nbs です。歌詞やセグメント分割がある場合は対応する json も含まれます。',
            '分割 (Ctrl+B)': '分割 (Ctrl+B)', '左剪裁 (Q)': '左トリム (Q)', '右剪裁 (E)': '右トリム (E)',
            '复制片段 (Ctrl+C)': 'セグメントをコピー (Ctrl+C)', '粘贴片段 (Ctrl+V)': 'セグメントを貼り付け (Ctrl+V)',
            '删除片段 (Delete)': 'セグメントを削除 (Delete)', '合并全部片段': 'すべてのセグメントを結合',
            '退出片段编辑': 'セグメント編集を終了'
        },
        'ko-KR': {
            '标签页': '탭', '新建标签页': '새 탭', '全部标签页': '모든 탭',
            '保存当前文件': '현재 파일 저장', '保存全部文件': '모든 파일 저장',
            '批量导出…': '일괄 내보내기…', '批量导出': '일괄 내보내기',
            '将导出全部标签页（共': '모든 탭을 내보냅니다 (총',
            '个文件': '개 파일)',
            '打包为一个 ZIP 下载（推荐，避免同时下载多个文件）': '하나의 ZIP으로 다운로드 (권장, 여러 파일 동시 다운로드 방지)',
            '逐个下载（每个文件单独下载）': '하나씩 다운로드 (각 파일 개별)',
            'ZIP 内每个文件为 <歌曲名>.nbs；含歌词或片段分割时会附带对应的 json 文件。': 'ZIP 내 각 파일은 <곡명>.nbs입니다. 가사나 세그먼트 분할이 있으면 해당 json도 포함됩니다.',
            '分割 (Ctrl+B)': '분할 (Ctrl+B)', '左剪裁 (Q)': '왼쪽 자르기 (Q)', '右剪裁 (E)': '오른쪽 자르기 (E)',
            '复制片段 (Ctrl+C)': '세그먼트 복사 (Ctrl+C)', '粘贴片段 (Ctrl+V)': '세그먼트 붙여넣기 (Ctrl+V)',
            '删除片段 (Delete)': '세그먼트 삭제 (Delete)', '合并全部片段': '모든 세그먼트 병합',
            '退出片段编辑': '세그먼트 편집 종료'
        },
        'pt-BR': {
            '标签页': 'Abas', '新建标签页': 'Nova aba', '全部标签页': 'Todas as abas',
            '保存当前文件': 'Salvar arquivo atual', '保存全部文件': 'Salvar todos os arquivos',
            '批量导出…': 'Exportação em lote…', '批量导出': 'Exportação em lote',
            '将导出全部标签页（共': 'Serão exportadas todas as abas (total',
            '个文件': 'arquivos)',
            '打包为一个 ZIP 下载（推荐，避免同时下载多个文件）': 'Baixar como um único ZIP (recomendado, evita vários downloads)',
            '逐个下载（每个文件单独下载）': 'Baixar um por um (cada arquivo separadamente)',
            'ZIP 内每个文件为 <歌曲名>.nbs；含歌词或片段分割时会附带对应的 json 文件。': 'Cada arquivo no ZIP é <nome da música>.nbs; arquivos json correspondentes são incluídos quando há letras ou divisões de segmentos.',
            '分割 (Ctrl+B)': 'Dividir (Ctrl+B)', '左剪裁 (Q)': 'Cortar à esquerda (Q)', '右剪裁 (E)': 'Cortar à direita (E)',
            '复制片段 (Ctrl+C)': 'Copiar segmento (Ctrl+C)', '粘贴片段 (Ctrl+V)': 'Colar segmento (Ctrl+V)',
            '删除片段 (Delete)': 'Excluir segmento (Delete)', '合并全部片段': 'Mesclar todos os segmentos',
            '退出片段编辑': 'Sair da edição de segmentos'
        },
        'id-ID': {
            '标签页': 'Tab', '新建标签页': 'Tab baru', '全部标签页': 'Semua tab',
            '保存当前文件': 'Simpan file saat ini', '保存全部文件': 'Simpan semua file',
            '批量导出…': 'Ekspor batch…', '批量导出': 'Ekspor batch',
            '将导出全部标签页（共': 'Semua tab akan diekspor (total',
            '个文件': 'file)',
            '打包为一个 ZIP 下载（推荐，避免同时下载多个文件）': 'Unduh sebagai satu ZIP (disarankan, hindari banyak unduhan)',
            '逐个下载（每个文件单独下载）': 'Unduh satu per satu (setiap file terpisah)',
            'ZIP 内每个文件为 <歌曲名>.nbs；含歌词或片段分割时会附带对应的 json 文件。': 'Setiap file dalam ZIP adalah <nama lagu>.nbs; file json terkait disertakan jika ada lirik atau pemisahan segmen.',
            '分割 (Ctrl+B)': 'Pisahkan (Ctrl+B)', '左剪裁 (Q)': 'Pangkas kiri (Q)', '右剪裁 (E)': 'Pangkas kanan (E)',
            '复制片段 (Ctrl+C)': 'Salin segmen (Ctrl+C)', '粘贴片段 (Ctrl+V)': 'Tempel segmen (Ctrl+V)',
            '删除片段 (Delete)': 'Hapus segmen (Delete)', '合并全部片段': 'Gabungkan semua segmen',
            '退出片段编辑': 'Keluar dari pengeditan segmen'
        },
        'es-ES': {
            '标签页': 'Pestañas', '新建标签页': 'Nueva pestaña', '全部标签页': 'Todas las pestañas',
            '保存当前文件': 'Guardar archivo actual', '保存全部文件': 'Guardar todos los archivos',
            '批量导出…': 'Exportación por lotes…', '批量导出': 'Exportación por lotes',
            '将导出全部标签页（共': 'Se exportarán todas las pestañas (total',
            '个文件': 'archivos)',
            '打包为一个 ZIP 下载（推荐，避免同时下载多个文件）': 'Descargar como un solo ZIP (recomendado, evita varias descargas)',
            '逐个下载（每个文件单独下载）': 'Descargar uno por uno (cada archivo por separado)',
            'ZIP 内每个文件为 <歌曲名>.nbs；含歌词或片段分割时会附带对应的 json 文件。': 'Cada archivo del ZIP es <nombre de la canción>.nbs; se incluyen los json correspondientes si hay letras o divisiones de segmentos.',
            '分割 (Ctrl+B)': 'Dividir (Ctrl+B)', '左剪裁 (Q)': 'Recortar izquierda (Q)', '右剪裁 (E)': 'Recortar derecha (E)',
            '复制片段 (Ctrl+C)': 'Copiar segmento (Ctrl+C)', '粘贴片段 (Ctrl+V)': 'Pegar segmento (Ctrl+V)',
            '删除片段 (Delete)': 'Eliminar segmento (Delete)', '合并全部片段': 'Unir todos los segmentos',
            '退出片段编辑': 'Salir de la edición de segmentos'
        },
        'ru-RU': {
            '标签页': 'Вкладки', '新建标签页': 'Новая вкладка', '全部标签页': 'Все вкладки',
            '保存当前文件': 'Сохранить текущий файл', '保存全部文件': 'Сохранить все файлы',
            '批量导出…': 'Пакетный экспорт…', '批量导出': 'Пакетный экспорт',
            '将导出全部标签页（共': 'Будут экспортированы все вкладки (всего',
            '个文件': 'файлов)',
            '打包为一个 ZIP 下载（推荐，避免同时下载多个文件）': 'Скачать одним ZIP (рекомендуется, без множественных загрузок)',
            '逐个下载（每个文件单独下载）': 'Скачивать по одному (каждый файл отдельно)',
            'ZIP 内每个文件为 <歌曲名>.nbs；含歌词或片段分割时会附带对应的 json 文件。': 'Каждый файл в ZIP — <название песни>.nbs; при наличии текста или разбиения на фрагменты прилагаются соответствующие json.',
            '分割 (Ctrl+B)': 'Разделить (Ctrl+B)', '左剪裁 (Q)': 'Обрезать слева (Q)', '右剪裁 (E)': 'Обрезать справа (E)',
            '复制片段 (Ctrl+C)': 'Копировать фрагмент (Ctrl+C)', '粘贴片段 (Ctrl+V)': 'Вставить фрагмент (Ctrl+V)',
            '删除片段 (Delete)': 'Удалить фрагмент (Delete)', '合并全部片段': 'Объединить все фрагменты',
            '退出片段编辑': 'Выйти из редактирования фрагментов'
        },
        'de-DE': {
            '标签页': 'Tabs', '新建标签页': 'Neuer Tab', '全部标签页': 'Alle Tabs',
            '保存当前文件': 'Aktuelle Datei speichern', '保存全部文件': 'Alle Dateien speichern',
            '批量导出…': 'Stapelexport…', '批量导出': 'Stapelexport',
            '将导出全部标签页（共': 'Alle Tabs werden exportiert (insgesamt',
            '个文件': 'Dateien)',
            '打包为一个 ZIP 下载（推荐，避免同时下载多个文件）': 'Als einzelne ZIP herunterladen (empfohlen, vermeidet mehrere Downloads)',
            '逐个下载（每个文件单独下载）': 'Einzeln herunterladen (jede Datei separat)',
            'ZIP 内每个文件为 <歌曲名>.nbs；含歌词或片段分割时会附带对应的 json 文件。': 'Jede Datei in der ZIP ist <Songname>.nbs; passende json-Dateien werden bei Liedtexten oder Segmentteilungen beigefügt.',
            '分割 (Ctrl+B)': 'Teilen (Ctrl+B)', '左剪裁 (Q)': 'Links trimmen (Q)', '右剪裁 (E)': 'Rechts trimmen (E)',
            '复制片段 (Ctrl+C)': 'Segment kopieren (Ctrl+C)', '粘贴片段 (Ctrl+V)': 'Segment einfügen (Ctrl+V)',
            '删除片段 (Delete)': 'Segment löschen (Delete)', '合并全部片段': 'Alle Segmente zusammenfügen',
            '退出片段编辑': 'Segmentbearbeitung beenden'
        },
        'fr-FR': {
            '标签页': 'Onglets', '新建标签页': 'Nouvel onglet', '全部标签页': 'Tous les onglets',
            '保存当前文件': 'Enregistrer le fichier actuel', '保存全部文件': 'Enregistrer tous les fichiers',
            '批量导出…': 'Export par lots…', '批量导出': 'Export par lots',
            '将导出全部标签页（共': 'Tous les onglets vont être exportés (total',
            '个文件': 'fichiers)',
            '打包为一个 ZIP 下载（推荐，避免同时下载多个文件）': 'Télécharger en un seul ZIP (recommandé, évite plusieurs téléchargements)',
            '逐个下载（每个文件单独下载）': 'Télécharger un par un (chaque fichier séparément)',
            'ZIP 内每个文件为 <歌曲名>.nbs；含歌词或片段分割时会附带对应的 json 文件。': 'Chaque fichier du ZIP est <nom du morceau>.nbs ; les json correspondants sont inclus en cas de paroles ou de découpage en segments.',
            '分割 (Ctrl+B)': 'Diviser (Ctrl+B)', '左剪裁 (Q)': 'Rogner à gauche (Q)', '右剪裁 (E)': 'Rogner à droite (E)',
            '复制片段 (Ctrl+C)': 'Copier le segment (Ctrl+C)', '粘贴片段 (Ctrl+V)': 'Coller le segment (Ctrl+V)',
            '删除片段 (Delete)': 'Supprimer le segment (Delete)', '合并全部片段': 'Fusionner tous les segments',
            '退出片段编辑': 'Quitter l’édition de segments'
        }
    };
    for (_nl in _tabsI18n) {
        if (Object.prototype.hasOwnProperty.call(_tabsI18n, _nl)) Object.assign(UI_TEXT[_nl], _tabsI18n[_nl]);
    }

    // ============ 查找/替换面板「悬浮选择器」词条 (9 种非中文语言) ============
    var _findPickerI18n = {
        'en-US': {
            '查找条件': 'Search criteria', '选择音色': 'Select timbre', '选择音调': 'Select pitch',
            '起点': 'From', '终点': 'To', '不限': 'No limit', '不变': 'Unchanged',
            '清空条件': 'Clear criteria', '全部': 'All'
        },
        'ja-JP': {
            '查找条件': '検索条件', '选择音色': '音色を選択', '选择音调': '音程を選択',
            '起点': '開始', '终点': '終了', '不限': '指定なし', '不变': '変更なし',
            '清空条件': '条件をクリア', '全部': 'すべて'
        },
        'ko-KR': {
            '查找条件': '검색 조건', '选择音色': '음색 선택', '选择音调': '음높이 선택',
            '起点': '시작', '终点': '끝', '不限': '제한 없음', '不变': '변경 안 함',
            '清空条件': '조건 지우기', '全部': '모두'
        },
        'es-ES': {
            '查找条件': 'Criterios de búsqueda', '选择音色': 'Seleccionar timbre', '选择音调': 'Seleccionar tono',
            '起点': 'Inicio', '终点': 'Fin', '不限': 'Sin límite', '不变': 'Sin cambios',
            '清空条件': 'Borrar criterios', '全部': 'Todo'
        },
        'pt-BR': {
            '查找条件': 'Critérios de busca', '选择音色': 'Selecionar timbre', '选择音调': 'Selecionar tom',
            '起点': 'Início', '终点': 'Fim', '不限': 'Sem limite', '不变': 'Inalterado',
            '清空条件': 'Limpar critérios', '全部': 'Tudo'
        },
        'ru-RU': {
            '查找条件': 'Условия поиска', '选择音色': 'Выбрать тембр', '选择音调': 'Выбрать высоту',
            '起点': 'Начало', '终点': 'Конец', '不限': 'Без ограничений', '不变': 'Без изменений',
            '清空条件': 'Очистить условия', '全部': 'Всё'
        },
        'de-DE': {
            '查找条件': 'Suchkriterien', '选择音色': 'Klangfarbe wählen', '选择音调': 'Tonhöhe wählen',
            '起点': 'Von', '终点': 'Bis', '不限': 'Keine Einschränkung', '不变': 'Unverändert',
            '清空条件': 'Kriterien löschen', '全部': 'Alle'
        },
        'fr-FR': {
            '查找条件': 'Critères de recherche', '选择音色': 'Choisir le timbre', '选择音调': 'Choisir la hauteur',
            '起点': 'Début', '终点': 'Fin', '不限': 'Sans limite', '不变': 'Inchangé',
            '清空条件': 'Effacer les critères', '全部': 'Tout'
        },
        'id-ID': {
            '查找条件': 'Kriteria pencarian', '选择音色': 'Pilih timbre', '选择音调': 'Pilih nada',
            '起点': 'Awal', '终点': 'Akhir', '不限': 'Tanpa batas', '不变': 'Tidak diubah',
            '清空条件': 'Hapus kriteria', '全部': 'Semua'
        }
    };
    for (_nl in _findPickerI18n) {
        if (Object.prototype.hasOwnProperty.call(_findPickerI18n, _nl)) Object.assign(UI_TEXT[_nl], _findPickerI18n[_nl]);
    }

    // 查找/替换面板既有文案补全 (此前仅 en-US 有词条, 其余 8 语言会回退英文)
    var _findPanelI18n = {
        'en-US': {
            '查找': 'Find', '替换': 'Replace', '单个': 'Single', '范围': 'Range', '数值': 'Value',
            '结果': 'Results', '全部选择': 'Select all', '替换为': 'Replace with',
            '替换当前': 'Replace current', '全部替换': 'Replace all'
        },
        'ja-JP': {
            '查找': '検索', '替换': '置換', '单个': '単一', '范围': '範囲', '数值': '数値',
            '结果': '結果', '全部选择': 'すべて選択', '替换为': '置換後',
            '替换当前': '現在を置換', '全部替换': 'すべて置換'
        },
        'ko-KR': {
            '查找': '찾기', '替换': '바꾸기', '单个': '단일', '范围': '범위', '数值': '값',
            '结果': '결과', '全部选择': '모두 선택', '替换为': '다음으로 바꾸기',
            '替换当前': '현재 바꾸기', '全部替换': '모두 바꾸기'
        },
        'es-ES': {
            '查找': 'Buscar', '替换': 'Reemplazar', '单个': 'Único', '范围': 'Rango', '数值': 'Valor',
            '结果': 'Resultados', '全部选择': 'Seleccionar todo', '替换为': 'Reemplazar por',
            '替换当前': 'Reemplazar actual', '全部替换': 'Reemplazar todo'
        },
        'pt-BR': {
            '查找': 'Buscar', '替换': 'Substituir', '单个': 'Único', '范围': 'Intervalo', '数值': 'Valor',
            '结果': 'Resultados', '全部选择': 'Selecionar tudo', '替换为': 'Substituir por',
            '替换当前': 'Substituir atual', '全部替换': 'Substituir tudo'
        },
        'ru-RU': {
            '查找': 'Поиск', '替换': 'Заменить', '单个': 'Один', '范围': 'Диапазон', '数值': 'Значение',
            '结果': 'Результаты', '全部选择': 'Выбрать всё', '替换为': 'Заменить на',
            '替换当前': 'Заменить текущий', '全部替换': 'Заменить всё'
        },
        'de-DE': {
            '查找': 'Suchen', '替换': 'Ersetzen', '单个': 'Einzeln', '范围': 'Bereich', '数值': 'Wert',
            '结果': 'Ergebnisse', '全部选择': 'Alle auswählen', '替换为': 'Ersetzen durch',
            '替换当前': 'Aktuelles ersetzen', '全部替换': 'Alle ersetzen'
        },
        'fr-FR': {
            '查找': 'Rechercher', '替换': 'Remplacer', '单个': 'Unique', '范围': 'Plage', '数值': 'Valeur',
            '结果': 'Résultats', '全部选择': 'Tout sélectionner', '替换为': 'Remplacer par',
            '替换当前': 'Remplacer l’actuel', '全部替换': 'Tout remplacer'
        },
        'id-ID': {
            '查找': 'Cari', '替换': 'Ganti', '单个': 'Tunggal', '范围': 'Rentang', '数值': 'Nilai',
            '结果': 'Hasil', '全部选择': 'Pilih semua', '替换为': 'Ganti dengan',
            '替换当前': 'Ganti saat ini', '全部替换': 'Ganti semua'
        }
    };
    for (_nl in _findPanelI18n) {
        if (Object.prototype.hasOwnProperty.call(_findPanelI18n, _nl)) Object.assign(UI_TEXT[_nl], _findPanelI18n[_nl]);
    }

    // ============ 欢迎引导界面词条 (9 种非中文语言) ============
    var _welcomeI18n = {
        'en-US': {
            '版本': 'Version', '已为最新版本！': 'You are up to date!',
            '一个开源的 Minecraft 音乐制作软件': 'An open-source Minecraft music creation software',
            '关注 MiauNoteBlock：': 'Follow MiauNoteBlock:', '反馈邮箱': 'Feedback email',
            '要做什么？': 'What would you like to do?', '创建歌曲': 'Create a song',
            '打开歌曲': 'Open a song', '最近歌曲：': 'Recent songs:',
            '从 MIDI 文件生成': 'Create from a MIDI file', '打开上一次的项目': 'Open the last project',
            '进入编辑器': 'Enter the editor', '欢迎使用 MiauNoteBlock': 'Welcome to MiauNoteBlock',
            '刚刚': 'just now', '分钟前': 'minutes ago', '小时前': 'hours ago', '天前': 'days ago',
            '周前': 'weeks ago', '个月前': 'months ago', '年前': 'years ago',
            '暂无记录': 'No record', '暂无最近打开的项目': 'No recently opened projects',
            '暂无可恢复的项目': 'No project to restore', '新建歌曲': 'New song',
            '检测到上一次的编辑内容，新建歌曲会将其清空且无法恢复。是否继续？': 'A previous editing session was found. Creating a new song will erase it permanently. Continue?',
            '本地存储空间不足，自动保存未成功。请及时「导出 NBS」备份当前作品。': 'Not enough local storage space, autosave failed. Please use "Export NBS" to back up your work.',
            '自动保存失败': 'Autosave failed',
            '红石音乐社区': 'Redstone Music Community', '前往 bbs.webnbs.com': 'Go to bbs.webnbs.com',
            '本地数据已被清理': 'Local data has been cleared'
        },
        'ja-JP': {
            '版本': 'バージョン', '已为最新版本！': '最新バージョンです！',
            '一个开源的 Minecraft 音乐制作软件': 'オープンソースの Minecraft 音楽制作ソフト',
            '关注 MiauNoteBlock：': 'MiauNoteBlock をフォロー:', '反馈邮箱': 'フィードバック',
            '要做什么？': '何をしますか？', '创建歌曲': '曲を新規作成',
            '打开歌曲': '曲を開く', '最近歌曲：': '最近の曲:',
            '从 MIDI 文件生成': 'MIDI ファイルから作成', '打开上一次的项目': '前回のプロジェクトを開く',
            '进入编辑器': 'エディターへ', '欢迎使用 MiauNoteBlock': 'MiauNoteBlock へようこそ',
            '刚刚': 'たった今', '分钟前': '分前', '小时前': '時間前', '天前': '日前',
            '周前': '週間前', '个月前': 'か月前', '年前': '年前',
            '暂无记录': '記録なし', '暂无最近打开的项目': '最近開いたプロジェクトはありません',
            '暂无可恢复的项目': '復元できるプロジェクトがありません', '新建歌曲': '新規作成',
            '检测到上一次的编辑内容，新建歌曲会将其清空且无法恢复。是否继续？': '前回の編集内容が見つかりました。新規作成すると消去され復元できません。続行しますか？',
            '本地存储空间不足，自动保存未成功。请及时「导出 NBS」备份当前作品。': 'ローカル保存領域が不足し、自動保存に失敗しました。「NBS を書き出す」でバックアップしてください。',
            '自动保存失败': '自動保存に失敗',
            '红石音乐社区': 'レッドストーン音楽コミュニティ', '前往 bbs.webnbs.com': 'bbs.webnbs.com へ',
            '本地数据已被清理': 'ローカルデータは削除されました'
        },
        'ko-KR': {
            '版本': '버전', '已为最新版本！': '최신 버전입니다!',
            '一个开源的 Minecraft 音乐制作软件': '오픈 소스 Minecraft 음악 제작 소프트웨어',
            '关注 MiauNoteBlock：': 'MiauNoteBlock 팔로우:', '反馈邮箱': '피드백 이메일',
            '要做什么？': '무엇을 하시겠습니까?', '创建歌曲': '곡 만들기',
            '打开歌曲': '곡 열기', '最近歌曲：': '최근 곡:',
            '从 MIDI 文件生成': 'MIDI 파일로 만들기', '打开上一次的项目': '이전 프로젝트 열기',
            '进入编辑器': '편집기로 이동', '欢迎使用 MiauNoteBlock': 'MiauNoteBlock에 오신 것을 환영합니다',
            '刚刚': '방금', '分钟前': '분 전', '小时前': '시간 전', '天前': '일 전',
            '周前': '주 전', '个月前': '개월 전', '年前': '년 전',
            '暂无记录': '기록 없음', '暂无最近打开的项目': '최근에 연 프로젝트가 없습니다',
            '暂无可恢复的项目': '복원할 프로젝트가 없습니다', '新建歌曲': '새 곡', '音符': '음표',
            '检测到上一次的编辑内容，新建歌曲会将其清空且无法恢复。是否继续？': '이전 편집 내용이 있습니다. 새 곡을 만들면 삭제되며 복구할 수 없습니다. 계속하시겠습니까?',
            '本地存储空间不足，自动保存未成功。请及时「导出 NBS」备份当前作品。': '로컬 저장 공간이 부족하여 자동 저장에 실패했습니다. "NBS 내보내기"로 백업하세요.',
            '自动保存失败': '자동 저장 실패',
            '红石音乐社区': '레드스톤 음악 커뮤니티', '前往 bbs.webnbs.com': 'bbs.webnbs.com 방문',
            '本地数据已被清理': '로컬 데이터가 삭제되었습니다'
        },
        'es-ES': {
            '版本': 'Versión', '已为最新版本！': '¡Está actualizado!',
            '一个开源的 Minecraft 音乐制作软件': 'Un software libre de creación musical para Minecraft',
            '关注 MiauNoteBlock：': 'Sigue a MiauNoteBlock:', '反馈邮箱': 'Correo de contacto',
            '要做什么？': '¿Qué quieres hacer?', '创建歌曲': 'Crear una canción',
            '打开歌曲': 'Abrir una canción', '最近歌曲：': 'Canciones recientes:',
            '从 MIDI 文件生成': 'Crear desde un archivo MIDI', '打开上一次的项目': 'Abrir el último proyecto',
            '进入编辑器': 'Entrar al editor', '欢迎使用 MiauNoteBlock': 'Bienvenido a MiauNoteBlock',
            '刚刚': 'ahora mismo', '分钟前': 'minutos atrás', '小时前': 'horas atrás', '天前': 'días atrás',
            '周前': 'semanas atrás', '个月前': 'meses atrás', '年前': 'años atrás',
            '暂无记录': 'Sin registros', '暂无最近打开的项目': 'No hay proyectos recientes',
            '暂无可恢复的项目': 'No hay proyectos que restaurar', '新建歌曲': 'Nueva canción', '音符': 'Notas',
            '检测到上一次的编辑内容，新建歌曲会将其清空且无法恢复。是否继续？': 'Se encontró una edición anterior. Crear una canción nueva la borrará de forma permanente. ¿Continuar?',
            '本地存储空间不足，自动保存未成功。请及时「导出 NBS」备份当前作品。': 'Espacio de almacenamiento insuficiente, el autoguardado falló. Usa "Exportar NBS" para respaldar tu trabajo.',
            '自动保存失败': 'Error de autoguardado',
            '红石音乐社区': 'Comunidad de música Redstone', '前往 bbs.webnbs.com': 'Ir a bbs.webnbs.com',
            '本地数据已被清理': 'Los datos locales se han borrado'
        },
        'pt-BR': {
            '版本': 'Versão', '已为最新版本！': 'Você está atualizado!',
            '一个开源的 Minecraft 音乐制作软件': 'Um software livre de criação musical para Minecraft',
            '关注 MiauNoteBlock：': 'Siga o MiauNoteBlock:', '反馈邮箱': 'E-mail de contato',
            '要做什么？': 'O que você quer fazer?', '创建歌曲': 'Criar uma música',
            '打开歌曲': 'Abrir uma música', '最近歌曲：': 'Músicas recentes:',
            '从 MIDI 文件生成': 'Criar a partir de arquivo MIDI', '打开上一次的项目': 'Abrir o último projeto',
            '进入编辑器': 'Entrar no editor', '欢迎使用 MiauNoteBlock': 'Bem-vindo ao MiauNoteBlock',
            '刚刚': 'agora mesmo', '分钟前': 'minutos atrás', '小时前': 'horas atrás', '天前': 'dias atrás',
            '周前': 'semanas atrás', '个月前': 'meses atrás', '年前': 'anos atrás',
            '暂无记录': 'Sem registros', '暂无最近打开的项目': 'Nenhum projeto recente',
            '暂无可恢复的项目': 'Nenhum projeto para restaurar', '新建歌曲': 'Nova música',
            '检测到上一次的编辑内容，新建歌曲会将其清空且无法恢复。是否继续？': 'Uma edição anterior foi encontrada. Criar uma nova música irá apagá-la permanentemente. Continuar?',
            '本地存储空间不足，自动保存未成功。请及时「导出 NBS」备份当前作品。': 'Espaço de armazenamento local insuficiente, o salvamento automático falhou. Use "Exportar NBS" para fazer backup.',
            '自动保存失败': 'Falha no salvamento automático',
            '红石音乐社区': 'Comunidade de música Redstone', '前往 bbs.webnbs.com': 'Ir para bbs.webnbs.com',
            '本地数据已被清理': 'Os dados locais foram apagados'
        },
        'ru-RU': {
            '版本': 'Версия', '已为最新版本！': 'Установлена последняя версия!',
            '一个开源的 Minecraft 音乐制作软件': 'Открытое ПО для создания музыки в Minecraft',
            '关注 MiauNoteBlock：': 'Подписаться на MiauNoteBlock:', '反馈邮箱': 'Эл. почта для отзывов',
            '要做什么？': 'Что сделать?', '创建歌曲': 'Создать песню',
            '打开歌曲': 'Открыть песню', '最近歌曲：': 'Недавние песни:',
            '从 MIDI 文件生成': 'Создать из MIDI-файла', '打开上一次的项目': 'Открыть последний проект',
            '进入编辑器': 'В редактор', '欢迎使用 MiauNoteBlock': 'Добро пожаловать в MiauNoteBlock',
            '刚刚': 'только что', '分钟前': 'мин. назад', '小时前': 'ч. назад', '天前': 'дн. назад',
            '周前': 'нед. назад', '个月前': 'мес. назад', '年前': 'г. назад',
            '暂无记录': 'Нет записей', '暂无最近打开的项目': 'Нет недавних проектов',
            '暂无可恢复的项目': 'Нет проектов для восстановления', '新建歌曲': 'Новая песня', '音符': 'Ноты',
            '检测到上一次的编辑内容，新建歌曲会将其清空且无法恢复。是否继续？': 'Обнаружены прежние изменения. Создание новой песни безвозвратно их удалит. Продолжить?',
            '本地存储空间不足，自动保存未成功。请及时「导出 NBS」备份当前作品。': 'Недостаточно места в локальном хранилище, автосохранение не удалось. Используйте «Экспорт NBS» для резервной копии.',
            '自动保存失败': 'Автосохранение не удалось',
            '红石音乐社区': 'Сообщество музыки Redstone', '前往 bbs.webnbs.com': 'Перейти на bbs.webnbs.com',
            '本地数据已被清理': 'Локальные данные удалены'
        },
        'de-DE': {
            '版本': 'Version', '已为最新版本！': 'Sie sind auf dem neuesten Stand!',
            '一个开源的 Minecraft 音乐制作软件': 'Eine Open-Source-Musiksoftware für Minecraft',
            '关注 MiauNoteBlock：': 'MiauNoteBlock folgen:', '反馈邮箱': 'Feedback-E-Mail',
            '要做什么？': 'Was möchten Sie tun?', '创建歌曲': 'Song erstellen',
            '打开歌曲': 'Song öffnen', '最近歌曲：': 'Letzte Songs:',
            '从 MIDI 文件生成': 'Aus MIDI-Datei erstellen', '打开上一次的项目': 'Letztes Projekt öffnen',
            '进入编辑器': 'Zum Editor', '欢迎使用 MiauNoteBlock': 'Willkommen bei MiauNoteBlock',
            '刚刚': 'gerade eben', '分钟前': 'Minuten her', '小时前': 'Stunden her', '天前': 'Tage her',
            '周前': 'Wochen her', '个月前': 'Monate her', '年前': 'Jahre her',
            '暂无记录': 'Kein Eintrag', '暂无最近打开的项目': 'Keine zuletzt geöffneten Projekte',
            '暂无可恢复的项目': 'Kein Projekt zum Wiederherstellen', '新建歌曲': 'Neuer Song', '音符': 'Noten',
            '检测到上一次的编辑内容，新建歌曲会将其清空且无法恢复。是否继续？': 'Eine frühere Bearbeitung wurde gefunden. Ein neuer Song löscht sie endgültig. Fortfahren?',
            '本地存储空间不足，自动保存未成功。请及时「导出 NBS」备份当前作品。': 'Nicht genügend lokaler Speicherplatz, automatisches Speichern fehlgeschlagen. Bitte "NBS exportieren" zum Sichern nutzen.',
            '自动保存失败': 'Automatisches Speichern fehlgeschlagen',
            '红石音乐社区': 'Redstone-Musik-Community', '前往 bbs.webnbs.com': 'Zu bbs.webnbs.com',
            '本地数据已被清理': 'Lokale Daten wurden gelöscht'
        },
        'fr-FR': {
            '版本': 'Version', '已为最新版本！': 'Vous êtes à jour !',
            '一个开源的 Minecraft 音乐制作软件': 'Un logiciel libre de création musicale pour Minecraft',
            '关注 MiauNoteBlock：': 'Suivre MiauNoteBlock :', '反馈邮箱': 'E-mail de contact',
            '要做什么？': 'Que voulez-vous faire ?', '创建歌曲': 'Créer un morceau',
            '打开歌曲': 'Ouvrir un morceau', '最近歌曲：': 'Morceaux récents :',
            '从 MIDI 文件生成': 'Créer depuis un fichier MIDI', '打开上一次的项目': 'Ouvrir le dernier projet',
            '进入编辑器': 'Entrer dans l’éditeur', '欢迎使用 MiauNoteBlock': 'Bienvenue dans MiauNoteBlock',
            '刚刚': 'à l’instant', '分钟前': 'minutes', '小时前': 'heures', '天前': 'jours',
            '周前': 'semaines', '个月前': 'mois', '年前': 'ans',
            '暂无记录': 'Aucun enregistrement', '暂无最近打开的项目': 'Aucun projet récent',
            '暂无可恢复的项目': 'Aucun projet à restaurer', '新建歌曲': 'Nouveau morceau', '音符': 'Notes',
            '检测到上一次的编辑内容，新建歌曲会将其清空且无法恢复。是否继续？': 'Une édition précédente a été trouvée. Créer un nouveau morceau l’effacera définitivement. Continuer ?',
            '本地存储空间不足，自动保存未成功。请及时「导出 NBS」备份当前作品。': 'Espace de stockage local insuffisant, l’enregistrement automatique a échoué. Utilisez « Exporter NBS » pour sauvegarder.',
            '自动保存失败': 'Échec de l’enregistrement automatique',
            '红石音乐社区': 'Communauté musicale Redstone', '前往 bbs.webnbs.com': 'Aller sur bbs.webnbs.com',
            '本地数据已被清理': 'Les données locales ont été effacées'
        },
        'id-ID': {
            '版本': 'Versi', '已为最新版本！': 'Anda sudah versi terbaru!',
            '一个开源的 Minecraft 音乐制作软件': 'Perangkat lunak pembuat musik Minecraft sumber terbuka',
            '关注 MiauNoteBlock：': 'Ikuti MiauNoteBlock:', '反馈邮箱': 'Email masukan',
            '要做什么？': 'Mau melakukan apa?', '创建歌曲': 'Buat lagu',
            '打开歌曲': 'Buka lagu', '最近歌曲：': 'Lagu terbaru:',
            '从 MIDI 文件生成': 'Buat dari berkas MIDI', '打开上一次的项目': 'Buka proyek terakhir',
            '进入编辑器': 'Masuk ke editor', '欢迎使用 MiauNoteBlock': 'Selamat datang di MiauNoteBlock',
            '刚刚': 'baru saja', '分钟前': 'menit lalu', '小时前': 'jam lalu', '天前': 'hari lalu',
            '周前': 'minggu lalu', '个月前': 'bulan lalu', '年前': 'tahun lalu',
            '暂无记录': 'Tidak ada catatan', '暂无最近打开的项目': 'Tidak ada proyek terbaru',
            '暂无可恢复的项目': 'Tidak ada proyek untuk dipulihkan', '新建歌曲': 'Lagu baru',
            '检测到上一次的编辑内容，新建歌曲会将其清空且无法恢复。是否继续？': 'Ditemukan editan sebelumnya. Membuat lagu baru akan menghapusnya permanen. Lanjutkan?',
            '本地存储空间不足，自动保存未成功。请及时「导出 NBS」备份当前作品。': 'Ruang penyimpanan lokal tidak cukup, simpan otomatis gagal. Gunakan "Ekspor NBS" untuk mencadangkan.',
            '自动保存失败': 'Simpan otomatis gagal',
            '红石音乐社区': 'Komunitas musik Redstone', '前往 bbs.webnbs.com': 'Buka bbs.webnbs.com',
            '本地数据已被清理': 'Data lokal telah dihapus'
        }
    };
    for (_nl in _welcomeI18n) {
        if (Object.prototype.hasOwnProperty.call(_welcomeI18n, _nl)) Object.assign(UI_TEXT[_nl], _welcomeI18n[_nl]);
    }

    // ============ 本地缓存占用清理弹窗词条 (9 种非中文语言) ============
    var _storageCleanI18n = {
        'en-US': {
            '本地缓存占用提醒': 'Local cache usage',
            '本地缓存占用已超过 100 MB，可勾选下方内容进行清理，或选择忽略。': 'Local cache usage exceeds 100 MB. Select the items below to clean up, or ignore.',
            '历史歌曲数据': 'Saved song data', '自定义音色音频': 'Custom instrument audio',
            '清理后自定义音色会被移除，内置音色不受影响。': 'Custom instruments will be removed; built-in instruments are unaffected.',
            '音色库文件': 'SoundFont files',
            '清理后需要重新下载音色库，且可能导致 MIDI 音色不准确或丢失。': 'The SoundFont will need to be downloaded again, and MIDI playback may lose timbre accuracy.',
            '背景图片': 'Background image', '当前总占用': 'Total usage',
            '忽略': 'Ignore', '立即清理': 'Clean up now',
            '清理完成': 'Cleanup complete', '清理失败': 'Cleanup failed',
            '已清理所选内容。': 'Selected items have been cleaned up.',
            '清理过程中出现异常，请重试。': 'Something went wrong during cleanup. Please try again.',
            '已清理所选内容。部分内容需要刷新页面后才会生效，是否立即刷新？': 'Selected items have been cleaned up. Some changes take effect after reloading. Reload now?'
        },
        'ja-JP': {
            '本地缓存占用提醒': 'ローカルキャッシュの使用量',
            '本地缓存占用已超过 100 MB，可勾选下方内容进行清理，或选择忽略。': 'ローカルキャッシュが 100 MB を超えています。下の項目を選んで整理するか、無視してください。',
            '历史歌曲数据': '保存した曲のデータ', '自定义音色音频': 'カスタム音色の音声',
            '清理后自定义音色会被移除，内置音色不受影响。': '整理するとカスタム音色は削除されます。内蔵音色には影響しません。',
            '音色库文件': 'サウンドフォント',
            '清理后需要重新下载音色库，且可能导致 MIDI 音色不准确或丢失。': '整理するとサウンドフォントを再ダウンロードする必要があり、MIDI の音色が不正確または欠落する場合があります。',
            '背景图片': '背景画像', '当前总占用': '合計使用量',
            '忽略': '無視', '立即清理': '今すぐ整理',
            '清理完成': '整理完了', '清理失败': '整理に失敗',
            '已清理所选内容。': '選択した内容を整理しました。',
            '清理过程中出现异常，请重试。': '整理中にエラーが発生しました。もう一度お試しください。',
            '已清理所选内容。部分内容需要刷新页面后才会生效，是否立即刷新？': '選択した内容を整理しました。一部は再読み込み後に反映されます。今すぐ再読み込みしますか？'
        },
        'ko-KR': {
            '本地缓存占用提醒': '로컬 캐시 사용량',
            '本地缓存占用已超过 100 MB，可勾选下方内容进行清理，或选择忽略。': '로컬 캐시가 100 MB를 초과했습니다. 아래 항목을 선택해 정리하거나 무시하세요.',
            '历史歌曲数据': '저장된 곡 데이터', '自定义音色音频': '사용자 음색 오디오',
            '清理后自定义音色会被移除，内置音色不受影响。': '정리하면 사용자 음색이 제거됩니다. 내장 음색은 영향을 받지 않습니다.',
            '音色库文件': '사운드폰트 파일',
            '清理后需要重新下载音色库，且可能导致 MIDI 音色不准确或丢失。': '정리하면 사운드폰트를 다시 받아야 하며, MIDI 음색이 부정확해지거나 사라질 수 있습니다.',
            '背景图片': '배경 이미지', '当前总占用': '총 사용량',
            '忽略': '무시', '立即清理': '지금 정리',
            '清理完成': '정리 완료', '清理失败': '정리 실패',
            '已清理所选内容。': '선택한 항목을 정리했습니다.',
            '清理过程中出现异常，请重试。': '정리 중 오류가 발생했습니다. 다시 시도하세요.',
            '已清理所选内容。部分内容需要刷新页面后才会生效，是否立即刷新？': '선택한 항목을 정리했습니다. 일부는 새로고침 후 적용됩니다. 지금 새로고침할까요?'
        },
        'es-ES': {
            '本地缓存占用提醒': 'Uso de la caché local',
            '本地缓存占用已超过 100 MB，可勾选下方内容进行清理，或选择忽略。': 'La caché local supera los 100 MB. Marca los elementos de abajo para limpiarlos o ignora este aviso.',
            '历史歌曲数据': 'Datos de canciones guardadas', '自定义音色音频': 'Audio de timbres personalizados',
            '清理后自定义音色会被移除，内置音色不受影响。': 'Los timbres personalizados se eliminarán; los integrados no se ven afectados.',
            '音色库文件': 'Archivos de SoundFont',
            '清理后需要重新下载音色库，且可能导致 MIDI 音色不准确或丢失。': 'Habrá que volver a descargar el SoundFont y el timbre MIDI podría volverse impreciso o perderse.',
            '背景图片': 'Imagen de fondo', '当前总占用': 'Uso total',
            '忽略': 'Ignorar', '立即清理': 'Limpiar ahora',
            '清理完成': 'Limpieza completada', '清理失败': 'Error de limpieza',
            '已清理所选内容。': 'Se han limpiado los elementos seleccionados.',
            '清理过程中出现异常，请重试。': 'Ocurrió un error durante la limpieza. Inténtalo de nuevo.',
            '已清理所选内容。部分内容需要刷新页面后才会生效，是否立即刷新？': 'Se han limpiado los elementos seleccionados. Algunos cambios se aplican al recargar. ¿Recargar ahora?'
        },
        'pt-BR': {
            '本地缓存占用提醒': 'Uso do cache local',
            '本地缓存占用已超过 100 MB，可勾选下方内容进行清理，或选择忽略。': 'O cache local ultrapassou 100 MB. Marque os itens abaixo para limpar ou ignore.',
            '历史歌曲数据': 'Dados das músicas salvas', '自定义音色音频': 'Áudio de timbres personalizados',
            '清理后自定义音色会被移除，内置音色不受影响。': 'Os timbres personalizados serão removidos; os internos não são afetados.',
            '音色库文件': 'Arquivos de SoundFont',
            '清理后需要重新下载音色库，且可能导致 MIDI 音色不准确或丢失。': 'O SoundFont precisará ser baixado novamente e o timbre MIDI pode ficar impreciso ou se perder.',
            '背景图片': 'Imagem de fundo', '当前总占用': 'Uso total',
            '忽略': 'Ignorar', '立即清理': 'Limpar agora',
            '清理完成': 'Limpeza concluída', '清理失败': 'Falha na limpeza',
            '已清理所选内容。': 'Os itens selecionados foram limpos.',
            '清理过程中出现异常，请重试。': 'Ocorreu um erro durante a limpeza. Tente novamente.',
            '已清理所选内容。部分内容需要刷新页面后才会生效，是否立即刷新？': 'Os itens selecionados foram limpos. Algumas mudanças só valem após recarregar. Recarregar agora?'
        },
        'ru-RU': {
            '本地缓存占用提醒': 'Использование локального кеша',
            '本地缓存占用已超过 100 MB，可勾选下方内容进行清理，或选择忽略。': 'Локальный кеш превысил 100 МБ. Отметьте пункты ниже для очистки или пропустите.',
            '历史歌曲数据': 'Данные сохранённых песен', '自定义音色音频': 'Аудио пользовательских тембров',
            '清理后自定义音色会被移除，内置音色不受影响。': 'Пользовательские тембры будут удалены; встроенные не затрагиваются.',
            '音色库文件': 'Файлы SoundFont',
            '清理后需要重新下载音色库，且可能导致 MIDI 音色不准确或丢失。': 'SoundFont придётся скачать заново, а тембр MIDI может стать неточным или пропасть.',
            '背景图片': 'Фоновое изображение', '当前总占用': 'Всего занято',
            '忽略': 'Пропустить', '立即清理': 'Очистить сейчас',
            '清理完成': 'Очистка завершена', '清理失败': 'Ошибка очистки',
            '已清理所选内容。': 'Выбранные данные очищены.',
            '清理过程中出现异常，请重试。': 'Во время очистки произошла ошибка. Повторите попытку.',
            '已清理所选内容。部分内容需要刷新页面后才会生效，是否立即刷新？': 'Выбранные данные очищены. Часть изменений вступит в силу после перезагрузки. Перезагрузить сейчас?'
        },
        'de-DE': {
            '本地缓存占用提醒': 'Belegung des lokalen Caches',
            '本地缓存占用已超过 100 MB，可勾选下方内容进行清理，或选择忽略。': 'Der lokale Cache überschreitet 100 MB. Wählen Sie unten Einträge zum Aufräumen oder ignorieren Sie den Hinweis.',
            '历史歌曲数据': 'Gespeicherte Songdaten', '自定义音色音频': 'Audio eigener Klangfarben',
            '清理后自定义音色会被移除，内置音色不受影响。': 'Eigene Klangfarben werden entfernt; integrierte bleiben unberührt.',
            '音色库文件': 'SoundFont-Dateien',
            '清理后需要重新下载音色库，且可能导致 MIDI 音色不准确或丢失。': 'Das SoundFont muss erneut geladen werden; MIDI-Klangfarben können ungenau werden oder verloren gehen.',
            '背景图片': 'Hintergrundbild', '当前总占用': 'Gesamtbelegung',
            '忽略': 'Ignorieren', '立即清理': 'Jetzt aufräumen',
            '清理完成': 'Aufräumen abgeschlossen', '清理失败': 'Aufräumen fehlgeschlagen',
            '已清理所选内容。': 'Die ausgewählten Einträge wurden entfernt.',
            '清理过程中出现异常，请重试。': 'Beim Aufräumen ist ein Fehler aufgetreten. Bitte erneut versuchen.',
            '已清理所选内容。部分内容需要刷新页面后才会生效，是否立即刷新？': 'Die ausgewählten Einträge wurden entfernt. Einige Änderungen wirken erst nach dem Neuladen. Jetzt neu laden?'
        },
        'fr-FR': {
            '本地缓存占用提醒': 'Utilisation du cache local',
            '本地缓存占用已超过 100 MB，可勾选下方内容进行清理，或选择忽略。': 'Le cache local dépasse 100 Mo. Cochez les éléments ci-dessous pour les nettoyer, ou ignorez.',
            '历史歌曲数据': 'Données des morceaux enregistrés', '自定义音色音频': 'Audio des timbres personnalisés',
            '清理后自定义音色会被移除，内置音色不受影响。': 'Les timbres personnalisés seront supprimés ; les timbres intégrés ne sont pas affectés.',
            '音色库文件': 'Fichiers SoundFont',
            '清理后需要重新下载音色库，且可能导致 MIDI 音色不准确或丢失。': 'Le SoundFont devra être retéléchargé et le timbre MIDI peut devenir imprécis ou disparaître.',
            '背景图片': 'Image d’arrière-plan', '当前总占用': 'Utilisation totale',
            '忽略': 'Ignorer', '立即清理': 'Nettoyer maintenant',
            '清理完成': 'Nettoyage terminé', '清理失败': 'Échec du nettoyage',
            '已清理所选内容。': 'Les éléments sélectionnés ont été nettoyés.',
            '清理过程中出现异常，请重试。': 'Une erreur est survenue pendant le nettoyage. Veuillez réessayer.',
            '已清理所选内容。部分内容需要刷新页面后才会生效，是否立即刷新？': 'Les éléments sélectionnés ont été nettoyés. Certains changements s’appliquent après rechargement. Recharger maintenant ?'
        },
        'id-ID': {
            '本地缓存占用提醒': 'Penggunaan cache lokal',
            '本地缓存占用已超过 100 MB，可勾选下方内容进行清理，或选择忽略。': 'Cache lokal melebihi 100 MB. Centang item di bawah untuk dibersihkan, atau abaikan.',
            '历史歌曲数据': 'Data lagu tersimpan', '自定义音色音频': 'Audio timbre kustom',
            '清理后自定义音色会被移除，内置音色不受影响。': 'Timbre kustom akan dihapus; timbre bawaan tidak terpengaruh.',
            '音色库文件': 'Berkas SoundFont',
            '清理后需要重新下载音色库，且可能导致 MIDI 音色不准确或丢失。': 'SoundFont perlu diunduh ulang dan timbre MIDI bisa menjadi tidak akurat atau hilang.',
            '背景图片': 'Gambar latar', '当前总占用': 'Total penggunaan',
            '忽略': 'Abaikan', '立即清理': 'Bersihkan sekarang',
            '清理完成': 'Pembersihan selesai', '清理失败': 'Pembersihan gagal',
            '已清理所选内容。': 'Item yang dipilih telah dibersihkan.',
            '清理过程中出现异常，请重试。': 'Terjadi kesalahan saat membersihkan. Coba lagi.',
            '已清理所选内容。部分内容需要刷新页面后才会生效，是否立即刷新？': 'Item yang dipilih telah dibersihkan. Sebagian perubahan berlaku setelah muat ulang. Muat ulang sekarang?'
        }
    };
    for (_nl in _storageCleanI18n) {
        if (Object.prototype.hasOwnProperty.call(_storageCleanI18n, _nl)) Object.assign(UI_TEXT[_nl], _storageCleanI18n[_nl]);
    }

    // 音色拟合「推荐选项」档位控件文案
    var _fittingLevelI18n = {
        'en-US': {
            '推荐选项': 'Recommended',
            '少音符': 'Fewer notes', '适量': 'Balanced', '多音符': 'More notes',
            '按档位缩放音色拟合槽数：档位越低叠加音符越少，越省性能': 'Scales timbre-fitting slots by level: lower levels stack fewer notes for better performance',
            '只保留主音色，叠加音符最少，最不容易卡': 'Primary timbre only; fewest stacked notes, least likely to lag',
            '主音色 + 1 个替代音色，兼顾音色与性能（默认）': 'Primary + one substitute timbre; balances fidelity and performance (default)',
            '用满设计好的音色槽，最贴近原 MIDI，但音符最多': 'Uses all designed timbre slots; closest to the original MIDI but most notes'
        },
        'ja-JP': {
            '推荐选项': 'おすすめ',
            '少音符': '音符少なめ', '适量': '標準', '多音符': '音符多め',
            '按档位缩放音色拟合槽数：档位越低叠加音符越少，越省性能': 'レベルに応じて音色フィットのスロット数を調整：低いほど重ねる音符が減り軽くなります',
            '只保留主音色，叠加音符最少，最不容易卡': '主音色のみ。重ねる音符が最少で最も軽い',
            '主音色 + 1 个替代音色，兼顾音色与性能（默认）': '主音色+代替1つ。音色と性能のバランス（既定）',
            '用满设计好的音色槽，最贴近原 MIDI，但音符最多': '設計済みのスロットを全て使用。原曲に最も近いが音符は最多'
        },
        'ko-KR': {
            '推荐选项': '추천',
            '少音符': '적은 음', '适量': '적당', '多音符': '많은 음',
            '按档位缩放音色拟合槽数：档位越低叠加音符越少，越省性能': '단계에 따라 음색 피팅 슬롯 수를 조정: 단계가 낮을수록 겹치는 음이 줄어 가볍습니다',
            '只保留主音色，叠加音符最少，最不容易卡': '주 음색만 유지. 겹치는 음이 가장 적어 끊김이 적음',
            '主音色 + 1 个替代音色，兼顾音色与性能（默认）': '주 음색 + 대체 1개. 음색과 성능의 균형(기본)',
            '用满设计好的音色槽，最贴近原 MIDI，但音符最多': '설계된 슬롯을 모두 사용. 원본 MIDI에 가장 가깝지만 음이 가장 많음'
        },
        'es-ES': {
            '推荐选项': 'Recomendado',
            '少音符': 'Menos notas', '适量': 'Equilibrado', '多音符': 'Más notas',
            '按档位缩放音色拟合槽数：档位越低叠加音符越少，越省性能': 'Escala las ranuras de timbre según el nivel: a menor nivel, menos notas superpuestas y mejor rendimiento',
            '只保留主音色，叠加音符最少，最不容易卡': 'Solo el timbre principal; menos notas superpuestas, menos bloqueos',
            '主音色 + 1 个替代音色，兼顾音色与性能（默认）': 'Timbre principal + uno sustituto; equilibra fidelidad y rendimiento (predeterminado)',
            '用满设计好的音色槽，最贴近原 MIDI，但音符最多': 'Usa todas las ranuras diseñadas; lo más fiel al MIDI original, pero con más notas'
        },
        'pt-BR': {
            '推荐选项': 'Recomendado',
            '少音符': 'Menos notas', '适量': 'Equilibrado', '多音符': 'Mais notas',
            '按档位缩放音色拟合槽数：档位越低叠加音符越少，越省性能': 'Escala os slots de timbre pelo nível: níveis menores empilham menos notas e pesam menos',
            '只保留主音色，叠加音符最少，最不容易卡': 'Apenas o timbre principal; menos notas empilhadas, menos travamentos',
            '主音色 + 1 个替代音色，兼顾音色与性能（默认）': 'Timbre principal + 1 substituto; equilibra fidelidade e desempenho (padrão)',
            '用满设计好的音色槽，最贴近原 MIDI，但音符最多': 'Usa todos os slots projetados; mais próximo do MIDI original, mas com mais notas'
        },
        'ru-RU': {
            '推荐选项': 'Рекомендуется',
            '少音符': 'Меньше нот', '适量': 'Умеренно', '多音符': 'Больше нот',
            '按档位缩放音色拟合槽数：档位越低叠加音符越少，越省性能': 'Масштабирует число слотов тембра по уровню: ниже уровень — меньше наложенных нот и легче нагрузка',
            '只保留主音色，叠加音符最少，最不容易卡': 'Только основной тембр; минимум наложенных нот, меньше тормозов',
            '主音色 + 1 个替代音色，兼顾音色与性能（默认）': 'Основной тембр + 1 заменяющий; баланс качества и нагрузки (по умолчанию)',
            '用满设计好的音色槽，最贴近原 MIDI，但音符最多': 'Использовать все слоты; ближе всего к оригиналу MIDI, но больше всего нот'
        },
        'de-DE': {
            '推荐选项': 'Empfohlen',
            '少音符': 'Weniger Noten', '适量': 'Ausgewogen', '多音符': 'Mehr Noten',
            '按档位缩放音色拟合槽数：档位越低叠加音符越少，越省性能': 'Skaliert die Klangfarben-Slots je Stufe: niedrigere Stufe = weniger überlagerte Noten und bessere Leistung',
            '只保留主音色，叠加音符最少，最不容易卡': 'Nur Grundklang; wenigste überlagerte Noten, am wenigsten Ruckler',
            '主音色 + 1 个替代音色，兼顾音色与性能（默认）': 'Grundklang + 1 Ersatzklang; Balance aus Klang und Leistung (Standard)',
            '用满设计好的音色槽，最贴近原 MIDI，但音符最多': 'Nutzt alle vorgesehenen Slots; am nächsten am Original-MIDI, aber meiste Noten'
        },
        'fr-FR': {
            '推荐选项': 'Recommandé',
            '少音符': 'Moins de notes', '适量': 'Équilibré', '多音符': 'Plus de notes',
            '按档位缩放音色拟合槽数：档位越低叠加音符越少，越省性能': 'Ajuste le nombre de slots de timbre selon le niveau : plus bas = moins de notes superposées et plus fluide',
            '只保留主音色，叠加音符最少，最不容易卡': 'Timbre principal seulement ; le moins de notes superposées, le plus fluide',
            '主音色 + 1 个替代音色，兼顾音色与性能（默认）': 'Timbre principal + 1 substitut ; équilibre fidélité et performance (par défaut)',
            '用满设计好的音色槽，最贴近原 MIDI，但音符最多': 'Utilise tous les slots prévus ; au plus près du MIDI d’origine, mais le plus de notes'
        },
        'id-ID': {
            '推荐选项': 'Rekomendasi',
            '少音符': 'Sedikit nada', '适量': 'Seimbang', '多音符': 'Banyak nada',
            '按档位缩放音色拟合槽数：档位越低叠加音符越少，越省性能': 'Menskalakan slot timbre sesuai tingkat: makin rendah, makin sedikit nada bertumpuk dan makin ringan',
            '只保留主音色，叠加音符最少，最不容易卡': 'Hanya timbre utama; nada bertumpuk paling sedikit, paling tidak lag',
            '主音色 + 1 个替代音色，兼顾音色与性能（默认）': 'Timbre utama + 1 pengganti; menyeimbangkan kualitas dan performa (bawaan)',
            '用满设计好的音色槽，最贴近原 MIDI，但音符最多': 'Memakai semua slot yang dirancang; paling mirip MIDI asli, tapi nada paling banyak'
        }
    };
    for (_nl in _fittingLevelI18n) {
        if (Object.prototype.hasOwnProperty.call(_fittingLevelI18n, _nl)) Object.assign(UI_TEXT[_nl], _fittingLevelI18n[_nl]);
    }

    // ============ 歌词标注文案 (9 种非中文语言) ============
    var _lyricsI18n = {
        'en-US': {
            '歌词标注': 'Lyrics annotation',
            '测试版': 'Beta',
            '歌词编辑模式：点击顶部时间轴的刻度即可为该 tick 添加 / 修改歌词': 'Lyrics edit mode: click a tick on the top timeline to add / edit its lyric',
            '退出': 'Exit',
            '条歌词': 'lyrics',
            '当前 tick': 'Current tick',
            '歌词文字': 'Lyric text',
            '留空表示删除该 tick 的歌词': 'Leave empty to delete the lyric of this tick',
            '持续时间 (tick)': 'Duration (ticks)',
            '0 = 持续显示到下一句歌词': '0 = show until the next lyric',
            '本作品包含歌词标注': 'This work contains lyrics',
            '同时导出歌词 (打包为 zip：歌曲 + lyrics.json)': 'Also export lyrics (zip: song + lyrics.json)',
            '歌词作品包已导出，包含歌曲与歌词数据 (lyrics.json)。': 'Lyrics pack exported, containing the song and lyric data (lyrics.json).'
        },
        'ja-JP': {
            '歌词标注': '歌詞の注釈',
            '测试版': 'ベータ版',
            '歌词编辑模式：点击顶部时间轴的刻度即可为该 tick 添加 / 修改歌词': '歌詞編集モード：上部タイムラインの目盛りをクリックすると、その tick の歌詞を追加 / 編集できます',
            '退出': '終了',
            '条歌词': '件の歌詞',
            '当前 tick': '現在の tick',
            '歌词文字': '歌詞テキスト',
            '留空表示删除该 tick 的歌词': '空欄にするとこの tick の歌詞を削除します',
            '持续时间 (tick)': '表示時間 (tick)',
            '0 = 持续显示到下一句歌词': '0 = 次の歌詞まで表示',
            '本作品包含歌词标注': 'この作品には歌詞が含まれています',
            '同时导出歌词 (打包为 zip：歌曲 + lyrics.json)': '歌詞も一緒に書き出す (zip：曲 + lyrics.json)',
            '歌词作品包已导出，包含歌曲与歌词数据 (lyrics.json)。': '歌詞パッケージを書き出しました (曲と歌詞データ lyrics.json を含む)。'
        },
        'ko-KR': {
            '歌词标注': '가사 표기',
            '测试版': '베타',
            '歌词编辑模式：点击顶部时间轴的刻度即可为该 tick 添加 / 修改歌词': '가사 편집 모드: 상단 타임라인의 눈금을 클릭하면 해당 tick의 가사를 추가 / 편집할 수 있습니다',
            '退出': '종료',
            '条歌词': '개 가사',
            '当前 tick': '현재 tick',
            '歌词文字': '가사 텍스트',
            '留空表示删除该 tick 的歌词': '비워 두면 이 tick의 가사가 삭제됩니다',
            '持续时间 (tick)': '표시 시간 (tick)',
            '0 = 持续显示到下一句歌词': '0 = 다음 가사까지 표시',
            '本作品包含歌词标注': '이 작품에는 가사가 포함되어 있습니다',
            '同时导出歌词 (打包为 zip：歌曲 + lyrics.json)': '가사도 함께 내보내기 (zip: 곡 + lyrics.json)',
            '歌词作品包已导出，包含歌曲与歌词数据 (lyrics.json)。': '가사 패키지를 내보냈습니다 (곡과 가사 데이터 lyrics.json 포함).'
        },
        'es-ES': {
            '歌词标注': 'Anotación de letras',
            '测试版': 'Beta',
            '歌词编辑模式：点击顶部时间轴的刻度即可为该 tick 添加 / 修改歌词': 'Modo de edición de letras: haz clic en una marca de la línea de tiempo superior para añadir / editar la letra de ese tick',
            '退出': 'Salir',
            '条歌词': 'letras',
            '当前 tick': 'Tick actual',
            '歌词文字': 'Texto de la letra',
            '留空表示删除该 tick 的歌词': 'Déjalo vacío para eliminar la letra de este tick',
            '持续时间 (tick)': 'Duración (ticks)',
            '0 = 持续显示到下一句歌词': '0 = mostrar hasta la siguiente letra',
            '本作品包含歌词标注': 'Esta obra contiene letras',
            '同时导出歌词 (打包为 zip：歌曲 + lyrics.json)': 'Exportar también las letras (zip: canción + lyrics.json)',
            '歌词作品包已导出，包含歌曲与歌词数据 (lyrics.json)。': 'Paquete de letras exportado, con la canción y los datos de letras (lyrics.json).'
        },
        'pt-BR': {
            '歌词标注': 'Anotação de letras',
            '测试版': 'Beta',
            '歌词编辑模式：点击顶部时间轴的刻度即可为该 tick 添加 / 修改歌词': 'Modo de edição de letras: clique em uma marca da linha do tempo superior para adicionar / editar a letra desse tick',
            '退出': 'Sair',
            '条歌词': 'letras',
            '当前 tick': 'Tick atual',
            '歌词文字': 'Texto da letra',
            '留空表示删除该 tick 的歌词': 'Deixe vazio para excluir a letra deste tick',
            '持续时间 (tick)': 'Duração (ticks)',
            '0 = 持续显示到下一句歌词': '0 = exibir até a próxima letra',
            '本作品包含歌词标注': 'Esta obra contém letras',
            '同时导出歌词 (打包为 zip：歌曲 + lyrics.json)': 'Exportar também as letras (zip: música + lyrics.json)',
            '歌词作品包已导出，包含歌曲与歌词数据 (lyrics.json)。': 'Pacote de letras exportado, contendo a música e os dados das letras (lyrics.json).'
        },
        'ru-RU': {
            '歌词标注': 'Разметка текста песни',
            '测试版': 'Бета',
            '歌词编辑模式：点击顶部时间轴的刻度即可为该 tick 添加 / 修改歌词': 'Режим редактирования текста: нажмите на деление верхней шкалы, чтобы добавить / изменить текст для этого tick',
            '退出': 'Выход',
            '条歌词': 'строк текста',
            '当前 tick': 'Текущий tick',
            '歌词文字': 'Текст песни',
            '留空表示删除该 tick 的歌词': 'Оставьте пустым, чтобы удалить текст этого tick',
            '持续时间 (tick)': 'Длительность (tick)',
            '0 = 持续显示到下一句歌词': '0 = показывать до следующей строки',
            '本作品包含歌词标注': 'Эта работа содержит текст песни',
            '同时导出歌词 (打包为 zip：歌曲 + lyrics.json)': 'Также экспортировать текст (zip: песня + lyrics.json)',
            '歌词作品包已导出，包含歌曲与歌词数据 (lyrics.json)。': 'Пакет с текстом экспортирован: песня и данные текста (lyrics.json).'
        },
        'de-DE': {
            '歌词标注': 'Liedtext-Anmerkung',
            '测试版': 'Beta',
            '歌词编辑模式：点击顶部时间轴的刻度即可为该 tick 添加 / 修改歌词': 'Liedtext-Bearbeitungsmodus: Klicke auf eine Markierung der oberen Zeitleiste, um den Liedtext dieses Ticks hinzuzufügen / zu bearbeiten',
            '退出': 'Beenden',
            '条歌词': 'Liedtexte',
            '当前 tick': 'Aktueller Tick',
            '歌词文字': 'Liedtext',
            '留空表示删除该 tick 的歌词': 'Leer lassen, um den Liedtext dieses Ticks zu löschen',
            '持续时间 (tick)': 'Dauer (Ticks)',
            '0 = 持续显示到下一句歌词': '0 = bis zum nächsten Liedtext anzeigen',
            '本作品包含歌词标注': 'Dieses Werk enthält Liedtexte',
            '同时导出歌词 (打包为 zip：歌曲 + lyrics.json)': 'Liedtexte ebenfalls exportieren (zip: Song + lyrics.json)',
            '歌词作品包已导出，包含歌曲与歌词数据 (lyrics.json)。': 'Liedtext-Paket exportiert, mit Song und Liedtextdaten (lyrics.json).'
        },
        'fr-FR': {
            '歌词标注': 'Annotation des paroles',
            '测试版': 'Bêta',
            '歌词编辑模式：点击顶部时间轴的刻度即可为该 tick 添加 / 修改歌词': 'Mode d\'édition des paroles : cliquez sur une graduation de la timeline supérieure pour ajouter / modifier les paroles de ce tick',
            '退出': 'Quitter',
            '条歌词': 'paroles',
            '当前 tick': 'Tick actuel',
            '歌词文字': 'Texte des paroles',
            '留空表示删除该 tick 的歌词': 'Laisser vide pour supprimer les paroles de ce tick',
            '持续时间 (tick)': 'Durée (ticks)',
            '0 = 持续显示到下一句歌词': '0 = afficher jusqu\'aux paroles suivantes',
            '本作品包含歌词标注': 'Cette œuvre contient des paroles',
            '同时导出歌词 (打包为 zip：歌曲 + lyrics.json)': 'Exporter aussi les paroles (zip : morceau + lyrics.json)',
            '歌词作品包已导出，包含歌曲与歌词数据 (lyrics.json)。': 'Pack de paroles exporté, contenant le morceau et les données de paroles (lyrics.json).'
        },
        'id-ID': {
            '歌词标注': 'Anotasi lirik',
            '测试版': 'Beta',
            '歌词编辑模式：点击顶部时间轴的刻度即可为该 tick 添加 / 修改歌词': 'Mode edit lirik: klik tanda pada timeline atas untuk menambah / mengubah lirik tick tersebut',
            '退出': 'Keluar',
            '条歌词': 'lirik',
            '当前 tick': 'Tick saat ini',
            '歌词文字': 'Teks lirik',
            '留空表示删除该 tick 的歌词': 'Biarkan kosong untuk menghapus lirik tick ini',
            '持续时间 (tick)': 'Durasi (tick)',
            '0 = 持续显示到下一句歌词': '0 = tampilkan hingga lirik berikutnya',
            '本作品包含歌词标注': 'Karya ini berisi lirik',
            '同时导出歌词 (打包为 zip：歌曲 + lyrics.json)': 'Ekspor juga lirik (zip: lagu + lyrics.json)',
            '歌词作品包已导出，包含歌曲与歌词数据 (lyrics.json)。': 'Paket lirik telah diekspor, berisi lagu dan data lirik (lyrics.json).'
        }
    };
    for (_nl in _lyricsI18n) {
        if (Object.prototype.hasOwnProperty.call(_lyricsI18n, _nl)) Object.assign(UI_TEXT[_nl], _lyricsI18n[_nl]);
    }

    // ============ 歌词快速添加 (LRC 导入 / 逐字对齐) 文案 (9 种非中文语言) ============
    var _lyricsQuickI18n = {
        'en-US': {
            '快速添加歌词': 'Quick add lyrics',
            '快速添加': 'Quick add',
            'LRC 导入': 'LRC import',
            '逐字对齐': 'Align per character',
            '按当前速度把 LRC 时间换算为 tick': 'LRC times are converted to ticks with the current tempo',
            '第一句': 'first line',
            '第二句': 'second line',
            '选择 LRC 文件': 'Choose LRC file',
            '清空': 'Clear',
            '歌词轨道': 'Lyric lane',
            '时间偏移 (秒)': 'Time offset (s)',
            '末句时长 (tick)': 'Last line duration (ticks)',
            '没有解析到带时间标签的歌词行': 'No lyric line with a time tag was found',
            '解析到': 'Parsed',
            '句': 'lines',
            '句因 tick 冲突已顺移': 'lines shifted due to tick conflicts',
            '行没有文字已跳过': 'lines without text skipped',
            '人声轨道': 'Vocal track',
            '拆分方式': 'Split mode',
            '按字': 'Per character',
            '按词': 'Per word',
            '粘贴歌词文本，每个字会对齐到所选轨道的一个音符': 'Paste lyric text; each character aligns to one note of the selected track',
            '重新对齐': 'Re-align',
            '载入已有对齐': 'Load existing alignment',
            '为选中字点选音符': 'Pick note for the selected character',
            '修改某个字对应的音符后，后面的字会按顺序重新对齐；同一音符上的多个字会合并为一条歌词。': 'Changing a character\'s note re-aligns every following character; characters sharing one note merge into a single lyric.',
            '没有可用轨道': 'No available track',
            '粘贴歌词文本后会自动生成对齐列表': 'Paste lyric text to generate the alignment list',
            '无对应音符': 'No matching note',
            '对齐到前一个音符': 'Align to previous note',
            '对齐到后一个音符': 'Align to next note',
            '字数': 'Characters',
            '生成': 'Creates',
            '条': 'items',
            '对齐音符': 'Align note',
            '该轨道上还没有逐字对齐的歌词': 'This track has no character-aligned lyrics yet',
            '已载入上一次的逐字对齐': 'Loaded the previous character alignment',
            '请先粘贴歌词文本': 'Paste the lyric text first',
            '所选轨道没有音符': 'The selected track has no notes',
            '点击钢琴卷帘中的音符，为该字指定对齐位置': 'Click a note in the piano roll to set this character\'s position',
            '写入歌词': 'Write lyrics',
            '覆盖会清空已有歌词；追加只会替换同轨重叠的部分。': 'Replace clears existing lyrics; Append only replaces overlapping parts on the same lane.',
            '追加': 'Append',
            '覆盖': 'Replace',
            '没有可写入的歌词': 'No lyrics to write',
            '已写入歌词': 'Lyrics written',
            '请先选择有音符的轨道并粘贴歌词文本': 'Select a track with notes and paste the lyric text first',
            '请先选中一个歌词片段': 'Select a lyric clip first',
            '该片段不是逐字对齐生成的，无法按音符重排': 'This clip was not created by character alignment, so it cannot be re-aligned by note',
            '点击钢琴卷帘中的音符，为该字重新指定对齐位置': 'Click a note in the piano roll to re-align this character',
            '已重新对齐后续歌词': 'Following lyrics re-aligned',
            '该位置没有可用音符': 'No usable note at that position',
            '无法读取文件': 'Unable to read the file',
            '快速添加歌词：导入 LRC，或把歌词逐字对齐到人声轨道': 'Quick add lyrics: import LRC, or align lyrics per character to a vocal track',
            '选中逐字对齐的歌词片段后，点击卷帘中的音符重新对齐': 'Select a character-aligned lyric clip, then click a note in the roll to re-align'
        },
        'ja-JP': {
            '快速添加歌词': '歌詞をすばやく追加',
            '快速添加': 'すばやく追加',
            'LRC 导入': 'LRC 読み込み',
            '逐字对齐': '文字ごとに整列',
            '按当前速度把 LRC 时间换算为 tick': 'LRC の時刻は現在のテンポで tick に換算されます',
            '第一句': '1 行目',
            '第二句': '2 行目',
            '选择 LRC 文件': 'LRC ファイルを選択',
            '清空': 'クリア',
            '歌词轨道': '歌詞レーン',
            '时间偏移 (秒)': '時間オフセット (秒)',
            '末句时长 (tick)': '最後の行の長さ (tick)',
            '没有解析到带时间标签的歌词行': '時間タグ付きの歌詞行が見つかりません',
            '解析到': '解析',
            '句': '行',
            '句因 tick 冲突已顺移': '行が tick 衝突で後ろにずれました',
            '行没有文字已跳过': '本文のない行はスキップしました',
            '人声轨道': 'ボーカルトラック',
            '拆分方式': '分割方法',
            '按字': '文字ごと',
            '按词': '単語ごと',
            '粘贴歌词文本，每个字会对齐到所选轨道的一个音符': '歌詞テキストを貼り付けると、各文字が選択トラックの音符に整列します',
            '重新对齐': '再整列',
            '载入已有对齐': '既存の整列を読み込む',
            '为选中字点选音符': '選択中の文字の音符を指定',
            '修改某个字对应的音符后，后面的字会按顺序重新对齐；同一音符上的多个字会合并为一条歌词。': 'ある文字の音符を変えると、後続の文字が順に再整列します。同じ音符上の複数の文字は 1 つの歌詞にまとまります。',
            '没有可用轨道': '利用できるトラックがありません',
            '粘贴歌词文本后会自动生成对齐列表': '歌詞テキストを貼り付けると整列リストが生成されます',
            '无对应音符': '対応する音符なし',
            '对齐到前一个音符': '前の音符に整列',
            '对齐到后一个音符': '次の音符に整列',
            '字数': '文字数',
            '生成': '生成',
            '条': '件',
            '对齐音符': '音符に整列',
            '该轨道上还没有逐字对齐的歌词': 'このトラックには文字整列した歌詞がまだありません',
            '已载入上一次的逐字对齐': '前回の文字整列を読み込みました',
            '请先粘贴歌词文本': '先に歌詞テキストを貼り付けてください',
            '所选轨道没有音符': '選択したトラックに音符がありません',
            '点击钢琴卷帘中的音符，为该字指定对齐位置': 'ピアノロールの音符をクリックして、この文字の整列位置を指定します',
            '写入歌词': '歌詞を書き込む',
            '覆盖会清空已有歌词；追加只会替换同轨重叠的部分。': '上書きは既存の歌詞を消去します。追加は同じレーンの重複部分だけを置き換えます。',
            '追加': '追加',
            '覆盖': '上書き',
            '没有可写入的歌词': '書き込む歌詞がありません',
            '已写入歌词': '歌詞を書き込みました',
            '请先选择有音符的轨道并粘贴歌词文本': '音符のあるトラックを選び、歌詞テキストを貼り付けてください',
            '请先选中一个歌词片段': '先に歌詞クリップを選択してください',
            '该片段不是逐字对齐生成的，无法按音符重排': 'このクリップは文字整列由来ではないため、音符で再整列できません',
            '点击钢琴卷帘中的音符，为该字重新指定对齐位置': 'ピアノロールの音符をクリックして、この文字の整列位置を変更します',
            '已重新对齐后续歌词': '後続の歌詞を再整列しました',
            '该位置没有可用音符': 'その位置に使える音符がありません',
            '无法读取文件': 'ファイルを読み込めません',
            '快速添加歌词：导入 LRC，或把歌词逐字对齐到人声轨道': '歌詞のすばやい追加：LRC を取り込むか、歌詞をボーカルトラックの音符に文字単位で整列します',
            '选中逐字对齐的歌词片段后，点击卷帘中的音符重新对齐': '文字整列した歌詞クリップを選び、巻尺の音符をクリックすると再整列します'
        },
        'ko-KR': {
            '快速添加歌词': '가사 빠르게 추가',
            '快速添加': '빠른 추가',
            'LRC 导入': 'LRC 가져오기',
            '逐字对齐': '글자별 정렬',
            '按当前速度把 LRC 时间换算为 tick': 'LRC 시간을 현재 속도로 tick으로 환산합니다',
            '第一句': '첫 줄',
            '第二句': '둘째 줄',
            '选择 LRC 文件': 'LRC 파일 선택',
            '清空': '지우기',
            '歌词轨道': '가사 레인',
            '时间偏移 (秒)': '시간 오프셋 (초)',
            '末句时长 (tick)': '마지막 줄 길이 (tick)',
            '没有解析到带时间标签的歌词行': '시간 태그가 있는 가사 줄을 찾지 못했습니다',
            '解析到': '분석',
            '句': '줄',
            '句因 tick 冲突已顺移': '줄이 tick 충돌로 뒤로 밀렸습니다',
            '行没有文字已跳过': '텍스트가 없는 줄은 건너뛰었습니다',
            '人声轨道': '보컬 트랙',
            '拆分方式': '분할 방식',
            '按字': '글자 단위',
            '按词': '단어 단위',
            '粘贴歌词文本，每个字会对齐到所选轨道的一个音符': '가사 텍스트를 붙여넣으면 각 글자가 선택한 트랙의 음표에 정렬됩니다',
            '重新对齐': '다시 정렬',
            '载入已有对齐': '기존 정렬 불러오기',
            '为选中字点选音符': '선택한 글자의 음표 지정',
            '修改某个字对应的音符后，后面的字会按顺序重新对齐；同一音符上的多个字会合并为一条歌词。': '한 글자의 음표를 바꾸면 뒤따르는 글자가 순서대로 다시 정렬됩니다. 같은 음표의 여러 글자는 하나의 가사로 합쳐집니다.',
            '没有可用轨道': '사용 가능한 트랙이 없습니다',
            '粘贴歌词文本后会自动生成对齐列表': '가사 텍스트를 붙여넣으면 정렬 목록이 생성됩니다',
            '无对应音符': '해당 음표 없음',
            '对齐到前一个音符': '이전 음표에 정렬',
            '对齐到后一个音符': '다음 음표에 정렬',
            '字数': '글자 수',
            '生成': '생성',
            '条': '개',
            '对齐音符': '음표 정렬',
            '该轨道上还没有逐字对齐的歌词': '이 트랙에는 글자 정렬된 가사가 아직 없습니다',
            '已载入上一次的逐字对齐': '이전 글자 정렬을 불러왔습니다',
            '请先粘贴歌词文本': '먼저 가사 텍스트를 붙여넣으세요',
            '所选轨道没有音符': '선택한 트랙에 음표가 없습니다',
            '点击钢琴卷帘中的音符，为该字指定对齐位置': '피아노 롤의 음표를 클릭해 이 글자의 정렬 위치를 지정하세요',
            '写入歌词': '가사 쓰기',
            '覆盖会清空已有歌词；追加只会替换同轨重叠的部分。': '덮어쓰기는 기존 가사를 지웁니다. 추가는 같은 레인의 겹치는 부분만 교체합니다.',
            '追加': '추가',
            '覆盖': '덮어쓰기',
            '没有可写入的歌词': '작성할 가사가 없습니다',
            '已写入歌词': '가사를 작성했습니다',
            '请先选择有音符的轨道并粘贴歌词文本': '음표가 있는 트랙을 선택하고 가사 텍스트를 붙여넣으세요',
            '请先选中一个歌词片段': '먼저 가사 조각을 선택하세요',
            '该片段不是逐字对齐生成的，无法按音符重排': '이 조각은 글자 정렬로 만든 것이 아니어서 음표로 재정렬할 수 없습니다',
            '点击钢琴卷帘中的音符，为该字重新指定对齐位置': '피아노 롤의 음표를 클릭해 이 글자의 정렬 위치를 다시 지정하세요',
            '已重新对齐后续歌词': '뒤따르는 가사를 다시 정렬했습니다',
            '该位置没有可用音符': '해당 위치에 사용할 음표가 없습니다',
            '无法读取文件': '파일을 읽을 수 없습니다',
            '快速添加歌词：导入 LRC，或把歌词逐字对齐到人声轨道': '가사 빠른 추가: LRC를 가져오거나 가사를 보컬 트랙 음표에 글자 단위로 정렬합니다',
            '选中逐字对齐的歌词片段后，点击卷帘中的音符重新对齐': '글자 정렬된 가사 조각을 선택한 뒤 롤의 음표를 클릭하면 다시 정렬됩니다'
        },
        'es-ES': {
            '快速添加歌词': 'Añadir letras rápido',
            '快速添加': 'Añadir rápido',
            'LRC 导入': 'Importar LRC',
            '逐字对齐': 'Alinear por carácter',
            '按当前速度把 LRC 时间换算为 tick': 'Los tiempos LRC se convierten a ticks con el tempo actual',
            '第一句': 'primera línea',
            '第二句': 'segunda línea',
            '选择 LRC 文件': 'Elegir archivo LRC',
            '清空': 'Vaciar',
            '歌词轨道': 'Pista de letra',
            '时间偏移 (秒)': 'Desfase de tiempo (s)',
            '末句时长 (tick)': 'Duración de la última línea (ticks)',
            '没有解析到带时间标签的歌词行': 'No se encontró ninguna línea con marca de tiempo',
            '解析到': 'Analizadas',
            '句': 'líneas',
            '句因 tick 冲突已顺移': 'líneas desplazadas por conflictos de tick',
            '行没有文字已跳过': 'líneas sin texto omitidas',
            '人声轨道': 'Pista vocal',
            '拆分方式': 'Modo de división',
            '按字': 'Por carácter',
            '按词': 'Por palabra',
            '粘贴歌词文本，每个字会对齐到所选轨道的一个音符': 'Pega el texto; cada carácter se alinea con una nota de la pista elegida',
            '重新对齐': 'Realinear',
            '载入已有对齐': 'Cargar alineación existente',
            '为选中字点选音符': 'Elegir nota para el carácter seleccionado',
            '修改某个字对应的音符后，后面的字会按顺序重新对齐；同一音符上的多个字会合并为一条歌词。': 'Al cambiar la nota de un carácter se realinean los siguientes; los caracteres que comparten nota se unen en una sola letra.',
            '没有可用轨道': 'No hay pistas disponibles',
            '粘贴歌词文本后会自动生成对齐列表': 'Pega el texto para generar la lista de alineación',
            '无对应音符': 'Sin nota correspondiente',
            '对齐到前一个音符': 'Alinear con la nota anterior',
            '对齐到后一个音符': 'Alinear con la nota siguiente',
            '字数': 'Caracteres',
            '生成': 'Genera',
            '条': 'elementos',
            '对齐音符': 'Alinear nota',
            '该轨道上还没有逐字对齐的歌词': 'Esta pista aún no tiene letras alineadas por carácter',
            '已载入上一次的逐字对齐': 'Se cargó la alineación anterior',
            '请先粘贴歌词文本': 'Primero pega el texto de la letra',
            '所选轨道没有音符': 'La pista seleccionada no tiene notas',
            '点击钢琴卷帘中的音符，为该字指定对齐位置': 'Haz clic en una nota del piano roll para fijar la posición de este carácter',
            '写入歌词': 'Escribir letras',
            '覆盖会清空已有歌词；追加只会替换同轨重叠的部分。': 'Sobrescribir borra las letras existentes; Añadir solo reemplaza las partes superpuestas de la misma pista.',
            '追加': 'Añadir',
            '覆盖': 'Sobrescribir',
            '没有可写入的歌词': 'No hay letras para escribir',
            '已写入歌词': 'Letras escritas',
            '请先选择有音符的轨道并粘贴歌词文本': 'Elige una pista con notas y pega el texto',
            '请先选中一个歌词片段': 'Primero selecciona un fragmento de letra',
            '该片段不是逐字对齐生成的，无法按音符重排': 'Este fragmento no se creó con alineación por carácter, no se puede realinear por nota',
            '点击钢琴卷帘中的音符，为该字重新指定对齐位置': 'Haz clic en una nota del piano roll para realinear este carácter',
            '已重新对齐后续歌词': 'Letras siguientes realineadas',
            '该位置没有可用音符': 'No hay nota utilizable en esa posición',
            '无法读取文件': 'No se puede leer el archivo',
            '快速添加歌词：导入 LRC，或把歌词逐字对齐到人声轨道': 'Añadir letras rápido: importa LRC o alinea la letra carácter por carácter con una pista vocal',
            '选中逐字对齐的歌词片段后，点击卷帘中的音符重新对齐': 'Selecciona un fragmento alineado por carácter y haz clic en una nota del roll para realinearlo'
        },
        'pt-BR': {
            '快速添加歌词': 'Adicionar letras rapidamente',
            '快速添加': 'Adicionar rápido',
            'LRC 导入': 'Importar LRC',
            '逐字对齐': 'Alinhar por caractere',
            '按当前速度把 LRC 时间换算为 tick': 'Os tempos do LRC são convertidos em ticks com o andamento atual',
            '第一句': 'primeira linha',
            '第二句': 'segunda linha',
            '选择 LRC 文件': 'Escolher arquivo LRC',
            '清空': 'Limpar',
            '歌词轨道': 'Faixa de letra',
            '时间偏移 (秒)': 'Deslocamento de tempo (s)',
            '末句时长 (tick)': 'Duração da última linha (ticks)',
            '没有解析到带时间标签的歌词行': 'Nenhuma linha com marca de tempo foi encontrada',
            '解析到': 'Analisadas',
            '句': 'linhas',
            '句因 tick 冲突已顺移': 'linhas deslocadas por conflitos de tick',
            '行没有文字已跳过': 'linhas sem texto ignoradas',
            '人声轨道': 'Faixa vocal',
            '拆分方式': 'Modo de divisão',
            '按字': 'Por caractere',
            '按词': 'Por palavra',
            '粘贴歌词文本，每个字会对齐到所选轨道的一个音符': 'Cole o texto; cada caractere é alinhado a uma nota da faixa escolhida',
            '重新对齐': 'Realinhar',
            '载入已有对齐': 'Carregar alinhamento existente',
            '为选中字点选音符': 'Escolher nota para o caractere selecionado',
            '修改某个字对应的音符后，后面的字会按顺序重新对齐；同一音符上的多个字会合并为一条歌词。': 'Ao mudar a nota de um caractere, os seguintes são realinhados; caracteres na mesma nota são unidos em uma única letra.',
            '没有可用轨道': 'Nenhuma faixa disponível',
            '粘贴歌词文本后会自动生成对齐列表': 'Cole o texto para gerar a lista de alinhamento',
            '无对应音符': 'Sem nota correspondente',
            '对齐到前一个音符': 'Alinhar à nota anterior',
            '对齐到后一个音符': 'Alinhar à próxima nota',
            '字数': 'Caracteres',
            '生成': 'Gera',
            '条': 'itens',
            '对齐音符': 'Alinhar nota',
            '该轨道上还没有逐字对齐的歌词': 'Esta faixa ainda não tem letras alinhadas por caractere',
            '已载入上一次的逐字对齐': 'Alinhamento anterior carregado',
            '请先粘贴歌词文本': 'Cole primeiro o texto da letra',
            '所选轨道没有音符': 'A faixa selecionada não tem notas',
            '点击钢琴卷帘中的音符，为该字指定对齐位置': 'Clique em uma nota do piano roll para definir a posição deste caractere',
            '写入歌词': 'Gravar letras',
            '覆盖会清空已有歌词；追加只会替换同轨重叠的部分。': 'Substituir apaga as letras existentes; Adicionar substitui apenas as partes sobrepostas da mesma faixa.',
            '追加': 'Adicionar',
            '覆盖': 'Substituir',
            '没有可写入的歌词': 'Nenhuma letra para gravar',
            '已写入歌词': 'Letras gravadas',
            '请先选择有音符的轨道并粘贴歌词文本': 'Escolha uma faixa com notas e cole o texto',
            '请先选中一个歌词片段': 'Selecione primeiro um trecho de letra',
            '该片段不是逐字对齐生成的，无法按音符重排': 'Este trecho não foi criado por alinhamento por caractere; não é possível realinhar por nota',
            '点击钢琴卷帘中的音符，为该字重新指定对齐位置': 'Clique em uma nota do piano roll para realinhar este caractere',
            '已重新对齐后续歌词': 'Letras seguintes realinhadas',
            '该位置没有可用音符': 'Nenhuma nota utilizável nessa posição',
            '无法读取文件': 'Não foi possível ler o arquivo',
            '快速添加歌词：导入 LRC，或把歌词逐字对齐到人声轨道': 'Adicionar letras rapidamente: importe LRC ou alinhe a letra caractere por caractere a uma faixa vocal',
            '选中逐字对齐的歌词片段后，点击卷帘中的音符重新对齐': 'Selecione um trecho alinhado por caractere e clique em uma nota do roll para realinhar'
        },
        'ru-RU': {
            '快速添加歌词': 'Быстрое добавление текста',
            '快速添加': 'Быстро добавить',
            'LRC 导入': 'Импорт LRC',
            '逐字对齐': 'Выравнивание по символам',
            '按当前速度把 LRC 时间换算为 tick': 'Время LRC пересчитывается в tick по текущему темпу',
            '第一句': 'первая строка',
            '第二句': 'вторая строка',
            '选择 LRC 文件': 'Выбрать файл LRC',
            '清空': 'Очистить',
            '歌词轨道': 'Дорожка текста',
            '时间偏移 (秒)': 'Смещение времени (с)',
            '末句时长 (tick)': 'Длительность последней строки (tick)',
            '没有解析到带时间标签的歌词行': 'Строки с меткой времени не найдены',
            '解析到': 'Разобрано',
            '句': 'строк',
            '句因 tick 冲突已顺移': 'строк сдвинуто из-за совпадения tick',
            '行没有文字已跳过': 'строк без текста пропущено',
            '人声轨道': 'Вокальная дорожка',
            '拆分方式': 'Способ разбиения',
            '按字': 'По символам',
            '按词': 'По словам',
            '粘贴歌词文本，每个字会对齐到所选轨道的一个音符': 'Вставьте текст: каждый символ выравнивается по ноте выбранной дорожки',
            '重新对齐': 'Выровнять заново',
            '载入已有对齐': 'Загрузить текущее выравнивание',
            '为选中字点选音符': 'Выбрать ноту для символа',
            '修改某个字对应的音符后，后面的字会按顺序重新对齐；同一音符上的多个字会合并为一条歌词。': 'Изменение ноты символа пере-выравнивает последующие; символы на одной ноте объединяются в одну строку.',
            '没有可用轨道': 'Нет доступных дорожек',
            '粘贴歌词文本后会自动生成对齐列表': 'Вставьте текст, чтобы построить список выравнивания',
            '无对应音符': 'Нет подходящей ноты',
            '对齐到前一个音符': 'Выровнять по предыдущей ноте',
            '对齐到后一个音符': 'Выровнять по следующей ноте',
            '字数': 'Символов',
            '生成': 'Создаст',
            '条': 'шт.',
            '对齐音符': 'Выровнять по ноте',
            '该轨道上还没有逐字对齐的歌词': 'На этой дорожке ещё нет выровненного по символам текста',
            '已载入上一次的逐字对齐': 'Предыдущее выравнивание загружено',
            '请先粘贴歌词文本': 'Сначала вставьте текст',
            '所选轨道没有音符': 'На выбранной дорожке нет нот',
            '点击钢琴卷帘中的音符，为该字指定对齐位置': 'Нажмите ноту в пиано-ролле, чтобы задать позицию символа',
            '写入歌词': 'Записать текст',
            '覆盖会清空已有歌词；追加只会替换同轨重叠的部分。': 'Замена очистит текущий текст; Добавление заменит только пересекающиеся части той же дорожки.',
            '追加': 'Добавить',
            '覆盖': 'Заменить',
            '没有可写入的歌词': 'Нет текста для записи',
            '已写入歌词': 'Текст записан',
            '请先选择有音符的轨道并粘贴歌词文本': 'Выберите дорожку с нотами и вставьте текст',
            '请先选中一个歌词片段': 'Сначала выберите фрагмент текста',
            '该片段不是逐字对齐生成的，无法按音符重排': 'Этот фрагмент создан не выравниванием по символам, пере-выравнивание по ноте невозможно',
            '点击钢琴卷帘中的音符，为该字重新指定对齐位置': 'Нажмите ноту в пиано-ролле, чтобы пере-выровнять символ',
            '已重新对齐后续歌词': 'Последующий текст выровнен заново',
            '该位置没有可用音符': 'В этой позиции нет подходящей ноты',
            '无法读取文件': 'Не удалось прочитать файл',
            '快速添加歌词：导入 LRC，或把歌词逐字对齐到人声轨道': 'Быстрое добавление текста: импорт LRC или выравнивание текста по символам на вокальной дорожке',
            '选中逐字对齐的歌词片段后，点击卷帘中的音符重新对齐': 'Выберите фрагмент, выровненный по символам, и нажмите ноту на полотне для повторного выравнивания'
        },
        'de-DE': {
            '快速添加歌词': 'Liedtext schnell hinzufügen',
            '快速添加': 'Schnell hinzufügen',
            'LRC 导入': 'LRC-Import',
            '逐字对齐': 'Zeichenweise ausrichten',
            '按当前速度把 LRC 时间换算为 tick': 'LRC-Zeiten werden mit dem aktuellen Tempo in Ticks umgerechnet',
            '第一句': 'erste Zeile',
            '第二句': 'zweite Zeile',
            '选择 LRC 文件': 'LRC-Datei wählen',
            '清空': 'Leeren',
            '歌词轨道': 'Liedtext-Spur',
            '时间偏移 (秒)': 'Zeitversatz (s)',
            '末句时长 (tick)': 'Dauer der letzten Zeile (Ticks)',
            '没有解析到带时间标签的歌词行': 'Keine Liedtextzeile mit Zeitmarke gefunden',
            '解析到': 'Erkannt',
            '句': 'Zeilen',
            '句因 tick 冲突已顺移': 'Zeilen wegen Tick-Konflikten verschoben',
            '行没有文字已跳过': 'Zeilen ohne Text übersprungen',
            '人声轨道': 'Gesangsspur',
            '拆分方式': 'Aufteilungsmodus',
            '按字': 'Pro Zeichen',
            '按词': 'Pro Wort',
            '粘贴歌词文本，每个字会对齐到所选轨道的一个音符': 'Liedtext einfügen: jedes Zeichen wird einer Note der gewählten Spur zugeordnet',
            '重新对齐': 'Neu ausrichten',
            '载入已有对齐': 'Vorhandene Ausrichtung laden',
            '为选中字点选音符': 'Note für das Zeichen wählen',
            '修改某个字对应的音符后，后面的字会按顺序重新对齐；同一音符上的多个字会合并为一条歌词。': 'Ändert man die Note eines Zeichens, werden alle folgenden neu ausgerichtet; Zeichen auf derselben Note werden zu einem Liedtext zusammengefasst.',
            '没有可用轨道': 'Keine Spur verfügbar',
            '粘贴歌词文本后会自动生成对齐列表': 'Liedtext einfügen, um die Ausrichtungsliste zu erzeugen',
            '无对应音符': 'Keine passende Note',
            '对齐到前一个音符': 'An vorherige Note ausrichten',
            '对齐到后一个音符': 'An nächste Note ausrichten',
            '字数': 'Zeichen',
            '生成': 'Erzeugt',
            '条': 'Einträge',
            '对齐音符': 'Note ausrichten',
            '该轨道上还没有逐字对齐的歌词': 'Diese Spur hat noch keinen zeichenweise ausgerichteten Liedtext',
            '已载入上一次的逐字对齐': 'Vorherige Zeichenausrichtung geladen',
            '请先粘贴歌词文本': 'Zuerst den Liedtext einfügen',
            '所选轨道没有音符': 'Die gewählte Spur enthält keine Noten',
            '点击钢琴卷帘中的音符，为该字指定对齐位置': 'Klicke eine Note im Piano-Roll, um die Position dieses Zeichens zu setzen',
            '写入歌词': 'Liedtext schreiben',
            '覆盖会清空已有歌词；追加只会替换同轨重叠的部分。': 'Ersetzen löscht vorhandene Liedtexte; Anhängen ersetzt nur überlappende Teile derselben Spur.',
            '追加': 'Anhängen',
            '覆盖': 'Ersetzen',
            '没有可写入的歌词': 'Kein Liedtext zum Schreiben',
            '已写入歌词': 'Liedtext geschrieben',
            '请先选择有音符的轨道并粘贴歌词文本': 'Wähle eine Spur mit Noten und füge den Liedtext ein',
            '请先选中一个歌词片段': 'Zuerst ein Liedtext-Segment auswählen',
            '该片段不是逐字对齐生成的，无法按音符重排': 'Dieses Segment stammt nicht aus der Zeichenausrichtung und kann nicht per Note neu ausgerichtet werden',
            '点击钢琴卷帘中的音符，为该字重新指定对齐位置': 'Klicke eine Note im Piano-Roll, um dieses Zeichen neu auszurichten',
            '已重新对齐后续歌词': 'Folgende Liedtexte neu ausgerichtet',
            '该位置没有可用音符': 'An dieser Position gibt es keine passende Note',
            '无法读取文件': 'Datei kann nicht gelesen werden',
            '快速添加歌词：导入 LRC，或把歌词逐字对齐到人声轨道': 'Liedtext schnell hinzufügen: LRC importieren oder den Text zeichenweise an eine Gesangsspur ausrichten',
            '选中逐字对齐的歌词片段后，点击卷帘中的音符重新对齐': 'Wähle ein zeichenweise ausgerichtetes Liedtext-Segment und klicke eine Note im Roll, um neu auszurichten'
        },
        'fr-FR': {
            '快速添加歌词': 'Ajout rapide de paroles',
            '快速添加': 'Ajout rapide',
            'LRC 导入': 'Import LRC',
            '逐字对齐': 'Aligner caractère par caractère',
            '按当前速度把 LRC 时间换算为 tick': 'Les temps LRC sont convertis en ticks selon le tempo actuel',
            '第一句': 'première ligne',
            '第二句': 'deuxième ligne',
            '选择 LRC 文件': 'Choisir un fichier LRC',
            '清空': 'Vider',
            '歌词轨道': 'Piste de paroles',
            '时间偏移 (秒)': 'Décalage temporel (s)',
            '末句时长 (tick)': 'Durée de la dernière ligne (ticks)',
            '没有解析到带时间标签的歌词行': 'Aucune ligne avec horodatage trouvée',
            '解析到': 'Analysé',
            '句': 'lignes',
            '句因 tick 冲突已顺移': 'lignes décalées à cause de conflits de tick',
            '行没有文字已跳过': 'lignes sans texte ignorées',
            '人声轨道': 'Piste vocale',
            '拆分方式': 'Mode de découpage',
            '按字': 'Par caractère',
            '按词': 'Par mot',
            '粘贴歌词文本，每个字会对齐到所选轨道的一个音符': 'Collez le texte : chaque caractère s\'aligne sur une note de la piste choisie',
            '重新对齐': 'Réaligner',
            '载入已有对齐': 'Charger l\'alignement existant',
            '为选中字点选音符': 'Choisir la note du caractère sélectionné',
            '修改某个字对应的音符后，后面的字会按顺序重新对齐；同一音符上的多个字会合并为一条歌词。': 'Changer la note d\'un caractère réaligne tous les suivants ; les caractères partageant une note sont fusionnés en une seule parole.',
            '没有可用轨道': 'Aucune piste disponible',
            '粘贴歌词文本后会自动生成对齐列表': 'Collez le texte pour générer la liste d\'alignement',
            '无对应音符': 'Aucune note correspondante',
            '对齐到前一个音符': 'Aligner sur la note précédente',
            '对齐到后一个音符': 'Aligner sur la note suivante',
            '字数': 'Caractères',
            '生成': 'Génère',
            '条': 'éléments',
            '对齐音符': 'Aligner la note',
            '该轨道上还没有逐字对齐的歌词': 'Cette piste n\'a pas encore de paroles alignées par caractère',
            '已载入上一次的逐字对齐': 'Alignement précédent chargé',
            '请先粘贴歌词文本': 'Collez d\'abord le texte des paroles',
            '所选轨道没有音符': 'La piste choisie n\'a aucune note',
            '点击钢琴卷帘中的音符，为该字指定对齐位置': 'Cliquez une note du piano roll pour définir la position de ce caractère',
            '写入歌词': 'Écrire les paroles',
            '覆盖会清空已有歌词；追加只会替换同轨重叠的部分。': 'Remplacer efface les paroles existantes ; Ajouter ne remplace que les parties qui se chevauchent sur la même piste.',
            '追加': 'Ajouter',
            '覆盖': 'Remplacer',
            '没有可写入的歌词': 'Aucune parole à écrire',
            '已写入歌词': 'Paroles écrites',
            '请先选择有音符的轨道并粘贴歌词文本': 'Choisissez une piste avec des notes et collez le texte',
            '请先选中一个歌词片段': 'Sélectionnez d\'abord un extrait de paroles',
            '该片段不是逐字对齐生成的，无法按音符重排': 'Cet extrait ne vient pas d\'un alignement par caractère, impossible de le réaligner par note',
            '点击钢琴卷帘中的音符，为该字重新指定对齐位置': 'Cliquez une note du piano roll pour réaligner ce caractère',
            '已重新对齐后续歌词': 'Paroles suivantes réalignées',
            '该位置没有可用音符': 'Aucune note utilisable à cet endroit',
            '无法读取文件': 'Impossible de lire le fichier',
            '快速添加歌词：导入 LRC，或把歌词逐字对齐到人声轨道': 'Ajout rapide de paroles : importez un LRC ou alignez les paroles caractère par caractère sur une piste vocale',
            '选中逐字对齐的歌词片段后，点击卷帘中的音符重新对齐': 'Sélectionnez un extrait aligné par caractère puis cliquez une note du roll pour réaligner'
        },
        'id-ID': {
            '快速添加歌词': 'Tambah lirik cepat',
            '快速添加': 'Tambah cepat',
            'LRC 导入': 'Impor LRC',
            '逐字对齐': 'Sejajarkan per karakter',
            '按当前速度把 LRC 时间换算为 tick': 'Waktu LRC dikonversi ke tick memakai tempo saat ini',
            '第一句': 'baris pertama',
            '第二句': 'baris kedua',
            '选择 LRC 文件': 'Pilih berkas LRC',
            '清空': 'Kosongkan',
            '歌词轨道': 'Lane lirik',
            '时间偏移 (秒)': 'Offset waktu (dtk)',
            '末句时长 (tick)': 'Durasi baris terakhir (tick)',
            '没有解析到带时间标签的歌词行': 'Tidak ada baris lirik dengan tanda waktu',
            '解析到': 'Terurai',
            '句': 'baris',
            '句因 tick 冲突已顺移': 'baris digeser karena konflik tick',
            '行没有文字已跳过': 'baris tanpa teks dilewati',
            '人声轨道': 'Track vokal',
            '拆分方式': 'Mode pemisahan',
            '按字': 'Per karakter',
            '按词': 'Per kata',
            '粘贴歌词文本，每个字会对齐到所选轨道的一个音符': 'Tempel teks lirik; setiap karakter disejajarkan ke satu nada pada track terpilih',
            '重新对齐': 'Sejajarkan ulang',
            '载入已有对齐': 'Muat perataan yang ada',
            '为选中字点选音符': 'Pilih nada untuk karakter terpilih',
            '修改某个字对应的音符后，后面的字会按顺序重新对齐；同一音符上的多个字会合并为一条歌词。': 'Mengubah nada satu karakter akan menyelaraskan ulang karakter berikutnya; beberapa karakter pada nada yang sama digabung menjadi satu lirik.',
            '没有可用轨道': 'Tidak ada track tersedia',
            '粘贴歌词文本后会自动生成对齐列表': 'Tempel teks lirik untuk membuat daftar perataan',
            '无对应音符': 'Tidak ada nada terkait',
            '对齐到前一个音符': 'Sejajarkan ke nada sebelumnya',
            '对齐到后一个音符': 'Sejajarkan ke nada berikutnya',
            '字数': 'Karakter',
            '生成': 'Menghasilkan',
            '条': 'item',
            '对齐音符': 'Sejajarkan nada',
            '该轨道上还没有逐字对齐的歌词': 'Track ini belum punya lirik yang disejajarkan per karakter',
            '已载入上一次的逐字对齐': 'Perataan sebelumnya dimuat',
            '请先粘贴歌词文本': 'Tempel teks lirik terlebih dahulu',
            '所选轨道没有音符': 'Track terpilih tidak punya nada',
            '点击钢琴卷帘中的音符，为该字指定对齐位置': 'Klik nada di piano roll untuk menentukan posisi karakter ini',
            '写入歌词': 'Tulis lirik',
            '覆盖会清空已有歌词；追加只会替换同轨重叠的部分。': 'Ganti menghapus lirik yang ada; Tambah hanya mengganti bagian yang bertumpuk pada lane yang sama.',
            '追加': 'Tambah',
            '覆盖': 'Ganti',
            '没有可写入的歌词': 'Tidak ada lirik untuk ditulis',
            '已写入歌词': 'Lirik ditulis',
            '请先选择有音符的轨道并粘贴歌词文本': 'Pilih track bernada dan tempel teks lirik',
            '请先选中一个歌词片段': 'Pilih dulu potongan lirik',
            '该片段不是逐字对齐生成的，无法按音符重排': 'Potongan ini bukan hasil perataan per karakter, tidak bisa diselaraskan ulang per nada',
            '点击钢琴卷帘中的音符，为该字重新指定对齐位置': 'Klik nada di piano roll untuk menyelaraskan ulang karakter ini',
            '已重新对齐后续歌词': 'Lirik berikutnya diselaraskan ulang',
            '该位置没有可用音符': 'Tidak ada nada yang bisa dipakai di posisi itu',
            '无法读取文件': 'Tidak dapat membaca berkas',
            '快速添加歌词：导入 LRC，或把歌词逐字对齐到人声轨道': 'Tambah lirik cepat: impor LRC atau sejajarkan lirik per karakter ke track vokal',
            '选中逐字对齐的歌词片段后，点击卷帘中的音符重新对齐': 'Pilih potongan lirik yang disejajarkan per karakter, lalu klik nada di roll untuk menyelaraskan ulang'
        }
    };
    for (_nl in _lyricsQuickI18n) {
        if (Object.prototype.hasOwnProperty.call(_lyricsQuickI18n, _nl)) Object.assign(UI_TEXT[_nl], _lyricsQuickI18n[_nl]);
    }

    // ============ 歌词轨道 / 导出子菜单 文案 (9 种非中文语言) ============
    var _lyricLaneI18n = {
        'en-US': {
            '导出为 NBS': 'Export as NBS',
            '导出为 MNB 工程': 'Export as MNB project',
            '导出歌词元数据': 'Export lyric metadata',
            '标准 NBS 歌曲文件，不含歌词': 'Standard NBS song file, lyrics not included',
            '工程压缩包，可携带歌词与自定义音色': 'Project archive that can carry lyrics and custom sounds',
            '仅导出歌词轨道与歌词块 (JSON)': 'Export only lyric lanes and clips (JSON)',
            '导入 MIDI': 'Import MIDI',
            '只能打开 .nbs、.mnb 或 MIDI 文件': 'Only .nbs, .mnb or MIDI files can be opened',
            '添加歌词轨道': 'Add lyric lane',
            '歌词轨道数量已达上限': 'Lyric lane limit reached',
            '按音符重新对齐': 'Re-align by note',
            '编辑文字': 'Edit text',
            '请先添加歌词轨道': 'Add a lyric lane first',
            '把使用到的音色音频一起打包': 'Include the used sound samples',
            '把歌词轨道与歌词块一起打包（lyrics.json）': 'Include lyric lanes and clips (lyrics.json)',
            '.nbs 不包含歌词；要保留歌词请导出 MNB 工程，或单独导出歌词元数据。': '.nbs does not contain lyrics; use Export as MNB project or export lyric metadata separately.',
            '.nbs 只保存合并后的音符；要保留片段请导出 MNB 工程。': '.nbs stores merged notes only; use Export as MNB project to keep segments.',
            '合并片段：首尾相接，消除空隙': 'Merge segments: join end to end, no gaps',
            '保留片段：记录每段分割位置（segments.json）': 'Keep segments: record each split position (segments.json)',
            '已导出歌词元数据': 'Lyric metadata exported',
            '当前没有歌词可导出': 'No lyrics to export',
            '导出内容：歌词轨道与歌词块（JSON），可在其它工程中单独导入。': 'Contents: lyric lanes and clips (JSON); can be imported into another project separately.'
        },
        'ja-JP': {
            '导出为 NBS': 'NBS として書き出す',
            '导出为 MNB 工程': 'MNB プロジェクトとして書き出す',
            '导出歌词元数据': '歌詞メタデータを書き出す',
            '标准 NBS 歌曲文件，不含歌词': '標準 NBS 曲ファイル (歌詞は含みません)',
            '工程压缩包，可携带歌词与自定义音色': '歌詞や独自音色を同梱できるプロジェクト書庫',
            '仅导出歌词轨道与歌词块 (JSON)': '歌詞レーンと歌詞ブロックのみ書き出す (JSON)',
            '导入 MIDI': 'MIDI を読み込む',
            '只能打开 .nbs、.mnb 或 MIDI 文件': '.nbs・.mnb・MIDI のみ開けます',
            '添加歌词轨道': '歌詞レーンを追加',
            '歌词轨道数量已达上限': '歌詞レーンの上限に達しました',
            '按音符重新对齐': '音符で再整列',
            '编辑文字': 'テキストを編集',
            '请先添加歌词轨道': '先に歌詞レーンを追加してください',
            '把使用到的音色音频一起打包': '使用した音色の音声を同梱する',
            '把歌词轨道与歌词块一起打包（lyrics.json）': '歌詞レーンとブロックを同梱する (lyrics.json)',
            '.nbs 不包含歌词；要保留歌词请导出 MNB 工程，或单独导出歌词元数据。': '.nbs に歌詞は含まれません。歌詞を残すには MNB プロジェクトか歌詞メタデータを書き出してください。',
            '.nbs 只保存合并后的音符；要保留片段请导出 MNB 工程。': '.nbs は結合後の音符のみ保存します。片段を残すには MNB プロジェクトを書き出してください。',
            '合并片段：首尾相接，消除空隙': '片段を結合：隙間なく連結',
            '保留片段：记录每段分割位置（segments.json）': '片段を保持：分割位置を記録 (segments.json)',
            '已导出歌词元数据': '歌詞メタデータを書き出しました',
            '当前没有歌词可导出': '書き出せる歌詞がありません',
            '导出内容：歌词轨道与歌词块（JSON），可在其它工程中单独导入。': '内容：歌詞レーンと歌詞ブロック (JSON)。他のプロジェクトに単独で読み込めます。'
        },
        'ko-KR': {
            '导出为 NBS': 'NBS로 내보내기',
            '导出为 MNB 工程': 'MNB 프로젝트로 내보내기',
            '导出歌词元数据': '가사 메타데이터 내보내기',
            '标准 NBS 歌曲文件，不含歌词': '표준 NBS 곡 파일 (가사 미포함)',
            '工程压缩包，可携带歌词与自定义音色': '가사와 사용자 음색을 함께 담을 수 있는 프로젝트 압축 파일',
            '仅导出歌词轨道与歌词块 (JSON)': '가사 레인과 블록만 내보내기 (JSON)',
            '导入 MIDI': 'MIDI 가져오기',
            '只能打开 .nbs、.mnb 或 MIDI 文件': '.nbs, .mnb 또는 MIDI 파일만 열 수 있습니다',
            '添加歌词轨道': '가사 레인 추가',
            '歌词轨道数量已达上限': '가사 레인 한도에 도달했습니다',
            '按音符重新对齐': '음표로 다시 정렬',
            '编辑文字': '텍스트 편집',
            '请先添加歌词轨道': '먼저 가사 레인을 추가하세요',
            '把使用到的音色音频一起打包': '사용한 음색 오디오 함께 담기',
            '把歌词轨道与歌词块一起打包（lyrics.json）': '가사 레인과 블록 함께 담기 (lyrics.json)',
            '.nbs 不包含歌词；要保留歌词请导出 MNB 工程，或单独导出歌词元数据。': '.nbs에는 가사가 포함되지 않습니다. 가사를 남기려면 MNB 프로젝트나 가사 메타데이터를 내보내세요.',
            '.nbs 只保存合并后的音符；要保留片段请导出 MNB 工程。': '.nbs는 병합된 음표만 저장합니다. 구간을 남기려면 MNB 프로젝트를 내보내세요.',
            '合并片段：首尾相接，消除空隙': '구간 병합: 끝과 끝을 붙여 빈틈 제거',
            '保留片段：记录每段分割位置（segments.json）': '구간 유지: 분할 위치 기록 (segments.json)',
            '已导出歌词元数据': '가사 메타데이터를 내보냈습니다',
            '当前没有歌词可导出': '내보낼 가사가 없습니다',
            '导出内容：歌词轨道与歌词块（JSON），可在其它工程中单独导入。': '내용: 가사 레인과 블록 (JSON). 다른 프로젝트에 단독으로 가져올 수 있습니다.'
        },
        'es-ES': {
            '导出为 NBS': 'Exportar como NBS',
            '导出为 MNB 工程': 'Exportar como proyecto MNB',
            '导出歌词元数据': 'Exportar metadatos de letras',
            '标准 NBS 歌曲文件，不含歌词': 'Archivo NBS estándar, sin letras',
            '工程压缩包，可携带歌词与自定义音色': 'Archivo de proyecto que puede incluir letras y sonidos personalizados',
            '仅导出歌词轨道与歌词块 (JSON)': 'Exportar solo pistas y bloques de letras (JSON)',
            '导入 MIDI': 'Importar MIDI',
            '只能打开 .nbs、.mnb 或 MIDI 文件': 'Solo se pueden abrir archivos .nbs, .mnb o MIDI',
            '添加歌词轨道': 'Añadir pista de letra',
            '歌词轨道数量已达上限': 'Se alcanzó el límite de pistas de letra',
            '按音符重新对齐': 'Realinear por nota',
            '编辑文字': 'Editar texto',
            '请先添加歌词轨道': 'Añade primero una pista de letra',
            '把使用到的音色音频一起打包': 'Incluir las muestras de sonido usadas',
            '把歌词轨道与歌词块一起打包（lyrics.json）': 'Incluir pistas y bloques de letras (lyrics.json)',
            '.nbs 不包含歌词；要保留歌词请导出 MNB 工程，或单独导出歌词元数据。': 'El .nbs no contiene letras; usa Exportar como proyecto MNB o exporta los metadatos de letras.',
            '.nbs 只保存合并后的音符；要保留片段请导出 MNB 工程。': 'El .nbs solo guarda las notas combinadas; usa el proyecto MNB para conservar los segmentos.',
            '合并片段：首尾相接，消除空隙': 'Combinar segmentos: unir extremos, sin huecos',
            '保留片段：记录每段分割位置（segments.json）': 'Conservar segmentos: registrar cada corte (segments.json)',
            '已导出歌词元数据': 'Metadatos de letras exportados',
            '当前没有歌词可导出': 'No hay letras para exportar',
            '导出内容：歌词轨道与歌词块（JSON），可在其它工程中单独导入。': 'Contenido: pistas y bloques de letras (JSON); se pueden importar en otro proyecto por separado.'
        },
        'pt-BR': {
            '导出为 NBS': 'Exportar como NBS',
            '导出为 MNB 工程': 'Exportar como projeto MNB',
            '导出歌词元数据': 'Exportar metadados de letras',
            '标准 NBS 歌曲文件，不含歌词': 'Arquivo NBS padrão, sem letras',
            '工程压缩包，可携带歌词与自定义音色': 'Pacote de projeto que pode incluir letras e sons personalizados',
            '仅导出歌词轨道与歌词块 (JSON)': 'Exportar apenas faixas e blocos de letras (JSON)',
            '导入 MIDI': 'Importar MIDI',
            '只能打开 .nbs、.mnb 或 MIDI 文件': 'Só é possível abrir arquivos .nbs, .mnb ou MIDI',
            '添加歌词轨道': 'Adicionar faixa de letra',
            '歌词轨道数量已达上限': 'Limite de faixas de letra atingido',
            '按音符重新对齐': 'Realinhar por nota',
            '编辑文字': 'Editar texto',
            '请先添加歌词轨道': 'Adicione uma faixa de letra primeiro',
            '把使用到的音色音频一起打包': 'Incluir as amostras de som usadas',
            '把歌词轨道与歌词块一起打包（lyrics.json）': 'Incluir faixas e blocos de letras (lyrics.json)',
            '.nbs 不包含歌词；要保留歌词请导出 MNB 工程，或单独导出歌词元数据。': 'O .nbs não contém letras; use Exportar como projeto MNB ou exporte os metadados de letras.',
            '.nbs 只保存合并后的音符；要保留片段请导出 MNB 工程。': 'O .nbs guarda apenas as notas combinadas; use o projeto MNB para manter os segmentos.',
            '合并片段：首尾相接，消除空隙': 'Combinar segmentos: unir pontas, sem lacunas',
            '保留片段：记录每段分割位置（segments.json）': 'Manter segmentos: registrar cada corte (segments.json)',
            '已导出歌词元数据': 'Metadados de letras exportados',
            '当前没有歌词可导出': 'Nenhuma letra para exportar',
            '导出内容：歌词轨道与歌词块（JSON），可在其它工程中单独导入。': 'Conteúdo: faixas e blocos de letras (JSON); pode ser importado em outro projeto separadamente.'
        },
        'ru-RU': {
            '导出为 NBS': 'Экспорт в NBS',
            '导出为 MNB 工程': 'Экспорт в проект MNB',
            '导出歌词元数据': 'Экспорт метаданных текста',
            '标准 NBS 歌曲文件，不含歌词': 'Стандартный файл NBS, без текста',
            '工程压缩包，可携带歌词与自定义音色': 'Архив проекта, может содержать текст и свои звуки',
            '仅导出歌词轨道与歌词块 (JSON)': 'Экспортировать только дорожки и блоки текста (JSON)',
            '导入 MIDI': 'Импорт MIDI',
            '只能打开 .nbs、.mnb 或 MIDI 文件': 'Можно открывать только файлы .nbs, .mnb или MIDI',
            '添加歌词轨道': 'Добавить дорожку текста',
            '歌词轨道数量已达上限': 'Достигнут предел дорожек текста',
            '按音符重新对齐': 'Выровнять по ноте',
            '编辑文字': 'Изменить текст',
            '请先添加歌词轨道': 'Сначала добавьте дорожку текста',
            '把使用到的音色音频一起打包': 'Включить используемые сэмплы',
            '把歌词轨道与歌词块一起打包（lyrics.json）': 'Включить дорожки и блоки текста (lyrics.json)',
            '.nbs 不包含歌词；要保留歌词请导出 MNB 工程，或单独导出歌词元数据。': 'В .nbs нет текста; используйте экспорт проекта MNB или экспортируйте метаданные текста отдельно.',
            '.nbs 只保存合并后的音符；要保留片段请导出 MNB 工程。': '.nbs хранит только объединённые ноты; для фрагментов используйте проект MNB.',
            '合并片段：首尾相接，消除空隙': 'Объединить фрагменты: встык, без пропусков',
            '保留片段：记录每段分割位置（segments.json）': 'Сохранить фрагменты: записать позиции разрезов (segments.json)',
            '已导出歌词元数据': 'Метаданные текста экспортированы',
            '当前没有歌词可导出': 'Нет текста для экспорта',
            '导出内容：歌词轨道与歌词块（JSON），可在其它工程中单独导入。': 'Содержимое: дорожки и блоки текста (JSON); можно импортировать в другой проект отдельно.'
        },
        'de-DE': {
            '导出为 NBS': 'Als NBS exportieren',
            '导出为 MNB 工程': 'Als MNB-Projekt exportieren',
            '导出歌词元数据': 'Liedtext-Metadaten exportieren',
            '标准 NBS 歌曲文件，不含歌词': 'Standard-NBS-Datei, ohne Liedtext',
            '工程压缩包，可携带歌词与自定义音色': 'Projektarchiv, kann Liedtext und eigene Sounds enthalten',
            '仅导出歌词轨道与歌词块 (JSON)': 'Nur Liedtext-Spuren und -Blöcke exportieren (JSON)',
            '导入 MIDI': 'MIDI importieren',
            '只能打开 .nbs、.mnb 或 MIDI 文件': 'Es lassen sich nur .nbs-, .mnb- oder MIDI-Dateien öffnen',
            '添加歌词轨道': 'Liedtext-Spur hinzufügen',
            '歌词轨道数量已达上限': 'Maximale Zahl an Liedtext-Spuren erreicht',
            '按音符重新对齐': 'Per Note neu ausrichten',
            '编辑文字': 'Text bearbeiten',
            '请先添加歌词轨道': 'Zuerst eine Liedtext-Spur hinzufügen',
            '把使用到的音色音频一起打包': 'Verwendete Klangdateien mitpacken',
            '把歌词轨道与歌词块一起打包（lyrics.json）': 'Liedtext-Spuren und -Blöcke mitpacken (lyrics.json)',
            '.nbs 不包含歌词；要保留歌词请导出 MNB 工程，或单独导出歌词元数据。': '.nbs enthält keinen Liedtext; nutze „Als MNB-Projekt exportieren" oder exportiere die Liedtext-Metadaten.',
            '.nbs 只保存合并后的音符；要保留片段请导出 MNB 工程。': '.nbs speichert nur zusammengefügte Noten; für Segmente das MNB-Projekt exportieren.',
            '合并片段：首尾相接，消除空隙': 'Segmente zusammenfügen: Ende an Anfang, ohne Lücken',
            '保留片段：记录每段分割位置（segments.json）': 'Segmente behalten: Schnittpositionen speichern (segments.json)',
            '已导出歌词元数据': 'Liedtext-Metadaten exportiert',
            '当前没有歌词可导出': 'Kein Liedtext zum Exportieren',
            '导出内容：歌词轨道与歌词块（JSON），可在其它工程中单独导入。': 'Inhalt: Liedtext-Spuren und -Blöcke (JSON); separat in ein anderes Projekt importierbar.'
        },
        'fr-FR': {
            '导出为 NBS': 'Exporter en NBS',
            '导出为 MNB 工程': 'Exporter en projet MNB',
            '导出歌词元数据': 'Exporter les métadonnées de paroles',
            '标准 NBS 歌曲文件，不含歌词': 'Fichier NBS standard, sans paroles',
            '工程压缩包，可携带歌词与自定义音色': 'Archive de projet pouvant contenir les paroles et les sons personnalisés',
            '仅导出歌词轨道与歌词块 (JSON)': 'Exporter uniquement les pistes et blocs de paroles (JSON)',
            '导入 MIDI': 'Importer un MIDI',
            '只能打开 .nbs、.mnb 或 MIDI 文件': 'Seuls les fichiers .nbs, .mnb ou MIDI peuvent être ouverts',
            '添加歌词轨道': 'Ajouter une piste de paroles',
            '歌词轨道数量已达上限': 'Limite de pistes de paroles atteinte',
            '按音符重新对齐': 'Réaligner sur une note',
            '编辑文字': 'Modifier le texte',
            '请先添加歌词轨道': 'Ajoutez d\'abord une piste de paroles',
            '把使用到的音色音频一起打包': 'Inclure les échantillons de son utilisés',
            '把歌词轨道与歌词块一起打包（lyrics.json）': 'Inclure les pistes et blocs de paroles (lyrics.json)',
            '.nbs 不包含歌词；要保留歌词请导出 MNB 工程，或单独导出歌词元数据。': 'Le .nbs ne contient pas les paroles ; utilisez « Exporter en projet MNB » ou exportez les métadonnées de paroles.',
            '.nbs 只保存合并后的音符；要保留片段请导出 MNB 工程。': 'Le .nbs n\'enregistre que les notes fusionnées ; utilisez le projet MNB pour garder les segments.',
            '合并片段：首尾相接，消除空隙': 'Fusionner les segments : bout à bout, sans trous',
            '保留片段：记录每段分割位置（segments.json）': 'Conserver les segments : enregistrer chaque découpe (segments.json)',
            '已导出歌词元数据': 'Métadonnées de paroles exportées',
            '当前没有歌词可导出': 'Aucune parole à exporter',
            '导出内容：歌词轨道与歌词块（JSON），可在其它工程中单独导入。': 'Contenu : pistes et blocs de paroles (JSON) ; importables séparément dans un autre projet.'
        },
        'id-ID': {
            '导出为 NBS': 'Ekspor sebagai NBS',
            '导出为 MNB 工程': 'Ekspor sebagai proyek MNB',
            '导出歌词元数据': 'Ekspor metadata lirik',
            '标准 NBS 歌曲文件，不含歌词': 'Berkas NBS standar, tanpa lirik',
            '工程压缩包，可携带歌词与自定义音色': 'Arsip proyek yang bisa membawa lirik dan suara khusus',
            '仅导出歌词轨道与歌词块 (JSON)': 'Ekspor hanya lane dan blok lirik (JSON)',
            '导入 MIDI': 'Impor MIDI',
            '只能打开 .nbs、.mnb 或 MIDI 文件': 'Hanya berkas .nbs, .mnb, atau MIDI yang bisa dibuka',
            '添加歌词轨道': 'Tambah lane lirik',
            '歌词轨道数量已达上限': 'Batas lane lirik tercapai',
            '按音符重新对齐': 'Sejajarkan ulang per nada',
            '编辑文字': 'Ubah teks',
            '请先添加歌词轨道': 'Tambah lane lirik terlebih dahulu',
            '把使用到的音色音频一起打包': 'Sertakan sampel suara yang dipakai',
            '把歌词轨道与歌词块一起打包（lyrics.json）': 'Sertakan lane dan blok lirik (lyrics.json)',
            '.nbs 不包含歌词；要保留歌词请导出 MNB 工程，或单独导出歌词元数据。': '.nbs tidak memuat lirik; gunakan Ekspor sebagai proyek MNB atau ekspor metadata lirik terpisah.',
            '.nbs 只保存合并后的音符；要保留片段请导出 MNB 工程。': '.nbs hanya menyimpan nada gabungan; gunakan proyek MNB untuk mempertahankan segmen.',
            '合并片段：首尾相接，消除空隙': 'Gabung segmen: sambung rapat, tanpa celah',
            '保留片段：记录每段分割位置（segments.json）': 'Pertahankan segmen: catat posisi potongan (segments.json)',
            '已导出歌词元数据': 'Metadata lirik diekspor',
            '当前没有歌词可导出': 'Tidak ada lirik untuk diekspor',
            '导出内容：歌词轨道与歌词块（JSON），可在其它工程中单独导入。': 'Isi: lane dan blok lirik (JSON); bisa diimpor terpisah ke proyek lain.'
        }
    };
    for (_nl in _lyricLaneI18n) {
        if (Object.prototype.hasOwnProperty.call(_lyricLaneI18n, _nl)) Object.assign(UI_TEXT[_nl], _lyricLaneI18n[_nl]);
    }

    // ============ 歌词临时轨道 (剪映风格) 文案 (9 种非中文语言) ============
    var _lyricsLaneI18n = {
        'en-US': {
            '歌词': 'Lyrics',
            '歌词编辑模式：双击空白处新建歌词片段，双击片段编辑文字，拖动片段可移动或拉伸': 'Lyrics edit mode: double-click empty space to add a clip, double-click a clip to edit its text, drag a clip to move or stretch it',
            '＋轨1': '＋Lane 1', '＋轨2': '＋Lane 2', '＋轨3': '＋Lane 3',
            '在播放头位置新建歌词片段': 'Add a lyric clip at the playhead',
            '请输入文本': 'Please enter text'
        },
        'es-ES': {
            '歌词': 'Letra',
            '歌词编辑模式：双击空白处新建歌词片段，双击片段编辑文字，拖动片段可移动或拉伸': 'Modo de edición de letra: haz doble clic en un espacio vacío para añadir un fragmento, doble clic en un fragmento para editar su texto, arrastra un fragmento para moverlo o estirarlo',
            '＋轨1': '＋Pista 1', '＋轨2': '＋Pista 2', '＋轨3': '＋Pista 3',
            '在播放头位置新建歌词片段': 'Añadir un fragmento de letra en el cursor de reproducción',
            '请输入文本': 'Introduce el texto'
        },
        'pt-BR': {
            '歌词': 'Letra',
            '歌词编辑模式：双击空白处新建歌词片段，双击片段编辑文字，拖动片段可移动或拉伸': 'Modo de edição de letra: clique duas vezes em um espaço vazio para adicionar um trecho, clique duas vezes em um trecho para editar o texto, arraste um trecho para movê-lo ou esticá-lo',
            '＋轨1': '＋Faixa 1', '＋轨2': '＋Faixa 2', '＋轨3': '＋Faixa 3',
            '在播放头位置新建歌词片段': 'Adicionar um trecho de letra na posição do cursor',
            '请输入文本': 'Digite o texto'
        },
        'ru-RU': {
            '歌词': 'Текст',
            '歌词编辑模式：双击空白处新建歌词片段，双击片段编辑文字，拖动片段可移动或拉伸': 'Режим редактирования текста: двойной щелчок по пустому месту — добавить фрагмент, двойной щелчок по фрагменту — изменить текст, перетащите фрагмент, чтобы переместить или растянуть',
            '＋轨1': '＋Дорожка 1', '＋轨2': '＋Дорожка 2', '＋轨3': '＋Дорожка 3',
            '在播放头位置新建歌词片段': 'Добавить фрагмент текста на позиции курсора',
            '请输入文本': 'Введите текст'
        },
        'de-DE': {
            '歌词': 'Songtext',
            '歌词编辑模式：双击空白处新建歌词片段，双击片段编辑文字，拖动片段可移动或拉伸': 'Songtext-Bearbeitungsmodus: Doppelklick auf leeren Bereich fügt ein Segment hinzu, Doppelklick auf ein Segment bearbeitet den Text, Ziehen verschiebt oder streckt das Segment',
            '＋轨1': '＋Spur 1', '＋轨2': '＋Spur 2', '＋轨3': '＋Spur 3',
            '在播放头位置新建歌词片段': 'Ein Songtext-Segment an der Abspielposition hinzufügen',
            '请输入文本': 'Text eingeben'
        },
        'fr-FR': {
            '歌词': 'Paroles',
            '歌词编辑模式：双击空白处新建歌词片段，双击片段编辑文字，拖动片段可移动或拉伸': 'Mode d\'édition des paroles : double-cliquez sur un espace vide pour ajouter un segment, double-cliquez sur un segment pour modifier le texte, faites glisser un segment pour le déplacer ou l\'étirer',
            '＋轨1': '＋Piste 1', '＋轨2': '＋Piste 2', '＋轨3': '＋Piste 3',
            '在播放头位置新建歌词片段': 'Ajouter un segment de paroles à la position de lecture',
            '请输入文本': 'Saisir le texte'
        },
        'ja-JP': {
            '歌词': '歌詞',
            '歌词编辑模式：双击空白处新建歌词片段，双击片段编辑文字，拖动片段可移动或拉伸': '歌詞編集モード：空白をダブルクリックでセグメントを追加、セグメントをダブルクリックでテキスト編集、ドラッグで移動・伸縮できます',
            '＋轨1': '＋トラック1', '＋轨2': '＋トラック2', '＋轨3': '＋トラック3',
            '在播放头位置新建歌词片段': '再生位置に歌詞セグメントを追加',
            '请输入文本': 'テキストを入力'
        },
        'ko-KR': {
            '歌词': '가사',
            '歌词编辑模式：双击空白处新建歌词片段，双击片段编辑文字，拖动片段可移动或拉伸': '가사 편집 모드: 빈 곳을 두 번 클릭하여 구간 추가, 구간을 두 번 클릭하여 텍스트 편집, 드래그하여 이동하거나 늘릴 수 있습니다',
            '＋轨1': '＋트랙 1', '＋轨2': '＋트랙 2', '＋轨3': '＋트랙 3',
            '在播放头位置新建歌词片段': '재생 위치에 가사 구간 추가',
            '请输入文本': '텍스트 입력'
        },
        'id-ID': {
            '歌词': 'Lirik',
            '歌词编辑模式：双击空白处新建歌词片段，双击片段编辑文字，拖动片段可移动或拉伸': 'Mode edit lirik: klik dua kali ruang kosong untuk menambah segmen, klik dua kali segmen untuk mengedit teks, seret segmen untuk memindahkan atau meregangkannya',
            '＋轨1': '＋Trek 1', '＋轨2': '＋Trek 2', '＋轨3': '＋Trek 3',
            '在播放头位置新建歌词片段': 'Tambah segmen lirik di posisi pemutaran',
            '请输入文本': 'Masukkan teks'
        }
    };
    for (_nl in _lyricsLaneI18n) {
        if (Object.prototype.hasOwnProperty.call(_lyricsLaneI18n, _nl)) Object.assign(UI_TEXT[_nl], _lyricsLaneI18n[_nl]);
    }

    // ============ 歌词导入还原文案 (9 种非中文语言) ============
    var _lyricsImportI18n = {
        'en-US': {
            '导入歌词 (JSON)': 'Import lyrics (JSON)',
            '导入歌词': 'Import lyrics',
            '读取歌词数据…': 'Reading lyric data…',
            '歌词导入失败': 'Lyrics import failed',
            '歌词文件中没有有效的歌词数据。': 'The lyrics file contains no valid lyric data.',
            '当前已有歌词标注': 'Existing lyrics',
            '导入将覆盖当前歌词标注，是否继续？': 'Importing will overwrite the current lyrics. Continue?',
            '已导入歌词标注': 'Lyrics imported',
            '已还原歌词标注': 'Lyrics restored',
            '歌词数据解析失败，已跳过。': 'Failed to parse lyric data, skipped.'
        },
        'ja-JP': {
            '导入歌词 (JSON)': '歌詞をインポート (JSON)',
            '导入歌词': '歌詞のインポート',
            '读取歌词数据…': '歌詞データを読み込み中…',
            '歌词导入失败': '歌詞のインポートに失敗しました',
            '歌词文件中没有有效的歌词数据。': '歌詞ファイルに有効な歌詞データがありません。',
            '当前已有歌词标注': '現在の歌詞',
            '导入将覆盖当前歌词标注，是否继续？': 'インポートすると現在の歌詞が上書きされます。続行しますか？',
            '已导入歌词标注': '歌詞をインポートしました',
            '已还原歌词标注': '歌詞を復元しました',
            '歌词数据解析失败，已跳过。': '歌詞データの解析に失敗したため、スキップしました。'
        },
        'ko-KR': {
            '导入歌词 (JSON)': '가사 가져오기 (JSON)',
            '导入歌词': '가사 가져오기',
            '读取歌词数据…': '가사 데이터 읽는 중…',
            '歌词导入失败': '가사 가져오기 실패',
            '歌词文件中没有有效的歌词数据。': '가사 파일에 유효한 가사 데이터가 없습니다.',
            '当前已有歌词标注': '현재 가사',
            '导入将覆盖当前歌词标注，是否继续？': '가져오면 현재 가사가 덮어써집니다. 계속할까요?',
            '已导入歌词标注': '가사를 가져왔습니다',
            '已还原歌词标注': '가사를 복원했습니다',
            '歌词数据解析失败，已跳过。': '가사 데이터를 해석하지 못해 건너뛰었습니다.'
        },
        'es-ES': {
            '导入歌词 (JSON)': 'Importar letras (JSON)',
            '导入歌词': 'Importar letras',
            '读取歌词数据…': 'Leyendo datos de letras…',
            '歌词导入失败': 'Error al importar las letras',
            '歌词文件中没有有效的歌词数据。': 'El archivo de letras no contiene datos de letras válidos.',
            '当前已有歌词标注': 'Letras actuales',
            '导入将覆盖当前歌词标注，是否继续？': 'La importación sobrescribirá las letras actuales. ¿Continuar?',
            '已导入歌词标注': 'Letras importadas',
            '已还原歌词标注': 'Letras restauradas',
            '歌词数据解析失败，已跳过。': 'No se pudieron analizar los datos de letras; se omitieron.'
        },
        'pt-BR': {
            '导入歌词 (JSON)': 'Importar letras (JSON)',
            '导入歌词': 'Importar letras',
            '读取歌词数据…': 'Lendo dados das letras…',
            '歌词导入失败': 'Falha ao importar as letras',
            '歌词文件中没有有效的歌词数据。': 'O arquivo de letras não contém dados de letras válidos.',
            '当前已有歌词标注': 'Letras atuais',
            '导入将覆盖当前歌词标注，是否继续？': 'A importação substituirá as letras atuais. Continuar?',
            '已导入歌词标注': 'Letras importadas',
            '已还原歌词标注': 'Letras restauradas',
            '歌词数据解析失败，已跳过。': 'Não foi possível analisar os dados das letras; ignorado.'
        },
        'ru-RU': {
            '导入歌词 (JSON)': 'Импорт текста (JSON)',
            '导入歌词': 'Импорт текста',
            '读取歌词数据…': 'Чтение данных текста…',
            '歌词导入失败': 'Не удалось импортировать текст',
            '歌词文件中没有有效的歌词数据。': 'Файл не содержит допустимых данных текста.',
            '当前已有歌词标注': 'Текущий текст',
            '导入将覆盖当前歌词标注，是否继续？': 'Импорт перезапишет текущий текст. Продолжить?',
            '已导入歌词标注': 'Текст импортирован',
            '已还原歌词标注': 'Текст восстановлен',
            '歌词数据解析失败，已跳过。': 'Не удалось разобрать данные текста, пропущено.'
        },
        'de-DE': {
            '导入歌词 (JSON)': 'Liedtext importieren (JSON)',
            '导入歌词': 'Liedtext importieren',
            '读取歌词数据…': 'Liedtextdaten werden gelesen…',
            '歌词导入失败': 'Liedtext-Import fehlgeschlagen',
            '歌词文件中没有有效的歌词数据。': 'Die Datei enthält keine gültigen Liedtextdaten.',
            '当前已有歌词标注': 'Vorhandene Liedtexte',
            '导入将覆盖当前歌词标注，是否继续？': 'Der Import überschreibt die vorhandenen Liedtexte. Fortfahren?',
            '已导入歌词标注': 'Liedtexte importiert',
            '已还原歌词标注': 'Liedtexte wiederhergestellt',
            '歌词数据解析失败，已跳过。': 'Liedtextdaten konnten nicht gelesen werden, übersprungen.'
        },
        'fr-FR': {
            '导入歌词 (JSON)': 'Importer les paroles (JSON)',
            '导入歌词': 'Importer les paroles',
            '读取歌词数据…': 'Lecture des données de paroles…',
            '歌词导入失败': 'Échec de l\'import des paroles',
            '歌词文件中没有有效的歌词数据。': 'Le fichier de paroles ne contient aucune donnée valide.',
            '当前已有歌词标注': 'Paroles actuelles',
            '导入将覆盖当前歌词标注，是否继续？': 'L\'import va remplacer les paroles actuelles. Continuer ?',
            '已导入歌词标注': 'Paroles importées',
            '已还原歌词标注': 'Paroles restaurées',
            '歌词数据解析失败，已跳过。': 'Impossible d\'analyser les données de paroles, ignoré.'
        },
        'id-ID': {
            '导入歌词 (JSON)': 'Impor lirik (JSON)',
            '导入歌词': 'Impor lirik',
            '读取歌词数据…': 'Membaca data lirik…',
            '歌词导入失败': 'Gagal mengimpor lirik',
            '歌词文件中没有有效的歌词数据。': 'Berkas lirik tidak berisi data lirik yang valid.',
            '当前已有歌词标注': 'Lirik saat ini',
            '导入将覆盖当前歌词标注，是否继续？': 'Impor akan menimpa lirik saat ini. Lanjutkan?',
            '已导入歌词标注': 'Lirik diimpor',
            '已还原歌词标注': 'Lirik dipulihkan',
            '歌词数据解析失败，已跳过。': 'Gagal mengurai data lirik, dilewati.'
        }
    };
    for (_nl in _lyricsImportI18n) {
        if (Object.prototype.hasOwnProperty.call(_lyricsImportI18n, _nl)) Object.assign(UI_TEXT[_nl], _lyricsImportI18n[_nl]);
    }

    var _fpsI18n = {
        'en-US': {
            '画面 FPS:': 'Display FPS:', '30 FPS': '30 FPS', '60 FPS': '60 FPS', '垂直同步': 'VSync', 'FPS: ': 'FPS: '
        },
        'es-ES': {
            '画面 FPS:': 'FPS de pantalla:', '30 FPS': '30 FPS', '60 FPS': '60 FPS', '垂直同步': 'Sincronización vertical', 'FPS: ': 'FPS: '
        },
        'pt-BR': {
            '画面 FPS:': 'FPS da tela:', '30 FPS': '30 FPS', '60 FPS': '60 FPS', '垂直同步': 'Sincronização vertical', 'FPS: ': 'FPS: '
        },
        'ru-RU': {
            '画面 FPS:': 'FPS экрана:', '30 FPS': '30 FPS', '60 FPS': '60 FPS', '垂直同步': 'Вертикальная синхронизация', 'FPS: ': 'FPS: '
        },
        'de-DE': {
            '画面 FPS:': 'Anzeige-FPS:', '30 FPS': '30 FPS', '60 FPS': '60 FPS', '垂直同步': 'V-Sync', 'FPS: ': 'FPS: '
        },
        'fr-FR': {
            '画面 FPS:': 'FPS d’affichage :', '30 FPS': '30 FPS', '60 FPS': '60 FPS', '垂直同步': 'Synchronisation verticale', 'FPS: ': 'FPS : '
        },
        'ja-JP': {
            '画面 FPS:': '表示 FPS:', '30 FPS': '30 FPS', '60 FPS': '60 FPS', '垂直同步': '垂直同期', 'FPS: ': 'FPS: '
        },
        'ko-KR': {
            '画面 FPS:': '화면 FPS:', '30 FPS': '30 FPS', '60 FPS': '60 FPS', '垂直同步': '수직 동기화', 'FPS: ': 'FPS: '
        },
        'id-ID': {
            '画面 FPS:': 'FPS tampilan:', '30 FPS': '30 FPS', '60 FPS': '60 FPS', '垂直同步': 'Sinkronisasi vertikal', 'FPS: ': 'FPS: '
        }
    };
    for (_nl in _fpsI18n) {
        if (Object.prototype.hasOwnProperty.call(_fpsI18n, _nl)) Object.assign(UI_TEXT[_nl], _fpsI18n[_nl]);
    }

    // ------------------------------------------------------------------
    // 英文补齐 (en-US 是全语言的回退基底, 见 translate() 的 fallback 链):
    // 顶栏进度信息 / 设置分组 / MIDI 后处理 / 轨道侧栏等界面上仍会露出中文的
    // 词条集中补在这里。其它语言未单独翻译时自动回退到这批英文, 不再泄漏中文。
    // ------------------------------------------------------------------
    Object.assign(UI_TEXT['en-US'], {
        // 顶栏进度信息 (实际秒数 / 速度 / 节拍进度)
        '实际时长 / 全长': 'Elapsed / total',
        '节拍进度: 全音 · 四分 · 十六分': 'Beat position: whole · quarter · sixteenth',
        '速度 (Tick/秒) — 上下拖动调整, 点击输入': 'Tempo (ticks/sec) — drag up/down to adjust, click to type',
        '菜单': 'Menu',
        '返回': 'Back',
        // 设置: 时间栏 / 片段显示 / 布局 / 配色
        '时间栏': 'Timeline',
        '时间栏位置': 'Timeline position',
        '片段显示': 'Segment display',
        '标注片段轨道信息': 'Annotate segment track info',
        '两者都显示': 'Show in both',
        '仅音轨栏显示': 'Track panel only',
        '仅音符面板显示': 'Note panel only',
        '该轨道的部分NBS轨道被静音': 'Some NBS tracks of this track are muted',
        '左键静音，右键独奏': 'Left-click mute, right-click solo',
        '布局': 'Layout',
        'UI 配色': 'UI colors',
        '开启后琴键显示为 Db / Eb / Gb / Ab / Bb': 'When enabled, keys are labeled Db / Eb / Gb / Ab / Bb',
        '强调色应用于按钮、选中状态、焦点描边等界面元素': 'The accent color applies to buttons, selected states, focus outlines and other UI elements',
        '背景图片覆盖整个网页; 透明度 100% 完全透明, 0% 不透明; 表面材质控制工具栏, 网格材质单独控制音符网格区域; 面板透明度控制工具栏透明程度, 音轨栏透明度单独控制左侧音轨信息栏':
            'The background image covers the whole page; opacity 100% is fully transparent and 0% is opaque; surface material controls the toolbar, grid material controls only the note grid area; panel opacity controls toolbar transparency, and track panel opacity controls the left track list',
        // 主题预设名
        '云青': 'Cloud teal',
        '薄荷': 'Mint',
        '紫罗兰': 'Violet',
        '落日': 'Sunset',
        '玫瑰': 'Rose',
        '森绿': 'Forest',
        '石墨': 'Graphite',
        // 创作辅助面板
        '开': 'On',
        '关': 'Off',
        '单独擦除': 'Erase only',
        '点击或拖动以删除单个音符': 'Click or drag to delete a single note',
        '留空': 'Leave empty',
        '方式': 'Mode',
        '偏移量': 'Offset',
        '规律': 'Pattern',
        // 片段侧栏
        '添加轨道': 'Add track',
        '片段名称': 'Segment name',
        // MIDI 导入: 后处理 / 延音 / 片段结构
        '后处理': 'Post-processing',
        '按小节重复规律把轨道切成循环片段': 'Split tracks into loop segments by the repeating bar pattern',
        '命名依据': 'Naming basis',
        '通道名': 'Channel name',
        '处理方式': 'Handling',
        '溢出强制归位': 'Force back into range',
        '拍子': 'Beat',
        '歌曲精度': 'Song precision',
        '延音': 'Sustain',
        '延音处理': 'Sustain handling',
        '带音量变化的延音': 'Sustain with volume changes',
        '延音质量': 'Sustain quality',
        '最大质量': 'Maximum quality',
        '中质量': 'Medium quality',
        '低质量': 'Low quality',
        '最大质量不留空；中/低质量按歌曲速度在重复音符之间留空，速度太慢时自动退化为不留空':
            'Maximum quality leaves no gaps; medium and low quality add gaps between repeated notes scaled to the song tempo, and fall back to no gaps at slow tempos',
        '中/低质量按当前歌曲速度自动留空，可再手动微调':
            'Medium and low quality leave gaps scaled to the current song tempo; you can still fine-tune them manually',
        '片段结构': 'Segment structure',
        '自动分割片段': 'Auto-split segments',
        '查找并分割重复片段': 'Find and split repeated segments',
        '颗粒度等级': 'Granularity level',
        '小 · 最小 1 小节': 'Small · min 1 bar',
        '中 · 最小 2 小节': 'Medium · min 2 bars',
        '大 · 最小 4 小节': 'Large · min 4 bars',
        '后处理按小节对齐切割；长音符不会被从中间断开；配置按文件内容记忆，刷新后恢复默认':
            'Post-processing cuts on bar boundaries; long notes are never split in the middle; settings are remembered per file content and reset after a refresh',
        // 关于
        '支持 NBS 格式导入/导出、MIDI 导入和钢琴卷帘编辑': 'Supports NBS import/export, MIDI import and piano roll editing',
        'QQ群:': 'QQ group:'
    });

    // ============ 音频轨道 / 音频块 文案 (9 种非中文语言) ============
    var _audioLaneI18n = {
        'en-US': {
            '添加': 'Add',
            'NBS 音轨': 'NBS track',
            '音频轨道': 'Audio lane',
            '分割音频': 'Split audio',
            '删除音频块': 'Delete audio clip',
            '音频增益': 'Audio gain',
            '音频': 'Audio',
            '音频轨道缺失音频': 'Missing audio',
            '音频轨道数量已达上限': 'Audio lane limit reached',
            '音频导入成功': 'Audio imported',
            '音频导入失败': 'Audio import failed',
            '重命名音频轨道': 'Rename audio lane',
            '删除音频轨道': 'Delete audio lane'
        },
        'es-ES': {
            '添加': 'Añadir',
            'NBS 音轨': 'Pista NBS',
            '音频轨道': 'Pista de audio',
            '分割音频': 'Dividir audio',
            '删除音频块': 'Eliminar fragmento de audio',
            '音频增益': 'Ganancia de audio',
            '音频': 'Audio',
            '音频轨道缺失音频': 'Audio no disponible',
            '音频轨道数量已达上限': 'Se alcanzó el límite de pistas de audio',
            '音频导入成功': 'Audio importado',
            '音频导入失败': 'Error al importar audio',
            '重命名音频轨道': 'Renombrar pista de audio',
            '删除音频轨道': 'Eliminar pista de audio'
        },
        'pt-BR': {
            '添加': 'Adicionar',
            'NBS 音轨': 'Faixa NBS',
            '音频轨道': 'Faixa de áudio',
            '分割音频': 'Dividir áudio',
            '删除音频块': 'Excluir trecho de áudio',
            '音频增益': 'Ganho de áudio',
            '音频': 'Áudio',
            '音频轨道缺失音频': 'Áudio indisponível',
            '音频轨道数量已达上限': 'Limite de faixas de áudio atingido',
            '音频导入成功': 'Áudio importado',
            '音频导入失败': 'Falha ao importar áudio',
            '重命名音频轨道': 'Renomear faixa de áudio',
            '删除音频轨道': 'Excluir faixa de áudio'
        },
        'ru-RU': {
            '添加': 'Добавить',
            'NBS 音轨': 'NBS-дорожка',
            '音频轨道': 'Аудиодорожка',
            '分割音频': 'Разделить аудио',
            '删除音频块': 'Удалить аудиофрагмент',
            '音频增益': 'Усиление аудио',
            '音频': 'Аудио',
            '音频轨道缺失音频': 'Аудио отсутствует',
            '音频轨道数量已达上限': 'Достигнут предел аудиодорожек',
            '音频导入成功': 'Аудио импортировано',
            '音频导入失败': 'Не удалось импортировать аудио',
            '重命名音频轨道': 'Переименовать аудиодорожку',
            '删除音频轨道': 'Удалить аудиодорожку'
        },
        'de-DE': {
            '添加': 'Hinzufügen',
            'NBS 音轨': 'NBS-Spur',
            '音频轨道': 'Audio-Spur',
            '分割音频': 'Audio teilen',
            '删除音频块': 'Audio-Segment löschen',
            '音频增益': 'Audio-Lautstärke',
            '音频': 'Audio',
            '音频轨道缺失音频': 'Audio fehlt',
            '音频轨道数量已达上限': 'Maximale Zahl an Audio-Spuren erreicht',
            '音频导入成功': 'Audio importiert',
            '音频导入失败': 'Audioimport fehlgeschlagen',
            '重命名音频轨道': 'Audio-Spur umbenennen',
            '删除音频轨道': 'Audio-Spur löschen'
        },
        'fr-FR': {
            '添加': 'Ajouter',
            'NBS 音轨': 'Piste NBS',
            '音频轨道': 'Piste audio',
            '分割音频': 'Diviser l’audio',
            '删除音频块': 'Supprimer le clip audio',
            '音频增益': 'Gain audio',
            '音频': 'Audio',
            '音频轨道缺失音频': 'Audio manquant',
            '音频轨道数量已达上限': 'Limite de pistes audio atteinte',
            '音频导入成功': 'Audio importé',
            '音频导入失败': 'Échec de l’import audio',
            '重命名音频轨道': 'Renommer la piste audio',
            '删除音频轨道': 'Supprimer la piste audio'
        },
        'ja-JP': {
            '添加': '追加',
            'NBS 音轨': 'NBS トラック',
            '音频轨道': 'オーディオレーン',
            '分割音频': 'オーディオを分割',
            '删除音频块': 'オーディオブロックを削除',
            '音频增益': 'オーディオゲイン',
            '音频': 'オーディオ',
            '音频轨道缺失音频': 'オーディオが見つかりません',
            '音频轨道数量已达上限': 'オーディオレーンの上限に達しました',
            '音频导入成功': 'オーディオを読み込みました',
            '音频导入失败': 'オーディオの読み込みに失敗しました',
            '重命名音频轨道': 'オーディオレーンの名前を変更',
            '删除音频轨道': 'オーディオレーンを削除'
        },
        'ko-KR': {
            '添加': '추가',
            'NBS 音轨': 'NBS 트랙',
            '音频轨道': '오디오 레인',
            '分割音频': '오디오 분할',
            '删除音频块': '오디오 블록 삭제',
            '音频增益': '오디오 게인',
            '音频': '오디오',
            '音频轨道缺失音频': '오디오 없음',
            '音频轨道数量已达上限': '오디오 레인 한도에 도달했습니다',
            '音频导入成功': '오디오를 가져왔습니다',
            '音频导入失败': '오디오 가져오기 실패',
            '重命名音频轨道': '오디오 레인 이름 변경',
            '删除音频轨道': '오디오 레인 삭제'
        },
        'id-ID': {
            '添加': 'Tambah',
            'NBS 音轨': 'Trek NBS',
            '音频轨道': 'Lane audio',
            '分割音频': 'Pisahkan audio',
            '删除音频块': 'Hapus blok audio',
            '音频增益': 'Gain audio',
            '音频': 'Audio',
            '音频轨道缺失音频': 'Audio tidak ditemukan',
            '音频轨道数量已达上限': 'Batas lane audio tercapai',
            '音频导入成功': 'Audio berhasil diimpor',
            '音频导入失败': 'Impor audio gagal',
            '重命名音频轨道': 'Ganti nama lane audio',
            '删除音频轨道': 'Hapus lane audio'
        }
    };
    for (_nl in _audioLaneI18n) {
        if (Object.prototype.hasOwnProperty.call(_audioLaneI18n, _nl)) Object.assign(UI_TEXT[_nl], _audioLaneI18n[_nl]);
    }

    // ============ 背景视频 / 功能弹窗可视化控件 (新增词条) ============
    // 中文为源语言; 其他语言缺失时统一回退 en-US, 故只需补齐英文 + 常用语种。
    var _bgFeatureI18n = {
        'en-US': {
            '背景视频': 'Background video',
            '填充方式': 'Fill mode',
            '填满': 'Cover',
            '适应': 'Fit',
            '居中': 'Center',
            '背景底色': 'Background color',
            '默认': 'Default',
            '背景图片': 'Background image',
            '背景透明度': 'Background opacity',
            '拖动选择偏移量': 'Drag to choose shift',
            '偏移方式': 'Shift mode',
            '按半音': 'By semitone',
            '按八度': 'By octave',
            '音符间隔': 'Note gap',
            '留空长度': 'Gap length',
            '紧贴': 'Tight',
            '不留空': 'No gap',
            '步骤': 'Steps',
            '可用音轨': 'Tracks',
            '上行': 'Ascending',
            '下行': 'Descending',
            '交替': 'Alternate',
            '请选择视频文件。': 'Please choose a video file.',
            '等比放大铺满整个屏幕，超出部分裁切': 'Scale to fill the screen and crop overflow',
            '完整显示画面，空余区域露出背景底色': 'Show the whole frame; letterbox with the background color',
            '拉伸铺满屏幕，画面比例会变形': 'Stretch to fill; aspect ratio may distort',
            '保持原始尺寸重复平铺': 'Repeat at the original size',
            '原始尺寸居中显示，四周露出背景底色': 'Center at the original size; edges show the background color',
            '图片未铺满区域（适应/居中）或没有媒体时显示的颜色': 'Color shown where the image does not cover (fit/center) or when no media is set',
            '背景图片或视频覆盖整个网页，视频会自动静音循环播放；填充方式决定画面如何铺满屏幕；不透明度 100% 完全透明, 0% 不透明；表面材质控制工具栏, 网格材质单独控制音符网格区域；面板透明度控制工具栏透明程度, 音轨栏透明度单独控制左侧音轨信息栏': 'A background image or video covers the whole page; videos play muted and looped. The fill mode decides how the image fills the screen. Opacity 100% is fully transparent and 0% is opaque. Surface material controls the toolbar; grid material controls only the note grid. Panel opacity controls the toolbar transparency, and track opacity controls the left track panel.',
            '只改变选中音符的音高，不改变时间位置；正数升高，负数降低。': 'Changes only the pitch of selected notes, not their timing. Positive values go up, negative values go down.',
            '按行处理选中的多个音符，在每行中从选择区间开始点往后填充；填充的音符使用上一个原音符的音调与音色，最后一个音符延长 4 个 tick。\n例子 (1XXX2X3XXXXX1XX6)：\n间隔 0 → 1111223333331116XXXX\n间隔 1 → 111X2X33333X11X666\n间隔 2 → 11XX2X3333XX1XX66': 'Fills each selected row from the start of the selection; filled notes reuse the previous pitch and timbre, and the last note is extended by 4 ticks.\nExample (1XXX2X3XXXXX1XX6):\nGap 0 → 1111223333331116XXXX\nGap 1 → 111X2X33333X11X666\nGap 2 → 11XX2X3333XX1XX66',
            '按音轨处理选中的音符：把同一音轨里连续重复的音符截短，并在每组音符之间保留固定空 tick。\n例子 (留空长度 = 2)：\n11111O2222OOO333444666 → 1111OO2222OOO3OO4OO6OO\n11OOO2223333 → 11OOO2OO33OO': 'Trims repeated notes in each track and leaves a fixed number of empty ticks between groups.\nExample (gap = 2):\n11111O2222OOO333444666 → 1111OO2222OOO3OO4OO6OO\n11OOO2223333 → 11OOO2OO33OO',
            '按时间顺序把选中的音符依次分配到不同音轨；矩阵每一列代表一个音符，点亮第几行就放到第几轨，然后循环。\n例如 1 → 2 → 1 → 3：第 1 个音符放到第 1 轨，第 2 个放到第 2 轨，第 3 个回到第 1 轨，第 4 个放到第 3 轨。': 'Assigns selected notes to different tracks in time order. Each column is one note; highlight the row to choose its track, then the pattern repeats.\nExample 1 → 2 → 1 → 3: note 1 to track 1, note 2 to track 2, note 3 back to track 1, note 4 to track 3.',
            '按行补齐选中区间，用上一个音符的音调与音色填充空位': 'Fill the selected range row by row, reusing the previous pitch and timbre',
            '截短同轨连续重复的音符，每组之间保留固定空位': 'Trim repeated notes in the same track, keeping a fixed gap between groups',
            '已选择': 'Selected',
            '视频': 'Video',
            '自动静音循环': 'Muted loop',
            '仅保存在本机': 'Stored locally only',
            '体积较大，建议换成 10 秒内的短循环视频': 'Large file; a short loop under 10 s is recommended',
            '本地存储空间不足，刷新后需重新选择': 'Browser storage full; reselect after reload'
        },
        'pt-BR': {
            '背景视频': 'Vídeo de fundo', '填充方式': 'Modo de preenchimento', '填满': 'Preencher', '适应': 'Ajustar', '居中': 'Centralizar',
            '背景底色': 'Cor de fundo', '默认': 'Padrão', '背景图片': 'Imagem de fundo', '背景透明度': 'Opacidade do fundo',
            '拖动选择偏移量': 'Arraste para escolher o deslocamento', '偏移方式': 'Modo de deslocamento', '按半音': 'Por semitom', '按八度': 'Por oitava',
            '音符间隔': 'Intervalo entre notas', '留空长度': 'Comprimento do espaço', '紧贴': 'Colado', '不留空': 'Sem espaço',
            '步骤': 'Passos', '可用音轨': 'Faixas', '上行': 'Ascendente', '下行': 'Descendente', '交替': 'Alternado',
            '请选择视频文件。': 'Escolha um arquivo de vídeo.', '视频': 'Vídeo', '自动静音循环': 'Repetição sem som', '仅保存在本机': 'Salvo apenas localmente'
        },
        'ja-JP': {
            '背景视频': '背景動画', '填充方式': '表示方法', '填满': '全体に合わせる', '适应': '全体を表示', '居中': '中央',
            '背景底色': '背景色', '默认': '既定', '背景图片': '背景画像', '背景透明度': '背景の不透明度',
            '拖动选择偏移量': 'ドラッグして偏移量を選択', '偏移方式': '偏移方法', '按半音': '半音単位', '按八度': 'オクターブ単位',
            '音符间隔': '音符の間隔', '留空长度': '空き長さ', '紧贴': '詰める', '不留空': '空きなし',
            '步骤': 'ステップ', '可用音轨': '使用トラック', '上行': '上行', '下行': '下行', '交替': '交互',
            '请选择视频文件。': '動画ファイルを選択してください。', '视频': '動画', '自动静音循环': 'ミュートでループ', '仅保存在本机': 'この端末にのみ保存'
        },
        'ko-KR': {
            '背景视频': '배경 동영상', '填充方式': '채우기 방식', '填满': '채우기', '适应': '맞추기', '居中': '가운데',
            '背景底色': '배경색', '默认': '기본', '背景图片': '배경 이미지', '背景透明度': '배경 투명도',
            '拖动选择偏移量': '드래그하여 이동량 선택', '偏移方式': '이동 방식', '按半音': '반음 단위', '按八度': '옥타브 단위',
            '音符间隔': '음표 간격', '留空长度': '빈칸 길이', '紧贴': '붙이기', '不留空': '빈칸 없음',
            '步骤': '단계', '可用音轨': '사용 트랙', '上行': '상행', '下行': '하행', '交替': '교대',
            '请选择视频文件。': '동영상 파일을 선택하세요.', '视频': '동영상', '自动静音循环': '음소거 반복', '仅保存在本机': '이 기기에만 저장'
        },
        'id-ID': {
            '背景视频': 'Video latar', '填充方式': 'Mode isi', '填满': 'Isi penuh', '适应': 'Sesuaikan', '居中': 'Tengah',
            '背景底色': 'Warna latar', '默认': 'Bawaan', '背景图片': 'Gambar latar', '背景透明度': 'Transparansi latar',
            '拖动选择偏移量': 'Seret untuk memilih pergeseran', '偏移方式': 'Mode pergeseran', '按半音': 'Per semiton', '按八度': 'Per oktaf',
            '音符间隔': 'Jarak not', '留空长度': 'Panjang celah', '紧贴': 'Rapat', '不留空': 'Tanpa celah',
            '步骤': 'Langkah', '可用音轨': 'Trek', '上行': 'Naik', '下行': 'Turun', '交替': 'Bergantian',
            '请选择视频文件。': 'Pilih berkas video.', '视频': 'Video', '自动静音循环': 'Ulang senyap', '仅保存在本机': 'Hanya tersimpan lokal'
        }
    };
    for (_nl in _bgFeatureI18n) {
        if (Object.prototype.hasOwnProperty.call(_bgFeatureI18n, _nl)) Object.assign(UI_TEXT[_nl], _bgFeatureI18n[_nl]);
    }

    // MCP 本地连接按钮文案
    // MCP 本地连接按钮与设置面板文案
    var _mcpBridgeI18n = {
        'en-US': {
            '连接本地 MCP': 'Connect local MCP',
            '正在连接本地 MCP…': 'Connecting to local MCP…',
            '已连接本地 MCP': 'Local MCP connected',
            '本地 MCP': 'Local MCP',
            '连接本机的 AI 工具（MCP），连接后 AI 可通过工具读取并编辑当前歌曲。': 'Connect to the local AI tool (MCP). Once connected, the AI can read and edit the current song with tools.',
            '断开连接': 'Disconnect',
            '连接状态:': 'Connection status:',
            '连接失败：请确认本机 MCP 已启动，并允许此站点访问本地网络；若浏览器没有弹出授权提示，可在站点设置中允许“本地网络访问”，或用 --disable-features=LocalNetworkAccessChecks 参数启动浏览器。': 'Connection failed: make sure the local MCP process is running and allow this site to access the local network. If the browser shows no permission prompt, allow "Local network access" in the site settings, or start the browser with --disable-features=LocalNetworkAccessChecks.'
        },
        'pt-BR': {
            '连接本地 MCP': 'Conectar ao MCP local',
            '正在连接本地 MCP…': 'Conectando ao MCP local…',
            '已连接本地 MCP': 'MCP local conectado',
            '本地 MCP': 'MCP local',
            '连接本机的 AI 工具（MCP），连接后 AI 可通过工具读取并编辑当前歌曲。': 'Conecte à ferramenta de IA local (MCP). Depois de conectada, a IA pode ler e editar a música atual com ferramentas.',
            '断开连接': 'Desconectar',
            '连接状态:': 'Status da conexão:',
            '连接失败：请确认本机 MCP 已启动，并允许此站点访问本地网络；若浏览器没有弹出授权提示，可在站点设置中允许“本地网络访问”，或用 --disable-features=LocalNetworkAccessChecks 参数启动浏览器。': 'Falha na conexão: confirme se o MCP local está em execução e permita que este site acesse a rede local. Se o navegador não exibir um pedido de permissão, permita "Acesso à rede local" nas configurações do site ou inicie o navegador com --disable-features=LocalNetworkAccessChecks.'
        },
        'id-ID': {
            '连接本地 MCP': 'Hubungkan MCP lokal',
            '正在连接本地 MCP…': 'Menghubungkan ke MCP lokal…',
            '已连接本地 MCP': 'MCP lokal terhubung',
            '本地 MCP': 'MCP lokal',
            '连接本机的 AI 工具（MCP），连接后 AI 可通过工具读取并编辑当前歌曲。': 'Hubungkan ke alat AI lokal (MCP). Setelah terhubung, AI dapat membaca dan mengedit lagu saat ini dengan alat.',
            '断开连接': 'Putuskan koneksi',
            '连接状态:': 'Status koneksi:',
            '连接失败：请确认本机 MCP 已启动，并允许此站点访问本地网络；若浏览器没有弹出授权提示，可在站点设置中允许“本地网络访问”，或用 --disable-features=LocalNetworkAccessChecks 参数启动浏览器。': 'Koneksi gagal: pastikan MCP lokal sudah berjalan dan izinkan situs ini mengakses jaringan lokal. Jika browser tidak menampilkan permintaan izin, izinkan "Akses jaringan lokal" di pengaturan situs, atau jalankan browser dengan --disable-features=LocalNetworkAccessChecks.'
        },
        'ja-JP': {
            '连接本地 MCP': 'ローカル MCP に接続',
            '正在连接本地 MCP…': 'ローカル MCP に接続中…',
            '已连接本地 MCP': 'ローカル MCP に接続済み',
            '本地 MCP': 'ローカル MCP',
            '连接本机的 AI 工具（MCP），连接后 AI 可通过工具读取并编辑当前歌曲。': 'ローカル AI ツール（MCP）に接続します。接続後、AI はツールで現在の曲を読み取り・編集できます。',
            '断开连接': '切断',
            '连接状态:': '接続状態:',
            '连接失败：请确认本机 MCP 已启动，并允许此站点访问本地网络；若浏览器没有弹出授权提示，可在站点设置中允许“本地网络访问”，或用 --disable-features=LocalNetworkAccessChecks 参数启动浏览器。': '接続に失敗しました：ローカル MCP が起動しているか確認し、このサイトにローカルネットワークへのアクセスを許可してください。ブラウザに許可のダイアログが表示されない場合は、サイト設定で「ローカルネットワークへのアクセス」を許可するか、--disable-features=LocalNetworkAccessChecks を付けてブラウザを起動してください。'
        },
        'ko-KR': {
            '连接本地 MCP': '로컬 MCP 연결',
            '正在连接本地 MCP…': '로컬 MCP 연결 중…',
            '已连接本地 MCP': '로컬 MCP 연결됨',
            '本地 MCP': '로컬 MCP',
            '连接本机的 AI 工具（MCP），连接后 AI 可通过工具读取并编辑当前歌曲。': '로컬 AI 도구(MCP)에 연결합니다. 연결되면 AI가 도구로 현재 곡을 읽고 편집할 수 있습니다.',
            '断开连接': '연결 끊기',
            '连接状态:': '연결 상태:',
            '连接失败：请确认本机 MCP 已启动，并允许此站点访问本地网络；若浏览器没有弹出授权提示，可在站点设置中允许“本地网络访问”，或用 --disable-features=LocalNetworkAccessChecks 参数启动浏览器。': '연결에 실패했습니다: 로컬 MCP가 실행 중인지 확인하고 이 사이트의 로컬 네트워크 접근을 허용하세요. 브라우저에 권한 창이 뜨지 않으면 사이트 설정에서 "로컬 네트워크 접근"을 허용하거나 --disable-features=LocalNetworkAccessChecks 옵션으로 브라우저를 실행하세요.'
        },
        'es-ES': {
            '连接本地 MCP': 'Conectar MCP local',
            '正在连接本地 MCP…': 'Conectando a MCP local…',
            '已连接本地 MCP': 'MCP local conectado',
            '本地 MCP': 'MCP local',
            '连接本机的 AI 工具（MCP），连接后 AI 可通过工具读取并编辑当前歌曲。': 'Conecta con la herramienta de IA local (MCP). Tras conectar, la IA puede leer y editar la canción actual mediante herramientas.',
            '断开连接': 'Desconectar',
            '连接状态:': 'Estado de conexión:',
            '连接失败：请确认本机 MCP 已启动，并允许此站点访问本地网络；若浏览器没有弹出授权提示，可在站点设置中允许“本地网络访问”，或用 --disable-features=LocalNetworkAccessChecks 参数启动浏览器。': 'Error de conexión: comprueba que el MCP local esté iniciado y permite que este sitio acceda a la red local. Si el navegador no muestra ningún aviso, permite "Acceso a la red local" en los ajustes del sitio o inicia el navegador con --disable-features=LocalNetworkAccessChecks.'
        },
        'ru-RU': {
            '连接本地 MCP': 'Подключить локальный MCP',
            '正在连接本地 MCP…': 'Подключение к локальному MCP…',
            '已连接本地 MCP': 'Локальный MCP подключён',
            '本地 MCP': 'Локальный MCP',
            '连接本机的 AI 工具（MCP），连接后 AI 可通过工具读取并编辑当前歌曲。': 'Подключение к локальному ИИ-инструменту (MCP). После подключения ИИ может читать и редактировать текущую песню с помощью инструментов.',
            '断开连接': 'Отключить',
            '连接状态:': 'Состояние подключения:',
            '连接失败：请确认本机 MCP 已启动，并允许此站点访问本地网络；若浏览器没有弹出授权提示，可在站点设置中允许“本地网络访问”，或用 --disable-features=LocalNetworkAccessChecks 参数启动浏览器。': 'Ошибка подключения: убедитесь, что локальный MCP запущен, и разрешите этому сайту доступ к локальной сети. Если браузер не показывает запрос разрешения, разрешите «Доступ к локальной сети» в настройках сайта или запустите браузер с --disable-features=LocalNetworkAccessChecks.'
        },
        'de-DE': {
            '连接本地 MCP': 'Lokalen MCP verbinden',
            '正在连接本地 MCP…': 'Verbinde mit lokalem MCP…',
            '已连接本地 MCP': 'Lokaler MCP verbunden',
            '本地 MCP': 'Lokaler MCP',
            '连接本机的 AI 工具（MCP），连接后 AI 可通过工具读取并编辑当前歌曲。': 'Mit dem lokalen KI-Tool (MCP) verbinden. Nach dem Verbinden kann die KI den aktuellen Song mit Werkzeugen lesen und bearbeiten.',
            '断开连接': 'Trennen',
            '连接状态:': 'Verbindungsstatus:',
            '连接失败：请确认本机 MCP 已启动，并允许此站点访问本地网络；若浏览器没有弹出授权提示，可在站点设置中允许“本地网络访问”，或用 --disable-features=LocalNetworkAccessChecks 参数启动浏览器。': 'Verbindung fehlgeschlagen: Stelle sicher, dass der lokale MCP läuft, und erlaube dieser Website den Zugriff auf das lokale Netzwerk. Wenn der Browser keine Abfrage anzeigt, erlaube „Lokaler Netzwerkzugriff“ in den Website-Einstellungen oder starte den Browser mit --disable-features=LocalNetworkAccessChecks.'
        },
        'fr-FR': {
            '连接本地 MCP': 'Connecter le MCP local',
            '正在连接本地 MCP…': 'Connexion au MCP local…',
            '已连接本地 MCP': 'MCP local connecté',
            '本地 MCP': 'MCP local',
            '连接本机的 AI 工具（MCP），连接后 AI 可通过工具读取并编辑当前歌曲。': 'Connecte à l’outil IA local (MCP). Une fois connecté, l’IA peut lire et modifier le morceau actuel avec des outils.',
            '断开连接': 'Déconnecter',
            '连接状态:': 'État de la connexion :',
            '连接失败：请确认本机 MCP 已启动，并允许此站点访问本地网络；若浏览器没有弹出授权提示，可在站点设置中允许“本地网络访问”，或用 --disable-features=LocalNetworkAccessChecks 参数启动浏览器。': 'Échec de la connexion : vérifie que le MCP local est lancé et autorise ce site à accéder au réseau local. Si le navigateur n’affiche aucune demande, autorise « Accès au réseau local » dans les paramètres du site ou lance le navigateur avec --disable-features=LocalNetworkAccessChecks.'
        }
    };
    for (_nl in _mcpBridgeI18n) {
        if (Object.prototype.hasOwnProperty.call(_mcpBridgeI18n, _nl) && UI_TEXT[_nl]) {
            Object.assign(UI_TEXT[_nl], _mcpBridgeI18n[_nl]);
        }
    }
    // MCP 连接详情文案 (服务地址 / AI 最近调用)
    var _mcpDetailI18n = {
        'en-US': {
            '服务地址': 'Server address', '最近调用': 'Last call', '最近调用失败': 'Last call failed',
            '等待 AI 调用': 'Waiting for AI calls', '连接后等待 AI 调用': 'Waiting for AI calls after connecting',
            '已响应 AI 调用': 'AI calls answered',
            '服务实例': 'Server instance', 'HTTP 桥接': 'HTTP bridge', '已连接': 'Connected',
            '连接已断开，正在重连…': 'Disconnected, reconnecting…'
        },
        'pt-BR': {
            '服务地址': 'Endereço do servidor', '最近调用': 'Última chamada', '最近调用失败': 'Última chamada falhou',
            '等待 AI 调用': 'Aguardando chamadas da IA', '连接后等待 AI 调用': 'Aguardando chamadas da IA após conectar',
            '已响应 AI 调用': 'Chamadas da IA respondidas',
            '服务实例': 'Instância do servidor', 'HTTP 桥接': 'Ponte HTTP', '已连接': 'Conectado',
            '连接已断开，正在重连…': 'Desconectado, reconectando…'
        },
        'id-ID': {
            '服务地址': 'Alamat server', '最近调用': 'Panggilan terakhir', '最近调用失败': 'Panggilan terakhir gagal',
            '等待 AI 调用': 'Menunggu panggilan AI', '连接后等待 AI 调用': 'Menunggu panggilan AI setelah terhubung',
            '已响应 AI 调用': 'Panggilan AI dijawab',
            '服务实例': 'Instans server', 'HTTP 桥接': 'Jembatan HTTP', '已连接': 'Terhubung',
            '连接已断开，正在重连…': 'Terputus, menyambung ulang…'
        },
        'ja-JP': {
            '服务地址': 'サーバーアドレス', '最近调用': '最後の呼び出し', '最近调用失败': '最後の呼び出しに失敗',
            '等待 AI 调用': 'AI からの呼び出しを待機中', '连接后等待 AI 调用': '接続後、AI からの呼び出しを待機',
            '已响应 AI 调用': '応答した AI 呼び出し',
            '服务实例': 'サーバーインスタンス', 'HTTP 桥接': 'HTTP ブリッジ', '已连接': '接続済み',
            '连接已断开，正在重连…': '切断されました。再接続中…'
        },
        'ko-KR': {
            '服务地址': '서버 주소', '最近调用': '마지막 호출', '最近调用失败': '마지막 호출 실패',
            '等待 AI 调用': 'AI 호출 대기 중', '连接后等待 AI 调用': '연결 후 AI 호출 대기',
            '已响应 AI 调用': '응답한 AI 호출',
            '服务实例': '서버 인스턴스', 'HTTP 桥接': 'HTTP 브리지', '已连接': '연결됨',
            '连接已断开，正在重连…': '연결이 끊어졌습니다. 다시 연결 중…'
        },
        'es-ES': {
            '服务地址': 'Dirección del servidor', '最近调用': 'Última llamada', '最近调用失败': 'Falló la última llamada',
            '等待 AI 调用': 'Esperando llamadas de la IA', '连接后等待 AI 调用': 'Esperando llamadas de la IA tras conectar',
            '已响应 AI 调用': 'Llamadas de la IA respondidas',
            '服务实例': 'Instancia del servidor', 'HTTP 桥接': 'Puente HTTP', '已连接': 'Conectado',
            '连接已断开，正在重连…': 'Desconectado, reconectando…'
        },
        'ru-RU': {
            '服务地址': 'Адрес сервера', '最近调用': 'Последний вызов', '最近调用失败': 'Последний вызов не удался',
            '等待 AI 调用': 'Ожидание вызовов ИИ', '连接后等待 AI 调用': 'Ожидание вызовов ИИ после подключения',
            '已响应 AI 调用': 'Отвечено вызовов ИИ',
            '服务实例': 'Экземпляр сервера', 'HTTP 桥接': 'HTTP-мост', '已连接': 'Подключено',
            '连接已断开，正在重连…': 'Соединение потеряно, переподключение…'
        },
        'de-DE': {
            '服务地址': 'Serveradresse', '最近调用': 'Letzter Aufruf', '最近调用失败': 'Letzter Aufruf fehlgeschlagen',
            '等待 AI 调用': 'Warte auf KI-Aufrufe', '连接后等待 AI 调用': 'Warte nach dem Verbinden auf KI-Aufrufe',
            '已响应 AI 调用': 'Beantwortete KI-Aufrufe',
            '服务实例': 'Serverinstanz', 'HTTP 桥接': 'HTTP-Brücke', '已连接': 'Verbunden',
            '连接已断开，正在重连…': 'Verbindung getrennt, verbinde neu…'
        },
        'fr-FR': {
            '服务地址': 'Adresse du serveur', '最近调用': 'Dernier appel', '最近调用失败': 'Échec du dernier appel',
            '等待 AI 调用': 'En attente d’appels IA', '连接后等待 AI 调用': 'En attente d’appels IA après connexion',
            '已响应 AI 调用': 'Appels IA traités',
            '服务实例': 'Instance du serveur', 'HTTP 桥接': 'Pont HTTP', '已连接': 'Connecté',
            '连接已断开，正在重连…': 'Déconnecté, reconnexion…'
        }
    };
    for (_nl in _mcpDetailI18n) {
        if (Object.prototype.hasOwnProperty.call(_mcpDetailI18n, _nl) && UI_TEXT[_nl]) {
            Object.assign(UI_TEXT[_nl], _mcpDetailI18n[_nl]);
        }
    }

    // 声像 / 颤音 / 轨道多选等新功能的词条
    var _noteToolsI18n = {
        'en-US': {
            '更改声像': 'Change pan',
            '声像位置': 'Pan position',
            '最左': 'Far left',
            '居中': 'Center',
            '最右': 'Far right',
            '负数向左，正数向右；50 为正中': 'Lower values pan left, higher values pan right; 50 is centre',
            '已选择': 'Selected',
            '个音符': 'notes',
            '颤音': 'Vibrato',
            '颤音间隔': 'Vibrato interval',
            '颤音深度': 'Vibrato depth',
            '颤音长度': 'Vibrato length',
            '每间隔生成一个音符，音高在 +深度 / -深度 之间交替 (单位: 音分)': 'Adds one note per interval, alternating pitch by +depth / -depth (in cents)',
            '请先框选至少 1 个音符，再使用颤音。': 'Select at least 1 note in the piano roll before using Vibrato.',
            '没有添加任何音符 (选中区域后方已被占用)': 'No notes added (the space after the selection is already occupied).',
            '左键静音，右键独奏；Ctrl/Shift+点击可多选轨道': 'Left-click to mute, right-click to solo; Ctrl/Shift+click to multi-select tracks'
        },
        'ja-JP': {
            '更改声像': 'パンを変更',
            '声像位置': 'パン位置',
            '最左': '左端',
            '居中': '中央',
            '最右': '右端',
            '负数向左，正数向右；50 为正中': '小さい値ほど左、大きい値ほど右; 50 が中央',
            '已选择': '選択中',
            '个音符': '個のノート',
            '颤音': 'ビブラート',
            '颤音间隔': 'ビブラート間隔',
            '颤音深度': 'ビブラートの深さ',
            '颤音长度': 'ビブラートの長さ',
            '每间隔生成一个音符，音高在 +深度 / -深度 之间交替 (单位: 音分)': '間隔ごとに 1 音を追加し、音高を +深さ / -深さ で交互にずらします（単位: セント）',
            '请先框选至少 1 个音符，再使用颤音。': 'ビブラートを使う前に、ピアノロールで 1 つ以上のノートを選択してください。',
            '没有添加任何音符 (选中区域后方已被占用)': 'ノートは追加されませんでした（選択範囲の後ろが埋まっています）。',
            '左键静音，右键独奏；Ctrl/Shift+点击可多选轨道': '左クリックでミュート、右クリックでソロ; Ctrl/Shift+クリックでトラックを複数選択'
        }
    };
    for (var _ntl in _noteToolsI18n) {
        if (Object.prototype.hasOwnProperty.call(_noteToolsI18n, _ntl) && UI_TEXT[_ntl]) {
            Object.assign(UI_TEXT[_ntl], _noteToolsI18n[_ntl]);
        }
    }

    // has(key): 当前语言是否已有该词条 (不含回退)。供覆盖率自检用。
    function has(key) {
        var dictionary = UI_TEXT[current] || {};
        return Object.prototype.hasOwnProperty.call(dictionary, key);
    }

    // 内置 NBS 音色名 (0-19) 的本地化名称。
    // 中文界面直接返回中文源名 (INSTRUMENT_KEYS 本身即中文);
    // 其它语言查 UI_TEXT 词典, 缺失时回退中文源名。未知编号返回 null。
    function instrumentName(id) {
        var idx = parseInt(id, 10);
        if (!(idx >= 0) || idx >= INSTRUMENT_KEYS.length) return null;
        var key = INSTRUMENT_KEYS[idx];
        if (current === 'zh-CN') return key;
        var dictionary = UI_TEXT[current] || {};
        return dictionary[key] || UI_TEXT['en-US'][key] || key;
    }

    window.WebNBSI18n = {
        init: init, apply: apply, getLocale: function() { return current; }, t: t,
        translate: translate, has: has, instrumentName: instrumentName,
        supported: SUPPORTED.slice(), startObserving: startObserving,
        stopObserving: stopObserving, isObserving: isObserving
    };
})();
