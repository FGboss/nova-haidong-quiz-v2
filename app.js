(function(){
'use strict';

// ===== 配置 =====
const API_BASE = window.location.origin;
const PASSING_SCORE = 90;
const MAX_ATTEMPTS = 10;
const REMINDER_TEXT = '考核只是以练代训，请独立完成、真实作答，不要使用AI或他人代答哦，我可是在盯着你呢～';
// 分数分级：低于通过线 10 分内黄 / 通过线以上绿（默认通过线 90）
function getScoreTag(score, passLine){
  const line = (typeof passLine === 'number' && passLine > 0) ? passLine : PASSING_SCORE;
  if (score >= line) return { label:'非常优秀', cls:'badge-success', color:'var(--success)', level:3 };
  if (score >= line - 10) return { label:'再努把力', cls:'badge-warning', color:'var(--warning)', level:2 };
  return { label:'仍需努力', cls:'badge-danger', color:'var(--danger)', level:1 };
}
// 取记录自身的通过线（场景化卷为 80 分），无则回落全局通过线
function passLineOf(r){
  if (!r) return undefined;
  if (typeof r.passScore === 'number' && r.passScore > 0) return r.passScore;
  return isGatedPanel(r.panel) ? 80 : undefined;
}
function reminderBanner(compact){
  return `<div style="background:linear-gradient(90deg,#fef3c7,#fde68a);border:1px solid #f59e0b;color:#92400e;border-radius:10px;padding:${compact?'7px 14px':'11px 16px'};font-size:${compact?'12px':'13px'};font-weight:600;margin-bottom:14px;display:flex;align-items:center;gap:8px;line-height:1.5">
    <span style="font-size:${compact?'14px':'17px'};flex-shrink:0">📢</span>
    <span>${REMINDER_TEXT}</span>
  </div>`;
}
const PANEL_LABELS = { newbie:'新人专项', training:'新人培训专项（祥雨/伟桀）', tech:'技术进阶', sales:'销售进阶', client:'客户端考核', new_product:'新品考核', scene:'场景化赋能专项', audio:'音频场景专项', lcd:'液晶板块深度专项考核' };
const PANEL_COLORS = { newbie:'newbie', training:'training', tech:'tech', sales:'sales', client:'client', new_product:'new-product', scene:'scene', audio:'audio', lcd:'lcd' };
const PANEL_ICONS = { newbie:'📚', training:'🎓', tech:'🔧', sales:'💼', client:'🏢', new_product:'🆕', scene:'🎯', audio:'🎧', lcd:'📺' };
const PANEL_DESCS = {
  newbie:'3周系统培训考核，每日一考+周考，15套试卷覆盖产品基础知识',
  training:'嗨动产品线新人培训考核，5大产品系列，按百分比评分+随机出题',
  tech:'按产品系列深度考核，涵盖参数、性能、技术排查和系统架构',
  sales:'按产品系列考核，侧重方案搭配、选型推荐和场景应用能力',
  client:'客户现场培训考核，按产品系列出题，模拟纸质试卷模式',
  new_product:'新品培训考核，持续更新中',
  scene:'音视频集成场景化赋能：8周任务卡 + 5场闯关式考核 + 结业答辩，独立通过线',
  audio:'嗨动音频产品线上知识考核：10场递进式闯关（基础理论→拾音→处理→功放→线材→声场→方案→展厅→选型→综合实战），单场100分、通过线80分',
  lcd:'液晶板块深度培训 1-3 讲专项考核：行业与客户→液晶原理与主板→方案与售后，3 场递进式闯关，单场100分、通过线90分，简答题AI评分+导师复核'
};
const SCENE_EXAM_LABELS = { sceneT1:'阶段测一 · 集成全景与产品地图', sceneT2:'阶段测二 · 会议室拓扑与配单', sceneT3:'阶段测三 · 展厅拓扑与配单', sceneT4:'阶段测四 · 需求澄清与跨系统配单', sceneFinal:'结业综合测试' };
const TYPE_LABELS = { single:'单选题', multiple:'多选题', fill:'填空题', judge:'判断题', short:'简答题' };
const GATED_PANELS = ['scene', 'audio', 'lcd'];
function isGatedPanel(panel){ return GATED_PANELS.includes(panel); }

// ===== 状态 =====
let state = {
  page:'login',
  authToken:null,
  currentUser:null,
  panel:null,
  panelInfo:null,
  exams:[],
  currentExam:null,
  questions:[],
  answers:{},
  quizStartTime:null,
  quizTimer:null,
  quizTimeLeft:0,
  attemptNumber:0,
  remainingAttempts:0,
  _submitting:false,
  lastRecord:null,
  // Mentor/Admin
  mentorTab:'overview',
  mentorPanel:'all',
  mentorRecords:[],
  mentorStudents:[],
  mentorExams:[],
  // Admin
  adminTab:'users',
  adminUsers:[],
  adminAssignments:[],
  // Modules & products
  modules:{ fixedModules:{}, customModules:{} },
  allProducts:[],
  // Search
  searchQuery:'',
  searchStudent:'',
  // Scoring filter
  scoringFilter:'unscored',
  // 音频专项闯关状态
  audioStatus:null,
  lcdStatus:null,
};

// ===== 工具函数 =====
function $(sel){ return document.querySelector(sel); }
function $$(sel){ return document.querySelectorAll(sel); }
function escapeHtml(s){ const d=document.createElement('div');d.textContent=s;return d.innerHTML; }
function jsEscape(s){ return String(s).replace(/\\/g,'\\\\').replace(/'/g,"\\'").replace(/"/g,'\\"'); }
function formatTime(sec){ const m=Math.floor(sec/60),s=sec%60; return `${m}:${String(s).padStart(2,'0')}`; }
// 设备标识：仅用于审计日志里关联「同一台设备登录过哪些账号」，不含任何个人信息
function getDeviceId(){
  try {
    let d = localStorage.getItem('quiz_device_id');
    if (!d){
      d = 'dv_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10);
      localStorage.setItem('quiz_device_id', d);
    }
    return d;
  } catch(e){ return 'unknown-device'; }
}
// ===== 页面切换控制：快速点击时立即切页，并取消上一页未完成的请求 =====
// 目标：避免连续点击不同板块时，多个请求排队返回、旧响应把新页面覆盖回去。
let _navSeq = 0;
let _navAbort = null;
let _panelLoading = false;

// 弹窗统一挂载：同一时间只保留一个弹窗，连续点击时新弹窗自动替换旧弹窗，
// 避免遮罩层层堆叠挡住页面。只影响 DOM，不触碰任何保存/提交请求。
function closeAllModals(){
  document.querySelectorAll('.modal-overlay, [data-app-modal="1"]').forEach(el => el.remove());
}
function mountModal(el){
  closeAllModals();
  document.body.appendChild(el);
  return el;
}

function beginNavigation(){
  closeAllModals();
  _navSeq++;
  if (_navAbort){ try { _navAbort.abort(); } catch(e){} }
  _navAbort = (typeof AbortController !== 'undefined') ? new AbortController() : null;
  return { seq: _navSeq, signal: _navAbort ? _navAbort.signal : undefined };
}
function cancelNavigation(){
  closeAllModals();
  _navSeq++;
  if (_navAbort){ try { _navAbort.abort(); } catch(e){} _navAbort = null; }
}
function navStale(nav){ return !nav || nav.seq !== _navSeq; }

function api(path, opts={}){
  const url = path.startsWith('http') ? path : API_BASE + path;
  const headers = opts.headers || { 'Content-Type':'application/json' };
  if (state.authToken) headers['x-auth-token'] = state.authToken;
  if (!headers['x-device-id']) headers['x-device-id'] = getDeviceId();
  // 请求超时兜底：20秒无响应则中断（防止冷启动/网络卡死时按钮永久无反应）
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeout || 20000);
  // 支持外部取消：页面切走后，旧请求立即中断，不再占用连接和后续渲染
  if (opts.signal){
    if (opts.signal.aborted) controller.abort();
    else opts.signal.addEventListener('abort', () => controller.abort(), { once:true });
  }
  return fetch(url, { ...opts, headers, signal: controller.signal })
    .finally(() => clearTimeout(timer))
    .then(async r => {
      let body = null;
      try { body = await r.json(); } catch(e){ body = {}; }
      // 统一处理登录态失效：回到登录页并明确提示，而不是把 401 显示成「开始考试失败」
      const isAuthEntry = path.indexOf('/api/auth/login') === 0 || path.indexOf('/api/auth/register') === 0;
      if (r.status === 401 && state.authToken && !isAuthEntry) {
        handleSessionExpired();
      }
      return body;
    });
}
function showToast(msg, type='info'){
  const t = document.createElement('div');
  t.className = `toast toast-${type}`;
  t.textContent = msg;
  // 连续操作时只保留最新提示，避免提示条堆叠遮挡页面
  document.querySelectorAll('.toast').forEach(el => el.remove());
  document.body.appendChild(t);
  setTimeout(() => { t.remove(); }, 2500);
}
// 搜索框绑定：处理中文输入法组合输入（composition）
// 拼音打字过程中 input 事件会多次触发且值为拼音字母，组合结束时才产生中文
// 组合期间忽略 input，组合结束（compositionend）再触发一次搜索
function bindSearchInput(el, handler){
  if (!el) return;
  let composing = false;
  el.addEventListener('compositionstart', () => { composing = true; });
  el.addEventListener('compositionend', (e) => {
    composing = false;
    handler(e.target.value);
  });
  el.addEventListener('input', function(e){
    if (composing || e.isComposing) return; // 组合输入期间忽略，避免拼音字母被搜索
    handler(this.value);
  });
}

// ===== QR 码生成 =====
// 使用 qrserver API 生成二维码图片
function getQRImageUrl(data, size){
  size = size || 200;
  return `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&margin=10&data=${encodeURIComponent(data)}`;
}

function showQRModal(title, url, subtitle){
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay fade-in';
  overlay.addEventListener('click', function(e){ if (e.target === overlay) overlay.remove(); });

  const qrUrl = getQRImageUrl(url);
  overlay.innerHTML = `
    <div class="modal qr-modal" style="max-width:380px">
      <div class="modal-header">
        <span>📱 扫码进入</span>
        <span style="cursor:pointer;font-size:22px;line-height:1" class="qr-close-btn">×</span>
      </div>
      <div class="modal-body">
        <div class="qr-title">${escapeHtml(title)}</div>
        ${subtitle ? `<div class="qr-sub">${escapeHtml(subtitle)}</div>` : ''}
        <div style="display:flex;align-items:center;justify-content:center;min-height:220px">
          <img src="${qrUrl}" width="200" height="200" alt="QR Code"
            style="display:block;border-radius:8px;box-shadow:0 2px 8px rgba(0,0,0,.1)"
            onerror="this.onerror=null;this.parentElement.innerHTML='<div style=text-align:center;padding:40px;color:#94a3b8>'+
              '<div style=font-size:48px;margin-bottom:8px>📱</div>'+
              '<div style=font-size:14px>二维码加载失败</div>'+
              '<div style=font-size:12px;margin-top:4px>请复制链接手动打开</div></div>'">
        </div>
        <div class="qr-url">${escapeHtml(url)}</div>
        <div class="qr-actions">
          <button class="btn btn-outline btn-sm qr-copy-btn">📋 复制链接</button>
        </div>
      </div>
    </div>`;
  mountModal(overlay);

  // 绑定事件
  overlay.querySelector('.qr-close-btn').addEventListener('click', () => overlay.remove());
  overlay.querySelector('.qr-copy-btn').addEventListener('click', () => {
    navigator.clipboard.writeText(url).then(() => showToast('链接已复制到剪贴板','success'));
  });
}

// 获取当前完整 URL（不含参数）
function getBaseUrl(){
  return window.location.origin + window.location.pathname;
}

// ===== URL 路由：扫码自动跳转 =====
function handleUrlRouting(){
  const params = new URLSearchParams(window.location.search);
  const panel = params.get('panel');
  const exam = params.get('exam');
  if (panel) {
    state._qrTarget = { panel, exam };
  }
}

async function executeQrTarget(){
  if (!state._qrTarget) return;
  const { panel, exam } = state._qrTarget;
  state._qrTarget = null;
  // 清除 URL 参数
  if (window.history && window.history.replaceState) {
    window.history.replaceState({}, '', getBaseUrl());
  }
  // 自定义模块不在内置映射里，扫码进入前先加载模块配置，拿到真实名称/图标
  if (panel && !PANEL_LABELS[panel]) await ensureModulesLoaded();
  const panelInfo = panel ? getModuleInfo(panel) : null;
  if (exam) {
    // 先进入板块，再开始考试
    state.panel = panel;
    state.panelInfo = panelInfo;
    state.page = 'panel';
    const res = await api(`/api/exams?panel=${panel}`);
    if (res.success) {
      state.exams = res.exams;
      const attRes = await api(`/api/attempts/${encodeURIComponent(state.currentUser.name)}`);
      if (attRes.success) {
        state.exams = state.exams.map(e => ({
          ...e, _attempts: (attRes.attempts[e.id] || 0),
          _blocked: (attRes.attempts[e.id] || 0) >= MAX_ATTEMPTS
        }));
      }
      // 找到对应考试
      const targetExam = state.exams.find(e => e.id === exam);
      if (targetExam && !targetExam._blocked) {
        render(); // 先渲染板块页，避免开始考试被锁定时停留在旧页面
        setTimeout(() => startExam(exam), 300);
        return;
      }
    }
    // 如果找不到考试，进入板块页面
    render();
  } else if (panel) {
    enterPanel(panel, panelInfo && panelInfo.name, panelInfo && panelInfo.icon);
  }
}

// ===== 渲染引擎 =====
function render(){
  const app = $('#app');
  if (!app) return;
  app.innerHTML = '';
  if (!state.authToken || !state.currentUser) { state.page='login'; renderLogin(app); return; }
  switch(state.page){
    case 'login': renderLogin(app); break;
    case 'home': renderHome(app); break;
    case 'panel': renderPanel(app); break;
    case 'quiz': renderQuiz(app); break;
    case 'result': renderResult(app); break;
    case 'mentor': renderMentor(app); break;
    case 'admin': renderAdmin(app); break;
    default: renderHome(app); break;
  }
}

// ===== 登录/注册 =====
function renderLogin(app){
  const baseUrl = getBaseUrl();
  app.innerHTML = `
    <div style="min-height:100vh;display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,#1e3a5f 0%,#2563eb 100%);padding:20px">
      <div style="background:#fff;border-radius:16px;box-shadow:0 20px 60px rgba(0,0,0,.3);width:100%;max-width:420px;overflow:hidden">
        <div style="text-align:center;padding:30px 20px 10px;position:relative">
          <button class="qr-btn qr-btn-sm" style="position:absolute;top:12px;right:12px" onclick="APP.showQRModal('扫码打开考核系统','${baseUrl}','手机扫码即可打开诺瓦&嗨动产品培训考核系统')" title="扫码进入系统">📱</button>
          <div style="font-size:48px;margin-bottom:8px">📝</div>
          <h2 style="font-size:20px;font-weight:800">诺瓦&嗨动 产品培训考核系统</h2>
          <p style="font-size:13px;color:#64748b;margin-top:4px">V3 · 学员/导师登录</p>
        </div>
        <div style="display:flex;border-bottom:1px solid #e2e8f0">
          <div class="auth-tab active" id="tabLogin" onclick="APP.switchAuthTab('login')" style="flex:1;padding:12px;text-align:center;font-size:14px;font-weight:600;cursor:pointer;border-bottom:2px solid transparent;transition:all .2s">登录</div>
          <div class="auth-tab" id="tabRegister" onclick="APP.switchAuthTab('register')" style="flex:1;padding:12px;text-align:center;font-size:14px;font-weight:600;cursor:pointer;border-bottom:2px solid transparent;transition:all .2s">学员注册</div>
        </div>
        <div id="authForm" style="padding:20px 24px 24px"></div>
        
      </div>
    </div>`;
  renderLoginForm();
}

function switchAuthTab(tab){
  document.querySelectorAll('.auth-tab').forEach(t => t.classList.remove('active'));
  document.getElementById('tab' + (tab === 'login' ? 'Login' : 'Register')).classList.add('active');
  renderLoginForm(tab);
}

function renderLoginForm(tab){
  tab = tab || 'login';
  const form = document.getElementById('authForm');
  if (!form) return;
  if (tab === 'login'){
    form.innerHTML = `
      <div class="form-group">
        <label class="form-label">用户名 或 姓名</label>
        <input class="form-input" id="loginUsername" placeholder="输入用户名或姓名" autofocus>
      </div>
      <div class="form-group">
        <label class="form-label">密码</label>
        <input class="form-input" id="loginPassword" type="password" placeholder="输入密码">
      </div>
      <button class="btn btn-primary" style="width:100%;padding:12px;font-size:15px" id="loginBtn">登 录</button>`;
    setTimeout(() => {
      const userEl = $('#loginUsername');
      const pwdEl = $('#loginPassword');
      const btnEl = $('#loginBtn');
      if (!userEl || !pwdEl || !btnEl) return;
      const doLogin = () => {
        const username = userEl.value.trim();
        const password = pwdEl.value;
        if (!username || !password) { showToast('请输入用户名（或姓名）和密码','error'); return; }
        APP.doLogin(username, password);
      };
      pwdEl.addEventListener('keydown', e => { if (e.key==='Enter') doLogin(); });
      btnEl.onclick = doLogin;
    }, 0);
  } else {
    form.innerHTML = `
      <div class="form-group">
        <label class="form-label">用户名（用于登录）</label>
        <input class="form-input" id="regUsername" placeholder="2-20个字符" autofocus>
      </div>
      <div class="form-group">
        <label class="form-label">姓名（真实姓名）</label>
        <input class="form-input" id="regName" placeholder="输入你的真实姓名">
      </div>
      <div class="form-group">
        <label class="form-label">密码</label>
        <input class="form-input" id="regPassword" type="password" placeholder="至少4位">
      </div>
      <div class="form-group">
        <label class="form-label">确认密码</label>
        <input class="form-input" id="regPassword2" type="password" placeholder="再次输入密码">
      </div>
      <button class="btn btn-primary" style="width:100%;padding:12px;font-size:15px" id="regBtn">注 册</button>`;
    setTimeout(() => {
      const btnEl = $('#regBtn');
      const pwd2El = $('#regPassword2');
      if (!btnEl || !pwd2El) return;
      const doReg = () => {
        const username = $('#regUsername').value.trim();
        const name = $('#regName').value.trim();
        const password = $('#regPassword').value;
        const password2 = $('#regPassword2').value;
        if (!username || !name || !password) { showToast('请填写所有字段','error'); return; }
        if (password !== password2) { showToast('两次密码不一致','error'); return; }
        APP.doRegister(username, password, name);
      };
      pwd2El.addEventListener('keydown', e => { if (e.key==='Enter') doReg(); });
      btnEl.onclick = doReg;
    }, 0);
  }
}

async function doLogin(username, password){
  try {
    const res = await fetch(API_BASE + '/api/auth/login', {
      method:'POST', headers:{'Content-Type':'application/json', 'x-device-id': getDeviceId()},
      body:JSON.stringify({ username, password })
    }).then(r => r.json());
    if (res.success){
      state.authToken = res.user.token;
      state.currentUser = res.user;
      localStorage.setItem('quiz_auth_token', res.user.token);
      localStorage.setItem('quiz_current_user', JSON.stringify(res.user));
      state.page = 'home';
      if (state._qrTarget) {
        // 延迟执行 QR 目标跳转，等首页渲染完成
        setTimeout(() => executeQrTarget(), 200);
      } else {
        render();
      }
    } else {
      showToast(res.error || '登录失败','error');
    }
  } catch(e){ showToast('网络错误','error'); }
}

async function doRegister(username, password, name){
  try {
    const res = await fetch(API_BASE + '/api/auth/register', {
      method:'POST', headers:{'Content-Type':'application/json', 'x-device-id': getDeviceId()},
      body:JSON.stringify({ username, password, name })
    }).then(r => r.json());
    if (res.success){
      state.authToken = res.user.token;
      state.currentUser = res.user;
      localStorage.setItem('quiz_auth_token', res.user.token);
      localStorage.setItem('quiz_current_user', JSON.stringify(res.user));
      showToast('注册成功！','success');
      state.page = 'home';
      if (state._qrTarget) {
        setTimeout(() => executeQrTarget(), 200);
      } else {
        render();
      }
    } else {
      showToast(res.error || '注册失败','error');
    }
  } catch(e){ showToast('网络错误','error'); }
}

function openChangePassModal(){
  if(!state.currentUser){ showToast('请先登录','error'); return; }
  renderChangePassModalHtml();
}

function renderChangePassModalHtml(){
  const user = state.currentUser;
  const overlay = document.createElement('div');
  overlay.id = 'changePassOverlay';
  overlay.setAttribute('data-app-modal', '1');
  overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:9999;display:flex;align-items:center;justify-content:center;';
  overlay.innerHTML =
    '<div style="background:#fff;border-radius:12px;width:360px;max-width:92vw;padding:22px 24px;box-shadow:0 10px 40px rgba(0,0,0,.25);font-family:inherit;">' +
      '<h3 style="margin:0 0 4px;font-size:18px;color:#1f2937;">修改密码</h3>' +
      '<p style="margin:0 0 16px;font-size:13px;color:#9ca3af;">账号：<b style="color:#374151;">' + escapeHtml(user.name) + '（' + escapeHtml(user.username) + '）</b></p>' +
      '<div style="display:flex;flex-direction:column;gap:12px;">' +
        '<input id="chgOld" type="password" placeholder="原密码" style="padding:10px 12px;border:1px solid #d1d5db;border-radius:8px;font-size:14px;outline:none;">' +
        '<input id="chgNew" type="password" placeholder="新密码（至少 4 位）" style="padding:10px 12px;border:1px solid #d1d5db;border-radius:8px;font-size:14px;outline:none;">' +
        '<input id="chgNew2" type="password" placeholder="确认新密码" style="padding:10px 12px;border:1px solid #d1d5db;border-radius:8px;font-size:14px;outline:none;">' +
      '</div>' +
      '<div style="display:flex;gap:10px;justify-content:flex-end;margin-top:20px;">' +
        '<button data-act="cancel" style="padding:9px 16px;border:1px solid #d1d5db;background:#fff;color:#374151;border-radius:8px;cursor:pointer;font-size:14px;">取消</button>' +
        '<button data-act="ok" style="padding:9px 18px;border:none;background:#2563eb;color:#fff;border-radius:8px;cursor:pointer;font-size:14px;">确认修改</button>' +
      '</div>' +
      '<p id="chgMsg" style="margin:12px 0 0;font-size:13px;color:#dc2626;min-height:18px;"></p>' +
    '</div>';
  overlay.addEventListener('click', (e) => {
    if(e.target === overlay){ e.target.remove(); }
    const act = e.target.getAttribute && e.target.getAttribute('data-act');
    if(act === 'cancel'){ overlay.remove(); }
    if(act === 'ok'){ submitChangePass(overlay); }
  });
  mountModal(overlay);
}

async function submitChangePass(overlay){
  const msg = overlay.querySelector('#chgMsg');
  const oldP = overlay.querySelector('#chgOld').value;
  const newP = overlay.querySelector('#chgNew').value;
  const newP2 = overlay.querySelector('#chgNew2').value;
  if(!oldP || !newP || !newP2){ msg.textContent = '请填写完整'; return; }
  if(newP.length < 4){ msg.textContent = '新密码至少 4 位'; return; }
  if(newP !== newP2){ msg.textContent = '两次新密码不一致'; return; }
  if(newP === oldP){ msg.textContent = '新密码不能与旧密码相同'; return; }
  msg.textContent = '提交中…';
  try{
    const data = await api('/api/auth/password', {
      method:'PUT',
      body: JSON.stringify({ oldPassword: oldP, newPassword: newP })
    });
    if(data && data.success){
      msg.style.color = '#16a34a';
      msg.textContent = '密码修改成功，已同步，超管可实时看到最新密码';
      overlay.querySelector('#chgOld').value='';
      overlay.querySelector('#chgNew').value='';
      overlay.querySelector('#chgNew2').value='';
      setTimeout(()=>{ overlay.remove(); }, 1400);
    } else {
      msg.style.color = '#dc2626';
      msg.textContent = data && data.error ? data.error : '修改失败';
    }
  }catch(e){ msg.style.color = '#dc2626'; msg.textContent = '网络错误，请重试'; }
}

function logout(){
  cancelNavigation();
  _panelLoading = false;
  clearInterval(state.quizTimer);
  state.authToken = null;
  state.currentUser = null;
  state.page = 'login';
  localStorage.removeItem('quiz_auth_token');
  localStorage.removeItem('quiz_current_user');
  render();
}

// 登录态失效（token 被重置/账号被踢）：清理本地状态并回到登录页，避免用户看到「考试失败」却不知道原因
let _sessionExpiredNotified = false;
function handleSessionExpired(){
  if (_sessionExpiredNotified) return;
  _sessionExpiredNotified = true;
  logout();
  showToast('登录已过期，请重新登录后再开始考试', 'error');
  setTimeout(() => { _sessionExpiredNotified = false; }, 3000);
}

// ===== 首页 =====
function renderHome(app){
  const user = state.currentUser;
  const isAdmin = user.role === 'admin';
  const isMentor = user.role === 'mentor' || isAdmin;

  // 先用本地缓存立即渲染首页，模块配置转到后台刷新，避免每次回首页都等一个接口
  const fixedPanels = ['newbie', 'training', 'tech', 'sales', 'client', 'scene', 'audio', 'lcd'];
  const dynamicPanels = [];
  for (const [id, mod] of Object.entries(state.modules.fixedModules || {})) {
    if (fixedPanels.includes(id)) continue;
    if ((mod.bankIds || []).length > 0) dynamicPanels.push({ id, ...mod });
  }
  for (const [id, mod] of Object.entries(state.modules.customModules || {})) {
    if ((mod.bankIds || []).length > 0) dynamicPanels.push({ id, ...mod });
  }

  app.innerHTML = `
    <div class="header">
      <div class="header-inner">
        <div>
          <h1>诺瓦&嗨动 产品培训考核系统</h1>
          <p>Nova & Hynamic Product Training & Assessment</p>
        </div>
        <div style="display:flex;align-items:center;gap:12px">
          <span style="font-size:13px;opacity:.9">${escapeHtml(user.name)} (${user.role==='admin'?'管理员':user.role==='mentor'?'导师':'学员'})</span>
          ${isMentor ? `<button class="btn btn-outline btn-sm" style="color:#fff;border-color:rgba(255,255,255,.3)" onclick="APP.goMentor()">管理面板</button>` : ''}
          ${isAdmin ? `<button class="btn btn-outline btn-sm" style="color:#fff;border-color:rgba(255,255,255,.3)" onclick="APP.goAdmin()">用户管理</button>` : ''}
          <button class="btn btn-outline btn-sm" style="color:#fff;border-color:rgba(255,255,255,.3)" onclick="APP.openLeaderboard()">🏆 排行榜</button>
          <button class="btn btn-outline btn-sm" style="color:#fff;border-color:rgba(255,255,255,.3)" onclick="APP.viewMyRecords()">我的记录</button>
          <button class="btn btn-outline btn-sm" style="color:#fff;border-color:rgba(255,255,255,.3)" onclick="APP.openChangePassModal()">修改密码</button>
          <button class="btn btn-outline btn-sm" style="color:#fff;border-color:rgba(255,255,255,.3)" onclick="APP.logout()">退出</button>
        </div>
      </div>
    </div>
    <div class="container">
      ${reminderBanner(false)}
      <div class="home-hero">
        <h1>选择考核板块</h1>
        <p>请根据你的培训阶段选择对应的考核板块</p>
      </div>
      <div class="panel-grid">
        ${fixedPanels.map(p => renderPanelCard(p)).join('')}
        ${dynamicPanels.map(m => renderDynamicPanelCard(m)).join('')}
      </div>
    </div>`;
  refreshHomeModules();
}

// 首页模块配置后台刷新：只在当前这次导航内执行一次，切走后不再回写页面
let _homeModulesSeq = -1;
async function refreshHomeModules(){
  const seq = _navSeq;
  if (_homeModulesSeq === seq) return;
  _homeModulesSeq = seq;
  const signal = _navAbort ? _navAbort.signal : undefined;
  try {
    const modRes = await api('/api/admin/modules', { signal });
    if (seq !== _navSeq || state.page !== 'home' || !state.authToken) return;
    if (modRes.success) {
      state.modules = { fixedModules: modRes.fixedModules || {}, customModules: modRes.customModules || {} };
      state.allProducts = modRes.products || [];
      render();
    }
  } catch(e) { if (!(e && e.name === 'AbortError')) console.error('load modules:', e); }
}

function renderPanelCard(panel){
  const examCounts = { newbie:15, training:5, tech:8, sales:8, client:8 };
  const baseUrl = getBaseUrl();
  const qrUrl = `${baseUrl}?panel=${panel}`;
  return `
    <div class="panel-card ${panel}" style="position:relative" onclick="APP.enterPanel('${panel}')">
      <div class="qr-card-badge">
        <button class="qr-btn qr-btn-sm" onclick="event.stopPropagation();APP.showQRModal('${PANEL_LABELS[panel]||panel}','${qrUrl}','扫码直接进入「${PANEL_LABELS[panel]||panel}」考核板块')" title="扫码进入此模块">📱</button>
      </div>
      <div class="panel-icon">${PANEL_ICONS[panel]||'📋'}</div>
      <div class="panel-title">${PANEL_LABELS[panel]||panel}</div>
      <div class="panel-desc">${PANEL_DESCS[panel]||''}</div>
      ${panel === 'scene' ? `
      <div class="panel-meta">
        <span class="badge badge-scene">5套闯关卷</span>
        <span class="badge badge-scene">通过线80</span>
        <span class="badge badge-scene">14张任务卡</span>
      </div>` : panel === 'audio' ? `
      <div class="panel-meta">
        <span class="badge badge-audio">10场闯关卷</span>
        <span class="badge badge-audio">269道题</span>
        <span class="badge badge-audio">通过线80</span>
      </div>` : panel === 'lcd' ? `
      <div class="panel-meta">
        <span class="badge badge-lcd">3讲闯关卷</span>
        <span class="badge badge-lcd">24题/场</span>
        <span class="badge badge-lcd">通过线90</span>
      </div>` : `
      <div class="panel-meta">
        <span class="badge badge-${panel}">${examCounts[panel]||8}套考试</span>
        <span class="badge badge-${panel}">18题/套</span>
        <span class="badge badge-${panel}">${PASSING_SCORE}分及格</span>
      </div>`}
    </div>`;
}

function renderDynamicPanelCard(mod){
  const examCount = (mod.bankIds || []).length;
  const baseUrl = getBaseUrl();
  const qrUrl = `${baseUrl}?panel=${mod.id}`;
  return `
    <div class="panel-card new-product" style="position:relative" onclick="APP.enterPanel('${mod.id}','${escapeHtml(mod.name)}','${escapeHtml(mod.icon||'📋')}')">
      <div class="qr-card-badge">
        <button class="qr-btn qr-btn-sm" onclick="event.stopPropagation();APP.showQRModal('${escapeHtml(mod.name)}','${qrUrl}','扫码直接进入「${escapeHtml(mod.name)}」考核板块')" title="扫码进入此模块">📱</button>
      </div>
      <div class="panel-icon">${mod.icon||'📋'}</div>
      <div class="panel-title">${escapeHtml(mod.name)}</div>
      <div class="panel-desc">${escapeHtml(mod.desc||'')}</div>
      <div class="panel-meta">
        <span class="badge badge-new-product">${examCount}套考试</span>
        <span class="badge badge-new-product">18题/套</span>
        <span class="badge badge-new-product">${PASSING_SCORE}分及格</span>
      </div>
    </div>`;
}

// ===== 进入板块 =====
async function enterPanel(panel, panelName, panelIcon){
  // 立即切页：先渲染占位，再并行拉数据；旧页未完成的请求直接取消
  const nav = beginNavigation();
  state.panel = panel;
  state.panelInfo = panelName ? { name: panelName, icon: panelIcon } : null;
  state.page = 'panel';
  state.exams = [];
  _panelLoading = true;
  render();
  try {
    const tasks = [
      api(`/api/exams?panel=${panel}`, { signal: nav.signal }),
      api(`/api/attempts/${encodeURIComponent(state.currentUser.name)}`, { signal: nav.signal })
    ];
    if (panel === 'audio') tasks.push(api('/api/audio/status', { signal: nav.signal }));
    else if (panel === 'lcd') tasks.push(api('/api/lcd/status', { signal: nav.signal }));
    else tasks.push(Promise.resolve(null));
    const [res, attRes, st] = await Promise.all(tasks);
    if (navStale(nav)) return;
    if (res && res.success){
      state.exams = res.exams || [];
      if (st && st.success){
        if (panel === 'audio') state.audioStatus = st;
        if (panel === 'lcd') state.lcdStatus = st;
      }
      if (attRes && attRes.success){
        state.exams = state.exams.map(e => ({
          ...e,
          _attempts: (attRes.attempts[e.id] || 0),
          _blocked: (attRes.attempts[e.id] || 0) >= MAX_ATTEMPTS
        }));
      }
    }
  } catch(e){
    if (navStale(nav) || (e && e.name === 'AbortError')) return;
    showToast('加载失败，请重试','error');
  } finally {
    if (!navStale(nav)){
      _panelLoading = false;
      render();
    }
  }
}

async function enterNewProduct(productId){
  const nav = beginNavigation();
  state.panel = 'new_product';
  state.page = 'panel';
  state.exams = [];
  _panelLoading = true;
  render();
  try {
    const [res, attRes] = await Promise.all([
      api('/api/exams?panel=new_product', { signal: nav.signal }),
      api(`/api/attempts/${encodeURIComponent(state.currentUser.name)}`, { signal: nav.signal })
    ]);
    if (navStale(nav)) return;
    if (res && res.success){
      state.exams = res.exams.filter(e => e.id === productId);
      if (attRes && attRes.success){
        state.exams = state.exams.map(e => ({
          ...e,
          _attempts: (attRes.attempts[e.id] || 0),
          _blocked: (attRes.attempts[e.id] || 0) >= MAX_ATTEMPTS
        }));
      }
    }
  } catch(e){
    if (navStale(nav) || (e && e.name === 'AbortError')) return;
    showToast('加载失败，请重试','error');
  } finally {
    if (!navStale(nav)){
      _panelLoading = false;
      render();
    }
  }
}

// ===== 板块考试列表 =====
function renderPanel(app){
  // 先切页、后加载：请求未返回时展示轻量占位，避免停留在上一个页面像“卡住”
  if (_panelLoading){
    app.innerHTML = `<div class="container fade-in"><div class="card" style="text-align:center;padding:48px 20px">
      <div style="font-size:30px;margin-bottom:10px">⏳</div>
      <div style="font-size:14px;font-weight:600">正在加载考核内容…</div>
      <div style="font-size:12px;color:var(--text-sec);margin-top:6px">页面已切换，数据加载中</div>
    </div></div>`;
    return;
  }
  const panel = state.panel;
  const exams = state.exams || [];
  const user = state.currentUser;
  const baseUrl = getBaseUrl();
  const panelName = state.panelInfo ? state.panelInfo.name : getModuleName(panel);
  const panelQrUrl = `${baseUrl}?panel=${panel}`;

  // 音频场景专项：10 场闯关独立渲染
  if (panel === 'audio'){
    renderAudioPanel(app);
    return;
  }
  // 液晶板块深度专项：3 场闯关独立渲染
  if (panel === 'lcd'){
    renderLcdPanel(app);
    return;
  }
  // 场景化赋能专项：独立渲染（顶层推进区 + 固定卷考试 + 结业答辩）
  if (panel === 'scene'){
    renderScenePanel(app);
    return;
  }

  let sections = '';
  if (panel === 'newbie'){
    const weeks = [1,2,3];
    for (const w of weeks){
      const weekExams = exams.filter(e => e.week === w);
      if (weekExams.length === 0) continue;
      sections += `<div class="week-section"><div class="week-title">📅 第${w}周</div>`;
      sections += renderExamList(weekExams);
      sections += `</div>`;
    }
  } else {
    const brands = [
      { key:'诺瓦', label:'诺瓦 (NovaStar)', dot:'nova' },
      { key:'嗨动', label:'嗨动 (Hynamic)', dot:'haidong' },
      { key:'综合', label:'综合考核', dot:'' }
    ];
    for (const b of brands){
      const brandExams = exams.filter(e => e.brand === b.key);
      if (brandExams.length === 0) continue;
      sections += `<div class="brand-section"><div class="brand-title">${b.dot ? `<span class="brand-dot ${b.dot}"></span>` : ''}${b.label}</div>`;
      sections += renderExamList(brandExams);
      sections += `</div>`;
    }
  }

  let html = `
    <div class="header">
      <div class="header-inner">
        <div>
          <div class="nav-back" onclick="APP.goHome()">← 返回首页</div>
          <h1 style="margin-top:4px">${state.panelInfo ? (state.panelInfo.icon + ' ' + state.panelInfo.name) : getModuleName(panel)}</h1>
        </div>
        <div style="display:flex;align-items:center;gap:8px">
          <button class="qr-btn qr-btn-white" onclick="APP.showQRModal('${panelName}','${panelQrUrl}','扫码直接进入「${panelName}」考核板块')" title="扫码分享此模块">📱</button>
          <span style="font-size:13px;opacity:.9">${escapeHtml(user.name)}</span>
          <button class="btn btn-outline btn-sm" style="color:#fff;border-color:rgba(255,255,255,.3);margin-left:8px" onclick="APP.goHome()">返回</button>
        </div>
      </div>
    </div>
    <div class="container">
      ${reminderBanner(false)}
      ${sections}
      <div style="text-align:center;margin-top:20px;color:var(--text-sec);font-size:13px">
        每套考试最多 ${MAX_ATTEMPTS} 次尝试机会 · 及格线 ${PASSING_SCORE} 分 · 每次随机抽题
      </div>
    </div>`;

  app.innerHTML = html;

  $$('.exam-item:not(.blocked)').forEach(el => {
    el.addEventListener('click', () => {
      startExam(el.dataset.examId);
    });
  });
}

function renderExamList(exams){
  const baseUrl = getBaseUrl();
  const panel = state.panel;
  const isScene = isGatedPanel(panel);
  return `<div class="exam-list">${exams.map(e => {
    const qrUrl = `${baseUrl}?panel=${panel}&exam=${e.id}`;
    const locked = !!e._locked;
    const blocked = !!e._blocked;
    const disabled = locked || blocked;
    let badge;
    if (locked) badge = '<span class="badge badge-danger">🔒 未解锁</span>';
    else if (blocked) badge = '<span class="badge badge-danger">已达上限</span>';
    else if (isScene && e._status === 'passed') badge = '<span class="badge badge-success">✓ 已通过</span>';
    else if (isScene && e._status === 'pending') badge = panel === 'lcd' ? '<span class="badge badge-warning">AI 评分中</span>' : '<span class="badge badge-warning">待导师评分</span>';
    else if (isScene && e._status === 'failed') badge = '<span class="badge badge-danger">未通过</span>';
    else badge = '<span class="badge badge-success">可答题</span>';

    const parts = [`${e.totalQuestions}题`, `${e.duration}分钟`];
    if (isScene) parts.push(`通过${e.passScore || (panel === 'lcd' ? 90 : 80)}分`);
    if (isScene && e._bestScore !== null && e._bestScore !== undefined) parts.push(`最佳${e._bestScore}分`);
    parts.push(e._attempts > 0 ? `已答${e._attempts}次` : '未答');
    if (locked) parts.push('需先通过上一场');

    return `
    <div class="exam-item${disabled ? ' blocked' : ''}" data-exam-id="${e.id}">
      <div class="exam-item-info">
        <div class="exam-item-title">${escapeHtml(e.title)}${locked ? ' 🔒' : ''}</div>
        <div class="exam-item-desc">${parts.join(' · ')}</div>
      </div>
      <div class="exam-item-meta">
        <button class="qr-btn qr-btn-sm" onclick="event.stopPropagation();APP.showQRModal('${escapeHtml(e.title)}','${qrUrl}','扫码直接进入考试「${escapeHtml(e.title)}」')" title="扫码进入此考试">📱</button>
        ${badge}
        <span style="font-size:20px">${locked ? '🔒' : '→'}</span>
      </div>
    </div>`;}).join('')}</div>`;
}

// ===== 开始考试 =====
let _startingExam = false;
async function startExam(examId){
  if (!state.currentUser) return;
  // 防连击：同一时间只允许一次开考请求，避免生成多份会话/重复尝试
  if (_startingExam || state.page === 'quiz') return;
  _startingExam = true;
  try {
  let res;
  try {
    res = await api('/api/start-exam', {
      method:'POST',
      body:JSON.stringify({ studentName: state.currentUser.name, examId })
    });
  } catch(e){
    showToast('网络不稳定，未能加载试卷，请稍后重试', 'error');
    return;
  }
  if (!res || !res.success){
    if (res && res.blocked){
      showToast(`该考试已达最大尝试次数（${MAX_ATTEMPTS}次）`,'warning');
      if (res.bestRecord) showToast(`历史最佳成绩：${res.bestRecord.score}分`,'info');
    } else if (res && res.locked){
      showToast(res.message || res.error || '请先通过上一场考核','warning');
      if (res.bestRecord) showToast(`上一场最佳成绩：${res.bestRecord.score}分${res.bestRecord.passed ? (res.bestRecord.mentorScored ? '（已通过）' : (state.panel === 'lcd' ? '（AI 评分中/待复核）' : '（待导师评分）')) : ''}`,'info');
    } else {
      showToast((res && (res.error || res.message)) || '开始考试失败，请稍后重试','error');
    }
    return;
  }
  state.currentExam = res.exam;
  state.questions = res.questions;
  state.sessionId = res.sessionId; // 服务端发卷会话ID，提交时回传，杜绝客户端篡改/再次下发答案
  state.answers = {};
  state.attemptNumber = res.attemptNumber;
  state.remainingAttempts = res.remainingAttempts;
  state.quizTimeLeft = res.timeLimit;
  closeAllModals();
  state.page = 'quiz';
  state._submitting = false;
  state._submitPayload = null; // 新一场考试，重置提交幂等载荷
  render();
  startTimer();
  } finally {
    _startingExam = false;
  }
}

// ===== 答题引擎 =====
function renderQuiz(app){
  const exam = state.currentExam;
  const questions = state.questions;
  const answered = Object.keys(state.answers).length;

  app.innerHTML = `
    <div class="quiz-header">
      <div style="display:flex;align-items:center;justify-content:space-between">
        <span class="nav-back" style="color:var(--text)" onclick="APP.confirmExitQuiz()">← 退出</span>
        <span style="font-size:14px;font-weight:600">${escapeHtml(exam.title)}</span>
        <span class="quiz-timer" id="quizTimer">⏱ ${formatTime(state.quizTimeLeft)}</span>
      </div>
      <div style="margin-top:6px;display:flex;justify-content:space-between;align-items:center">
        <span class="quiz-progress" id="quizProgress">已答 ${answered} / ${questions.length} · 第${state.attemptNumber}次答题</span>
        <button class="btn btn-success btn-sm" id="submitBtn" onclick="APP.confirmSubmit()">提交试卷</button>
      </div>
    </div>
    <div class="container" style="padding-top:16px" id="questionContainer">
      ${reminderBanner(true)}
      ${questions.map((q, i) => renderQuestion(q, i)).join('')}
    </div>
    <div style="text-align:center;padding:20px">
      <button class="btn btn-success btn-lg" onclick="APP.confirmSubmit()">提交试卷</button>
    </div>`;

  bindQuestionEvents();
}

function renderQuestion(q, i){
  const typeLabel = TYPE_LABELS[q.type] || '单选题';
  const pts = q.points || 5;
  let html = `
    <div class="question-card" id="q_${q.id}">
      <span class="question-type ${q.type}">${typeLabel} · ${pts}分</span>
      <div class="question-text">${i+1}. ${escapeHtml(q.question)} ${q.type==='multiple' ? '<span style="color:var(--warning);font-size:12px">（多选）</span>' : ''}</div>`;

  if (q.type === 'single'){
    html += `<div class="question-options">${(q.options||[]).map((opt,oi) => `
      <div class="option-item" data-qid="${q.id}" data-answer="${String.fromCharCode(65+oi)}" data-type="single">
        <div class="option-radio"></div>
        <div class="option-text">${String.fromCharCode(65+oi)}. ${escapeHtml(String(opt).replace(/^[A-HＡ-Ｈ][.、．)]\s*/, ''))}</div>
      </div>`).join('')}</div>`;
  } else if (q.type === 'multiple'){
    html += `<div class="question-options">${(q.options||[]).map((opt,oi) => `
      <div class="option-item" data-qid="${q.id}" data-answer="${String.fromCharCode(65+oi)}" data-type="multiple">
        <div class="option-checkbox"></div>
        <div class="option-text">${String.fromCharCode(65+oi)}. ${escapeHtml(String(opt).replace(/^[A-HＡ-Ｈ][.、．)]\s*/, ''))}</div>
      </div>`).join('')}</div>`;
  } else if (q.type === 'fill'){
    html += `<input type="text" class="fill-answer" data-qid="${q.id}" data-type="fill" autocomplete="off" placeholder="请填写答案（只填横线处内容）">`;
  } else if (q.type === 'judge'){
    html += `<div class="judge-btns">
      <div class="judge-btn" data-qid="${q.id}" data-answer="A" data-type="judge">✓ 正确</div>
      <div class="judge-btn" data-qid="${q.id}" data-answer="B" data-type="judge">✗ 错误</div>
    </div>`;
  } else if (q.type === 'short'){
    html += `<textarea class="short-answer" data-qid="${q.id}" data-type="short" placeholder="请输入你的答案..."></textarea>`;
  }

  html += `</div>`;
  return html;
}

function bindQuestionEvents(){
  $$('.option-item[data-type="single"], .judge-btn[data-type="judge"]').forEach(el => {
    el.addEventListener('click', () => {
      const qid = el.dataset.qid;
      state.answers[qid] = el.dataset.answer;
      const qEl = $(`#q_${qid}`);
      if (el.dataset.type==='single') qEl.querySelectorAll('.option-item').forEach(o => o.classList.remove('selected'));
      else qEl.querySelectorAll('.judge-btn').forEach(o => o.classList.remove('selected'));
      el.classList.add('selected');
      updateProgress();
    });
  });

  $$('.option-item[data-type="multiple"]').forEach(el => {
    el.addEventListener('click', () => {
      const qid = el.dataset.qid;
      el.classList.toggle('selected');
      const selected = [];
      $(`#q_${qid}`).querySelectorAll('.option-item.selected').forEach(o => selected.push(o.dataset.answer));
      state.answers[qid] = selected.sort().join('');
      updateProgress();
    });
  });

  $$('.short-answer, .fill-answer').forEach(el => {
    bindSearchInput(el, v => {
      state.answers[el.dataset.qid] = v;
      updateProgress();
    });
  });

  // 恢复已选答案
  for (const qid in state.answers){
    const ans = state.answers[qid];
    const qEl = $(`#q_${qid}`);
    if (!qEl) continue;
    const fillEl = qEl.querySelector('.fill-answer');
    if (fillEl) { fillEl.value = String(ans); continue; }
    const firstItem = qEl.querySelector('.option-item, .judge-btn');
    if (!firstItem) continue;
    const type = firstItem.dataset.type;
    if (type==='single' || type==='judge'){
      const target = qEl.querySelector(`[data-answer="${ans}"]`);
      if (target) target.classList.add('selected');
    } else if (type==='multiple'){
      for (const ch of ans){
        const target = qEl.querySelector(`[data-answer="${ch}"]`);
        if (target) target.classList.add('selected');
      }
    }
  }
}

function updateProgress(){
  const answered = Object.keys(state.answers).length;
  const el = $('#quizProgress');
  if (el) el.textContent = `已答 ${answered} / ${state.questions.length} · 第${state.attemptNumber}次答题`;
}

function startTimer(){
  clearInterval(state.quizTimer);
  state.quizTimer = setInterval(() => {
    state.quizTimeLeft--;
    const el = $('#quizTimer');
    if (el){
      el.textContent = `⏱ ${formatTime(state.quizTimeLeft)}`;
      if (state.quizTimeLeft <= 300) el.style.color = 'var(--danger)';
    }
    if (state.quizTimeLeft <= 0){
      clearInterval(state.quizTimer);
      showToast('时间到，自动提交！','warning');
      submitQuiz();
    }
  }, 1000);
}

function confirmExitQuiz(){
  if (Object.keys(state.answers).length > 0){
    if (!confirm('退出后答题进度将丢失，确定退出吗？')) return;
  }
  clearInterval(state.quizTimer);
  state.page = 'panel';
  render();
}

function confirmSubmit(){
  const answered = Object.keys(state.answers).length;
  const total = state.questions.length;
  if (answered < total){
    if (!confirm(`还有 ${total - answered} 题未作答，确定提交吗？`)) return;
  }
  submitQuiz();
}

async function submitQuiz(){
  if (state._submitting) return;
  state._submitting = true;
  clearInterval(state.quizTimer);

  // 提交中状态：按钮禁用 + 计时反馈，防止无反馈误判
  const btn = document.getElementById('submitBtn');
  const startedAt = Date.now();
  const paintBtn = () => {
    if (!btn) return;
    const s = Math.floor((Date.now() - startedAt) / 1000);
    btn.textContent = s > 3 ? `⏳ 提交中 ${s}s…（请勿重复点击）` : '⏳ 提交中…';
  };
  if (btn){
    btn.disabled = true;
    paintBtn();
    btn.style.opacity = '0.7';
  }
  const tick = setInterval(paintBtn, 1000);

  // 幂等载荷：同一份答卷的重试必须完全一致（submitTime / clientSubmitId 固定），
  // 服务端据此识别重复提交，绝不会产生第二条记录。
  if (!state._submitPayload){
    state._submitPayload = {
      studentName: state.currentUser.name,
      examId: state.currentExam.id,
      panel: state.panel,
      sessionId: state.sessionId, // 服务端发卷会话，判分以会话内权威题为准，客户端不再回传题目/答案
      questions: [], // 不再回传题目，服务端用会话取权威题判分，杜绝篡改
      answers: state.answers,
      attemptNumber: state.attemptNumber,
      submitTime: new Date().toISOString(),
      clientSubmitId: state.sessionId || ('c_' + Date.now().toString(36)),
      timeSpent: (state.currentExam.duration * 60) - state.quizTimeLeft
    };
  }

  try {
    // 提交走长超时(60s)：同场多人同时提交时后端按序排队写库，避免排队导致前端误判超时
    let res = await api('/api/records', { method:'POST', body:JSON.stringify(state._submitPayload), timeout: 60000 });
    if (res && res.success){
      state.lastRecord = res.record;
      state._submitPayload = null;
      state.page = 'result';
      render();
      return;
    }
    // 超时/网络异常时自动重试一次：服务端按 sessionId 幂等，重试只会取回已落库的记录
    if (!res || !res.success){
      try {
        res = await api('/api/records', { method:'POST', body:JSON.stringify(state._submitPayload), timeout: 60000 });
      } catch(e2){ res = null; }
      if (res && res.success){
        state.lastRecord = res.record;
        state._submitPayload = null;
        state.page = 'result';
        render();
        return;
      }
    }
    showToast((res && res.error) || '提交未完成，请再点一次（不会重复计分）','error');
  } catch(e){
    // 网络中断也要再确认一次：可能服务端已写入，重试会直接取回该记录
    try {
      const res = await api('/api/records', { method:'POST', body:JSON.stringify(state._submitPayload), timeout: 60000 });
      if (res && res.success){
        state.lastRecord = res.record;
        state._submitPayload = null;
        state.page = 'result';
        render();
        return;
      }
    } catch(e2){}
    showToast('网络超时，提交未完成，请点击重试（不会重复计分）','error');
  } finally {
    clearInterval(tick);
    state._submitting = false; // 锁必然释放，永不卡死
    if (btn && state.page !== 'result'){
      btn.disabled = false;
      btn.textContent = '提交试卷';
      btn.style.opacity = '1';
    }
  }
}

// ===== 成绩展示 =====
function renderResult(app){
  const record = state.lastRecord;
  const exam = state.currentExam;
  if (!record) { render(); return; }

  const score = record.finalScore !== undefined ? record.finalScore : record.autoScore;
  const passLine = (exam && exam.passScore) ? exam.passScore : PASSING_SCORE;
  const isScene = !!(exam && isGatedPanel(exam.panel));
  const aiStatus = record.aiStatus || (record.aiScoring && record.aiScoring.status) || null;
  const aiPending = aiStatus === 'pending' || aiStatus === 'running';
  const pendingMentor = isScene && !!record.mentorPending && !record.mentorScored && !aiPending;
  const typeScores = record.typeScores || {};
  const tag = getScoreTag(score, passLine);
  let resultText;
  if (aiPending){
    resultText = '🤖 客观题已出分，AI 正在评阅主观题…完成后自动更新总分，无需重复提交';
  } else if (pendingMentor){
    resultText = `📝 客观题已判分，主观题等待导师评分后判定（通过线 ${passLine} 分）`;
  } else if (record.passed){
    resultText = '🎉 恭喜通过！';
  } else if (score >= passLine - 10){
    resultText = `💪 还差 ${Math.max(0, passLine - score)} 分，再努把力！`;
  } else {
    resultText = '📖 仍需继续努力，加油！';
  }
  const aiNote = aiStatus === 'done' && !record.mentorScored
    ? `AI 已完成主观题评分（${record.aiScore !== null && record.aiScore !== undefined ? record.aiScore : '-'} / ${record.aiMax || '-'} 分），导师可复核调整。`
    : (aiStatus === 'failed'
      ? '本次 AI 评分未完成，已转导师人工评分。'
      : '');

  app.innerHTML = `
    <div class="header">
      <div class="header-inner">
        <div class="nav-back" onclick="APP.backToPanel()">← 返回列表</div>
        <span style="font-size:14px;font-weight:600">${escapeHtml(exam.title)}</span>
        <span></span>
      </div>
    </div>
    <div class="container">
      <div class="score-display">
        <div class="score-number" style="color:${tag.color}">${score}<span style="font-size:24px;font-weight:500;opacity:0.6"> / 100</span></div>
        <div class="score-label">最终得分</div>
        <div style="margin-top:8px"><span class="badge ${tag.cls}" style="font-size:14px;padding:5px 14px">${tag.label}</span></div>
        <div class="score-status" style="color:${tag.color}">${resultText}</div>
        <div style="font-size:13px;color:var(--text-sec);margin-top:4px">第${record.attemptNumber}次答题 · 剩余${state.remainingAttempts}次机会</div>
        ${isScene ? `<div style="font-size:12px;color:var(--text-sec);margin-top:6px">${pendingMentor ? '导师评分完成后自动更新；通过后解锁下一场。' : (record.passed ? '本场已通过，可返回列表继续下一场。' : '未达通过线，可重新作答本场。')}</div>` : ''}
      </div>
      <div class="score-breakdown">
        ${['single','multiple','fill','judge','short'].map(t => `
          <div class="score-item">
            <div class="score-item-label">${TYPE_LABELS[t]}</div>
            <div class="score-item-value">${(typeScores[t]||{}).score||0} / ${(typeScores[t]||{}).max||0}</div>
          </div>`).join('')}
      </div>
      ${(aiPending || aiNote) ? `<div style="margin:16px auto 0;max-width:640px;background:${aiPending?'#eff6ff':'#f0fdf4'};border:1px solid ${aiPending?'#93c5fd':'#86efac'};border-radius:12px;padding:12px 16px;font-size:13px;color:${aiPending?'#1d4ed8':'#166534'};line-height:1.6">
        <strong>${aiPending ? '🤖 AI 智能评分中' : '🤖 AI 智能评分已完成'}</strong><br>
        ${aiPending ? '主观题正在按评分细则逐项评阅，完成后本页会自动更新总分。请勿重复提交或反复刷新。' : aiNote}
      </div>` : ''}
      <div style="text-align:center;margin-top:20px;display:flex;gap:12px;justify-content:center">
        ${state.remainingAttempts > 0 ? `<button class="btn btn-primary" onclick="APP.retryExam()">再次答题（${state.remainingAttempts}次）</button>` :
          `<button class="btn btn-outline" disabled>已达上限</button>`}
        <button class="btn btn-outline" onclick="APP.backToPanel()">返回列表</button>
      </div>
    </div>`;
  if (aiPending) startAiPolling(record.id);
}

// AI 评分轮询：完成后自动刷新结果页（最多约 2 分钟）
function stopAiPolling(){
  if (state._aiPollTimer){ clearInterval(state._aiPollTimer); state._aiPollTimer = null; }
}
function startAiPolling(recordId){
  if (!recordId || !state.currentUser) return;
  if (state._aiPollId === recordId && state._aiPollTimer) return;
  stopAiPolling();
  state._aiPollId = recordId;
  let tries = 0;
  state._aiPollTimer = setInterval(async () => {
    tries++;
    if (tries > 40){ stopAiPolling(); return; }
    // 用户已经离开结果页就不再轮询
    if (state.page !== 'result'){ stopAiPolling(); return; }
    try {
      const res = await api('/api/records/' + encodeURIComponent(state.currentUser.name));
      const r = (res.records || []).find(x => x.id === recordId);
      if (!r) return;
      if (r.aiStatus === 'done' || r.aiStatus === 'failed' || r.aiStatus === 'skipped'){
        stopAiPolling();
        if (state.lastRecord && state.lastRecord.id === recordId){
          Object.assign(state.lastRecord, r);
          if (state.page === 'result') render();
        }
      }
    } catch(e){ /* 网络抖动忽略，下个周期继续 */ }
  }, 3000);
}

function retryExam(){
  if (state.remainingAttempts <= 0){ showToast('已达最大尝试次数','error'); return; }
  startExam(state.currentExam.id);
}

function backToPanel(){
  enterPanel(state.panel);
}

function goHome(){
  // 取消上一页可能还在路上的请求，避免返回首页后又被旧响应切回板块页
  cancelNavigation();
  _panelLoading = false;
  clearInterval(state.quizTimer);
  state.page = 'home';
  state.panel = null;
  state.panelInfo = null;
  state.currentExam = null;
  render();
}

// ===== 模块辅助函数 =====
function getAllModuleIds(){
  // scene / audio 为固定整卷专项模块（无 bankIds），但需参与导师记录/评分/看板统计
  const ids = ['newbie', 'training', 'tech', 'sales', 'client', 'scene', 'audio', 'lcd'];
  for (const [id, mod] of Object.entries(state.modules.fixedModules || {})) {
    if (ids.includes(id)) continue;
    if ((mod.bankIds || []).length > 0) ids.push(id);
  }
  for (const [id, mod] of Object.entries(state.modules.customModules || {})) {
    if ((mod.bankIds || []).length > 0) ids.push(id);
  }
  return ids;
}

function getModuleName(panelId){
  if (PANEL_LABELS[panelId]) return PANEL_LABELS[panelId];
  const mod = (state.modules.fixedModules || {})[panelId] || (state.modules.customModules || {})[panelId];
  return mod ? mod.name : panelId;
}
function getModuleInfo(panelId){
  const mod = (state.modules.fixedModules || {})[panelId] || (state.modules.customModules || {})[panelId];
  return mod ? { name: mod.name, icon: mod.icon || '📋' } : null;
}
// 扫码/深链进入自定义模块时，首页还没加载过模块配置，需要先补一次，避免名称回退成「考核」
async function ensureModulesLoaded(){
  const hasFixed = Object.keys(state.modules.fixedModules || {}).length > 0;
  const hasCustom = Object.keys(state.modules.customModules || {}).length > 0;
  if (hasFixed || hasCustom) return;
  try {
    const res = await api('/api/admin/modules');
    if (res && res.success){
      state.modules = { fixedModules: res.fixedModules || {}, customModules: res.customModules || {} };
      state.allProducts = res.products || [];
    }
  } catch(e) { /* 拉取失败时保留原有回退名称 */ }
}

// ===== 排行榜 =====
let _lbState = { data: null, panel: 'all' };
async function openLeaderboard(){
  try {
    const res = await api('/api/leaderboard');
    if (!res.success){ showToast('排行榜加载失败','error'); return; }
    _lbState = { data: res, panel: 'all' };
    renderLeaderboardModal();
  } catch(e){ showToast('排行榜加载失败','error'); }
}

function renderLeaderboardModal(){
  const data = _lbState.data;
  const myName = state.currentUser ? state.currentUser.name : '';
  const panelFilter = _lbState.panel;

  // 计算榜单数据
  let rows = data.leaderboard;
  let title = '总积分榜';
  if (panelFilter !== 'all'){
    title = getModuleName(panelFilter) + ' 榜';
    rows = rows.map(s => {
      const best = s.panelBest[panelFilter];
      return { ...s, _panelScore: best !== undefined ? best : null };
    }).filter(s => s._panelScore !== null)
      .sort((a,b) => b._panelScore - a._panelScore);
  }

  // 找当前用户排名
  const myRank = rows.findIndex(s => s.name === myName) + 1;

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal fade-in" style="max-width:760px">
      <div class="modal-header">
        <span>🏆 排行榜</span>
        <span onclick="this.closest('.modal-overlay').remove()" style="cursor:pointer">✕</span>
      </div>
      <div class="modal-body" style="max-height:72vh;overflow-y:auto">
        <div style="display:flex;gap:6px;margin-bottom:12px;flex-wrap:wrap">
          <button class="btn btn-sm ${panelFilter==='all'?'btn-primary':'btn-outline'}" onclick="APP.switchLbPanel('all')">🏆 总积分榜</button>
          ${data.panels.map(p => `<button class="btn btn-sm ${panelFilter===p.id?'btn-primary':'btn-outline'}" onclick="APP.switchLbPanel('${p.id}')">${escapeHtml(p.name)}</button>`).join('')}
        </div>
        <div style="font-size:12px;color:var(--text-sec);margin-bottom:12px">📌 ${escapeHtml(data.rule)}</div>

        ${rows.length === 0 ? '<div class="empty-state"><div class="empty-state-text">暂无排行数据</div></div>' : `
        <div class="table-wrap"><table class="table">
          <thead><tr><th>排名</th><th>学员</th><th>积分</th>${panelFilter==='all' ? '<th>最佳成绩</th><th>通过场次</th>' : '<th>板块最高分</th>'}<th>徽章</th></tr></thead>
          <tbody>${rows.slice(0, 50).map((s, i) => {
            const isMe = s.name === myName;
            const rank = i + 1;
            const rankBadge = rank === 1 ? '🥇' : (rank === 2 ? '🥈' : (rank === 3 ? '🥉' : rank));
            const scoreToShow = panelFilter==='all' ? (s.bestScore !== undefined ? s.bestScore + '分' : '-') : (s._panelScore !== null ? s._panelScore + '分' : '-');
            return `<tr style="${isMe ? 'background:var(--primary-light)' : ''}">
              <td><strong>${rankBadge}</strong>${isMe ? ' <span style="font-size:11px;color:var(--primary)">(我)</span>' : ''}</td>
              <td>${escapeHtml(s.name)}</td>
              <td><strong style="color:${s.totalPoints >= 3 ? 'var(--success)' : 'var(--text)'}">${panelFilter==='all' ? s.totalPoints + '分' : (s._panelScore !== null ? (s._panelScore >= PASSING_SCORE ? 3 : (s._panelScore >= 80 ? 2 : 1)) + '分' : '-')}</strong></td>
              ${panelFilter==='all' ? `<td>${scoreToShow}</td><td>${s.passedCount}场</td>` : `<td>${scoreToShow}</td>`}
              <td>${s.badges.length > 0 ? s.badges.map(b => `<span title="${escapeHtml(b.name)}：${escapeHtml(b.desc)}" style="cursor:help;font-size:16px;margin-right:2px">${b.icon}</span>`).join('') : '<span style="font-size:12px;color:var(--text-sec)">-</span>'}</td>
            </tr>`;
          }).join('')}</tbody>
        </table></div>`}
        ${myRank > 0 && myRank <= 50 ? `<div style="font-size:12px;color:var(--text-sec);margin-top:8px">你的排名：第 ${myRank} 名</div>` : ''}
      </div>
      <div class="modal-footer">
        <button class="btn btn-outline" onclick="this.closest('.modal-overlay').remove()">关闭</button>
      </div>
    </div>`;
  mountModal(overlay);
}

function switchLbPanel(panelId){
  _lbState.panel = panelId;
  document.querySelector('.modal-overlay')?.remove();
  renderLeaderboardModal();
}

// ===== 我的记录 =====
async function viewMyRecords(){
  try {
    const res = await api(`/api/records/${encodeURIComponent(state.currentUser.name)}`);
    if (!res.success){ showToast('加载失败','error'); return; }
    const records = res.records || [];

    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `
      <div class="modal fade-in" style="max-width:800px">
        <div class="modal-header">
          <span>${escapeHtml(state.currentUser.name)} - 我的答题记录（${records.length}条）</span>
          <span onclick="this.closest('.modal-overlay').remove()" style="cursor:pointer">✕</span>
        </div>
        <div class="modal-body" style="max-height:70vh;overflow-y:auto">
          ${records.length === 0 ? '<div class="empty-state"><div class="empty-state-text">暂无答题记录</div></div>' : ''}
          ${records.sort((a,b) => new Date(b.submitTime) - new Date(a.submitTime)).map(r => {
            const score = r.finalScore !== undefined ? r.finalScore : r.autoScore;
            const panel = r.panel || 'newbie';
            return `<div class="answer-detail" style="cursor:pointer" onclick="APP.viewRecordDetailById('${r.id}')">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <div>
                  <span class="badge badge-${PANEL_COLORS[panel]||'newbie'}">${getModuleName(panel)}</span>
                  <strong style="margin-left:8px">${escapeHtml(r.examTitle || r.examId)}</strong>
                </div>
                <div>
                  ${(() => { const t = getScoreTag(score, passLineOf(r)); return `<span style="font-weight:700;font-size:18px;color:${t.color}">${score}分</span>
                  <span class="badge ${t.cls}" style="margin-left:8px">${t.label}</span>
                  <span style="font-size:12px;color:var(--text-sec);margin-left:4px">${(needsMentorScoring(r) && !r.mentorScored) ? '⏳待导师评分' : (r.passed ? '✅通过' : '❌未通过')}</span>`; })()}
                  ${r.mentorScored ? '<span class="badge badge-success" style="margin-left:4px">已评</span>' : ''}
                </div>
              </div>
              <div style="font-size:12px;color:var(--text-sec);margin-top:4px">第${r.attemptNumber||1}次 · ${new Date(r.submitTime).toLocaleString('zh-CN')}</div>
            </div>`;
          }).join('')}
        </div>
        <div class="modal-footer">
          <button class="btn btn-outline" onclick="this.closest('.modal-overlay').remove()">关闭</button>
        </div>
      </div>`;
    mountModal(overlay);
  } catch(e){ showToast('加载失败','error'); }
}

async function viewRecordDetailById(recordId){
  try {
    const res = await api(`/api/mentor/records/${recordId}`);
    if (!res.success){ showToast('记录不存在','error'); return; }
    showRecordDetailModal(res.record);
  } catch(e){ showToast('加载失败','error'); }
}

function showRecordDetailModal(record){
  const questions = record.questions || [];
  const answers = record.answers || {};
  const questionScores = record.questionScores || {};
  const score = record.finalScore !== undefined ? record.finalScore : record.autoScore;
  const aiScoring = record.aiScoring || null;
  const aiOf = id => (aiScoring && aiScoring.perQuestion && aiScoring.perQuestion[id]) || null;
  // 主观题 AI 评分依据（可折叠，避免详情页过长）
  const aiBasis = q => {
    const d = aiOf(q.id);
    if (!d) return '';
    return `<details style="margin-top:6px;background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;padding:6px 10px">
      <summary style="cursor:pointer;font-size:12px;font-weight:700;color:#1d4ed8">🤖 AI 评分 ${d.score}/${d.max} 分 · 点击查看评分依据</summary>
      <div style="margin-top:6px">
        ${(d.items||[]).map(it => `<div style="font-size:12px;color:#1e3a8a;line-height:1.6">· <b>${it.score}/${it.max}</b> ${escapeHtml(it.point)}：${escapeHtml(it.reason || '')}</div>`).join('')}
        ${(d.missing||[]).length ? `<div style="font-size:12px;color:#b91c1c;margin-top:4px">扣分点：${d.missing.map(x => escapeHtml(x)).join('；')}</div>` : ''}
        ${(d.references||[]).length ? `<div style="font-size:11px;color:#64748b;margin-top:4px">参考依据：${d.references.map(r => escapeHtml(r.title)).join('、')}</div>` : ''}
      </div>
    </details>`;
  };

  // 移除已有的弹窗
  document.querySelector('.modal-overlay')?.remove();

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal fade-in" style="max-width:700px">
      <div class="modal-header">
        <span>${escapeHtml(record.studentName)} - ${escapeHtml(record.examTitle || record.examId)}</span>
        <span onclick="this.closest('.modal-overlay').remove()" style="cursor:pointer">✕</span>
      </div>
      <div class="modal-body" style="max-height:70vh;overflow-y:auto">
        <div style="display:flex;gap:12px;margin-bottom:16px;flex-wrap:wrap">
          <div class="stat-card"><div class="stat-value">${score}</div><div class="stat-label">最终得分</div></div>
          <div class="stat-card"><div class="stat-value" style="font-size:16px;line-height:1.2;padding-top:10px"><span class="badge ${getScoreTag(score, passLineOf(record)).cls}" style="font-size:13px">${getScoreTag(score, passLineOf(record)).label}</span></div><div class="stat-label">等级</div></div>
          <div class="stat-card"><div class="stat-value">${record.autoScore||0}</div><div class="stat-label">自动评分</div></div>
          <div class="stat-card"><div class="stat-value">${record.mentorScored ? '✅' : '❌'}</div><div class="stat-label">是否已评</div></div>
        </div>
        ${questions.map((q, i) => {
          const userAns = answers[q.id] || '(未作答)';
          const qs = questionScores[q.id] || {};
          const gotScore = qs.score !== undefined ? qs.score : 0;
          const maxScore = qs.maxScore || q.points || 5;
          const isCorrect = gotScore >= maxScore;
          const isManual = isMentorScorableQuestion(q, record.panel);
          const isKeywordAuto = !isManualScoredQuestion(q) && isManual;
          const ai = isManual ? aiOf(q.id) : null;
          let scoreLine;
          if (isManual){
            if (record.mentorScored){
              scoreLine = `<span class="${isCorrect ? 'answer-correct' : 'answer-wrong'}">导师复核得分：${gotScore}/${maxScore}</span>`;
            } else if (ai){
              scoreLine = `<span style="color:#1d4ed8;font-weight:600">🤖 AI 已评分 ${ai.score}/${maxScore}，待导师复核</span>`;
            } else if (isKeywordAuto){
              scoreLine = `<span style="color:#1d4ed8;font-weight:600">自动评分 ${gotScore}/${maxScore}，待导师复核</span>`;
            } else {
              scoreLine = `<span style="color:var(--warning);font-weight:600">⏳ 主观题待评分（满分 ${maxScore} 分）</span>`;
            }
          } else {
            scoreLine = `<span class="${isCorrect ? 'answer-correct' : 'answer-wrong'}">得分：${gotScore}/${maxScore}</span>`;
          }
          return `<div class="answer-detail">
            <div class="answer-detail-q">${i+1}. [${TYPE_LABELS[q.type]||'单题'}] ${escapeHtml(q.question)}</div>
            <div style="font-size:13px;margin-top:4px">
              <span style="color:var(--text-sec)">你的答案：</span>${escapeHtml(userAns)}
              ${q.answer ? `<span style="margin-left:8px;color:var(--text-sec)">正确答案：</span>${escapeHtml(q.answer)}` : ''}
            </div>
            <div style="font-size:12px;margin-top:2px">${scoreLine}</div>
            ${isManual ? aiBasis(q) : ''}
          </div>`;
        }).join('')}
      </div>
      <div class="modal-footer">
        <button class="btn btn-outline" onclick="this.closest('.modal-overlay').remove()">关闭</button>
      </div>
    </div>`;
  mountModal(overlay);
}

// ===== 导师/管理面板 =====
async function goMentor(){
  const nav = beginNavigation();
  state.page = 'mentor';
  state.mentorTab = 'overview';
  render(); // 先切页
  try {
    await Promise.all([syncAllRecords(nav.signal), loadMentorAssignments(nav.signal)]);
  } finally {
    if (!navStale(nav)) render();
  }
}

async function goAdmin(){
  const nav = beginNavigation();
  state.page = 'admin';
  state.adminTab = 'users';
  render(); // 先切页
  try {
    await loadAdminUsers(nav.signal);
  } finally {
    if (!navStale(nav)) render();
  }
}

async function syncAllRecords(signal){
  if (!state.authToken) return;
  try {
    const [res, studentsRes, examsRes] = await Promise.all([
      api('/api/mentor/records', { signal }),
      api('/api/mentor/students', { signal }),
      api('/api/exams', { signal })
    ]);
    if (signal && signal.aborted) return;
    if (res.success) state.mentorRecords = res.records;
    if (studentsRes.success) state.mentorStudents = studentsRes.students;
    if (examsRes.success) state.mentorExams = examsRes.exams;
  } catch(e){ if (!(e && e.name === 'AbortError')) console.error('sync error:', e); }
}

function renderMentor(app){
  const tabs = ['overview','records','scoring','students','question_bank','weak_areas'];
  const tabLabels = { overview:'数据看板', records:'答题记录', scoring:'评分管理', students:'学员管理', question_bank:'题库管理', weak_areas:'查缺补漏' };
  // 导师/管理员额外标签
  const extraTabs = ['product_banks', 'audit'];
  const extraLabels = { product_banks:'产品题库导入管理', audit:'审计日志' };

  app.innerHTML = `
    <div class="header">
      <div class="header-inner">
        <div class="nav-back" onclick="APP.goHome()">← 返回首页</div>
        <span style="font-size:14px;font-weight:600">${state.currentUser.role==='admin'?'管理员':'导师'}面板</span>
        <span style="font-size:13px;opacity:.9">${escapeHtml(state.currentUser.name)}</span>
    </div>
    </div>
    <div class="container">
      <div class="tabs">
        ${tabs.map(t => `<span class="tab${state.mentorTab===t?' active':''}" onclick="APP.switchMentorTab('${t}')">${tabLabels[t]}</span>`).join('')}
        ${extraTabs.map(t => `<span class="tab${state.mentorTab===t?' active':''}" onclick="APP.switchMentorTab('${t}')">${extraLabels[t]}</span>`).join('')}
        <span style="margin-left:auto;padding:11px 8px"><button class="btn btn-sm btn-outline" onclick="APP.refreshMentorData()" title="重新拉取最新答题记录与评分">🔄 刷新</button></span>
      </div>
      <div id="mentorContent"></div>
    </div>`;

  switch(state.mentorTab){
    case 'overview': renderMentorOverview(); break;
    case 'records': renderMentorRecords(); break;
    case 'scoring': renderMentorScoring(); break;
    case 'students': renderMentorStudents(); break;
    case 'question_bank': renderMentorQuestionBank(); break;
    case 'weak_areas': renderMentorWeakAreas(); break;
    case 'product_banks': renderProductBankManager(); break;
    case 'audit': renderMentorAudit('#mentorContent'); break;
  }
}

function switchMentorTab(tab){
  state.mentorTab = tab;
  render();
}

async function refreshMentorData(){
  await syncAllRecords();
  render();
  showToast('数据已刷新','success');
}

// ===== 学员管理（导师自主分配学员） =====
async function loadMentorAssignments(signal){
  try {
    const res = await api('/api/mentor/assignments', { signal });
    if (res.success){
      state.mentorAllStudents = res.students;
      state.mentorAssigned = res.assigned;
    }
  } catch(e){ if (!(e && e.name === 'AbortError')) console.error('load mentor assignments error:', e); }
}

function renderMentorStudents(){
  const students = state.mentorAllStudents || [];
  const assigned = state.mentorAssigned || [];
  const assignedSet = new Set(assigned);
  const myName = state.currentUser.username;
  // 初始化临时选择（以当前已分配为基础）
  if (!window._assignmentSelections) window._assignmentSelections = {};
  if (!window._assignmentSelections[myName]) window._assignmentSelections[myName] = new Set(assigned);

  let html = `
    <div class="card">
      <div class="card-title">我的学员</div>
      <div style="font-size:13px;color:var(--text-sec);margin-bottom:12px">
        勾选你负责的学员，保存后即可在数据看板、答题记录中查看他们的考核情况（当前已选 ${window._assignmentSelections[myName].size} 人）
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:16px">
        ${students.length > 0 ? students.map(s => {
          const isSelected = window._assignmentSelections[myName].has(s.username);
          return `<span class="student-chip ${isSelected ? 'selected' : ''}" id="mchip_${s.username}" onclick="APP.toggleMentorStudentChip('${s.username}')" style="display:inline-block;padding:6px 12px;border-radius:20px;font-size:13px;cursor:pointer;border:1px solid var(--border);transition:all .2s;${isSelected ? 'background:var(--primary-light);border-color:var(--primary);color:var(--primary);font-weight:600' : ''}">
            ${escapeHtml(s.name)}<span style="opacity:.6;font-size:11px;margin-left:4px">(${escapeHtml(s.username)})</span>
          </span>`;
        }).join('') : '<div style="color:var(--text-sec);font-size:13px">暂无学员，等学员注册后即可在这里选择</div>'}
      </div>
      <div style="display:flex;gap:8px">
        <button class="btn btn-primary btn-sm" onclick="APP.saveMentorAssignment()">💾 保存分配</button>
        <button class="btn btn-outline btn-sm" onclick="APP.resetMentorSelection()">重置选择</button>
      </div>
    </div>`;

  // 名下学员账号管理（改名/重置密码，避免学员忘记登录名后无法使用）
  const studentMap = {};
  for (const s of students) studentMap[s.username] = s;
  const managed = assigned.map(u => studentMap[u] || { username: u, name: u });
  html += `
    <div class="card" style="margin-top:16px">
      <div class="card-title">名下学员账号管理</div>
      <div style="font-size:13px;color:var(--text-sec);margin-bottom:12px">
        学员忘记登录用户名/密码时，可在此修改或重置（历史成绩自动跟随，不会丢失）。保存分配后才会出现在这里。
      </div>
      ${managed.length === 0
        ? '<div style="color:var(--text-sec);font-size:13px">暂无可管理的学员，请先在上方保存分配</div>'
        : `<div class="table-wrap"><table class="table">
            <thead><tr><th>姓名</th><th>登录用户名</th><th>操作</th></tr></thead>
            <tbody>${managed.map(s => `
              <tr>
                <td><strong>${escapeHtml(s.name)}</strong></td>
                <td style="font-size:13px">${escapeHtml(s.username)}</td>
                <td>
                  <button class="btn btn-sm btn-outline" onclick="APP.openUserEditModal('mentor','${jsEscape(s.username)}','${jsEscape(s.name)}')">编辑账号</button>
                  <button class="btn btn-sm btn-outline" onclick="APP.resetMentorStudentPassword('${jsEscape(s.username)}')">重置密码</button>
                </td>
              </tr>`).join('')}</tbody>
          </table></div>`}
    </div>`;

  $('#mentorContent').innerHTML = html;
}

function toggleMentorStudentChip(studentUsername){
  const myName = state.currentUser.username;
  if (!window._assignmentSelections[myName]) window._assignmentSelections[myName] = new Set();
  const sel = window._assignmentSelections[myName];
  if (sel.has(studentUsername)) sel.delete(studentUsername);
  else sel.add(studentUsername);

  const chip = document.getElementById(`mchip_${studentUsername}`);
  if (chip){
    if (sel.has(studentUsername)){
      chip.style.background = 'var(--primary-light)';
      chip.style.borderColor = 'var(--primary)';
      chip.style.color = 'var(--primary)';
      chip.style.fontWeight = '600';
    } else {
      chip.style.background = '';
      chip.style.borderColor = 'var(--border)';
      chip.style.color = '';
      chip.style.fontWeight = '';
    }
  }
  // 更新已选数量
  const countLabel = document.querySelector('#mentorContent .card-title');
  if (countLabel){
    const desc = countLabel.parentElement.querySelector('div[style*="color:var(--text-sec)"]');
    if (desc) desc.textContent = `勾选你负责的学员，保存后即可在数据看板、答题记录中查看他们的考核情况（当前已选 ${sel.size} 人）`;
  }
}

function resetMentorSelection(){
  const myName = state.currentUser.username;
  const assigned = state.mentorAssigned || [];
  window._assignmentSelections[myName] = new Set(assigned);
  renderMentorStudents();
}

async function saveMentorAssignment(){
  const myName = state.currentUser.username;
  const sel = window._assignmentSelections[myName];
  if (!sel){ showToast('请选择学员','error'); return; }
  const studentUsernames = Array.from(sel);
  try {
    const res = await api('/api/mentor/assign', {
      method:'POST', body:JSON.stringify({ studentUsernames })
    });
    if (res.success){
      state.mentorAssigned = res.assigned;
      showToast('学员分配已保存','success');
      // 刷新导师面板数据
      await syncAllRecords();
    } else { showToast(res.error||'保存失败','error'); }
  } catch(e){ showToast('保存失败','error'); }
}

// ===== 数据看板 =====
function renderMentorOverview(){
  const records = state.mentorRecords;
  const totalRecords = records.length;
  const passedCount = records.filter(r => r.passed).length;
  const passRate = totalRecords > 0 ? Math.round(passedCount / totalRecords * 100) : 0;
  const avgScore = totalRecords > 0 ? Math.round(records.reduce((s, r) => s + (r.finalScore !== undefined ? r.finalScore : r.autoScore), 0) / totalRecords) : 0;
  const studentCount = state.mentorStudents.length;

  const panelStats = {};
  for (const r of records){
    const p = r.panel || 'newbie';
    if (!panelStats[p]) panelStats[p] = { total:0, passed:0, score:0 };
    panelStats[p].total++;
    panelStats[p].score += (r.finalScore !== undefined ? r.finalScore : r.autoScore);
    if (r.passed) panelStats[p].passed++;
  }

  let html = `
    <div class="stat-grid">
      <div class="stat-card"><div class="stat-value">${totalRecords}</div><div class="stat-label">总答题记录</div></div>
      <div class="stat-card"><div class="stat-value">${studentCount}</div><div class="stat-label">参训学员</div></div>
      <div class="stat-card"><div class="stat-value">${passRate}%</div><div class="stat-label">通过率</div></div>
      <div class="stat-card"><div class="stat-value">${avgScore}</div><div class="stat-label">平均分</div></div>
    </div>
    <div class="card"><div class="card-title">各板块统计</div>
      <div class="stat-grid">
        ${getAllModuleIds().map(p => {
          const s = panelStats[p] || { total:0, passed:0, score:0 };
          const avg = s.total > 0 ? Math.round(s.score / s.total) : 0;
          const rate = s.total > 0 ? Math.round(s.passed / s.total * 100) : 0;
          return `<div class="stat-card">
            <div class="stat-value" style="font-size:20px">${getModuleName(p)}</div>
            <div class="stat-label">${s.total}条记录 · ${avg}分均分 · ${rate}%通过</div>
          </div>`;
        }).join('')}
      </div>
    </div>`;

  $('#mentorContent').innerHTML = html;
}

// ===== 答题记录（含搜索+导出） =====
function renderMentorRecords(){
  const records = state.mentorRecords;
  let filtered = records;
  if (state.mentorPanel !== 'all') filtered = filtered.filter(r => r.panel === state.mentorPanel);
  // 考试名称筛选：匹配考试标题（如 LCD液晶拼接 / Kompass FX3 Pro新版），也兼容考试ID
  if (state.searchQuery){
    const s = state.searchQuery.toLowerCase();
    filtered = filtered.filter(r => {
      const title = (r.examTitle || r.examId || '').toLowerCase();
      const id = (r.examId || '').toLowerCase();
      return title.includes(s) || id.includes(s);
    });
  }
  // 学员姓名筛选
  if (state.searchStudent){
    const s = state.searchStudent.toLowerCase();
    filtered = filtered.filter(r => (r.studentName || '').toLowerCase().includes(s));
  }

  let html = `
    <div style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap;align-items:center">
      <button class="btn btn-sm ${state.mentorPanel==='all'?'btn-primary':'btn-outline'}" onclick="APP.filterMentorPanel('all')">全部</button>
      ${getAllModuleIds().map(p => `<button class="btn btn-sm ${state.mentorPanel===p?'btn-primary':'btn-outline'}" onclick="APP.filterMentorPanel('${p}')">${getModuleName(p)}</button>`).join('')}
    </div>
    <div style="display:flex;gap:8px;margin-bottom:16px;flex-wrap:wrap;align-items:center">
      <input class="form-input" id="searchInput" placeholder="🔍 按考试名称筛选（支持部分词语）..." style="width:240px;padding:6px 10px;font-size:13px" value="${escapeHtml(state.searchQuery)}">
      <input class="form-input" id="searchStudentInput" placeholder="按学员姓名筛选..." style="width:180px;padding:6px 10px;font-size:13px" value="${escapeHtml(state.searchStudent)}">
      <button class="btn btn-sm btn-success" onclick="APP.exportRecords()">📥 导出Excel</button>
      <span style="font-size:13px;color:var(--text-sec);margin-left:auto">共 ${filtered.length} 条</span>
    </div>`;

  if (filtered.length === 0){
    html += `<div class="empty-state"><div class="empty-state-text">暂无记录</div></div>`;
  } else {
    html += `<div class="table-wrap"><table class="table">
      <thead><tr><th>学员</th><th>板块</th><th>考试</th><th>得分</th><th>是否通过</th><th>时间</th><th>操作</th></tr></thead>
      <tbody>${filtered.sort((a,b) => new Date(b.submitTime) - new Date(a.submitTime)).map(r => {
        const score = r.finalScore !== undefined ? r.finalScore : r.autoScore;
        const panel = r.panel || 'newbie';
        return `<tr>
          <td>${escapeHtml(r.studentName)}</td>
          <td><span class="badge badge-${PANEL_COLORS[panel]||'newbie'}">${getModuleName(panel)}</span></td>
          <td>${escapeHtml(r.examTitle || r.examId)}</td>
          <td><strong>${score}</strong></td>
          <td>${(() => { const t = getScoreTag(score, passLineOf(r)); return `<span class="badge ${t.cls}">${t.label}</span>`; })()}</td>
          <td style="font-size:12px">${new Date(r.submitTime).toLocaleString('zh-CN')}</td>
          <td>
            <button class="btn btn-sm btn-outline" onclick="APP.viewRecordDetail('${r.id}')">查看</button>
            ${(() => {
              if (!needsMentorScoring(r)) return '';
              const isSelf = state.currentUser && state.currentUser.role === 'mentor' && r.studentName === state.currentUser.name;
              if (isSelf) return `<span style="font-size:12px;color:var(--text-sec)">不可自评，待管理员复核</span>`;
              return `<button class="btn btn-sm btn-primary" onclick="APP.openScoringDetail('${r.id}')">${r.mentorScored ? '改分' : '评分'}</button>`;
            })()}
            <button class="btn btn-sm btn-danger" onclick="APP.deleteRecord('${r.id}')">删除</button>
          </td>
        </tr>`;
      }).join('')}</tbody>
    </table></div>`;
  }

  html += `<div style="margin-top:12px;display:flex;gap:8px;justify-content:flex-end">
    <button class="btn btn-danger btn-sm" onclick="APP.clearAllRecords()">清空全部记录</button>
  </div>`;

  $('#mentorContent').innerHTML = html;

  setTimeout(() => {
    bindSearchInput($('#searchInput'), v => { state.searchQuery = v; renderMentorRecords(); });
    bindSearchInput($('#searchStudentInput'), v => { state.searchStudent = v; renderMentorRecords(); });
  }, 0);
}

function filterMentorPanel(panel){
  state.mentorPanel = panel;
  renderMentorRecords();
}

function exportRecords(){
  const params = new URLSearchParams();
  if (state.mentorPanel !== 'all') params.set('panel', state.mentorPanel);
  if (state.searchQuery) params.set('exam', state.searchQuery);
  if (state.searchStudent) params.set('student', state.searchStudent);
  const url = `${API_BASE}/api/mentor/records/export?${params.toString()}`;
  const a = document.createElement('a');
  a.href = url;
  // 添加 auth token
  fetch(url, { headers: { 'x-auth-token': state.authToken } })
    .then(r => r.blob())
    .then(blob => {
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = 'quiz_records.csv';
      a.click();
      URL.revokeObjectURL(blobUrl);
      showToast('导出成功','success');
    })
    .catch(() => showToast('导出失败','error'));
}

// ===== 评分管理 =====
// 是否需要导师人工评分：卷内含主观题——显式 manual，或简答题缺少 keywords（无自动判分依据）。
// 兼容历史记录：老题库简答题未标 manual 且无 keywords，提交时被当成客观题，导致没有评分入口。
function isManualScoredQuestion(q){
  if (!q) return false;
  if (q.manual) return true;
  return q.type === 'short' && !q.keywords;
}
// 技术进阶/销售进阶的简答题有关键词自动分，但仍需进入导师评分管理做二次复核改分
const MENTOR_REVIEW_SHORT_PANELS = ['tech', 'sales'];
function isMentorScorableQuestion(q, panel){
  if (isManualScoredQuestion(q)) return true;
  return !!(q && q.type === 'short' && panel && MENTOR_REVIEW_SHORT_PANELS.includes(panel));
}
function needsMentorScoring(r){
  if (!r) return false;
  // 列表接口只返回摘要（不含题目快照），以服务端算好的 manualCount 为准
  if (typeof r.needsScoring === 'boolean') return r.needsScoring;
  if (typeof r.manualCount === 'number') return r.manualCount > 0;
  return Array.isArray(r.questions) && r.questions.some(q => isMentorScorableQuestion(q, r.panel));
}

function renderMentorScoring(){
  const records = state.mentorRecords;
  // 仅统计「含主观题」的卷，避免纯客观题记录长期挂在待评分里
  const scorable = records.filter(needsMentorScoring);
  const scored = scorable.filter(r => r.mentorScored);
  const unscored = scorable.filter(r => !r.mentorScored);

  let html = `
    <div style="display:flex;gap:8px;margin-bottom:16px">
      <button class="btn btn-sm ${state.scoringFilter==='all'?'btn-primary':'btn-outline'}" onclick="APP.setScoringFilter('all')">全部（${records.length}）</button>
      <button class="btn btn-sm ${state.scoringFilter==='unscored'?'btn-warning':''}" style="${state.scoringFilter==='unscored'?'background:var(--warning);color:#fff':''}" onclick="APP.setScoringFilter('unscored')">待评分（${unscored.length}）</button>
      <button class="btn btn-sm ${state.scoringFilter==='scored'?'btn-success':''}" style="${state.scoringFilter==='scored'?'background:var(--success);color:#fff':''}" onclick="APP.setScoringFilter('scored')">已评分（${scored.length}）</button>
    </div>
    <div id="scoringContent"></div>`;

  $('#mentorContent').innerHTML = html;
  renderMentorScoringSub(state.scoringFilter);
}

function setScoringFilter(filter){
  state.scoringFilter = filter;
  renderMentorScoring();
}

function renderMentorScoringSub(filter){
  const records = state.mentorRecords;
  let filtered;
  if (filter === 'scored') filtered = records.filter(r => needsMentorScoring(r) && r.mentorScored);
  else if (filter === 'unscored') filtered = records.filter(r => needsMentorScoring(r) && !r.mentorScored);
  else filtered = records;

  const content = $('#scoringContent');
  if (!content) return;

  if (filtered.length === 0){
    content.innerHTML = `<div class="empty-state"><div class="empty-state-text">暂无记录</div></div>`;
    return;
  }

  const groups = {};
  for (const r of filtered){
    const p = r.panel || 'newbie';
    if (!groups[p]) groups[p] = [];
    groups[p].push(r);
  }

  let html = '';
  for (const panel of getAllModuleIds()){
    const group = groups[panel];
    if (!group || group.length === 0) continue;
    html += `<div style="margin-bottom:12px"><strong>${getModuleName(panel)}</strong></div>`;
    html += `<div class="table-wrap"><table class="table">
      <thead><tr><th>学员</th><th>考试</th><th>AI倾向</th><th>自动评分</th><th>导师评分</th><th>最终</th><th>操作</th></tr></thead>
      <tbody>${group.sort((a,b) => new Date(b.submitTime) - new Date(a.submitTime)).map(r => {
        const autoScore = r.autoScore || 0;
        const mentorScore = r.mentorScore !== undefined && r.mentorScore !== null ? r.mentorScore : '-';
        const finalScore = r.finalScore !== undefined ? r.finalScore : autoScore;
        const ai = r.aiCheck && r.aiCheck.score !== undefined ? r.aiCheck : null;
        const aiCell = ai ? `<span class="badge ${ai.level==='高'?'badge-danger':(ai.level==='中'?'badge-warning':'badge-success')}" title="${escapeHtml((ai.summary||'')+' '+(ai.hits||[]).join('；'))}">${ai.score}分(${ai.level})</span>` : `<span class="text-sec" style="color:var(--text-sec)">—</span>`;
        const isSelf = state.currentUser && state.currentUser.role === 'mentor' && r.studentName === state.currentUser.name;
        const aiBadge = r.aiStatus === 'pending' || r.aiStatus === 'running'
          ? '<span class="badge badge-info">🤖 AI评分中</span>'
          : (r.aiStatus === 'done' && !r.mentorScored ? '<span class="badge badge-info">🤖 AI已评</span>' : (r.aiStatus === 'failed' ? '<span class="badge badge-warning">AI未完成</span>' : ''));
        return `<tr>
          <td>${escapeHtml(r.studentName)}</td>
          <td>${escapeHtml(r.examTitle || r.examId)}</td>
          <td>${aiCell}</td>
          <td>${autoScore}</td>
          <td>${r.mentorScored ? mentorScore : (r.aiStatus === 'done' ? `<span title="AI 自动评分">🤖 ${r.aiScore}</span>` : mentorScore)}</td>
          <td><strong>${finalScore}</strong> <span class="badge ${getScoreTag(finalScore, passLineOf(r)).cls}">${getScoreTag(finalScore, passLineOf(r)).label}</span> ${aiBadge} ${needsMentorScoring(r) ? (r.mentorScored ? '<span class="badge badge-success">已评</span>' : (isSelf ? '<span class="badge badge-warning">待管理员复核</span>' : '<span class="badge badge-warning">待评</span>')) : ''}</td>
          <td>
            <button class="btn btn-sm btn-outline" onclick="APP.viewRecordDetail('${r.id}')">查看</button>
            ${needsMentorScoring(r)
              ? (isSelf
                ? `<span style="font-size:12px;color:var(--text-sec)">不能自评</span>`
                : `<button class="btn btn-sm btn-primary" onclick="APP.openScoringDetail('${r.id}')">${r.mentorScored ? '改分' : (r.aiStatus === 'done' ? '复核' : '评分')}</button>`)
              : `<span style="font-size:12px;color:var(--text-sec)">无需评分</span>`}
          </td>
        </tr>`;
      }).join('')}</tbody>
    </table></div>`;
  }

  content.innerHTML = html;
}

// ===== 题库管理 =====
let _qbankData = null;
let _qbankSearch = '';
let _qbankPanel = 'all';

async function renderMentorQuestionBank(){
  const content = $('#mentorContent');
  if (!content) return;
  content.innerHTML = `<div class="empty-state"><div class="empty-state-text">加载中...</div></div>`;

  try {
    const res = await api('/api/mentor/questions');
    if (!res.success){ content.innerHTML = `<div class="empty-state"><div class="empty-state-text">加载失败</div></div>`; return; }
    _qbankData = res;
    renderQBankContent();
  } catch(e){
    content.innerHTML = `<div class="empty-state"><div class="empty-state-text">加载失败: ${e.message}</div></div>`;
  }
}

function renderQBankContent(){
  const content = $('#mentorContent');
  if (!content || !_qbankData) return;

  // 固定整卷专项不开放增删改（避免误删导致整卷题量不足），但应可查看与导出。
  // 场景化 5 场共用一个题库文件；音频专项 10 场各自成卷，均纳入题库管理只读展示。
  // 音频专项为固定整卷只读；液晶三讲允许改题，但固定卷不允许增删，保护 24 题/100 分结构。
  const READONLY_PANELS = ['audio'];
  const EDIT_ONLY_PANELS = ['lcd'];
  const panels = getAllModuleIds().filter(p => p !== 'scene');
  let totalQ = 0;
  for (const p of panels){
    for (const g of (_qbankData.questions[p]||[])){
      totalQ += (g.questions||[]).length;
    }
  }

  let html = `
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px;flex-wrap:wrap;gap:8px">
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn btn-sm ${_qbankPanel==='all'?'btn-primary':'btn-outline'}" onclick="APP.filterQBankPanel('all')">全部（${totalQ}题）</button>
        ${panels.map(p => {
          let count = 0;
          for (const g of (_qbankData.questions[p]||[])) count += (g.questions||[]).length;
          if (count === 0) return '';
          return `<button class="btn btn-sm ${_qbankPanel===p?'btn-primary':'btn-outline'}" onclick="APP.filterQBankPanel('${p}')">${getModuleName(p)}（${count}）</button>`;
        }).filter(Boolean).join('')}
      </div>
      <div style="display:flex;gap:8px">
        <input class="form-input" id="qbankSearch" placeholder="搜索题目..." style="width:200px;padding:6px 10px;font-size:13px" value="${escapeHtml(_qbankSearch)}">
      </div>
    </div>`;

  for (const p of panels){
    if (_qbankPanel !== 'all' && _qbankPanel !== p) continue;
    const groups = _qbankData.questions[p] || [];
    if (groups.length === 0) continue;

    html += `<div style="margin-bottom:20px"><div style="font-size:16px;font-weight:700;margin-bottom:12px;color:var(--primary)">${getModuleName(p)}</div>`;

    for (const g of groups){
      let questions = g.questions || [];
      if (_qbankSearch){
        const s = _qbankSearch.toLowerCase();
        questions = questions.filter(q => q.question.toLowerCase().includes(s));
      }
      if (questions.length === 0) continue;

      const readonly = READONLY_PANELS.includes(p);
      const editOnly = EDIT_ONLY_PANELS.includes(p);
      html += `<div class="card" style="margin-bottom:12px">
        <div class="card-title" style="display:flex;justify-content:space-between;align-items:center;gap:8px">
          <span>${escapeHtml(g.title)} <span style="font-size:12px;color:var(--text-sec);font-weight:400">（${questions.length}题）</span>${readonly ? ' <span class="badge badge-audio">固定卷 · 只读</span>' : (editOnly ? ' <span class="badge badge-lcd">固定卷 · 可改题</span>' : '')}</span>
          <span style="display:flex;gap:6px;flex-shrink:0">
            <button class="btn btn-sm btn-success" onclick="APP.openExportQuestionBank('${jsEscape(g.examId)}','${jsEscape(g.title)}',${Number(g.examCount) || 0},${Number(g.bankCount) || 0})" title="导出该考试题库为 Word，可线下打印做题">📄 导出Word</button>
            ${(readonly || editOnly) ? '' : `<button class="btn btn-sm btn-primary" onclick="APP.openAddQuestion('${p}','${g.examId}','${jsEscape(g.title)}')">+ 新增题目</button>`}
          </span>
        </div>
        <div style="max-height:600px;overflow-y:auto">
          ${questions.map((q,i) => {
            const typeLabel = TYPE_LABELS[q.type]||'单选题';
            const typeColor = { single:'#1e40af', multiple:'#9d174d', fill:'#7c3aed', judge:'#065f46', short:'#92400e' }[q.type]||'#333';
            return `<div class="qbank-item" style="border:1px solid var(--border);border-radius:8px;padding:12px;margin-bottom:8px;background:#fafbfc">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
                <div style="flex:1">
                  <span style="display:inline-block;padding:1px 8px;border-radius:4px;font-size:11px;font-weight:600;color:${typeColor};background:${typeColor}15;margin-right:6px">${typeLabel}</span>
                  <span style="font-size:12px;color:var(--text-sec)">${q.points||5}分</span>
                  <span style="font-size:11px;color:var(--text-sec);margin-left:4px">ID: ${escapeHtml(q.id)}</span>
                  <div style="font-weight:600;margin-top:4px">${i+1}. ${escapeHtml(q.question)}</div>
                  ${q.options ? `<div style="font-size:13px;color:var(--text-sec);margin-top:4px">选项：${q.options.map(o => escapeHtml(o)).join(' / ')}</div>` : ''}
                  <div style="font-size:12px;margin-top:4px;color:var(--success)">答案：${q.type==='judge' ? (q.answer==='A'||q.answer===true?'对':'错') : escapeHtml(q.answer||'')} ${q.keywords ? '| 关键词：'+escapeHtml(q.keywords) : ''}</div>
                  ${(q.explain || q.explanation) ? `<div style="font-size:12px;color:var(--text-sec);margin-top:2px">解析：${escapeHtml(q.explain || q.explanation)}</div>` : ''}
                  ${q.examineRule ? `<div style="font-size:12px;color:#92400e;margin-top:2px">评分标准：${escapeHtml(q.examineRule)}</div>` : ''}
                </div>
                <div style="display:flex;gap:4px;flex-shrink:0">
                  ${readonly ? '' : `<button class="btn btn-sm btn-outline" onclick="APP.openEditQuestion('${p}','${g.examId}','${q.id}')">编辑</button>`}
                  ${(readonly || editOnly) ? '' : `<button class="btn btn-sm btn-danger" onclick="APP.deleteQuestion('${p}','${g.examId}','${q.id}')">删除</button>`}
                </div>
              </div>
            </div>`;
          }).join('')}
        </div>
      </div>`;
    }
    html += `</div>`;
  }

  content.innerHTML = html;

  // 搜索框绑定（带中文输入法组合守卫）
  bindSearchInput($('#qbankSearch'), v => { _qbankSearch = v; renderQBankContent(); });
}

function filterQBankPanel(panel){ _qbankPanel = panel; renderQBankContent(); }
function searchQBank(val){ _qbankSearch = val; renderQBankContent(); }

// ===== 题库导出 Word（导师用，导出后可线下打印做题）=====
// examCount = 本场考试题量；bankCount = 该题库文件全部题量。
// 两者不同时（如新人专项 W1 周题库 90 题 供 w1d1~w1week 5 场考试抽题）才让导师选范围。
function openExportQuestionBank(examId, title, examCount, bankCount){
  const ec = Number(examCount) || 0;
  const bc = Number(bankCount) || 0;
  const showScope = ec > 0 && bc > ec;

  document.querySelectorAll('.modal-overlay.exp-qbank').forEach(el => el.remove());
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay exp-qbank';

  const scopeHtml = showScope
    ? `
      <div style="font-size:12px;font-weight:700;color:var(--text-sec);margin:0 0 8px">一、导出范围</div>
      <div data-expgroup>
        <label style="display:flex;gap:10px;align-items:flex-start;padding:12px;border:1.5px solid var(--primary);border-radius:8px;cursor:pointer;margin-bottom:10px">
          <input type="radio" name="expQbankScope" value="exam" checked style="margin-top:3px">
          <span>
            <span style="display:block;font-weight:600;font-size:13px">本场考试题库（${ec} 题）</span>
            <span style="display:block;font-size:12px;color:var(--text-sec);margin-top:2px">只含本场考试抽题范围的题目</span>
          </span>
        </label>
        <label style="display:flex;gap:10px;align-items:flex-start;padding:12px;border:1.5px solid var(--border);border-radius:8px;cursor:pointer;margin-bottom:16px">
          <input type="radio" name="expQbankScope" value="bank" style="margin-top:3px">
          <span>
            <span style="display:block;font-weight:600;font-size:13px">整个题库（${bc} 题）</span>
            <span style="display:block;font-size:12px;color:var(--text-sec);margin-top:2px">该题库全部题目，便于导师自行筛选</span>
          </span>
        </label>
      </div>`
    : `<div style="font-size:12px;color:var(--text-sec);background:#f8fafc;border:1px solid var(--border);border-radius:8px;padding:10px;margin-bottom:16px">该题库专属于本场考试，共 ${bc || ec} 题</div>`;

  overlay.innerHTML = `
    <div class="modal fade-in" style="max-width:500px">
      <div class="modal-header">
        <span>导出 Word 题库</span>
        <span onclick="this.closest('.modal-overlay').remove()" style="cursor:pointer">✕</span>
      </div>
      <div class="modal-body">
        <div style="font-size:14px;font-weight:700;margin-bottom:4px">${escapeHtml(title)}</div>
        <div style="font-size:12px;color:var(--text-sec);margin-bottom:14px">导出为 Word 文档（.docx），可线下打印用于纸质考核</div>
        ${scopeHtml}
        <div style="font-size:12px;font-weight:700;color:var(--text-sec);margin:0 0 8px">${showScope ? '二、' : ''}导出内容</div>
        <div data-expgroup>
          <label style="display:flex;gap:10px;align-items:flex-start;padding:12px;border:1.5px solid var(--primary);border-radius:8px;cursor:pointer;margin-bottom:10px">
            <input type="radio" name="expQbankMode" value="1" checked style="margin-top:3px">
            <span>
              <span style="display:block;font-weight:600;font-size:13px">含参考答案与解析（导师用）</span>
              <span style="display:block;font-size:12px;color:var(--text-sec);margin-top:2px">试题 + 文末单独一页参考答案，方便批改</span>
            </span>
          </label>
          <label style="display:flex;gap:10px;align-items:flex-start;padding:12px;border:1.5px solid var(--border);border-radius:8px;cursor:pointer">
            <input type="radio" name="expQbankMode" value="0" style="margin-top:3px">
            <span>
              <span style="display:block;font-weight:600;font-size:13px">仅试题（学员打印卷）</span>
              <span style="display:block;font-size:12px;color:var(--text-sec);margin-top:2px">不含任何答案，可直接打印发给学员做题</span>
            </span>
          </label>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn btn-outline" onclick="this.closest('.modal-overlay').remove()">取消</button>
        <button class="btn btn-primary" id="expQbankBtn" onclick="APP.doExportQuestionBank('${jsEscape(examId)}','${jsEscape(title)}')">下载 Word</button>
      </div>
    </div>`;
  mountModal(overlay);

  // 选中态高亮：按分组独立刷新，互不干扰
  const refresh = () => {
    overlay.querySelectorAll('[data-expgroup]').forEach(g => {
      g.querySelectorAll('label').forEach(l => {
        const r = l.querySelector('input[type=radio]');
        l.style.borderColor = (r && r.checked) ? 'var(--primary)' : 'var(--border)';
      });
    });
  };
  overlay.querySelectorAll('input[type=radio]').forEach(r => r.addEventListener('change', refresh));
  refresh();
}

async function doExportQuestionBank(examId, title){
  const ov = document.querySelector('.modal-overlay.exp-qbank');
  const btn = $('#expQbankBtn');
  const scopeSel = ov ? ov.querySelector('input[name="expQbankScope"]:checked') : null;
  const modeSel = ov ? ov.querySelector('input[name="expQbankMode"]:checked') : null;
  const scope = scopeSel ? scopeSel.value : 'exam';   // 未展示范围选择时默认本场考试
  const withAnswers = modeSel ? modeSel.value : '1';
  if (btn){ btn.disabled = true; btn.textContent = '生成中...'; }
  try {
    const url = `${API_BASE}/api/mentor/questions/export?examId=${encodeURIComponent(examId)}&withAnswers=${withAnswers}&scope=${scope}`;
    const resp = await fetch(url, { headers: state.authToken ? { 'x-auth-token': state.authToken } : {} });
    if (!resp.ok){
      let msg = '导出失败';
      try { const j = await resp.json(); if (j && j.error) msg = j.error; } catch(e){}
      showToast(msg, 'error');
      return;
    }
    const blob = await resp.blob();
    // 文件名优先取服务端 Content-Disposition（含中文考试名）
    let fname = `${title}${scope === 'bank' ? '_整个题库' : ''}${withAnswers === '0' ? '_试卷' : '_题库含答案'}.docx`;
    const cd = resp.headers.get('Content-Disposition') || '';
    const m = cd.match(/filename\*=UTF-8''([^;]+)/i);
    if (m){ try { fname = decodeURIComponent(m[1]); } catch(e){} }
    // 兜底：服务端未返回文件名时按考试名构造
    if (!/\.docx$/i.test(fname)) fname = `${title}.docx`;
    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objUrl;
    a.download = fname;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(objUrl), 5000);
    const ov2 = document.querySelector('.modal-overlay.exp-qbank');
    if (ov2) ov2.remove();
    showToast('导出成功，已开始下载', 'success');
  } catch(e){
    showToast('导出失败：' + e.message, 'error');
  } finally {
    if (btn){ btn.disabled = false; btn.textContent = '下载 Word'; }
  }
}

async function openEditQuestion(panel, examId, questionId){
  const group = (_qbankData.questions[panel]||[]).find(g => g.examId === examId);
  if (!group) return;
  const q = (group.questions||[]).find(q => q.id === questionId);
  if (!q) return;

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal fade-in" style="max-width:700px">
      <div class="modal-header">
        <span>编辑题目 - ${escapeHtml(q.id)}</span>
        <span onclick="this.closest('.modal-overlay').remove()" style="cursor:pointer">✕</span>
      </div>
      <div class="modal-body">
        <div class="form-group">
          <label class="form-label">题目类型</label>
          <select class="form-select" id="editType">
            <option value="single" ${q.type==='single'?'selected':''}>单选题</option>
            <option value="multiple" ${q.type==='multiple'?'selected':''}>多选题</option>
            <option value="fill" ${q.type==='fill'?'selected':''}>填空题</option>
            <option value="judge" ${q.type==='judge'?'selected':''}>判断题</option>
            <option value="short" ${q.type==='short'?'selected':''}>简答题</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">题目内容</label>
          <textarea class="form-textarea" id="editQuestion" rows="3">${escapeHtml(q.question||'')}</textarea>
        </div>
        <div class="form-group">
          <label class="form-label">选项（每行一个）</label>
          <textarea class="form-textarea" id="editOptions" rows="4">${(q.options||[]).join('\n')}</textarea>
        </div>
        <div class="form-group">
          <label class="form-label">正确答案（简答题可留空，填参考答案即可）</label>
          <input class="form-input" id="editAnswer" value="${q.type==='judge' ? (q.answer==='A'||q.answer===true?'对':'错') : escapeHtml(q.answer||'')}">
        </div>
        <div class="form-group">
          <label class="form-label">简答关键词（逗号分隔，可留空）</label>
          <input class="form-input" id="editKeywords" value="${escapeHtml(q.keywords||'')}">
        </div>
        <div class="form-group">
          <label class="form-label">分值</label>
          <input class="form-input" id="editPoints" type="number" value="${q.points||5}" min="1" max="20">
        </div>
        <div class="form-group">
          <label class="form-label">参考答案 / 解析</label>
          <textarea class="form-textarea" id="editExplain" rows="5">${escapeHtml(q.explain || q.explanation || '')}</textarea>
        </div>
        <div class="form-group">
          <label class="form-label">简答评分细则（仅简答题使用）</label>
          <textarea class="form-textarea" id="editRule" rows="5" placeholder="例如：①…6分；②…4分">${escapeHtml(q.examineRule||'')}</textarea>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn btn-outline" onclick="this.closest('.modal-overlay').remove()">取消</button>
        <button class="btn btn-primary" onclick="APP.saveEditQuestion('${panel}','${examId}','${questionId}')">保存修改</button>
      </div>
    </div>`;
  mountModal(overlay);
}

async function saveEditQuestion(panel, examId, questionId){
  const type = $('#editType').value;
  const question = $('#editQuestion').value.trim();
  const optionsStr = $('#editOptions').value.trim();
  let answer = $('#editAnswer').value.trim();
  const keywords = $('#editKeywords').value.trim();
  const points = parseInt($('#editPoints').value) || 5;
  const explain = $('#editExplain').value.trim();
  const examineRule = $('#editRule') ? $('#editRule').value.trim() : '';
  if (!question){ showToast('请输入题目内容','error'); return; }
  if (type !== 'short' && !answer){ showToast('请输入正确答案','error'); return; }
  if (type === 'short' && !explain){ showToast('请填写参考答案','error'); return; }
  // 判断题答案转换：对/错 → A/B
  if (type === 'judge') {
    if (answer === '对' || answer === '正确') answer = 'A';
    else if (answer === '错' || answer === '错误') answer = 'B';
  }
  const options = optionsStr ? optionsStr.split('\n').filter(Boolean) : [];
  // 保留原题的默认评分方式：简答题沿用原 manual 标记，改成客观题时清除 manual
  const group = (_qbankData.questions[panel]||[]).find(g => g.examId === examId);
  const orig = ((group && group.questions)||[]).find(q => q.id === questionId);
  const manual = type === 'short' ? (orig && orig.type === 'short' ? !!orig.manual : true) : false;
  try {
    const res = await api(`/api/mentor/questions/${examId}/${questionId}`, {
      method:'PUT', body:JSON.stringify({ type, question, options, answer, keywords, points, explain, explanation: explain, examineRule, manual })
    });
    if (res.success){
      showToast('题目已更新','success');
      document.querySelector('.modal-overlay')?.remove();
      renderMentorQuestionBank();
    } else { showToast('更新失败','error'); }
  } catch(e){ showToast('保存失败','error'); }
}

async function openAddQuestion(panel, examId, title){
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal fade-in" style="max-width:700px">
      <div class="modal-header">
        <span>新增题目 - ${escapeHtml(title)}</span>
        <span onclick="this.closest('.modal-overlay').remove()" style="cursor:pointer">✕</span>
      </div>
      <div class="modal-body">
        <div class="form-group">
          <label class="form-label">题目类型</label>
          <select class="form-select" id="addType">
            <option value="single">单选题</option>
            <option value="multiple">多选题</option>
            <option value="judge">判断题</option>
            <option value="short">简答题</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">题目内容</label>
          <textarea class="form-textarea" id="addQuestion" rows="3" placeholder="请输入题目"></textarea>
        </div>
        <div class="form-group">
          <label class="form-label">选项（每行一个）</label>
          <textarea class="form-textarea" id="addOptions" rows="4" placeholder="A. 选项A&#10;B. 选项B&#10;C. 选项C&#10;D. 选项D"></textarea>
        </div>
        <div class="form-group">
          <label class="form-label">正确答案</label>
          <input class="form-input" id="addAnswer" placeholder="单选填A/B/C/D，多选填ABC">
        </div>
        <div class="form-group">
          <label class="form-label">简答关键词（逗号分隔）</label>
          <input class="form-input" id="addKeywords" placeholder="关键词1,关键词2">
        </div>
        <div class="form-group">
          <label class="form-label">分值</label>
          <input class="form-input" id="addPoints" type="number" value="5" min="1" max="20">
        </div>
        <div class="form-group">
          <label class="form-label">解析/说明</label>
          <textarea class="form-textarea" id="addExplain" rows="3" placeholder="题目解析"></textarea>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn btn-outline" onclick="this.closest('.modal-overlay').remove()">取消</button>
        <button class="btn btn-primary" onclick="APP.saveAddQuestion('${panel}','${examId}')">添加题目</button>
      </div>
    </div>`;
  mountModal(overlay);
}

async function saveAddQuestion(panel, examId){
  const type = $('#addType').value;
  const question = $('#addQuestion').value.trim();
  const optionsStr = $('#addOptions').value.trim();
  let answer = $('#addAnswer').value.trim();
  const keywords = $('#addKeywords').value.trim();
  const points = parseInt($('#addPoints').value) || 5;
  const explanation = $('#addExplain').value.trim();
  if (!question){ showToast('请输入题目内容','error'); return; }
  if (!answer){ showToast('请输入正确答案','error'); return; }
  // 判断题答案转换：对/错 → A/B
  if (type === 'judge') {
    if (answer === '对' || answer === '正确') answer = 'A';
    else if (answer === '错' || answer === '错误') answer = 'B';
  }
  const options = optionsStr ? optionsStr.split('\n').filter(Boolean) : [];
  try {
    const res = await api(`/api/mentor/questions/${examId}`, {
      method:'POST', body:JSON.stringify({ type, question, options, answer, keywords, points, explanation })
    });
    if (res.success){
      showToast('题目已添加','success');
      document.querySelector('.modal-overlay')?.remove();
      renderMentorQuestionBank();
    } else { showToast('添加失败: '+(res.error||''),'error'); }
  } catch(e){ showToast('添加失败','error'); }
}

async function deleteQuestion(panel, examId, questionId){
  if (!confirm('确定删除该题目？此操作不可恢复。')) return;
  try {
    const res = await api(`/api/mentor/questions/${examId}/${questionId}`, { method:'DELETE' });
    if (res.success){ showToast('题目已删除','success'); renderMentorQuestionBank(); }
    else { showToast('删除失败','error'); }
  } catch(e){ showToast('删除失败','error'); }
}

// ===== 查缺补漏 =====
async function renderMentorWeakAreas(){
  const content = $('#mentorContent');
  if (!content) return;
  content.innerHTML = `<div class="empty-state"><div class="empty-state-text">加载中...</div></div>`;

  try {
    const res = await api('/api/mentor/weak-areas');
    if (!res.success){ content.innerHTML = `<div class="empty-state"><div class="empty-state-text">加载失败</div></div>`; return; }
    const students = res.students || [];
    if (students.length === 0){
      content.innerHTML = `<div class="empty-state"><div class="empty-state-text">暂无答题数据</div></div>`;
      return;
    }

    let html = `
      <div style="margin-bottom:16px;font-size:14px;color:var(--text-sec)">共 ${res.totalStudents} 名学员有答题记录</div>
      <div class="table-wrap"><table class="table">
        <thead><tr><th>学员</th><th>考试次数</th><th>总答题数</th><th>错题数</th><th>错误率</th><th>错题类型</th><th>最薄弱考试</th><th>操作</th></tr></thead>
        <tbody>`;
    for (const s of students){
      const worstExam = s.wrongByExam && s.wrongByExam.length > 0 ? s.wrongByExam[0] : null;
      const worstExamLabel = worstExam ? `${worstExam.examTitle || worstExam.examId} (${worstExam.wrongCount}错)` : '-';
      const errorRateColor = s.errorRate >= 50 ? 'var(--danger)' : s.errorRate >= 30 ? 'var(--warning)' : 'var(--success)';
      html += `<tr>
        <td><strong>${escapeHtml(s.studentName)}</strong></td>
        <td>${s.totalExams}</td><td>${s.totalQuestions}</td>
        <td><span style="color:var(--danger);font-weight:700">${s.wrongQuestions}</span></td>
        <td><span style="color:${errorRateColor};font-weight:700">${s.errorRate}%</span></td>
        <td style="font-size:12px">${['single','multiple','fill','judge','short'].map(t => { const c=s.wrongByType[t]||0; return c>0?`${TYPE_LABELS[t]}:${c}`:''; }).filter(Boolean).join(' ')||'-'}</td>
        <td style="font-size:12px">${worstExamLabel}</td>
        <td><button class="btn btn-sm btn-outline" onclick="APP.viewStudentWeakDetail('${jsEscape(s.studentName)}')">查看详情</button></td>
      </tr>`;
    }
    html += `</tbody></table></div>`;
    content.innerHTML = html;
  } catch(e){ content.innerHTML = `<div class="empty-state"><div class="empty-state-text">加载失败</div></div>`; }
}

async function viewStudentWeakDetail(studentName){
  try {
    const res = await api(`/api/mentor/weak-areas/${encodeURIComponent(studentName)}`);
    if (!res.success){ showToast('加载失败','error'); return; }
    const wrong = res.wrongQuestions || [];
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `
      <div class="modal fade-in" style="max-width:800px">
        <div class="modal-header">
          <span>${escapeHtml(studentName)} - 查缺补漏详情（${wrong.length}道错题）</span>
          <span onclick="this.closest('.modal-overlay').remove()" style="cursor:pointer">✕</span>
        </div>
        <div class="modal-body" style="max-height:70vh;overflow-y:auto">
          ${wrong.length === 0 ? '<div class="empty-state"><div class="empty-state-text">该学员暂无错题！</div></div>' : ''}
          ${(() => {
            const byExam = {};
            for (const w of wrong){ if (!byExam[w.examId]) byExam[w.examId] = []; byExam[w.examId].push(w); }
            return Object.entries(byExam).map(([examId, items]) => `
              <div style="margin-bottom:16px">
                <div style="font-weight:700;font-size:14px;color:var(--danger);margin-bottom:8px">${escapeHtml(items[0].examTitle || examId)} — ${items.length}道错题</div>
                ${items.map((w,i) => `
                  <div class="answer-detail">
                    <div class="answer-detail-q">${i+1}. [${TYPE_LABELS[w.type]||'单题'}] ${escapeHtml(w.question)}</div>
                    <div style="font-size:13px;margin-top:4px">
                      <span style="color:var(--text-sec)">学员答案：</span><span style="color:var(--danger)">${escapeHtml(w.userAnswer)}</span>
                      ${w.correctAnswer ? `<span style="margin-left:8px;color:var(--text-sec)">正确答案：</span><span style="color:var(--success)">${escapeHtml(w.correctAnswer)}</span>` : ''}
                    </div>
                    <div style="font-size:12px;margin-top:2px;color:var(--danger)">得分：${w.gotScore}/${w.maxScore}</div>
                  </div>`).join('')}
              </div>`).join('');
          })()}
        </div>
        <div class="modal-footer">
          <button class="btn btn-outline" onclick="this.closest('.modal-overlay').remove()">关闭</button>
        </div>
      </div>`;
    mountModal(overlay);
  } catch(e){ showToast('加载失败','error'); }
}

// ===== 评分操作 =====
async function viewRecordDetail(recordId){
  // 列表只带摘要，详情按需拉取（避免列表一次传输全部题目）
  try {
    const res = await api(`/api/mentor/records/${recordId}`);
    if (!res.success || !res.record){ showToast('记录不存在','error'); return; }
    showRecordDetailModal(res.record);
  } catch(e){ showToast('加载失败，请重试','error'); }
}

async function openScoringDetail(recordId){
  let record = state.mentorRecords.find(r => r.id === recordId);
  // 评分需要完整题目快照，列表摘要里没有，按需拉取
  if (!record || !Array.isArray(record.questions)) {
    try {
      const res = await api(`/api/mentor/records/${recordId}`);
      if (!res.success || !res.record){ showToast('记录不存在','error'); return; }
      record = res.record;
    } catch(e){ showToast('加载失败，请重试','error'); return; }
  }
  // 缓存完整记录：保存评分时需要题目快照（列表摘要里没有）
  state._recordDetails = state._recordDetails || {};
  state._recordDetails[recordId] = record;
  const questions = (record.questions||[]).filter(q => isMentorScorableQuestion(q, record.panel));
  if (questions.length === 0){ showToast('该卷无需导师评分','info'); return; }
  const answers = record.answers || {};
  const mentorDetails = record.mentorScoreDetails || {};
  const aiScoring = record.aiScoring || null;
  const aiQ = id => (aiScoring && aiScoring.perQuestion && aiScoring.perQuestion[id]) || null;
  const aiCheck = record.aiCheck || {};
  const aiColor = l => l==='高' ? 'var(--danger)' : (l==='中' ? 'var(--warning)' : 'var(--success)');
  // 评分参考：本场通过线、客观题得分与主观题需达到的分数（场景化固定卷通过线 80）
  const typeScores = record.typeScores || {};
  const objectiveScore = (typeScores.single?.score||0) + (typeScores.multiple?.score||0) + (typeScores.fill?.score||0) + (typeScores.judge?.score||0);
  const shortMax = questions.reduce((s,q) => s + (q.points||10), 0);
  const savedShort = record.mentorScored
    ? questions.reduce((s,q) => s + (Number(mentorDetails[q.id]?.mentorScore)||0), 0)
    : (aiScoring && aiScoring.status === 'done' && typeof record.aiScore === 'number'
      ? Number(record.aiScore)
      : ((typeScores.short && typeof typeScores.short.score === 'number')
        ? Number(typeScores.short.score)
        : questions.reduce((s,q) => s + (Number(mentorDetails[q.id]?.mentorScore)||0), 0)));
  const passLine = (typeof record.passScore === 'number' && record.passScore > 0) ? record.passScore : (isGatedPanel(record.panel) ? 80 : PASSING_SCORE);
  const needShort = Math.max(0, passLine - objectiveScore);
  // 客观题得分明细：评分弹窗只展示主观题，这里补一份可展开的客观题逐题得分，
  // 避免导师误以为「选择题的自动评分没了」。
  const qScoreMap = record.questionScores || {};
  const objectiveQs = (record.questions || []).filter(q => q && !isMentorScorableQuestion(q, record.panel));
  const objectiveDetail = objectiveQs.length ? `<details style="margin-bottom:12px;padding:8px 12px;border-radius:8px;background:#f8fafc;border:1px solid #e2e8f0">
    <summary style="cursor:pointer;font-size:13px;font-weight:700;color:#334155">📋 客观题得分明细：${objectiveScore} 分（共 ${objectiveQs.length} 题，点击展开）</summary>
    <div style="margin-top:8px;max-height:220px;overflow:auto">
      ${objectiveQs.map((q, i) => {
        const qs = qScoreMap[q.id] || {};
        const got = typeof qs.score === 'number' ? qs.score : 0;
        const mx = qs.maxScore || q.points || 5;
        const ua = (record.answers || {})[q.id];
        return `<div style="font-size:12px;line-height:1.7;border-bottom:1px dashed #e2e8f0;padding:3px 0">
          <span style="color:${got >= mx ? 'var(--success)' : 'var(--danger)'};font-weight:700">${got}/${mx}</span>
          <span style="color:#475569"> ${i + 1}. [${TYPE_LABELS[q.type] || '单选'}] ${escapeHtml(String(q.question || '').slice(0, 70))}</span>
          <span style="color:var(--text-sec)"> ｜作答：${escapeHtml(String(ua == null ? '(未作答)' : ua))}</span>
        </div>`;
      }).join('')}
    </div>
  </details>` : '';
  // 单题 AI 倾向徽章 + 命中证据
  const perQuestionAi = id => {
    const a = aiCheck.perQuestion && aiCheck.perQuestion[id];
    if (!a) return '';
    const c = aiColor(a.level);
    const hits = (a.hits||[]).map(h => `<div style="font-size:12px;color:var(--text-sec);margin-top:4px">· ${escapeHtml(h)}</div>`).join('');
    return `<div style="margin:4px 0 8px;padding:6px 10px;border-left:3px solid ${c};background:${c}14;border-radius:6px">
      <span style="font-size:12px;font-weight:700;color:${c}">AI 倾向 ${a.score}分（${a.level}）</span>
      ${a.short ? `<span style="font-size:11px;color:var(--text-sec)"> 内容过短</span>` : ''}
      ${hits}
    </div>`;
  };
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal fade-in" style="max-width:760px">
      <div class="modal-header">
        <span>评分 - ${escapeHtml(record.studentName)}</span>
        <span onclick="this.closest('.modal-overlay').remove()" style="cursor:pointer">✕</span>
      </div>
      <div class="modal-body">
        ${aiCheck.score !== undefined ? `
        <div style="padding:8px 12px;border-radius:8px;margin-bottom:12px;background:${aiColor(aiCheck.level)}18;border:1px solid ${aiColor(aiCheck.level)}44">
          <span style="font-weight:700;color:${aiColor(aiCheck.level)}">🤖 AI 综合倾向 ${aiCheck.score}分（${aiCheck.level}）</span>
          <span style="font-size:12px;color:var(--text-sec);margin-left:8px">${escapeHtml(aiCheck.summary || '')} — 仅供参考，请结合原文与命中证据人工判断</span>
        </div>` : ''}
        ${aiScoring && aiScoring.status==='done' ? `
        <div style="padding:10px 12px;border-radius:8px;margin-bottom:12px;background:#eff6ff;border:1px solid #93c5fd">
          <div style="font-weight:700;color:#1d4ed8">🤖 AI 自动评分：主观题 ${record.aiScore !== null && record.aiScore !== undefined ? record.aiScore : aiScoring.total} / ${aiScoring.max || shortMax} 分（已计入总分）</div>
          <div style="font-size:12px;color:#1e40af;margin-top:4px;line-height:1.6">
            评分依据：以每题「评分细则」的分项分值为主权重，逐项比对该项要点是否被答案覆盖，再结合参考答案核对关键计算与清单；只对未覆盖的评分项扣分，不因错别字、标点、排版或未照抄参考答案扣分。
          </div>
          <div style="font-size:11px;color:#3b82f6;margin-top:4px">
            评分模型：${aiScoring.engine === 'llm' ? `大模型 ${escapeHtml(aiScoring.model || '')}` : '本地规则引擎（细则+参考答案）'}
            ${(aiScoring.kbUsed && aiScoring.kbUsed.length) ? `｜参考知识：${aiScoring.kbUsed.map(k => escapeHtml(k.title)).join('、')}` : ''}
          </div>
        </div>` : ''}
        ${aiScoring && (aiScoring.status==='pending' || aiScoring.status==='running') ? `
        <div style="padding:8px 12px;border-radius:8px;margin-bottom:12px;background:#fefce8;border:1px solid #fde68a;font-size:13px;color:#92400e">
          🤖 AI 正在评阅主观题，稍后重新打开本页即可看到评分依据。
        </div>` : ''}
        <div style="padding:8px 12px;border-radius:8px;margin-bottom:12px;background:#eff6ff;border:1px solid #bfdbfe;font-size:13px;color:#1e40af;line-height:1.7">
          🎯 本场通过线 <b>${passLine}</b> 分｜客观题已得 <b>${objectiveScore}</b> 分｜主观题满分 <b>${shortMax}</b> 分<br>
          本场主观题需 ≥ <b>${needShort}</b> 分才可通过；当前已录入主观题 <b>${savedShort}</b> 分，合计 <b>${objectiveScore + savedShort}</b> 分
        </div>
        ${objectiveDetail}
        ${questions.map(q => {
          const userAns = answers[q.id] || '(未作答)';
          const prev = mentorDetails[q.id] || {};
          const aiDetail = aiQ(q.id);
          const autoShort = (record.questionScores && record.questionScores[q.id] && typeof record.questionScores[q.id].score === 'number')
            ? record.questionScores[q.id].score : 0;
          const prevScore = prev.mentorScore !== undefined ? prev.mentorScore : (aiDetail ? aiDetail.score : autoShort);
          return `<div class="scoring-card">
            <div class="scoring-question"><strong>${escapeHtml(q.question)}</strong>（满分${q.points||10}分）</div>
            <div class="scoring-answer">${escapeHtml(userAns)}</div>
            ${perQuestionAi(q.id)}
            ${aiDetail ? `<div style="margin:0 0 8px;padding:8px 10px;border-radius:8px;background:#eff6ff;border:1px solid #bfdbfe">
              <div style="font-size:12px;font-weight:700;color:#1d4ed8">🤖 AI 评分 ${aiDetail.score} / ${aiDetail.max} 分${typeof aiDetail.confidence === 'number' ? `（置信度 ${Math.round(aiDetail.confidence * 100)}%）` : ''}</div>
              <div style="font-size:11px;font-weight:600;color:#1e40af;margin-top:6px">评分依据（按细则逐项）：</div>
              <div style="margin-top:2px;max-height:210px;overflow:auto">
                ${(aiDetail.items || []).map(it => {
                  const full = it.score >= it.max;
                  const zero = it.score <= 0;
                  const color = full ? '#166534' : (zero ? '#b91c1c' : '#92400e');
                  return `<div style="font-size:12px;color:${color};line-height:1.6;margin-top:2px">
 · <b>${it.score}/${it.max}</b> ${escapeHtml(it.point)}<br>
 <span style="color:#475569;padding-left:12px">→ ${escapeHtml(it.reason || (full ? '要点完整' : '未覆盖该评分项'))}</span>
</div>`;
                }).join('')}
              </div>
              ${(aiDetail.items || []).some(it => it.score < it.max) ? `<div style="font-size:12px;color:#b91c1c;margin-top:6px">扣分依据：${(aiDetail.items || []).filter(it => it.score < it.max).map(it => `${it.point.slice(0, 40)}（-${Math.round((it.max - it.score) * 10) / 10}分：${it.reason || '未覆盖'}）`).map(x => escapeHtml(x)).join('；')}</div>` : '<div style="font-size:12px;color:#166534;margin-top:6px">扣分依据：无，评分项均已覆盖。</div>'}
              ${(aiDetail.references || []).length ? `<div style="font-size:11px;color:#64748b;margin-top:6px">参考依据：${aiDetail.references.map(r => escapeHtml(r.title)).join('、')}</div>` : ''}
            </div>` : ''}
            ${(q.answer || q.explain) && q.type==='short' ? `<div style="font-size:12px;color:var(--success);background:var(--success-light);padding:6px 8px;border-radius:6px;margin-bottom:8px"><strong>参考答案：</strong>${escapeHtml(q.answer || q.explain)}</div>` : ''}
            ${q.examineRule ? `<div style="font-size:12px;color:#92400e;background:#fef3c7;border:1px solid #fde68a;padding:6px 8px;border-radius:6px;margin-bottom:8px"><strong>评分细则：</strong>${escapeHtml(q.examineRule)}</div>` : ''}
            <div class="scoring-controls">
              <span>导师评分：</span>
              <input class="scoring-input" id="score_${recordId}_${q.id}" type="number" min="0" max="${q.points||10}" value="${prevScore}">
              <span> / ${q.points||10} 分</span>
            </div>
          </div>`;
        }).join('')}
        <div class="form-group" style="margin-top:8px">
          <label style="font-size:13px;font-weight:700;display:block;margin-bottom:6px">📝 导师点评</label>
          <textarea id="mentorComment_${recordId}" rows="3" style="width:100%;padding:10px;border:1px solid var(--border);border-radius:8px;font-size:14px;font-family:inherit;resize:vertical" placeholder="给该学员写点评，将随成绩一起导出至 CSV，方便后续跟踪与辅导">${escapeHtml(record.mentorComment || '')}</textarea>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn btn-outline" onclick="this.closest('.modal-overlay').remove()">取消</button>
        ${record.mentorScored ? `<button class="btn btn-warning" style="background:var(--warning);color:#fff" onclick="APP.resetMentorScore('${recordId}')">重置评分</button>` : ''}
        ${(!record.mentorScored && (!record.aiScoring || record.aiScoring.status === 'failed' || record.aiScoring.status === 'skipped')) ? `<button class="btn btn-outline" onclick="APP.rescoreAi('${recordId}')">🤖 AI 重新评分</button>` : ''}
        <button class="btn btn-primary" onclick="APP.saveMentorScore('${recordId}')">保存评分</button>
      </div>
    </div>`;
  mountModal(overlay);
}

let _savingScores = new Set();
async function saveMentorScore(recordId){
  // 防连击：同一份记录只允许一次保存请求，避免重复写分/重复审计
  if (_savingScores.has(recordId)) return;
  _savingScores.add(recordId);
  try {
  const record = (state._recordDetails && state._recordDetails[recordId]) || state.mentorRecords.find(r => r.id === recordId);
  if (!record) return;
  // 列表是摘要（不含题目快照），若没有完整记录则回源拉取，避免把分数写成 0
  if (!Array.isArray(record.questions)) {
    try {
      const res = await api(`/api/mentor/records/${recordId}`);
      if (!res.success || !res.record){ showToast('记录不存在','error'); return; }
      Object.assign(record, res.record);
      state._recordDetails = state._recordDetails || {};
      state._recordDetails[recordId] = record;
    } catch(e){ showToast('加载失败，请重试','error'); return; }
  }
  const questions = (record.questions||[]).filter(q => isMentorScorableQuestion(q, record.panel));
  let mentorScoreDetails = {};
  let shortScore = 0, shortMax = 0;
  const typeScores = record.typeScores || {};
  const objectiveScore = (typeScores.single?.score||0) + (typeScores.multiple?.score||0) + (typeScores.fill?.score||0) + (typeScores.judge?.score||0);
  const newQuestionScores = { ...(record.questionScores||{}) };
  const newTypeScores = {
    single: { ...(typeScores.single||{score:0,max:0}) },
    multiple: { ...(typeScores.multiple||{score:0,max:0}) },
    fill: { ...(typeScores.fill||{score:0,max:0}) },
    judge: { ...(typeScores.judge||{score:0,max:0}) },
    short: { score:0, max:0 }
  };

  questions.forEach(q => {
    const input = document.getElementById(`score_${recordId}_${q.id}`);
    const rawVal = input ? parseFloat(input.value) : NaN;
    const newScore = (!isNaN(rawVal) && rawVal >= 0) ? Math.min(q.points||10, Math.max(0, rawVal)) : 0;
    const oldScore = (record.questionScores||{})[q.id]?.score || 0;
    const autoScore = (record.mentorScoreDetails && record.mentorScoreDetails[q.id]) ? record.mentorScoreDetails[q.id].autoScore : oldScore;
    mentorScoreDetails[q.id] = { autoScore, mentorScore: newScore };
    shortScore += newScore;
    shortMax += (q.points||10);
    newQuestionScores[q.id] = { ...(newQuestionScores[q.id]||{}), score:newScore, maxScore:q.points||10 };
  });

  newTypeScores.short = { score:shortScore, max:shortMax };
  const totalScore = objectiveScore + shortScore;

  // 读取导师点评并随成绩一并提交，导出时随 CSV 一起导出
  const commentEl = document.getElementById(`mentorComment_${recordId}`);
  const mentorComment = commentEl ? commentEl.value.trim() : (record.mentorComment || '');

  // 通过线按该场考试自身配置判定（场景化固定卷为 80 分），服务端也会按同一口径重算
  const passLine = (typeof record.passScore === 'number' && record.passScore > 0) ? record.passScore : (isGatedPanel(record.panel) ? 80 : PASSING_SCORE);
  try {
    const res = await api(`/api/mentor/records/${recordId}/score`, {
      method:'PUT', body:JSON.stringify({
        mentorScore: shortScore, finalScore: totalScore,
        passed: totalScore >= passLine, mentorScored: true,
        mentorScoreDetails, questionScores: newQuestionScores, typeScores: newTypeScores,
        mentorComment
      })
    });
    if (res.success){
      const idx = state.mentorRecords.findIndex(r => r.id === recordId);
      if (idx >= 0) state.mentorRecords[idx] = res.record;
      showToast(`评分已保存！客观题${objectiveScore}分 + 简答题${shortScore}分 = ${totalScore}分`,'success');
      document.querySelector('.modal-overlay')?.remove();
      if (state.page==='mentor'){
        if (state.mentorTab==='scoring') renderMentorScoring();
        else if (state.mentorTab==='records') renderMentorRecords();
        else if (state.mentorTab==='overview') renderMentorOverview();
      }
    } else { showToast('保存失败','error'); }
  } catch(e){ showToast('保存失败','error'); }
  } finally {
    _savingScores.delete(recordId);
  }
}

async function resetMentorScore(recordId){
  if (!confirm('确定重置评分？')) return;
  try {
    const res = await api(`/api/mentor/records/${recordId}/score`, { method:'DELETE' });
    if (res.success){
      const idx = state.mentorRecords.findIndex(r => r.id === recordId);
      if (idx >= 0) state.mentorRecords[idx] = res.record;
      showToast('评分已重置','success');
      document.querySelector('.modal-overlay')?.remove();
      if (state.page==='mentor'){
        if (state.mentorTab==='scoring') renderMentorScoring();
        else if (state.mentorTab==='records') renderMentorRecords();
        else if (state.mentorTab==='overview') renderMentorOverview();
      }
    }
  } catch(e){ showToast('重置失败','error'); }
}

async function rescoreAi(recordId){
  if (!confirm('确定重新触发 AI 评分？将按当前人工评分为基准重新计算 AI 参考分。')) return;
  try {
    const res = await api(`/api/mentor/records/${recordId}/ai-rescore`, { method:'POST' });
    if (res.success){
      showToast('已提交 AI 重新评分，稍后刷新查看结果','success');
      document.querySelector('.modal-overlay')?.remove();
      if (state.page==='mentor'){
        if (state.mentorTab==='scoring') renderMentorScoring();
        else if (state.mentorTab==='records') renderMentorRecords();
        else if (state.mentorTab==='overview') renderMentorOverview();
      }
    } else showToast(res.error || '提交失败','error');
  } catch(e){ showToast('提交失败','error'); }
}

async function deleteRecord(recordId){
  if (!confirm('确定删除该记录？')) return;
  try {
    const res = await api(`/api/mentor/records/${recordId}`, { method:'DELETE' });
    if (res.success){ await syncAllRecords(); render(); showToast('记录已删除','success'); }
  } catch(e){ showToast('删除失败','error'); }
}

async function clearAllRecords(){
  if (!confirm('确定清空全部答题记录？此操作不可恢复！')) return;
  try {
    const res = await api('/api/mentor/records', { method:'DELETE' });
    if (res.success){ state.mentorRecords = []; render(); showToast(`已清空 ${res.deletedCount} 条记录`,'success'); }
  } catch(e){ showToast('操作失败','error'); }
}

// ===== 产品题库导入管理 =====
async function renderProductBankManager(){
  const content = $('#mentorContent');
  if (!content) return;
  content.innerHTML = `<div class="empty-state"><div class="empty-state-text">加载中...</div></div>`;

  try {
    const modRes = await api('/api/admin/modules');
    if (!modRes.success){ content.innerHTML = `<div class="empty-state"><div class="empty-state-text">加载失败</div></div>`; return; }
    state.modules = { fixedModules: modRes.fixedModules || {}, customModules: modRes.customModules || {} };
    state.allProducts = modRes.products || [];

    const allModules = [...Object.entries(state.modules.fixedModules || {}), ...Object.entries(state.modules.customModules || {})];

    let html = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;flex-wrap:wrap;gap:8px">
        <h3 style="font-size:16px">产品题库导入管理（${state.allProducts.length}个题库）</h3>
        <div style="display:flex;gap:8px">
          <button class="btn btn-sm btn-outline" onclick="APP.downloadTemplate()">📥 下载题库模板</button>
          <button class="btn btn-sm btn-primary" onclick="APP.openImportProduct()">📤 导入产品题库</button>
          <button class="btn btn-sm btn-success" onclick="APP.openAddModule()">➕ 新建模块</button>
        </div>
      </div>
      <div class="card" style="margin-bottom:16px;background:var(--warning-light);border:1px solid var(--warning)">
        <div style="font-size:13px;color:var(--warning);line-height:1.8">
          <strong>💡 使用说明：</strong><br>
          1. 下载 Excel 模板 → 填写题目 → 导入系统 → 分配题库到考核模块<br>
          2. 模板也可发给其他 AI 工具，要求按此格式批量生成题目<br>
          3. 导入后可分配到任意考核模块（新人专项/技术进阶/销售进阶/客户端考核/新品考核/自定义模块）
        </div>
      </div>`;

    // Section: 模块配置
    html += `<h4 style="font-size:14px;margin-bottom:12px">📂 考核模块配置</h4>`;
    html += `<div class="table-wrap"><table class="table">
      <thead><tr><th>模块名称</th><th>图标</th><th>已分配题库</th><th>操作</th></tr></thead>
      <tbody>`;

    for (const [id, mod] of allModules) {
      const bankNames = (mod.bankIds || []).map(bid => {
        const p = state.allProducts.find(a => a.id === bid);
        return p ? p.title : bid;
      }).join('、') || '<span style="color:#94a3b8">无</span>';
      const isCustom = (state.modules.customModules || {})[id];
      html += `<tr>
        <td><strong>${mod.icon||'📋'} ${escapeHtml(mod.name)}</strong>${isCustom ? ' <span class="badge badge-new-product">自定义</span>' : ''}</td>
        <td>${escapeHtml(mod.icon||'')}</td>
        <td style="font-size:12px">${bankNames}</td>
        <td style="white-space:nowrap">
          <button class="btn btn-sm btn-outline" onclick="APP.openAssignBanks('${id}','${escapeHtml(mod.name)}')">分配题库</button>
          ${isCustom ? `<button class="btn btn-sm btn-danger" onclick="APP.deleteModule('${id}')" style="margin-left:4px">删除</button>` : ''}
        </td>
      </tr>`;
    }
    html += `</tbody></table></div>`;

    // Section: 已导入题库
    html += `<h4 style="font-size:14px;margin:20px 0 12px">📦 已导入产品题库</h4>`;
    if (state.allProducts.length === 0){
      html += `<div class="empty-state"><div class="empty-state-text">暂无导入的题库，请先导入</div></div>`;
    } else {
      html += `<div class="table-wrap"><table class="table">
        <thead><tr><th>产品名称</th><th>品牌</th><th>题目数</th><th>创建时间</th><th>操作</th></tr></thead>
        <tbody>${state.allProducts.map(np => {
          // Calculate question count from the file
          return `
          <tr>
            <td><strong>${escapeHtml(np.title)}</strong></td>
            <td>${escapeHtml(np.brand||'新品')}</td>
            <td>${np.questionCount || '-'}</td>
            <td style="font-size:12px">${new Date(np.createdAt).toLocaleString('zh-CN')}</td>
            <td style="white-space:nowrap">
              <button class="btn btn-sm btn-danger" onclick="APP.deleteNewProduct('${np.id}')">删除</button>
            </td>
          </tr>`;
        }).join('')}</tbody>
      </table></div>`;
    }

    content.innerHTML = html;
  } catch(e){ content.innerHTML = `<div class="empty-state"><div class="empty-state-text">加载失败</div></div>`; }
}

function openAddModule(){
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal fade-in" style="max-width:500px">
      <div class="modal-header">
        <span>新建考核模块</span>
        <span onclick="this.closest('.modal-overlay').remove()" style="cursor:pointer">✕</span>
      </div>
      <div class="modal-body">
        <div class="form-group">
          <label class="form-label">模块名称 *</label>
          <input class="form-input" id="modName" placeholder="如：季度考核、产品专项">
        </div>
        <div class="form-group">
          <label class="form-label">图标（Emoji）</label>
          <input class="form-input" id="modIcon" placeholder="📋" value="📋">
        </div>
        <div class="form-group">
          <label class="form-label">描述</label>
          <input class="form-input" id="modDesc" placeholder="模块描述（选填）">
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn btn-outline" onclick="this.closest('.modal-overlay').remove()">取消</button>
        <button class="btn btn-primary" onclick="APP.createModule()">创建模块</button>
      </div>
    </div>`;
  mountModal(overlay);
}

async function createModule(){
  const name = $('#modName').value.trim();
  if (!name){ showToast('请输入模块名称','error'); return; }
  const icon = $('#modIcon').value.trim() || '📋';
  const desc = $('#modDesc').value.trim();
  try {
    const res = await api('/api/admin/modules', { method:'POST', body:JSON.stringify({ name, icon, desc }) });
    if (res.success){
      showToast('模块创建成功','success');
      document.querySelector('.modal-overlay')?.remove();
      renderProductBankManager();
    } else { showToast(res.error||'创建失败','error'); }
  } catch(e){ showToast('网络错误','error'); }
}

async function deleteModule(moduleId){
  if (!confirm('确定删除该模块？固定模块不可删除，自定义模块删除后其题库不会丢失。')) return;
  try {
    const res = await api(`/api/admin/modules/${moduleId}`, { method:'DELETE' });
    if (res.success){
      showToast('模块已删除','success');
      renderProductBankManager();
    } else { showToast(res.error||'删除失败','error'); }
  } catch(e){ showToast('删除失败','error'); }
}

function openAssignBanks(moduleId, moduleName){
  const mod = (state.modules.fixedModules || {})[moduleId] || (state.modules.customModules || {})[moduleId];
  const currentBankIds = mod ? (mod.bankIds || []) : [];
  const products = state.allProducts;

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal fade-in" style="max-width:600px">
      <div class="modal-header">
        <span>分配题库到「${escapeHtml(moduleName)}」</span>
        <span onclick="this.closest('.modal-overlay').remove()" style="cursor:pointer">✕</span>
      </div>
      <div class="modal-body">
        ${products.length === 0 ? '<div class="empty-state"><div class="empty-state-text">暂无导入的题库，请先导入产品题库</div></div>' : `
          <div style="font-size:13px;color:#64748b;margin-bottom:12px">勾选需要分配到该模块的产品题库（可多选）：</div>
          ${products.map(p => {
            const checked = currentBankIds.includes(p.id);
            return `<label style="display:flex;align-items:center;padding:8px 12px;margin:4px 0;border:1px solid ${checked?'var(--primary)':'#e2e8f0'};border-radius:8px;cursor:pointer;background:${checked?'var(--primary-light)':'#fff'}">
              <input type="checkbox" class="assignBankCb" data-bankid="${p.id}" ${checked?'checked':''} style="margin-right:10px">
              <div>
                <div style="font-weight:600;font-size:14px">${escapeHtml(p.title)}</div>
                <div style="font-size:12px;color:#64748b">${escapeHtml(p.brand||'新品')} · ${p.questionCount||'?'}题</div>
              </div>
            </label>`;
          }).join('')}
        `}
      </div>
      <div class="modal-footer">
        <button class="btn btn-outline" onclick="this.closest('.modal-overlay').remove()">取消</button>
        <button class="btn btn-primary" onclick="APP.saveAssignBanks('${moduleId}')">保存分配</button>
      </div>
    </div>`;
  mountModal(overlay);
}

async function saveAssignBanks(moduleId){
  const checkboxes = document.querySelectorAll('.assignBankCb');
  const bankIds = [];
  checkboxes.forEach(cb => { if (cb.checked) bankIds.push(cb.dataset.bankid); });
  try {
    const res = await api(`/api/admin/modules/${moduleId}`, { method:'PUT', body:JSON.stringify({ bankIds }) });
    if (res.success){
      showToast('分配成功','success');
      document.querySelector('.modal-overlay')?.remove();
      renderProductBankManager();
    } else { showToast(res.error||'保存失败','error'); }
  } catch(e){ showToast('网络错误','error'); }
}

async function downloadTemplate(){
  try {
    const url = API_BASE + '/api/admin/question-template?format=xlsx';
    const headers = {};
    if (state.authToken) headers['x-auth-token'] = state.authToken;
    const resp = await fetch(url, { headers });
    if (!resp.ok) { showToast('下载失败','error'); return; }
    const blob = await resp.blob();
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = '产品题库导入模板.xlsx';
    a.click();
    URL.revokeObjectURL(blobUrl);
    showToast('Excel模板已下载，请用Excel/WPS打开编辑','success');
  } catch(e){ showToast('下载失败','error'); }
}

function openImportProduct(){
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal fade-in" style="max-width:600px">
      <div class="modal-header">
        <span>导入产品题库</span>
        <span onclick="this.closest('.modal-overlay').remove()" style="cursor:pointer">✕</span>
      </div>
      <div class="modal-body">
        <div class="form-group">
          <label class="form-label">产品名称 *</label>
          <input class="form-input" id="npTitle" placeholder="如：诺瓦 COEX系列">
        </div>
        <div class="form-group">
          <label class="form-label">品牌</label>
          <select class="form-select" id="npBrand">
            <option value="诺瓦">诺瓦</option>
            <option value="嗨动">嗨动</option>
            <option value="新品">新品</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">上传Excel题库文件（.xlsx）*</label>
          <div style="margin-top:6px">
            <input type="file" id="npFile" accept=".xlsx,.xls" onchange="APP.handleNpFile(this)" style="display:block;width:100%;padding:8px;border:2px dashed #cbd5e1;border-radius:8px;cursor:pointer">
          </div>
          <div id="npFileInfo" style="margin-top:8px;font-size:12px;color:#64748b;display:none"></div>
        </div>
        <div style="border-top:1px solid #e2e8f0;margin:16px 0;padding-top:12px">
          <label class="form-label" style="color:#64748b">或者粘贴JSON数据（兼容旧格式）</label>
          <textarea class="form-textarea" id="npJson" rows="6" placeholder='粘贴JSON数组，格式：[{"type":"single","question":"题目","options":["A.xx","B.xx"],"answer":"A","points":5}]' style="margin-top:6px;font-size:12px"></textarea>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn btn-outline" onclick="this.closest('.modal-overlay').remove()">取消</button>
        <button class="btn btn-outline" onclick="APP.downloadTemplate()" style="margin-right:8px">下载模板</button>
        <button class="btn btn-primary" id="npImportBtn" onclick="APP.importNewProduct()">导入题库</button>
      </div>
    </div>`;
  mountModal(overlay);
}

function handleNpFile(input){
  const file = input.files[0];
  if (!file) return;
  const infoEl = $('#npFileInfo');
  const isExcel = file.name.endsWith('.xlsx') || file.name.endsWith('.xls');
  const isJson = file.name.endsWith('.json');
  
  if (isExcel) {
    if (infoEl) {
      infoEl.innerHTML = `已选择：<strong>${escapeHtml(file.name)}</strong>（${(file.size/1024).toFixed(1)} KB）`;
      infoEl.style.display = 'block';
    }
    const jsonEl = $('#npJson');
    if (jsonEl) jsonEl.value = '';
    return;
  }
  
  if (isJson) {
    const reader = new FileReader();
    reader.onload = function(e){
      try {
        const data = JSON.parse(e.target.result);
        let questions;
        if (Array.isArray(data)) questions = data;
        else if (data.questions && Array.isArray(data.questions)) questions = data.questions;
        else { showToast('JSON格式不正确','error'); return; }
        const el = $('#npJson');
        if (el) el.value = JSON.stringify(questions, null, 2);
        if (data.title && !$('#npTitle').value) $('#npTitle').value = data.title;
        if (data.brand) $('#npBrand').value = data.brand;
        if (infoEl) { infoEl.style.display = 'none'; }
      } catch(e){ showToast('文件解析失败，请检查JSON格式','error'); }
    };
    reader.readAsText(file);
    return;
  }
  
  showToast('请上传 .xlsx 或 .json 格式的文件','error');
}

async function importNewProduct(){
  const title = $('#npTitle').value.trim();
  const brand = $('#npBrand').value;
  const fileInput = $('#npFile');
  const jsonStr = $('#npJson').value.trim();
  
  if (!title){ showToast('请输入产品名称','error'); return; }
  
  const file = fileInput && fileInput.files && fileInput.files[0];
  const isExcel = file && (file.name.endsWith('.xlsx') || file.name.endsWith('.xls'));
  
  if (!isExcel && !jsonStr){ showToast('请上传Excel文件或粘贴JSON数据','error'); return; }
  
  try {
    let res;
    if (isExcel) {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('title', title);
      formData.append('brand', brand);
      const headers = {};
      if (state.authToken) headers['x-auth-token'] = state.authToken;
      const resp = await fetch(API_BASE + '/api/admin/new-products/import', {
        method: 'POST', headers, body: formData
      });
      res = await resp.json();
    } else {
      let questions;
      try { questions = JSON.parse(jsonStr); } catch(e){ showToast('JSON格式错误','error'); return; }
      if (!Array.isArray(questions) || questions.length === 0){ showToast('题目列表不能为空','error'); return; }
      res = await api('/api/admin/new-products/import', {
        method:'POST', body:JSON.stringify({ title, brand, jsonData: jsonStr })
      });
    }
    
    if (res.success){
      showToast(`题库"${title}"导入成功！${res.questionCount}道题`,'success');
      document.querySelector('.modal-overlay')?.remove();
      renderProductBankManager();
    } else { showToast(res.error||'导入失败','error'); }
  } catch(e){ showToast('网络错误','error'); }
}

async function deleteNewProduct(productId){
  if (!confirm('确定删除该产品题库？题库文件也会被删除！')) return;
  try {
    const res = await api(`/api/admin/new-products/${productId}`, { method:'DELETE' });
    if (res.success){
      showToast('已删除','success');
      renderProductBankManager();
    } else { showToast('删除失败','error'); }
  } catch(e){ showToast('删除失败','error'); }
}

// ===== 管理员面板（用户管理） =====
async function loadAdminUsers(signal){
  try {
    const [res, assignRes] = await Promise.all([
      api('/api/admin/users', { signal }),
      api('/api/admin/assignments', { signal })
    ]);
    if (signal && signal.aborted) return;
    if (res.success) state.adminUsers = res.users;
    if (assignRes.success) state.adminAssignments = assignRes.assignments;
  } catch(e){ if (!(e && e.name === 'AbortError')) console.error('load admin users error:', e); }
}

function renderAdmin(app){
  const tabs = ['users','assignments','audit'];
  const tabLabels = { users:'用户管理', assignments:'导师分配', audit:'审计日志' };

  app.innerHTML = `
    <div class="header">
      <div class="header-inner">
        <div class="nav-back" onclick="APP.goHome()">← 返回首页</div>
        <span style="font-size:14px;font-weight:600">超级管理员</span>
        <span style="font-size:13px;opacity:.9">${escapeHtml(state.currentUser.name)}</span>
      </div>
    </div>
    <div class="container">
      <div class="tabs">
        ${tabs.map(t => `<span class="tab${state.adminTab===t?' active':''}" onclick="APP.switchAdminTab('${t}')">${tabLabels[t]}</span>`).join('')}
      </div>
      <div id="adminContent"></div>
    </div>`;

  switch(state.adminTab){
    case 'users': renderAdminUsers(); break;
    case 'assignments': renderAdminAssignments(); break;
    case 'audit': renderMentorAudit('#adminContent'); break;
  }
}

function switchAdminTab(tab){ state.adminTab = tab; render(); }

function renderAdminUsers(){
  const users = state.adminUsers;
  let html = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;flex-wrap:wrap;gap:8px">
      <span style="font-size:14px;color:var(--text-sec)">共 ${users.length} 名用户</span>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn btn-sm btn-outline" onclick="APP.exportAllUsers()">⬇ 导出全部账号</button>
        <button class="btn btn-sm btn-outline" onclick="APP.resetAllUserPasswords()">🔄 一键重置全部密码</button>
        <button class="btn btn-sm btn-primary" onclick="APP.openCreateMentor()">+ 创建导师</button>
      </div>
    </div>`;

  if (users.length === 0){
    html += `<div class="empty-state"><div class="empty-state-text">暂无用户</div></div>`;
  } else {
    html += `<div class="table-wrap"><table class="table">
      <thead><tr><th>用户名</th><th>姓名</th><th>角色</th><th>导师</th><th>创建时间</th><th>操作</th></tr></thead>
      <tbody>${users.map(u => `
        <tr>
          <td><strong>${escapeHtml(u.username)}</strong>${u.duplicateName ? ` <span class="badge badge-warning" title="存在同名账号，登录时须用用户名区分">重名</span>` : ''}</td>
          <td>${escapeHtml(u.name)}</td>
          <td><span class="badge ${u.role==='admin'?'badge-danger':u.role==='mentor'?'badge-tech':'badge-success'}">${u.role==='admin'?'管理员':u.role==='mentor'?'导师':'学员'}</span></td>
          <td style="font-size:12px">${u.assignedMentor ? escapeHtml(u.assignedMentor) : '-'}</td>
          <td style="font-size:12px">${u.createdAt ? new Date(u.createdAt).toLocaleString('zh-CN') : '-'}</td>
          <td>
            ${u.username !== 'PC' ? `
              <button class="btn btn-sm btn-outline" onclick="APP.openUserEditModal('admin','${jsEscape(u.username)}','${jsEscape(u.name)}')">编辑</button>
              <button class="btn btn-sm btn-outline" onclick="APP.viewUserPassword('${jsEscape(u.username)}','${jsEscape(u.password||'')}')">🔑 查看密码</button>
              <button class="btn btn-sm btn-outline" onclick="APP.resetUserPassword('${jsEscape(u.username)}')">重置密码</button>
              <button class="btn btn-sm btn-danger" onclick="APP.deleteUser('${jsEscape(u.username)}')">删除</button>
            ` : '<span style="font-size:12px;color:var(--text-sec)">超级管理员</span>'}
          </td>
        </tr>`).join('')}</tbody>
    </table></div>`;
  }

  $('#adminContent').innerHTML = html;

  // 提示一键重置/导出的密码说明
  setTimeout(() => {
    const note = document.createElement('div');
    note.style.cssText = 'margin-top:12px;font-size:12px;color:var(--text-sec);line-height:1.6';
    note.innerHTML = `提示：密码为明文存储，仅超管可见。「一键重置全部密码」会把除超级管理员外的所有账号密码改为统一初始密码，便于统一照告知，学员登录后可自行修改。`;
    const wrap = document.querySelector('#adminContent');
    if (wrap && !wrap.querySelector('.pwd-note')) { note.className='pwd-note'; wrap.appendChild(note); }
  }, 0);
}

// ===== 管理端：查看/复制密码、导出、一键重置 =====
function viewUserPassword(username, password){
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal fade-in" style="max-width:440px">
      <div class="modal-header">
        <span>查看密码</span>
        <span onclick="this.closest('.modal-overlay').remove()" style="cursor:pointer">✕</span>
      </div>
      <div class="modal-body">
        <div class="form-group">
          <label class="form-label">用户名</label>
          <input class="form-input" value="${escapeHtml(username)}" readonly>
        </div>
        <div class="form-group">
          <label class="form-label">当前密码</label>
          <input class="form-input" id="viewPwdValue" value="${escapeHtml(password||'')}" readonly>
        </div>
        <div style="font-size:12px;color:var(--text-sec);line-height:1.6">
          可复制此密码告知用户；对方登录后可自行修改。&nbsp;
          （警告：明文密码请妥善保管，仅限内部使用）
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn btn-outline" onclick="this.closest('.modal-overlay').remove()">关闭</button>
        <button class="btn btn-primary" onclick="APP.copyUserPassword()">📋 复制密码</button>
      </div>
    </div>`;
  mountModal(overlay);
}
function copyUserPassword(){
  const el = $('#viewPwdValue');
  if (!el) return;
  const val = el.value || '';
  if (navigator.clipboard && navigator.clipboard.writeText){
    navigator.clipboard.writeText(val).then(() => showToast('密码已复制','success')).catch(() => fallbackCopy(val));
  } else fallbackCopy(val);
}
function fallbackCopy(val){
  try {
    const ta = document.createElement('textarea');
    ta.value = val; document.body.appendChild(ta); ta.select();
    document.execCommand('copy'); ta.remove();
    showToast('密码已复制','success');
  } catch(e){ showToast('复制失败，请手动复制','error'); }
}
async function exportAllUsers(){
  try {
    const headers = { };
    if (state.authToken) headers['x-auth-token'] = state.authToken;
    const resp = await fetch(API_BASE + '/api/admin/users/export', { headers });
    if (!resp.ok){
      const j = await resp.json().catch(() => ({}));
      showToast(j.error || '导出失败','error'); return;
    }
    const buf = await resp.arrayBuffer();
    const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `账号清单_${new Date().toISOString().slice(0,10)}.xlsx`;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 500);
    showToast('导出成功','success');
  } catch(e){ showToast('导出失败','error'); }
}
async function resetAllUserPasswords(){
  const newPwd = prompt('请输入要重置的统一密码（至少4位），所有非超管账号都将改为该密码：', '123456');
  if (!newPwd || newPwd.length < 4) return;
  if (!confirm(`确认将全部 ${state.adminUsers.filter(u=>u.username!=='PC').length} 名用户的密码重置为「${newPwd}」吗？`)) return;
  try {
    const r = await api('/api/admin/users/reset-all', { method:'POST', body:JSON.stringify({ newPassword: newPwd }) });
    if (r.success){ showToast(`已重置 ${r.resetCount} 名用户密码`,'success'); await loadAdminUsers(); renderAdminUsers(); }
    else showToast(r.error||'操作失败','error');
  } catch(e){ showToast('操作失败','error'); }
}

function openCreateMentor(){
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal fade-in" style="max-width:450px">
      <div class="modal-header">
        <span>创建导师账号</span>
        <span onclick="this.closest('.modal-overlay').remove()" style="cursor:pointer">✕</span>
      </div>
      <div class="modal-body">
        <div class="form-group">
          <label class="form-label">用户名</label>
          <input class="form-input" id="mentorUsername" placeholder="导师登录用户名">
        </div>
        <div class="form-group">
          <label class="form-label">姓名</label>
          <input class="form-input" id="mentorName" placeholder="导师真实姓名">
        </div>
        <div class="form-group">
          <label class="form-label">密码</label>
          <input class="form-input" id="mentorPassword" type="password" placeholder="至少4位">
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn btn-outline" onclick="this.closest('.modal-overlay').remove()">取消</button>
        <button class="btn btn-primary" onclick="APP.createMentor()">创建</button>
      </div>
    </div>`;
  mountModal(overlay);
}

async function createMentor(){
  const username = $('#mentorUsername').value.trim();
  const name = $('#mentorName').value.trim();
  const password = $('#mentorPassword').value;
  if (!username || !name || !password){ showToast('请填写所有字段','error'); return; }
  try {
    const res = await api('/api/admin/mentors', {
      method:'POST', body:JSON.stringify({ username, password, name })
    });
    if (res.success){
      showToast('导师创建成功','success');
      document.querySelector('.modal-overlay')?.remove();
      await loadAdminUsers();
      renderAdminUsers();
    } else { showToast(res.error||'创建失败','error'); }
  } catch(e){ showToast('网络错误','error'); }
}

async function resetUserPassword(username){
  const newPwd = prompt(`请输入 ${username} 的新密码（至少4位）：`);
  if (!newPwd || newPwd.length < 4) return;
  try {
    const res = await api(`/api/admin/users/${encodeURIComponent(username)}/reset-password`, {
      method:'PUT', body:JSON.stringify({ newPassword: newPwd })
    });
    if (res.success) showToast('密码已重置','success');
    else showToast(res.error||'操作失败','error');
  } catch(e){ showToast('操作失败','error'); }
}

// ===== 用户账号编辑（改名 / 重置密码，管理员或导师名下学员） =====
let currentEditName = '';

function openUserEditModal(scope, username, name){
  currentEditName = name;
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal fade-in" style="max-width:460px">
      <div class="modal-header">
        <span>${scope === 'admin' ? '编辑账号' : '编辑学员账号'}</span>
        <span onclick="this.closest('.modal-overlay').remove()" style="cursor:pointer">✕</span>
      </div>
      <div class="modal-body">
        <div style="font-size:12px;color:var(--text-sec);margin-bottom:12px;line-height:1.6">
          学员忘记登录名时，可改成好记的用户名并重置密码；历史答题成绩会自动跟随新账号，不会丢失。
          ${scope !== 'admin' ? '（仅能修改你自己名下的学员）' : ''}
        </div>
        <div class="form-group">
          <label class="form-label">登录用户名</label>
          <input class="form-input" id="editUsername" value="${escapeHtml(username)}" maxlength="20" placeholder="学员登录时使用的用户名">
        </div>
        <div class="form-group">
          <label class="form-label">姓名</label>
          <input class="form-input" id="editName" value="${escapeHtml(name)}" placeholder="显示在答题记录/排行榜上的姓名">
        </div>
        <div class="form-group">
          <label class="form-label">新密码（留空则不修改）</label>
          <input class="form-input" id="editPassword" type="password" placeholder="至少4位">
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn btn-outline" onclick="this.closest('.modal-overlay').remove()">取消</button>
        <button class="btn btn-primary" onclick="APP.saveUserEdit('${scope}','${jsEscape(username)}')">保存</button>
      </div>
    </div>`;
  mountModal(overlay);
}

async function saveUserEdit(scope, oldUsername){
  const newUsername = $('#editUsername').value.trim();
  const name = $('#editName').value.trim();
  const newPassword = $('#editPassword').value;
  if (!newUsername || !name){ showToast('用户名和姓名不能为空','error'); return; }
  if (newUsername === oldUsername && name === currentEditName && !newPassword){ showToast('没有需要修改的内容','error'); return; }
  const body = { newUsername, name };
  if (newPassword){
    if (newPassword.length < 4){ showToast('密码至少4位','error'); return; }
    body.newPassword = newPassword;
  }
  try {
    const path = scope === 'admin'
      ? `/api/admin/users/${encodeURIComponent(oldUsername)}`
      : `/api/mentor/students/${encodeURIComponent(oldUsername)}`;
    const res = await api(path, { method:'PUT', body:JSON.stringify(body) });
    if (res.success){
      document.querySelector('.modal-overlay')?.remove();
      let msg = '账号已更新';
      if (res.renamed) msg += `，新的登录用户名：${res.user.username}`;
      showToast(msg,'success');
      if (scope === 'admin'){
        await loadAdminUsers();
        renderAdminUsers();
      } else {
        await loadMentorAssignments();
        await syncAllRecords();
        renderMentorStudents();
      }
    } else { showToast(res.error || '操作失败','error'); }
  } catch(e){ showToast('操作失败','error'); }
}

async function resetMentorStudentPassword(username){
  const newPwd = prompt(`请输入学员 ${username} 的新密码（至少4位）：`);
  if (!newPwd || newPwd.length < 4) return;
  try {
    const res = await api(`/api/mentor/students/${encodeURIComponent(username)}`, {
      method:'PUT', body:JSON.stringify({ newPassword: newPwd })
    });
    if (res.success) showToast('密码已重置','success');
    else showToast(res.error||'操作失败','error');
  } catch(e){ showToast('操作失败','error'); }
}

async function deleteUser(username){
  if (!confirm(`确定删除用户 "${username}"？此操作不可恢复。`)) return;
  try {
    const res = await api(`/api/admin/users/${encodeURIComponent(username)}`, { method:'DELETE' });
    if (res.success){
      showToast('用户已删除','success');
      await loadAdminUsers();
      renderAdminUsers();
    } else { showToast(res.error||'删除失败','error'); }
  } catch(e){ showToast('删除失败','error'); }
}

function renderAdminAssignments(){
  const users = state.adminUsers;
  const mentors = users.filter(u => u.role === 'mentor');
  const students = users.filter(u => u.role === 'student');
  const assignments = state.adminAssignments;

  let html = `
    <div style="margin-bottom:16px;font-size:14px;color:var(--text-sec)">将学员分配给导师管理</div>`;

  for (const mentor of mentors){
    const currentAssign = assignments.find(a => a.mentor.username === mentor.username);
    const assignedStudents = currentAssign ? currentAssign.students.map(s => s.username) : [];

    html += `<div class="card" style="margin-bottom:12px">
      <div class="card-title">导师：${escapeHtml(mentor.name)} (${escapeHtml(mentor.username)})</div>
      <div style="font-size:13px;color:var(--text-sec);margin-bottom:8px">
        当前管理学员：${assignedStudents.length > 0 ? assignedStudents.map(s => {
          const u = users.find(u => u.username === s);
          return u ? u.name : s;
        }).join('、') : '无'}
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px">
        ${students.map(s => {
          const isAssigned = assignedStudents.includes(s.username);
          return `<span class="student-chip ${isAssigned ? 'selected' : ''}" id="chip_${mentor.username}_${s.username}" onclick="APP.toggleStudentChip('${mentor.username}','${s.username}')" style="display:inline-block;padding:4px 10px;border-radius:20px;font-size:12px;cursor:pointer;border:1px solid var(--border);transition:all .2s;${isAssigned ? 'background:var(--primary-light);border-color:var(--primary);color:var(--primary);font-weight:600' : ''}">
            ${escapeHtml(s.name)}
          </span>`;
        }).join('')}
      </div>
      <button class="btn btn-sm btn-primary" onclick="APP.saveAssignment('${mentor.username}')">保存分配</button>
    </div>`;
  }

  if (mentors.length === 0){
    html += `<div class="empty-state"><div class="empty-state-text">暂无导师，请先创建导师账号</div></div>`;
  }

  $('#adminContent').innerHTML = html;
}

// 临时选中学员
window._assignmentSelections = {};

function toggleStudentChip(mentorUsername, studentUsername){
  if (!window._assignmentSelections[mentorUsername]) window._assignmentSelections[mentorUsername] = new Set();
  const sel = window._assignmentSelections[mentorUsername];
  if (sel.has(studentUsername)) sel.delete(studentUsername);
  else sel.add(studentUsername);

  const chip = document.getElementById(`chip_${mentorUsername}_${studentUsername}`);
  if (chip){
    if (sel.has(studentUsername)){
      chip.style.background = 'var(--primary-light)';
      chip.style.borderColor = 'var(--primary)';
      chip.style.color = 'var(--primary)';
      chip.style.fontWeight = '600';
    } else {
      chip.style.background = '';
      chip.style.borderColor = 'var(--border)';
      chip.style.color = '';
      chip.style.fontWeight = '';
    }
  }
}

async function saveAssignment(mentorUsername){
  const sel = window._assignmentSelections[mentorUsername];
  if (!sel){ showToast('请选择学员','error'); return; }
  const studentUsernames = Array.from(sel);
  try {
    const res = await api('/api/admin/assign', {
      method:'POST', body:JSON.stringify({ mentorUsername, studentUsernames })
    });
    if (res.success){
      showToast('分配已保存','success');
      await loadAdminUsers();
      renderAdminAssignments();
    } else { showToast(res.error||'保存失败','error'); }
  } catch(e){ showToast('保存失败','error'); }
}

// ===== 恢复会话 =====
function restoreSession(){
  const token = localStorage.getItem('quiz_auth_token');
  const user = localStorage.getItem('quiz_current_user');
  handleUrlRouting();
  if (token && user){
    try {
      state.authToken = token;
      state.currentUser = JSON.parse(user);
      state.page = 'home';
      // 如果有 QR 目标，延迟执行跳转
      if (state._qrTarget) {
        setTimeout(() => executeQrTarget(), 100);
      }
    } catch(e){
      state.page = 'login';
    }
  }
}

// ================= 审计日志（登录记录 / 操作记录 / 账号-设备关系） =================
let auditView = { tab:'logins', logins:[], ops:[], identity:null, user:'', result:'', action:'' };
let _auditTimer = null;
const AUDIT_ROLE_LABELS = { admin:'超管', mentor:'导师', student:'学员' };

function auditRoleLabel(r){ return AUDIT_ROLE_LABELS[r] || (r ? r : '未知'); }
function auditTime(ts){ return ts ? new Date(ts).toLocaleString('zh-CN', { hour12:false }) : '-'; }
function auditDevice(d){ return d && d !== 'unknown-device' ? d : '-'; }
function auditDebounced(fn){ clearTimeout(_auditTimer); _auditTimer = setTimeout(fn, 350); }

function renderMentorAudit(containerSel){
  const isAdmin = state.currentUser.role === 'admin';
  const v = auditView;
  const sel = containerSel || v.container || '#mentorContent';
  v.container = sel;
  const root = $(sel);
  root.innerHTML = `
    <div style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap;align-items:center">
      <button class="btn btn-sm ${v.tab==='logins'?'btn-primary':'btn-outline'}" onclick="APP.switchAuditTab('logins')">登录记录</button>
      <button class="btn btn-sm ${v.tab==='ops'?'btn-primary':'btn-outline'}" onclick="APP.switchAuditTab('ops')">操作记录</button>
      <button class="btn btn-sm ${v.tab==='identity'?'btn-primary':'btn-outline'}" onclick="APP.switchAuditTab('identity')">账号-设备关系</button>
      <span style="font-size:12px;color:var(--text-sec);margin-left:auto">
        ${isAdmin ? '超管视角：可查看全部记录（含超管自己）' : '导师视角：可查看除超管外的全部记录'}
      </span>
    </div>
    <div id="auditFilters"></div>
    <div id="auditBody"><div class="empty-state"><div class="empty-state-text">加载中...</div></div></div>`;

  const filters = $('#auditFilters');
  if (v.tab === 'identity'){
    filters.innerHTML = '';
  } else if (v.tab === 'logins'){
    filters.innerHTML = `
      <div style="display:flex;gap:8px;margin-bottom:14px;flex-wrap:wrap;align-items:center">
        <input class="form-input" id="auditUserInput" placeholder="🔍 账号 / 姓名 / IP" style="width:220px;padding:6px 10px;font-size:13px" value="${escapeHtml(v.user)}">
        <select class="form-input" id="auditResultSel" style="width:130px;padding:6px 10px;font-size:13px">
          <option value="">全部结果</option>
          <option value="ok"${v.result==='ok'?' selected':''}>登录成功</option>
          <option value="fail"${v.result==='fail'?' selected':''}>登录失败</option>
        </select>
      </div>`;
    bindAuditFilters('logins');
  } else {
    filters.innerHTML = `
      <div style="display:flex;gap:8px;margin-bottom:14px;flex-wrap:wrap;align-items:center">
        <input class="form-input" id="auditUserInput" placeholder="🔍 操作人账号 / 姓名" style="width:200px;padding:6px 10px;font-size:13px" value="${escapeHtml(v.user)}">
        <input class="form-input" id="auditActionInput" placeholder="按操作类型筛选（如：题库、评分）" style="width:240px;padding:6px 10px;font-size:13px" value="${escapeHtml(v.action)}">
      </div>`;
    bindAuditFilters('ops');
  }

  if (v.tab === 'logins') loadAuditLogins();
  else if (v.tab === 'ops') loadAuditOps();
  else loadAuditIdentity();
}

function bindAuditFilters(tab){
  if (tab === 'logins'){
    bindSearchInput($('#auditUserInput'), v => { auditView.user = v; auditDebounced(loadAuditLogins); });
    const sel = $('#auditResultSel');
    if (sel) sel.onchange = () => { auditView.result = sel.value; loadAuditLogins(); };
  } else {
    bindSearchInput($('#auditUserInput'), v => { auditView.user = v; auditDebounced(loadAuditOps); });
    bindSearchInput($('#auditActionInput'), v => { auditView.action = v; auditDebounced(loadAuditOps); });
  }
}

function switchAuditTab(tab){
  auditView.tab = tab;
  renderMentorAudit();
}

async function loadAuditLogins(){
  const body = $('#auditBody');
  if (!body) return;
  const params = new URLSearchParams();
  if (auditView.user) params.set('user', auditView.user);
  if (auditView.result) params.set('result', auditView.result);
  params.set('limit', '300');
  let res;
  try { res = await api('/api/audit/logins?' + params.toString()); }
  catch(e){ if ($('#auditBody')) $('#auditBody').innerHTML = `<div class="empty-state"><div class="empty-state-text">加载失败</div></div>`; return; }
  if (!$('#auditBody')) return;
  if (!res || !res.success) { $('#auditBody').innerHTML = `<div class="empty-state"><div class="empty-state-text">${escapeHtml((res&&res.error)||'加载失败')}</div></div>`; return; }
  auditView.logins = res.items || [];
  renderAuditLoginsTable(res.total || 0);
}

function renderAuditLoginsTable(total){
  const items = auditView.logins;
  let html = `<div style="font-size:13px;color:var(--text-sec);margin-bottom:10px">共 ${total} 条记录，显示最近 ${items.length} 条</div>`;
  if (!items.length){
    html += `<div class="empty-state"><div class="empty-state-text">暂无登录记录</div></div>`;
  } else {
    html += `<div class="table-wrap"><table class="table">
      <thead><tr><th>时间</th><th>输入账号</th><th>姓名</th><th>角色</th><th>结果</th><th>原因</th><th>IP</th><th>设备</th><th>浏览器</th></tr></thead>
      <tbody>${items.map(e => `<tr>
        <td style="font-size:12px;white-space:nowrap">${auditTime(e.t)}</td>
        <td>${escapeHtml(e.username || '-')}</td>
        <td>${escapeHtml(e.name || '-')}</td>
        <td style="font-size:12px">${auditRoleLabel(e.role)}</td>
        <td>${e.result === 'ok' ? '<span class="badge badge-success">成功</span>' : '<span class="badge badge-danger">失败</span>'}</td>
        <td style="font-size:12px;color:var(--text-sec)">${escapeHtml(e.reason || '-')}</td>
        <td style="font-size:12px">${escapeHtml(e.ip || '-')}</td>
        <td style="font-size:11px;color:var(--text-sec)" title="${escapeHtml(e.deviceId || '')}">${escapeHtml(auditDevice(e.deviceId))}</td>
        <td style="font-size:11px;color:var(--text-sec);max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${escapeHtml(e.ua || '')}">${escapeHtml(e.ua || '-')}</td>
      </tr>`).join('')}</tbody>
    </table></div>`;
  }
  $('#auditBody').innerHTML = html;
}

async function loadAuditOps(){
  const body = $('#auditBody');
  if (!body) return;
  const params = new URLSearchParams();
  if (auditView.user) params.set('user', auditView.user);
  if (auditView.action) params.set('action', auditView.action);
  params.set('limit', '300');
  let res;
  try { res = await api('/api/audit/ops?' + params.toString()); }
  catch(e){ if ($('#auditBody')) $('#auditBody').innerHTML = `<div class="empty-state"><div class="empty-state-text">加载失败</div></div>`; return; }
  if (!$('#auditBody')) return;
  if (!res || !res.success) { $('#auditBody').innerHTML = `<div class="empty-state"><div class="empty-state-text">${escapeHtml((res&&res.error)||'加载失败')}</div></div>`; return; }
  auditView.ops = res.items || [];
  renderAuditOpsTable(res.total || 0);
}

function renderAuditOpsTable(total){
  const items = auditView.ops;
  let html = `<div style="font-size:13px;color:var(--text-sec);margin-bottom:10px">共 ${total} 条记录，显示最近 ${items.length} 条</div>`;
  if (!items.length){
    html += `<div class="empty-state"><div class="empty-state-text">暂无操作记录</div></div>`;
  } else {
    html += `<div class="table-wrap"><table class="table">
      <thead><tr><th>时间</th><th>操作人</th><th>角色</th><th>操作</th><th>对象</th><th>结果</th><th>耗时</th><th>IP</th><th>设备</th></tr></thead>
      <tbody>${items.map(e => `<tr>
        <td style="font-size:12px;white-space:nowrap">${auditTime(e.t)}</td>
        <td>${escapeHtml(e.name || e.uid || '-')}</td>
        <td style="font-size:12px">${auditRoleLabel(e.role)}</td>
        <td>${escapeHtml(e.action || '-')}</td>
        <td style="font-size:12px;max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${escapeHtml(e.target || '')}">${escapeHtml(e.target || '-')}</td>
        <td style="font-size:12px">${e.result === 'ok' ? '<span class="badge badge-success">成功</span>' : `<span class="badge badge-danger">${escapeHtml(e.result || '失败')}</span>`}</td>
        <td style="font-size:12px;color:var(--text-sec)">${e.ms ? e.ms + 'ms' : '-'}</td>
        <td style="font-size:12px">${escapeHtml(e.ip || '-')}</td>
        <td style="font-size:11px;color:var(--text-sec)" title="${escapeHtml(e.deviceId || '')}">${escapeHtml(auditDevice(e.deviceId))}</td>
      </tr>`).join('')}</tbody>
    </table></div>`;
  }
  $('#auditBody').innerHTML = html;
}

async function loadAuditIdentity(){
  const body = $('#auditBody');
  if (!body) return;
  let res;
  try { res = await api('/api/audit/identity?limit=1'); }
  catch(e){ if ($('#auditBody')) $('#auditBody').innerHTML = `<div class="empty-state"><div class="empty-state-text">加载失败</div></div>`; return; }
  if (!$('#auditBody')) return;
  if (!res || !res.success) { $('#auditBody').innerHTML = `<div class="empty-state"><div class="empty-state-text">${escapeHtml((res&&res.error)||'加载失败')}</div></div>`; return; }
  auditView.identity = res;
  renderAuditIdentity(res);
}

function renderAuditIdentity(res){
  const byDevice = res.byDevice || [];
  const byIp = res.byIp || [];

  const deviceRows = byDevice.filter(d => d.accountCount > 1);
  const ipRows = byIp.filter(d => d.accountCount > 1);

  let html = `
    <div class="card" style="margin-bottom:16px">
      <div class="card-title">同一台设备登录过多个账号（${deviceRows.length} 组）</div>
      <div style="font-size:12px;color:var(--text-sec);margin-bottom:10px">重点排查：正常学员只会用自己设备登录自己的账号。出现 2 个及以上账号即需核实。</div>`;
  if (!deviceRows.length){
    html += `<div class="empty-state"><div class="empty-state-text">未发现同设备多账号</div></div>`;
  } else {
    html += `<div class="table-wrap"><table class="table">
      <thead><tr><th>设备</th><th>账号数</th><th>涉及账号</th><th>登录IP</th><th>登录次数</th><th>操作次数</th><th>失败次数</th><th>最近活动</th></tr></thead>
      <tbody>${deviceRows.map(d => `<tr>
        <td style="font-size:11px" title="${escapeHtml(d.key)}">${escapeHtml(auditDevice(d.key))}</td>
        <td><strong style="color:var(--danger)">${d.accountCount}</strong></td>
        <td style="font-size:12px">${escapeHtml(d.accounts.join('、'))}</td>
        <td style="font-size:12px">${escapeHtml(d.ips.join('、') || '-')}</td>
        <td>${d.logins}</td>
        <td>${d.ops}</td>
        <td>${d.fails}</td>
        <td style="font-size:12px;white-space:nowrap">${auditTime(d.lastSeen)}</td>
      </tr>`).join('')}</tbody>
    </table></div>`;
  }
  html += `</div>`;

  html += `
    <div class="card">
      <div class="card-title">同一 IP 登录过多个账号（${ipRows.length} 组）</div>
      <div style="font-size:12px;color:var(--text-sec);margin-bottom:10px">同一公网 IP 可能是一个办公室的多人，也可能是一人换号，需结合设备维度一起看。</div>`;
  if (!ipRows.length){
    html += `<div class="empty-state"><div class="empty-state-text">未发现同 IP 多账号</div></div>`;
  } else {
    html += `<div class="table-wrap"><table class="table">
      <thead><tr><th>IP</th><th>账号数</th><th>涉及账号</th><th>设备数</th><th>登录次数</th><th>操作次数</th><th>失败次数</th><th>最近活动</th></tr></thead>
      <tbody>${ipRows.map(d => `<tr>
        <td style="font-size:12px">${escapeHtml(d.key)}</td>
        <td><strong style="color:${d.accountCount > 2 ? 'var(--danger)' : 'var(--warning)'}">${d.accountCount}</strong></td>
        <td style="font-size:12px">${escapeHtml(d.accounts.join('、'))}</td>
        <td>${d.devices.length}</td>
        <td>${d.logins}</td>
        <td>${d.ops}</td>
        <td>${d.fails}</td>
        <td style="font-size:12px;white-space:nowrap">${auditTime(d.lastSeen)}</td>
      </tr>`).join('')}</tbody>
    </table></div>`;
  }
  html += `</div>`;

  $('#auditBody').innerHTML = html;
}

// ===== 暴露 API =====
window.APP = {
  // Auth
  switchAuthTab, doLogin, doRegister, logout,
  // Navigation
  goHome, enterPanel, enterNewProduct, backToPanel, retryExam,
  viewMyRecords, viewRecordDetailById,
  // Quiz
  startExam, confirmExitQuiz, confirmSubmit,
  // Mentor
  goMentor, goAdmin, switchMentorTab, switchAdminTab,
  filterMentorPanel, setScoringFilter,
  viewRecordDetail, openScoringDetail, saveMentorScore, resetMentorScore, rescoreAi,
  deleteRecord, clearAllRecords, exportRecords,
  // 学员管理（导师自主分配）
  toggleMentorStudentChip, saveMentorAssignment, resetMentorSelection,
  // 用户账号编辑（改名/重置密码）
  openUserEditModal, saveUserEdit, resetMentorStudentPassword,
  // 用户自助改密
  openChangePassModal,
  // Question Bank
  renderMentorQuestionBank, filterQBankPanel, searchQBank,
  openExportQuestionBank, doExportQuestionBank,
  openEditQuestion, saveEditQuestion, openAddQuestion, saveAddQuestion, deleteQuestion,
  // Weak Areas
  renderMentorWeakAreas, viewStudentWeakDetail,
  // 审计日志
  renderMentorAudit, switchAuditTab, loadAuditLogins, loadAuditOps, loadAuditIdentity,
  // New Products → Product Bank Manager
  renderProductBankManager, downloadTemplate, openImportProduct, handleNpFile, importNewProduct, deleteNewProduct,
  openAddModule, createModule, deleteModule, openAssignBanks, saveAssignBanks,
  // Admin
  openCreateMentor, createMentor, resetUserPassword, deleteUser,
  toggleStudentChip, saveAssignment,
  // Admin 账号/密码管理
  viewUserPassword, copyUserPassword, exportAllUsers, resetAllUserPasswords,
  // QR Code
  showQRModal, showToast,
  // Leaderboard
  openLeaderboard, switchLbPanel,
  // 导师面板
  refreshMentorData,
  // 场景化赋能专项
  renderScenePanel, updateSceneTask, openSceneStudentsModal,
  openDefenseListModal, openSceneDefenseModal, deleteSceneDefense, openSceneScoring,
  // Render
  render
};

// ================= 场景化赋能专项 · 前端 =================
let sceneCache = null;
let sceneDefenseMeta = null;
let sceneDefenseRecords = [];

// 通用场景弹窗
function sceneModal(html, onAction){
  const overlay = document.createElement('div');
  overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:9999;display:flex;align-items:center;justify-content:center;overflow:auto;padding:20px;';
  overlay.innerHTML = '<div style="background:#fff;border-radius:12px;max-width:660px;width:100%;max-height:88vh;overflow:auto;padding:22px 24px;box-shadow:0 10px 40px rgba(0,0,0,.25);">' + html + '</div>';
  overlay.setAttribute('data-app-modal', '1');
  overlay.addEventListener('click', (e) => {
    if(e.target === overlay){ overlay.remove(); return; }
    const act = e.target.getAttribute && e.target.getAttribute('data-act');
    if(act === 'close' || act === 'cancel'){ overlay.remove(); return; }
    if(act && onAction){ onAction(act, overlay, e); }
  });
  mountModal(overlay);
  return overlay;
}
function sceneOverlayBar(title, hint){
  return '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">' +
    '<h3 style="margin:0;font-size:18px;color:#1f2937;">' + title + '</h3>' +
    '<button data-act="close" style="padding:6px 12px;border:1px solid #d1d5db;background:#fff;color:#4b5563;border-radius:8px;cursor:pointer;font-size:13px;">✕ 关闭</button>' +
    '</div>' + (hint ? '<p style="margin:0 0 12px;font-size:12px;color:#9ca3af;">' + hint + '</p>' : '');
}

// 场景化：从专项页直接进入「评分管理」，用于给考试主观题二次评分
async function openSceneScoring(){
  const nav = beginNavigation();
  state.page = 'mentor';
  state.mentorTab = 'scoring';
  render();
  try {
    await syncAllRecords(nav.signal);
  } finally {
    if (!navStale(nav)) render();
  }
}

// ===== 音频场景专项面板（10 场闯关） =====
async function renderAudioPanel(app){
  const user = state.currentUser;
  const isManager = (user.role === 'mentor' || user.role === 'admin');
  const exams = state.exams || [];
  const baseUrl = getBaseUrl();

  let st = state.audioStatus;
  if (!st || !st.exams){
    try{ const r = await api('/api/audio/status'); if (r && r.success){ st = r; state.audioStatus = r; } }catch(e){ console.error('audio status:', e); }
  }
  const statusMap = {};
  if (st) for (const s of (st.exams || [])) statusMap[s.id] = s;
  const examsView = exams.map(e => {
    const s = statusMap[e.id];
    return s ? { ...e, _locked: !s.unlocked, _status: s.status, _pending: s.pending, _bestScore: s.bestScore } : e;
  });
  // 导师/管理员：不受闯关锁限制，可任意查看/预览每一场试卷（预览不产生答题记录）
  if (isManager) examsView.forEach(e => { e._locked = false; e._blocked = false; });
  const passedCount = ((st && st.exams) || []).filter(x => x.qualified).length;

  const header = `
    <div class="header">
      <div class="header-inner">
        <div>
          <div class="nav-back" onclick="APP.goHome()">← 返回首页</div>
          <h1 style="margin-top:4px">🎧 音频场景专项</h1>
        </div>
        <div style="display:flex;align-items:center;gap:8px">
          <button class="qr-btn qr-btn-white" onclick="APP.showQRModal('音频场景专项','${baseUrl}?panel=audio','扫码直接进入音频场景专项考核')" title="扫码分享此模块">📱</button>
          <span style="font-size:13px;opacity:.9">${escapeHtml(user.name)}</span>
          <button class="btn btn-outline btn-sm" style="color:#fff;border-color:rgba(255,255,255,.3);margin-left:8px" onclick="APP.goHome()">返回</button>
        </div>
      </div>
    </div>`;

  const totalHtml = (st && st.totalScore !== null && st.totalScore !== undefined) ? `
    <div style="background:#f5f3ff;border:1px solid #ddd6fe;border-radius:10px;padding:12px 16px;margin-bottom:14px">
      <div style="font-weight:700;color:#6d28d9">🏆 专项总评：${st.totalScore} 分 · ${st.totalLevel}</div>
      <div style="font-size:12px;color:var(--text-sec);margin-top:4px">总评 = 前 9 场平均分 × 70% + 第 10 场 × 30%</div>
    </div>` : '';

  const stageOf = e => (statusMap[e.id] && statusMap[e.id].stage) || e.stage || 0;
  const groups = [
    { title:'📘 第 1-6 场 · 基础与设备模块（每场 27 题）', list: examsView.filter(e => stageOf(e) >= 1 && stageOf(e) <= 6) },
    { title:'🧩 第 7-9 场 · 进阶模块（每场 23 题）', list: examsView.filter(e => stageOf(e) >= 7 && stageOf(e) <= 9) },
    { title:'🏁 第 10 场 · 综合模块（38 题）', list: examsView.filter(e => stageOf(e) >= 10) }
  ];
  let sections = '';
  for (const g of groups){
    if (g.list.length === 0) continue;
    sections += `<div class="brand-section"><div class="brand-title">${g.title}</div>${renderExamList(g.list)}</div>`;
  }

  let html = `
    ${header}
    <div class="container">
      ${reminderBanner(false)}
      <div style="background:#ede9fe;border:1px solid #c4b5fd;border-radius:10px;padding:12px 16px;margin-bottom:14px">
        <div style="font-weight:700;color:#6d28d9;margin-bottom:4px">🎧 嗨动音频产品线上知识考核 · 10 场递进式闯关</div>
        <div style="font-size:13px;color:#5b21b6;line-height:1.7">
          共 10 场，每场满分 100 分、通过线 <b>80 分</b>；上一场达到 80 分且主观题完成导师评分后，才解锁下一场。<br>
          总评 = 前 9 场平均分 × 70% + 第 10 场 × 30% ｜ 等级：90 分及以上优秀、80-89 合格、80 分以下待提升。
        </div>
      </div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px">
        <span class="badge badge-audio">已通过 ${passedCount} / 10 场</span>
        <span class="badge badge-audio">通过线 80 分</span>
        <span class="badge badge-audio">简答题需导师二次评分</span>
      </div>
      ${totalHtml}
      ${sections}
      <div style="text-align:center;margin-top:20px;color:var(--text-sec);font-size:13px">
        ${isManager
          ? '导师/管理员：点击任意一场即按正常流程发卷（题干不含答案，与学员一致）；中途退出不产生记录，答案与解析请到「题库管理」查看'
          : `每场最多 ${MAX_ATTEMPTS} 次尝试机会 · 每次答题题目与选项顺序随机打乱 · 上一场未通过前下一场保持锁定`}
      </div>
      ${isManager ? `<div style="text-align:center;margin-top:14px"><button class="btn btn-outline" onclick="APP.openSceneScoring()">📝 进入主观题评分管理</button></div>` : ''}
    </div>`;
  app.innerHTML = html;

  $$('.exam-item:not(.blocked)').forEach(el => {
    el.addEventListener('click', () => startExam(el.dataset.examId));
  });
}

// ===== 液晶板块深度专项面板（3 场闯关） =====
async function renderLcdPanel(app){
  const user = state.currentUser;
  const isManager = (user.role === 'mentor' || user.role === 'admin');
  const exams = state.exams || [];
  const baseUrl = getBaseUrl();

  let st = state.lcdStatus;
  if (!st || !st.exams){
    try{ const r = await api('/api/lcd/status'); if (r && r.success){ st = r; state.lcdStatus = r; } }catch(e){ console.error('lcd status:', e); }
  }
  const statusMap = {};
  if (st) for (const s of (st.exams || [])) statusMap[s.id] = s;
  const examsView = exams.map(e => {
    const s = statusMap[e.id];
    return s ? { ...e, _locked: !s.unlocked, _status: s.status, _pending: s.pending, _bestScore: s.bestScore } : e;
  });
  // 导师/管理员不受闯关锁限制，可逐场检查试卷（不产生答题记录）
  if (isManager) examsView.forEach(e => { e._locked = false; e._blocked = false; });
  const passedCount = ((st && st.exams) || []).filter(x => x.qualified).length;
  const allPassed = !!(st && st.allPassed);

  const header = `
    <div class="header">
      <div class="header-inner">
        <div>
          <div class="nav-back" onclick="APP.goHome()">← 返回首页</div>
          <h1 style="margin-top:4px">📺 液晶板块深度专项考核</h1>
        </div>
        <div style="display:flex;align-items:center;gap:8px">
          <button class="qr-btn qr-btn-white" onclick="APP.showQRModal('液晶板块深度专项考核','${baseUrl}?panel=lcd','扫码直接进入液晶板块深度专项考核')" title="扫码分享此模块">📱</button>
          <span style="font-size:13px;opacity:.9">${escapeHtml(user.name)}</span>
          <button class="btn btn-outline btn-sm" style="color:#fff;border-color:rgba(255,255,255,.3);margin-left:8px" onclick="APP.goHome()">返回</button>
        </div>
      </div>
    </div>`;

  const sections = renderExamList(examsView);

  let html = `
    ${header}
    <div class="container">
      ${reminderBanner(false)}
      <div style="background:#ecfeff;border:1px solid #a5f3fc;border-radius:10px;padding:12px 16px;margin-bottom:14px">
        <div style="font-weight:700;color:#0e7490;margin-bottom:4px">📺 液晶板块深度培训 · 1-3 讲专项闯关</div>
        <div style="font-size:13px;color:#155e75;line-height:1.7">
          共 3 场，分别对应第 1-3 讲；每场 24 题、满分 <b>100 分</b>、通过线 <b>90 分</b>。上一场达到 90 分并完成 AI 评分后，自动解锁下一场。<br>
          每场仅 1 道简答题（20 分），由 AI 依据课程资料与评分细则自动评分并给出评分/扣分依据，导师可二次审核调整。
        </div>
      </div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px">
        <span class="badge badge-lcd">已通过 ${passedCount} / 3 场</span>
        <span class="badge badge-lcd">通过线 90 分</span>
        <span class="badge badge-lcd">简答题 AI 评分 + 导师复核</span>
        ${allPassed ? '<span class="badge badge-success">✓ 三讲全部通过</span>' : ''}
      </div>
      ${sections}
      <div style="text-align:center;margin-top:20px;color:var(--text-sec);font-size:13px">
        ${isManager
          ? '导师/管理员：点击任意一场即按正常流程发卷（题干不含答案，与学员一致）；答案解析请到「题库管理」查看'
          : `每场最多 ${MAX_ATTEMPTS} 次尝试机会 · 题目与选项顺序随机打乱 · 上一场未通过前下一场保持锁定`}
      </div>
      ${isManager ? `<div style="text-align:center;margin-top:14px"><button class="btn btn-outline" onclick="APP.openSceneScoring()">📝 进入主观题评分管理</button></div>` : ''}
    </div>`;
  app.innerHTML = html;

  $$('.exam-item:not(.blocked)').forEach(el => {
    el.addEventListener('click', () => startExam(el.dataset.examId));
  });
}

async function renderScenePanel(app){
  const user = state.currentUser;
  const isManager = (user.role === 'mentor' || user.role === 'admin');
  const exams = state.exams || [];
  const baseUrl = getBaseUrl();

  // 学员端：拉取闯关状态，注入「未解锁 / 待评分 / 已通过」
  let sceneStatus = null;
  if (!isManager){
    try{
      const r = await api('/api/scene/status');
      if (r && r.success) sceneStatus = r;
    }catch(e){ console.error('scene status:', e); }
  }
  const statusMap = {};
  if (sceneStatus) for (const s of (sceneStatus.exams || [])) statusMap[s.id] = s;
  const examsView = exams.map(e => {
    const s = statusMap[e.id];
    return s ? { ...e, _locked: !s.unlocked, _status: s.status, _qualified: s.qualified, _pending: s.pending, _bestScore: s.bestScore } : e;
  });

  let ov = null;
  if(isManager){
    try{
      const r = await api('/api/scene/overview');
      if(r && r.success){ ov = r; sceneCache = r; }
    }catch(e){ console.error('scene overview:', e); }
  }

  const header = `
    <div class="header">
      <div class="header-inner">
        <div>
          <div class="nav-back" onclick="APP.goHome()">← 返回首页</div>
          <h1 style="margin-top:4px">🎯 场景化赋能专项</h1>
        </div>
        <div style="display:flex;align-items:center;gap:8px">
          <button class="qr-btn qr-btn-white" onclick="APP.showQRModal('场景化赋能专项','${baseUrl}?panel=scene','扫码直接进入场景化赋能专项考核')" title="扫码分享此模块">📱</button>
          <span style="font-size:13px;opacity:.9">${escapeHtml(user.name)}</span>
          <button class="btn btn-outline btn-sm" style="color:#fff;border-color:rgba(255,255,255,.3);margin-left:8px" onclick="APP.goHome()">返回</button>
        </div>
      </div>
    </div>`;

  let body = '';
  if(isManager && ov){
    const rate = ov.totalCount ? Math.round(ov.doneCount / ov.totalCount * 100) : 0;
    body += `
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:16px">
        <div style="background:#fff;border:1px solid #e5e7eb;border-radius:10px;padding:14px;text-align:center"><div style="font-size:12px;color:#9ca3af;">已完成任务卡</div><div style="font-size:22px;font-weight:800;color:#16a34a;margin-top:4px;">${ov.doneCount} / ${ov.totalCount}</div></div>
        <div style="background:#fff;border:1px solid #e5e7eb;border-radius:10px;padding:14px;text-align:center"><div style="font-size:12px;color:#9ca3af;">进行中</div><div style="font-size:22px;font-weight:800;color:#f59e0b;margin-top:4px;">${ov.doingCount}</div></div>
        <div style="background:#fff;border:1px solid #e5e7eb;border-radius:10px;padding:14px;text-align:center"><div style="font-size:12px;color:#9ca3af;">延期</div><div style="font-size:22px;font-weight:800;color:#dc2626;margin-top:4px;">${ov.delayedCount}</div></div>
        <div style="background:#fff;border:1px solid #e5e7eb;border-radius:10px;padding:14px;text-align:center"><div style="font-size:12px;color:#9ca3af;">完成率</div><div style="font-size:22px;font-weight:800;color:#2563eb;margin-top:4px;">${rate}%</div></div>
      </div>
      <div style="display:flex;gap:10px;margin-bottom:14px">
        <button class="btn btn-outline btn-sm" onclick="APP.openSceneStudentsModal()">👥 纳入 / 移除学员</button>
        <button class="btn btn-outline btn-sm" onclick="APP.openDefenseListModal()">🎤 结业答辩评分</button>
        <button class="btn btn-outline btn-sm" onclick="APP.openSceneScoring()">📝 考试主观题评分</button>
      </div>
      <div class="week-section"><div class="week-title">🎯 培训推进区（8周 · 14张任务卡）</div>${sceneWeekGroup(ov.tasks, ov.canEdit)}</div>
      ${sceneScoreTable(ov)}
    `;
  } else if(!isManager){
    const passedCount = sceneStatus ? sceneStatus.exams.filter(e => e.qualified).length : 0;
    body += `<div style="background:#f8fafc;border:1px dashed #cbd5e1;border-radius:10px;padding:14px 16px;margin-bottom:16px;font-size:13px;color:#64748b">
      本专项为场景化培训考核：按顺序完成 <b>5 场闯关式固定卷</b>（阶段测一 → 二 → 三 → 四 → 结业综合）。
      每场满分 100、统一通过线 <b>80 分</b>；客观题提交后需导师完成主观题评分才算通过，
      <b>上一场通过后才解锁下一场</b>。每卷最高可答 ${MAX_ATTEMPTS} 次。
      ${sceneStatus ? `<div style="margin-top:6px;color:#2563eb;font-weight:700">当前闯关进度：${passedCount} / 5</div>` : ''}
    </div>`;
  }

  body += `<div class="week-section"><div class="week-title">📝 五场闯关式考核（按顺序解锁）</div>${renderExamList(examsView)}</div>`;

  if(isManager && !ov){
    body += `<div style="color:var(--danger);font-size:13px;margin-top:8px">⚠️ 专项数据加载失败，仅展示考试列表。</div>`;
  }

  const footer = `<div style="text-align:center;margin-top:20px;color:var(--text-sec);font-size:13px">
    每套闯关卷最多 ${MAX_ATTEMPTS} 次尝试机会 · 五场统一通过线 80 分 · 主观题需导师评分，通过后解锁下一场
  </div>`;

  app.innerHTML = header + `<div class="container">${reminderBanner(false)}${body}${footer}</div>`;

  $$('.exam-item:not(.blocked)').forEach(el => { el.addEventListener('click', () => { startExam(el.dataset.examId); }); });
  $$('.scene-task-status').forEach(sel => { sel.addEventListener('change', () => { APP.updateSceneTask(sel.dataset.id, sel.value); }); });
}

function sceneTaskRow(t, canEdit){
  const statuses = ['未开始', '进行中', '已完成', '延期'];
  const colorMap = { '未开始':'#9ca3af', '进行中':'#f59e0b', '已完成':'#16a34a', '延期':'#dc2626' };
  const sel = canEdit
    ? `<select class="scene-task-status" data-id="${t.id}" style="padding:5px 8px;border:1px solid #d1d5db;border-radius:6px;font-size:13px;cursor:pointer;background:#fff;">${statuses.map(s => `<option value="${s}" ${t.status===s?'selected':''}>${s}</option>`).join('')}</select>`
    : `<span style="font-size:12px;font-weight:700;color:${colorMap[t.status]||'#9ca3af'}">● ${t.status}</span>`;
  return `<div style="display:flex;align-items:center;gap:12px;padding:10px 12px;border:1px solid #eef2f7;border-radius:8px;margin-bottom:8px;background:#fff">
    <span style="font-size:20px;flex-shrink:0">🃏</span>
    <div style="flex:1;min-width:0">
      <div style="font-size:14px;font-weight:600;color:#1f2937;">${escapeHtml(t.id)} · ${escapeHtml(t.name)}</div>
      <div style="font-size:12px;color:#9ca3af;margin-top:2px">📚 ${escapeHtml(t.material)}</div>
      <div style="font-size:12px;color:#6b7280;margin-top:2px">实操：${escapeHtml(t.practice)} · 交付：${escapeHtml(t.deliverable)}</div>
    </div>
    <div style="flex-shrink:0">${sel}</div>
  </div>`;
}
function sceneWeekGroup(tasks, canEdit){
  const weeks = [1,2,3,4,5,6,7,8];
  let out = '';
  for(const w of weeks){
    const wt = tasks.filter(t => t.week === w);
    if(wt.length === 0) continue;
    const done = wt.filter(t => t.status === '已完成').length;
    out += `<div style="padding:10px 12px;background:linear-gradient(90deg,#eff6ff,#f8fafc);border-radius:8px 8px 0 0;border:1px solid #e0e7ff;border-bottom:none;display:flex;justify-content:space-between;align-items:center">
        <span style="font-size:14px;font-weight:700;color:#1e40af;">📅 第 ${w} 周 · ${escapeHtml(wt[0].stage)}</span>
        <span style="font-size:12px;color:#2563eb;">${done}/${wt.length}</span>
      </div>
      <div style="padding:8px;border:1px solid #e0e7ff;border-top:none;border-radius:0 0 8px 8px;margin-bottom:12px;">
        ${wt.map(t => sceneTaskRow(t, canEdit)).join('')}
      </div>`;
  }
  return out;
}
function sceneScoreTable(ov){
  const sceneKeys = ['sceneT1','sceneT2','sceneT3','sceneT4','sceneFinal'];
  if(!ov.scoreRows || ov.scoreRows.length === 0){
    return `<div style="background:#fff;border:1px solid #e5e7eb;border-radius:10px;padding:18px;text-align:center;color:#9ca3af;font-size:13px;margin-bottom:18px">
      尚未纳入学员。点击「👥 纳入 / 移除学员」把学员纳入本专项，纳入后在下方展示五场成绩与整体通过情况。
    </div>`;
  }
  let rows = '';
  for(const row of ov.scoreRows){
    let cells = '';
    for(const k of sceneKeys){
      const e = row.exams[k];
      if(e){
        const done = !!e.qualified;
        const pending = !done && !!e.pending;
        const col = done ? '#16a34a' : (pending ? '#f59e0b' : (e.score >= 70 ? '#f59e0b' : '#dc2626'));
        cells += `<td style="padding:8px;text-align:center;color:${col};font-weight:600;">${e.score}${done ? ' ✓' : (pending ? ' 待评' : '')}</td>`;
      } else {
        cells += `<td style="padding:8px;text-align:center;color:#cbd5e1;">—</td>`;
      }
    }
    rows += `<tr>
      <td style="padding:8px 12px;text-align:left;font-weight:600;color:#1f2937;white-space:nowrap">${escapeHtml(row.name)}</td>
      ${cells}
      <td style="padding:8px;text-align:center;color:#374151;">${row.avg === null ? '—' : row.avg}</td>
      <td style="padding:8px;text-align:center;">${row.weakest ? `<span style="font-size:12px;color:#b45309;">${row.weakest.title} ${row.weakest.score}/${row.weakest.pass}</span>` : '—'}</td>
      <td style="padding:8px;text-align:center;">${row.allPassed ? '<span class="badge badge-success">全部通过</span>' : '<span class="badge badge-warning">未完</span>'}</td>
    </tr>`;
  }
  return `<div style="background:#fff;border:1px solid #e5e7eb;border-radius:10px;padding:14px;margin-bottom:18px;overflow-x:auto">
    <div style="font-size:14px;font-weight:700;color:#1f2937;margin-bottom:10px;">📊 纳入学员 · 五场闯关成绩（统一通过线 80 分，含导师评分）</div>
    <table style="width:100%;border-collapse:collapse;font-size:13px;">
      <thead><tr style="background:#f8fafc;color:#6b7280;">
        <th style="padding:8px 12px;text-align:left;">学员</th>
        <th style="padding:8px;text-align:center;">阶段测一</th>
        <th style="padding:8px;text-align:center;">阶段测二</th>
        <th style="padding:8px;text-align:center;">阶段测三</th>
        <th style="padding:8px;text-align:center;">阶段测四</th>
        <th style="padding:8px;text-align:center;">结业综合</th>
        <th style="padding:8px;text-align:center;">平均</th>
        <th style="padding:8px;text-align:center;">最弱科目</th>
        <th style="padding:8px;text-align:center;">整体</th>
      </tr></thead>
      <tbody>${rows}</tbody>
    </table>
  </div>`;
}

async function updateSceneTask(id, status){
  try{
    const r = await api('/api/scene/task', { method:'PUT', body: JSON.stringify({ id, status }) });
    if(r && r.success){ showToast('任务卡状态已更新', 'success'); render(); }
    else showToast((r && r.error) || '更新失败', 'error');
  }catch(e){ showToast('网络错误', 'error'); }
}

async function openSceneStudentsModal(){
  let candRes, ov;
  try{ candRes = await api('/api/mentor/students'); } catch(e){ showToast('获取学员列表失败','error'); return; }
  if(!candRes || !candRes.success){ showToast('获取学员列表失败','error'); return; }
  ov = sceneCache;
  const enrolled = new Set((ov ? ov.students : []).map(s => s.username));
  const list = (candRes.students || []).map(s => {
    const on = enrolled.has(s.username);
    return `<label style="display:flex;align-items:center;gap:8px;padding:8px 10px;border:1px solid ${on ? '#bbf7d0' : '#e5e7eb'};border-radius:8px;margin-bottom:6px;background:${on ? '#f0fdf4' : '#fff'};cursor:pointer">
      <input type="checkbox" class="scene-student-cb" data-username="${escapeHtml(s.username)}" ${on ? 'checked' : ''}>
      <span style="font-size:14px;color:#1f2937;">${escapeHtml(s.name)}</span>
      <span style="font-size:12px;color:#9ca3af;margin-left:auto">${escapeHtml(s.username)}</span>
    </label>`;
  }).join('');
  sceneModal(sceneOverlayBar('纳入 / 移除学员', '勾选 = 纳入本专项；取消勾选并保存 = 移除。') +
    `<div style="max-height:52vh;overflow:auto;">${list || '<div style="color:#9ca3af;font-size:13px;text-align:center;padding:20px">暂无可选学员</div>'}</div>
    <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:16px;">
      <button data-act="cancel" style="padding:9px 16px;border:1px solid #d1d5db;background:#fff;color:#374151;border-radius:8px;cursor:pointer;font-size:14px;">取消</button>
      <button data-act="save" style="padding:9px 18px;border:none;background:#2563eb;color:#fff;border-radius:8px;cursor:pointer;font-size:14px;">保存</button>
    </div>`, async (act, overlay) => {
      if(act !== 'save') return;
      const want = new Set();
      overlay.querySelectorAll('.scene-student-cb').forEach(b => { if(b.checked) want.add(b.dataset.username); });
      const ops = [];
      for(const u of want) if(!enrolled.has(u)) ops.push({ action:'add', username:u });
      for(const u of enrolled) if(!want.has(u)) ops.push({ action:'remove', username:u });
      if(ops.length === 0){ showToast('无变更','info'); overlay.remove(); return; }
      for(const op of ops){
        try{ await api('/api/scene/students', { method:'POST', body: JSON.stringify(op) }); }
        catch(e){ showToast('操作失败：' + op.username, 'error'); }
      }
      overlay.remove();
      showToast('学员名单已更新','success');
      render();
    });
}

async function loadDefenseMeta(){
  if(sceneDefenseMeta) return sceneDefenseMeta;
  try{
    const res = await api('/api/scene/defense');
    if(res && res.success){
      sceneDefenseMeta = { dims: res.dims || [], questions: res.questions || [], vetoes: res.vetoes || [] };
      return sceneDefenseMeta;
    }
  }catch(e){}
  sceneDefenseMeta = { dims: [], questions: [], vetoes: [] };
  return sceneDefenseMeta;
}

async function openDefenseListModal(){
  let res;
  try{ res = await api('/api/scene/defense'); }catch(e){ showToast('加载失败','error'); return; }
  if(!res || !res.success){ showToast('加载失败','error'); return; }
  sceneDefenseMeta = { dims: res.dims || [], questions: res.questions || [], vetoes: res.vetoes || [] };
  sceneDefenseRecords = res.records || [];
  const rows = sceneDefenseRecords.map(r => `
    <tr>
      <td style="padding:8px 12px;text-align:left;font-weight:600;color:#1f2937;white-space:nowrap">${escapeHtml(r.studentName)}</td>
      <td style="padding:8px;text-align:center;color:#374151;font-weight:700;">${r.total}</td>
      <td style="padding:8px;text-align:center;">${r.passed ? '<span class="badge badge-success">通过</span>' : '<span class="badge badge-danger">不通过</span>'}</td>
      <td style="padding:8px;text-align:center;font-size:12px;color:#6b7280;">${r.allAnswered ? '三问已答' : '三问未全答'} / ${r.hasVeto ? '触及否决' : '无否决'}</td>
      <td style="padding:8px;text-align:center;font-size:12px;color:#9ca3af;white-space:nowrap">${(r.createdAt || '').slice(0,10)}</td>
      <td style="padding:8px;text-align:center;white-space:nowrap">
        <button data-edit="${r.id}" style="padding:4px 10px;border:1px solid #d1d5db;border-radius:6px;cursor:pointer;font-size:12px;background:#fff;color:#374151;">编辑</button>
        <button data-del="${r.id}" style="padding:4px 10px;border:1px solid #fca5a5;border-radius:6px;cursor:pointer;font-size:12px;background:#fff;color:#dc2626;">删除</button>
      </td>
    </tr>`).join('');
  sceneModal(sceneOverlayBar('结业答辩评分', '五维各 20 分，总分 ≥ 70 且三问全部答住、未触及否决项才算通过。') +
    `<button data-act="add" onclick="APP.openSceneDefenseModal()" style="padding:9px 16px;border:none;background:#2563eb;color:#fff;border-radius:8px;cursor:pointer;font-size:14px;margin-bottom:12px;">＋ 新增评分</button>
    <div style="max-height:52vh;overflow:auto;">
    ${sceneDefenseRecords.length ? `<table style="width:100%;border-collapse:collapse;font-size:13px;">
      <thead><tr style="background:#f8fafc;color:#6b7280;">
        <th style="padding:8px 12px;text-align:left;">学员</th>
        <th style="padding:8px;text-align:center;">总分</th>
        <th style="padding:8px;text-align:center;">结论</th>
        <th style="padding:8px;text-align:center;">必答/否决</th>
        <th style="padding:8px;text-align:center;">日期</th>
        <th style="padding:8px;text-align:center;">操作</th>
      </tr></thead><tbody>${rows}</tbody></table>` : '<div style="color:#9ca3af;font-size:13px;text-align:center;padding:20px">暂无答辩评分记录</div>'}
    </div>`, (act, overlay, e) => {
      const eb = e.target.getAttribute && e.target.getAttribute('data-edit');
      const db = e.target.getAttribute && e.target.getAttribute('data-del');
      if(eb){ overlay.remove(); APP.openSceneDefenseModal(eb); }
      if(db){ overlay.remove(); APP.deleteSceneDefense(db); }
    });
}

async function openSceneDefenseModal(id){
  const meta = await loadDefenseMeta();
  let record = null;
  if(id !== undefined){
    try{
      const res = await api('/api/scene/defense');
      if(res && res.success) record = (res.records || []).find(r => r.id === id) || null;
    }catch(e){}
  }
  const scores = (record && record.scores) || {};
  const qStates = (record && record.questions) || [];
  const vStates = (record && record.vetoes) || [];
  const studentOptions = ((sceneCache && sceneCache.students) || []).map(s => `<option value="${escapeHtml(s.name)}">${escapeHtml(s.name)}</option>`).join('');

  let html = sceneOverlayBar(id ? '编辑答辩评分' : '新增答辩评分', '五维各 20 分；总分 ≥ 70 且三问全部答住、无否决项则通过。');
  html += `<div style="margin-bottom:12px;">
    <span style="font-size:13px;color:#374151;display:block;margin-bottom:4px;">学员</span>
    <input id="dfStudent" list="dfStudentList" placeholder="输入或选择学员姓名" value="${record ? escapeHtml(record.studentName) : ''}" style="width:100%;padding:9px 10px;border:1px solid #d1d5db;border-radius:8px;font-size:14px;box-sizing:border-box;">
    <datalist id="dfStudentList">${studentOptions}</datalist>
  </div>`;
  html += `<div style="font-size:13px;font-weight:700;color:#1f2937;margin:6px 0 8px;">评分维度（各 0-20）</div>`;
  for(const d of meta.dims){
    html += `<div style="display:flex;align-items:center;gap:10px;margin-bottom:8px;">
      <div style="flex:1;min-width:0"><span style="font-size:13px;color:#1f2937;font-weight:600;">${escapeHtml(d.name)}</span>
        <div style="font-size:11px;color:#9ca3af;">${escapeHtml(d.detail)}</div></div>
      <input type="number" class="df-dim" data-key="${d.key}" min="0" max="${d.max}" value="${scores[d.key] !== undefined ? scores[d.key] : ''}" placeholder="0-${d.max}" style="width:70px;padding:7px 8px;border:1px solid #d1d5db;border-radius:8px;font-size:14px;text-align:center;">
    </div>`;
  }
  html += `<div style="font-size:13px;font-weight:700;color:#1f2937;margin:12px 0 8px;">三个必答问题（现场问答，答住 = ✓）</div>`;
  for(const q of meta.questions){
    const st = qStates.find(s => s.key === q.key);
    html += `<label style="display:flex;align-items:center;gap:8px;margin-bottom:6px;cursor:pointer">
      <input type="checkbox" class="df-q" data-key="${q.key}" ${st && st.answered ? 'checked' : ''}>
      <span style="font-size:13px;color:#374151;">${escapeHtml(q.q)}</span></label>`;
  }
  html += `<div style="font-size:13px;font-weight:700;color:#1f2937;margin:12px 0 8px;">否决项（命中任一即不通过）</div>`;
  for(const v of meta.vetoes){
    const st = vStates.find(s => s.key === v.key);
    html += `<label style="display:flex;align-items:center;gap:8px;margin-bottom:6px;cursor:pointer">
      <input type="checkbox" class="df-v" data-key="${v.key}" ${st && st.hit ? 'checked' : ''}>
      <span style="font-size:13px;color:#374151;">${escapeHtml(v.v)}<span style="color:#9ca3af;">（${escapeHtml(v.why)}）</span></span></label>`;
  }
  html += `<div style="margin-top:10px;"><span style="font-size:13px;color:#374151;">备注</span>
    <input id="dfNote" placeholder="选填" value="${record ? escapeHtml(record.note || '') : ''}" style="width:100%;margin-top:4px;padding:9px 10px;border:1px solid #d1d5db;border-radius:8px;font-size:14px;box-sizing:border-box;"></div>`;
  html += `<div style="display:flex;align-items:center;gap:12px;margin-top:16px;">
    <span style="font-size:14px;color:#374151;">总分：<b id="dfTotal" style="color:#2563eb;font-size:20px;">0</b></span>
    <span id="dfJudge" style="font-size:13px;font-weight:700;"></span>
    <span style="flex:1"></span>
    <button data-act="cancel" style="padding:9px 16px;border:1px solid #d1d5db;background:#fff;color:#374151;border-radius:8px;cursor:pointer;font-size:14px;">取消</button>
    <button data-act="save" style="padding:9px 18px;border:none;background:#2563eb;color:#fff;border-radius:8px;cursor:pointer;font-size:14px;">保存</button>
  </div>`;

  const overlay = sceneModal(html, async (act, ovl) => {
    if(act !== 'save') return;
    const studentName = ovl.querySelector('#dfStudent').value.trim();
    const note = ovl.querySelector('#dfNote').value.trim();
    if(!studentName){ showToast('请填写学员姓名','error'); return; }
    const payload = {
      studentName,
      scores: {},
      questions: [],
      vetoes: [],
      note
    };
    ovl.querySelectorAll('.df-dim').forEach(i => payload.scores[i.dataset.key] = Number(i.value) || 0);
    ovl.querySelectorAll('.df-q').forEach(c => payload.questions.push({ key:c.dataset.key, answered:c.checked }));
    ovl.querySelectorAll('.df-v').forEach(c => payload.vetoes.push({ key:c.dataset.key, hit:c.checked }));
    try{
      let r;
      if(id) r = await api('/api/scene/defense/' + id, { method:'PUT', body: JSON.stringify(payload) });
      else r = await api('/api/scene/defense', { method:'POST', body: JSON.stringify(payload) });
      if(r && r.success){ showToast('评分已保存','success'); ovl.remove(); APP.openDefenseListModal(); }
      else showToast((r && r.error) || '保存失败','error');
    }catch(e){ showToast('网络错误','error'); }
  });
  recalcSceneDefense(overlay);
}

function recalcSceneDefense(overlay){
  const totalEl = overlay ? overlay.querySelector('#dfTotal') : null;
  if(!totalEl) return;
  const dims = overlay.querySelectorAll('.df-dim');
  if(!dims.length) return;
  const recalc = () => {
    let t = 0;
    overlay.querySelectorAll('.df-dim').forEach(x => { t += Number(x.value) || 0; });
    totalEl.textContent = t;
    const allQ = [...overlay.querySelectorAll('.df-q')].every(c => c.checked);
    const anyV = [...overlay.querySelectorAll('.df-v')].some(c => c.checked);
    const judgeEl = overlay.querySelector('#dfJudge');
    if(judgeEl){
      if(t >= 70 && allQ && !anyV){ judgeEl.textContent = '判定：通过'; judgeEl.style.color = '#16a34a'; }
      else { judgeEl.textContent = '判定：不通过'; judgeEl.style.color = '#dc2626'; }
    }
  };
  dims.forEach(i => i.addEventListener('input', recalc));
  overlay.querySelectorAll('.df-q').forEach(c => c.addEventListener('change', recalc));
  overlay.querySelectorAll('.df-v').forEach(c => c.addEventListener('change', recalc));
  recalc();
}

async function deleteSceneDefense(id){
  if(!window.confirm('确认删除这条答辩评分记录？')) return;
  try{
    const r = await api('/api/scene/defense/' + id, { method:'DELETE' });
    if(r && r.success){ showToast('已删除','success'); APP.openDefenseListModal(); }
    else showToast('删除失败','error');
  }catch(e){ showToast('网络错误','error'); }
}

// ===== 初始化 =====
restoreSession();
render();

// 启动时校验一次登录态：token 失效就退回登录页，
// 而不是让用户进到板块、点「开始考试」才收到 401（旧版会显示成「开始考试失败」）
if (state.authToken) {
  api('/api/auth/me').then(res => {
    if (res && res.success && res.user) {
      state.currentUser = { ...state.currentUser, ...res.user };
      localStorage.setItem('quiz_current_user', JSON.stringify(state.currentUser));
    }
  }).catch(() => {});
}

})();