// 液晶板块深度专项考核 · 第二讲《液晶原理与主板》题库（2026-11 重制版）
// 单选 11×4 + 多选 4×5 + 判断 8×2 + 简答 1×20 = 100
const QUESTIONS_lcdT2 = [
  // ---------------------------------------------------------------- 单选 11 题
  {
    id: 'lcdT2-01',
    type: 'single',
    examId: 'lcdT2',
    category: '结构七层',
    question: '屏体边框一圈发白、四角偏亮，最可能的原因是：',
    options: [
      'A. 背板承重不足',
      'B. 前框挤压导致漏光',
      'C. 灯珠烧毁',
      'D. 屏参烧错'
    ],
    answer: 'B',
    points: 4,
    explain: '漏光通常出现在边框四周，根子在第 7 层前框挤压；螺丝力矩过大、前框变形都会导致。它属于模组装配问题，不是换主板能解决的。'
  },
  {
    id: 'lcdT2-02',
    type: 'single',
    examId: 'lcdT2',
    category: '结构七层',
    question: '屏幕出现一条条亮带（灯影），用 50% 灰阶画面最容易看出来，问题通常出在：',
    options: [
      'A. 第 4 层扩散板/膜片',
      'B. 第 7 层前框',
      'C. TCON 板',
      'D. 主板电源'
    ],
    answer: 'A',
    points: 4,
    explain: '灯影的根子在第 4 层膜片：膜片没放好，或厂家在膜片上降成本。用 50% 灰阶画面最容易看出来，这是验屏的标准动作。'
  },
  {
    id: 'lcdT2-03',
    type: 'single',
    examId: 'lcdT2',
    category: '结构七层',
    question: '画面亮度不均匀、出现一块块的 MURA，通常与哪一层有关？',
    options: [
      'A. 膜片没放平',
      'B. 前框挤压',
      'C. 玻璃（OC）或背板受力变形',
      'D. 网线质量差'
    ],
    answer: 'C',
    points: 4,
    explain: 'MURA 的根子在第 6 层玻璃或第 1 层背板受力变形，属于面板问题；装配应力、螺丝过紧也可能让玻璃变形。前框挤压导致的是漏光，膜片问题导致的是灯影。'
  },
  {
    id: 'lcdT2-04',
    type: 'single',
    examId: 'lcdT2',
    category: '背光选型',
    question: '判断一块三合一板能不能带动某块屏，第一步应先核对：',
    options: [
      'A. 屏线颜色是否一致',
      'B. 背光总功率是否不超过板卡的背光可用功率',
      'C. 主板固件版本是否最新',
      'D. 拼缝大小是否合适'
    ],
    answer: 'B',
    points: 4,
    explain: '功率是硬门槛：先算背光总功率 P1 = 单灯功率 × 灯珠数量，再看板卡背光可用功率 P2 是否大于等于 P1；功率不够，后面电压电流算得再对也没用。'
  },
  {
    id: 'lcdT2-05',
    type: 'single',
    examId: 'lcdT2',
    category: '灯条计算',
    question: '某灯条每串 12 颗，单颗电压按 3.2V 计算，单路电压约为：',
    options: [
      'A. 12V',
      'B. 24V',
      'C. 38.4V',
      'D. 48V'
    ],
    answer: 'C',
    points: 4,
    explain: '串联电压相加：12 颗 × 3.2V = 38.4V。单颗灯珠电压范围 2.8–3.4V，工程计算通常按 3.2V 取中值。'
  },
  {
    id: 'lcdT2-06',
    type: 'single',
    examId: 'lcdT2',
    category: '灯条计算',
    question: '1W 灯珠的额定电流通常是多少？',
    options: [
      'A. 150mA',
      'B. 300mA',
      'C. 600mA',
      'D. 900mA'
    ],
    answer: 'B',
    points: 4,
    explain: '单灯 1W 对应额定电流 300mA，2W 对应 600mA。电流档位选错，轻则亮度异常，重则损伤灯珠。'
  },
  {
    id: 'lcdT2-07',
    type: 'single',
    examId: 'lcdT2',
    category: '背光驱动',
    question: '背光驱动“恒流不恒压”的正确理解是：',
    options: [
      'A. 电压固定，电流随灯条自动变化',
      'B. 电流是设定值，电压由灯条决定，板卡标的是某电流下的电压区间',
      'C. 电压和电流都不需要与灯条匹配',
      'D. 只要功率够，就一定能带任何灯条'
    ],
    answer: 'B',
    points: 4,
    explain: '恒流驱动把电流作为设定值，电压由灯条自身决定，所以板卡规格标的是“某个电流档下的电压区间”，不能只记一个电压范围。'
  },
  {
    id: 'lcdT2-08',
    type: 'single',
    examId: 'lcdT2',
    category: '单路双路',
    question: '同一块公板要在单路和双路背光输出之间切换，靠的是：',
    options: [
      'A. 改屏参',
      'B. 换固件',
      'C. R1/R2/R3 三个位置的上件组合',
      'D. 换一个遥控器'
    ],
    answer: 'C',
    points: 4,
    explain: '公板背光输出单路/双路靠 R1/R2/R3 上件组合切换：R1 上件、R2 上件、R3 不上件为两路；R1 不上件、R2 不上件、R3 上件为单路。下单时必须写明单路/双路。'
  },
  {
    id: 'lcdT2-09',
    type: 'single',
    examId: 'lcdT2',
    category: '屏参屏线',
    question: '客户手上是 2K 面板，想直接用 4K 拼接板点亮，正确判断是：',
    options: [
      'A. 可以，接上就能用',
      'B. 不可以，2K 用 LVDS、4K 用 VBYONE，物理接口和时序都不同',
      'C. 只需要换一根屏线',
      'D. 只需要升级固件'
    ],
    answer: 'B',
    points: 4,
    explain: '4K 的数据量是 2K 的 4 倍，2K 用 LVDS，4K 用 VBYONE，不只是屏参不同，物理接口和时序也不同，所以 2K 板和 4K 板不能通用。'
  },
  {
    id: 'lcdT2-10',
    type: 'single',
    examId: 'lcdT2',
    category: '故障排查',
    question: '现场出现花屏，更合理的排查顺序是：',
    options: [
      'A. 先换一块主板试试',
      'B. 先确认屏参与面板是否匹配，再查屏线',
      'C. 先把整块屏换掉',
      'D. 先升级到最新固件'
    ],
    answer: 'B',
    points: 4,
    explain: '屏参是软件层匹配，屏线是硬件层匹配，两者错一个都会花屏，现象还很像。应先确认屏参对不对，再查屏线，不要一上来就换板。'
  },
  {
    id: 'lcdT2-11',
    type: 'single',
    examId: 'lcdT2',
    category: '三合一',
    question: '我们主推的“三合一板”准确包含哪三部分？',
    options: [
      'A. 电源板（AC-DC）+ 背光恒流 + 液晶拼接主板',
      'B. 电源板 + TCON + 灯条',
      'C. 主板 + 屏线 + 前框',
      'D. TCON + COF + 玻璃'
    ],
    answer: 'A',
    points: 4,
    explain: '三合一是电源板（AC-DC）、背光恒流、液晶拼接主板三块板合成一块。TCON 在 OC 玻璃上，是面板厂做的，不归三合一。'
  },

  // ---------------------------------------------------------------- 多选 4 题
  {
    id: 'lcdT2-12',
    type: 'multiple',
    examId: 'lcdT2',
    category: '结构七层',
    question: '下列属于背光部分（第 1–4 层）的有：',
    options: [
      'A. 背板',
      'B. 反射片',
      'C. 灯条',
      'D. 扩散板/膜片',
      'E. 中框'
    ],
    answer: 'ABCD',
    points: 5,
    explain: '第 1–4 层是背光：背板、反射片、灯条、扩散板和其他膜片；第 5 层中框属于结构件，第 6 层是 OC，第 7 层是前框。'
  },
  {
    id: 'lcdT2-13',
    type: 'multiple',
    examId: 'lcdT2',
    category: '结构七层',
    question: '关于灯影、漏光、MURA，下列说法正确的有：',
    options: [
      'A. 灯影多与膜片/扩散层有关',
      'B. 漏光多与前框挤压有关',
      'C. MURA 多与玻璃或背板受力有关',
      'D. 三者都可以通过换主板解决',
      'E. 灯影用 50% 灰阶画面最容易看出来'
    ],
    answer: 'ABCE',
    points: 5,
    explain: '灯影对应膜片，漏光对应前框挤压，MURA 对应玻璃或背板受力；前两个是模组装配问题，第三个是面板问题，都不是换主板能解决的，所以 D 错。'
  },
  {
    id: 'lcdT2-14',
    type: 'multiple',
    examId: 'lcdT2',
    category: '背光选型',
    question: '关于背光选型计算，下列说法正确的有：',
    options: [
      'A. 单路电压 = 串联颗数 × 单颗电压',
      'B. 并联时电压不变、电流相加',
      'C. 1W 灯珠单颗额定电流约 300mA',
      'D. 灯条总电压一般控制在 100V 以内',
      'E. 背光驱动是恒压驱动，电压固定不变'
    ],
    answer: 'ABCD',
    points: 5,
    explain: '串联定电压、并联定电流；1W 灯珠额定 300mA；总电压一般控制在 100V 以内，再高就进入安规和器件耐压的敏感区间。背光驱动是恒流不恒压，所以 E 错。'
  },
  {
    id: 'lcdT2-15',
    type: 'multiple',
    examId: 'lcdT2',
    category: '屏参屏线',
    question: '关于屏参与屏线，下列说法正确的有：',
    options: [
      'A. 屏参是烧在主板里的面板驱动参数，属于软件层匹配',
      'B. 屏线是主板到 TCON 的排线，属于硬件层匹配',
      'C. 2K 面板用 LVDS，分三星标准和 LG 标准',
      'D. 4K 面板用 VBYONE，不能与 2K 板通用',
      'E. 屏参里的字母就是面板品牌，X 一定是三星屏'
    ],
    answer: 'ABCD',
    points: 5,
    explain: '屏参是软件层匹配，屏线是硬件层匹配；2K 用 LVDS、4K 用 VBYONE，且都不能混用。X/H/L 是屏参协议，不是面板品牌，所以 E 错。'
  },

  // ---------------------------------------------------------------- 判断 8 题
  {
    id: 'lcdT2-16',
    type: 'judge',
    examId: 'lcdT2',
    category: '结构七层',
    question: '漏光一般是面板玻璃损坏，直接换屏即可。',
    options: ['A. 正确', 'B. 错误'],
    answer: 'B',
    points: 2,
    explain: '错误。漏光多由前框挤压、螺丝力矩过大或前框变形导致，属于模组装配问题；MURA 才更多指向玻璃或背板受力。'
  },
  {
    id: 'lcdT2-17',
    type: 'judge',
    examId: 'lcdT2',
    category: '结构七层',
    question: '灯影只有在全白画面下才看得出来。',
    options: ['A. 正确', 'B. 错误'],
    answer: 'B',
    points: 2,
    explain: '错误。灯影用 50% 灰阶画面最容易看出来，这是验屏的标准动作，不是只在全白画面下才可见。'
  },
  {
    id: 'lcdT2-18',
    type: 'judge',
    examId: 'lcdT2',
    category: '背光选型',
    question: '板卡标“54–110V”，表示在任意电流档下都能带这个电压范围。',
    options: ['A. 正确', 'B. 错误'],
    answer: 'B',
    points: 2,
    explain: '错误。电压区间必须带电流档一起看：电流档越高，能带的电压上限越低。单独记一个电压范围，会把高电流档的场景算错。'
  },
  {
    id: 'lcdT2-19',
    type: 'judge',
    examId: 'lcdT2',
    category: '灯条设计',
    question: '灯条总电压应尽量控制在 100V 以内。',
    options: ['A. 正确', 'B. 错误'],
    answer: 'A',
    points: 2,
    explain: '正确。灯条总电压控制在 100V 以内，再高就进入安规和器件耐压的敏感区间；每串一般 8–12 颗也是这个原因。'
  },
  {
    id: 'lcdT2-20',
    type: 'judge',
    examId: 'lcdT2',
    category: '屏参屏线',
    question: '屏参和屏线只要有一个匹配，画面就能正常。',
    options: ['A. 正确', 'B. 错误'],
    answer: 'B',
    points: 2,
    explain: '错误。屏参是软件层匹配，屏线是硬件层匹配，两个都对了才亮，错一个就会花屏、白屏或闪屏，且现象很像。'
  },
  {
    id: 'lcdT2-21',
    type: 'judge',
    examId: 'lcdT2',
    category: '屏参屏线',
    question: '4K 面板的 VBYONE 接口可以和 2K 的 LVDS 直接混用。',
    options: ['A. 正确', 'B. 错误'],
    answer: 'B',
    points: 2,
    explain: '错误。4K 数据量是 2K 的 4 倍，用 VBYONE；2K 用 LVDS，物理接口和时序都不同，不能直接混用。'
  },
  {
    id: 'lcdT2-22',
    type: 'judge',
    examId: 'lcdT2',
    category: '三合一',
    question: '三合一板把 TCON 也集成在板卡上了。',
    options: ['A. 正确', 'B. 错误'],
    answer: 'B',
    points: 2,
    explain: '错误。三合一是电源板、背光恒流、液晶拼接主板；TCON 在 OC 玻璃上，由面板厂制作，不在三合一板上。'
  },
  {
    id: 'lcdT2-23',
    type: 'judge',
    examId: 'lcdT2',
    category: '单路双路',
    question: '给客户换板时，只要功率、电压、电流对得上，单路还是双路不影响使用。',
    options: ['A. 正确', 'B. 错误'],
    answer: 'B',
    points: 2,
    explain: '错误。客户屏是单路还是双路，直接决定板卡能不能用；路数不对，两路灯条可能只亮一路。下单时必须写明单路/双路。'
  },

  // ---------------------------------------------------------------- 简答 1 题
  {
    id: 'lcdT2-24',
    type: 'short',
    examId: 'lcdT2',
    category: '综合应用',
    manual: true,
    question: '客户拿来一块单路背光屏，实测灯条为 60V / 900mA。现场有一块 HM920PS（背光可用功率 114W，900mA 档电压区间 70–120V）和一块 HM920PL（背光可用功率 104W，900mA 档电压区间 54–110V）。请回答：① 计算该灯条的背光功率，判断两块板的功率是否都够；② 为什么 PS 功率够却仍然带不了这块屏；③ 应选哪块板，理由是什么；④ 除功率和电压外，选型还必须确认哪个参数；如果客户屏是双路，应怎么处理。',
    points: 20,
    examineRule: '按要点分项评分，共20分。①正确计算 60V×0.9A=54W，并判断 PS 的 114W、PL 的 104W 都满足功率要求（5分）；②说明功率够不等于能带，PS 在 900mA 档的下限是 70V，60V 低于下限（5分）；③选择 PL，因为 PL 在 900mA 档的电压区间是 54–110V，60V 落在区间内（5分）；④指出还必须确认单路/双路，双路需按 R1/R2/R3 上件组合切换并在下单时写明单路/双路（5分）。',
    explain: '参考答案：①背光功率 P = 60V × 0.9A = 54W；PS 背光可用功率 114W、PL 为 104W，两块板的功率都够。②功率只是硬门槛，还要看电压区间；PS 在 900mA 档的下限是 70V，60V 达不到下限，所以带不了。③应选 HM920PL，它在 900mA 档支持 54–110V，60V 落在区间内。④还必须确认屏是单路还是双路；若是双路，需要通过 R1/R2/R3 上件组合切换，并在下单时明确写明单路/双路，避免型号、电压都对但路数不对、只亮一路。'
  }
];
