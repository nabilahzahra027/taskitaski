/* =========================================================
   TaskiTaski — Logika Aplikasi Pembagian Tugas Kelompok
   Terhubung ke Database Supabase (PostgreSQL + Realtime)
   serta Mendukung BroadcastChannel & Server LAN Opsional
   ========================================================= */

const SUPABASE_URL = 'https://hhodjozkliqcvpgwgkyd.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_fqUQiz7JRKQ7Xj7_Ks-Xxw_dOZEyals';
const DEFAULT_PROJECT_ID = 'default';

const ACTIVE_PROJECT_KEY = 'taskitaski_active_project_v1';
const CURRENT_USER_KEY = 'taskitaski_current_user_v1';
const DEVICE_USER_KEY = 'taskitaski_device_user_v1';
const ONBOARD_KEY = 'taskitaski_onboarded_v1';
const CHECKER_TIMEOUT_MS = 24 * 60 * 60 * 1000; // 24 jam

const supabaseClient =
  typeof window !== 'undefined' && window.supabase
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY)
    : null;

const WEIGHT_OPTIONS = {
  5: { label: 'Ringan', badgeClass: 'badge-ringan', points: 5 },
  10: { label: 'Sedang', badgeClass: 'badge-sedang', points: 10 },
  20: { label: 'Berat', badgeClass: 'badge-berat', points: 20 }
};

const STATUS_META = {
  belum: { label: 'Belum diambil', badgeClass: 'badge-belum' },
  dikerjakan: { label: 'Dikerjakan', badgeClass: 'badge-dikerjakan' },
  menunggu_cek: { label: 'Menunggu cek', badgeClass: 'badge-menunggu_cek' },
  revisi: { label: 'Revisi', badgeClass: 'badge-revisi' },
  disetujui: { label: 'Disetujui', badgeClass: 'badge-disetujui' }
};

const ONBOARDING_SLIDES = [
  {
    title: 'Kenalan sama Taski',
    desc: 'Taski membantu kelompokmu membagi pekerjaan secara terstruktur, rapi, dan transparan dari awal hingga selesai.'
  },
  {
    title: 'Bagi tugas, adil untuk semua',
    desc: 'Setiap anggota memilih tugas secara bergiliran dengan bobot Ringan, Sedang, dan Berat serta sistem cek silang objektif.'
  },
  {
    title: 'Rayakan setiap progres',
    desc: 'Pantau persentase kontribusi tim, kumpulkan poin ketepatan waktu, dan raih gelar kehormatan saat proyek tuntas.'
  }
];

let state = null;
let projectsList = [];
let activeProjectId = DEFAULT_PROJECT_ID;
let uiState = {
  activeTab: 'beranda', // 'beranda' | 'tugas' | 'giliran' | 'dashboard' | 'buat-proyek'
  taskFilter: 'semua', // 'semua' | 'saya' | 'cek' | 'bantuan'
  editingMemberId: null,
  editingTaskId: null,
  onboardingStep: 0,
  colekTaskId: null,
  loading: true
};

const syncState = {
  supabaseConnected: false,
  realtimeSubscribed: false,
  realtimeChannel: null,
  refreshTimer: null,
  lastWriteAt: 0,
  syncQueue: Promise.resolve(),
  serverAvailable: false,
  serverUrl: '',
  lanUrls: [],
  saving: false,
  channel: typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('taskitaski_sync_v1') : null
};

/* =========================================================
   1. IKON GARIS SERAGAM (TANPA EMOJI)
   ========================================================= */

function icon(name, cls = 'icon-sm') {
  const paths = {
    home: '<path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"/>',
    tasks: '<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
    turn: '<polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/>',
    dashboard: '<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>',
    plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
    folder: '<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>',
    users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
    send: '<line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>',
    check: '<polyline points="20 6 9 17 4 12"/>',
    refresh: '<polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>',
    help: '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
    bell: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
    award: '<circle cx="12" cy="8" r="7"/><polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88"/>',
    edit: '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>',
    trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>',
    arrowLeft: '<line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/>',
    arrowRight: '<line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>',
    external: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>',
    zap: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
    search: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
    wifi: '<path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M1.42 9a16 16 0 0 1 21.16 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/>',
    copy: '<rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>'
  };
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || ''}</svg>`;
}

function renderPercentageRing(pct, size = 'sm') {
  const clamped = Math.max(0, Math.min(100, Number(pct) || 0));
  const r = 26;
  const circumference = 2 * Math.PI * r;
  const offset = circumference - (clamped / 100) * circumference;
  const cls = size === 'lg' ? 'ring-wrap ring-wrap-lg' : 'ring-wrap';
  return `
    <div class="${cls}" aria-label="${clamped}% selesai">
      <svg class="ring-svg" viewBox="0 0 64 64">
        <circle class="ring-bg" cx="32" cy="32" r="${r}"></circle>
        <circle class="ring-progress" cx="32" cy="32" r="${r}" stroke-dasharray="${circumference.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}"></circle>
      </svg>
      <span class="ring-label">${clamped}%</span>
    </div>
  `;
}

/* =========================================================
   2. UTILITAS UMUM & FORMATTER
   ========================================================= */

function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeUrl(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function getTodayDateKey() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function toDatetimeLocalValue(ts) {
  const d = new Date(ts);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatDateTime(ts) {
  if (!ts) return '-';
  return new Date(ts).toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function formatElapsed(ms) {
  const totalMin = Math.max(0, Math.floor(ms / 60000));
  const jam = Math.floor(totalMin / 60);
  const menit = totalMin % 60;
  if (jam === 0) return `${menit} menit lalu`;
  return `${jam} jam ${menit} menit lalu`;
}

function getInitials(name) {
  const parts = String(name || 'U').trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function showToast(message) {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, 3200);
}

/* =========================================================
   3. AUTENTIKASI SEDERHANA, PENYIMPANAN & SINKRONISASI SUPABASE
   ========================================================= */

function normalizePhone(raw) {
  let cleaned = String(raw || '').replace(/[^\d]/g, '');
  if (cleaned.startsWith('62')) {
    cleaned = '0' + cleaned.slice(2);
  }
  return cleaned;
}

function generateJoinCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

async function hashPassword(password) {
  const text = String(password || '');
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return text;
}

function getCurrentUser() {
  try {
    const raw = sessionStorage.getItem(CURRENT_USER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.id && parsed.username && parsed.name) return parsed;
  } catch (_) {}
  return null;
}

function setCurrentUser(userObj) {
  const user = {
    id: userObj.id,
    username: String(userObj.username || '').trim().toLowerCase(),
    name: String(userObj.name || '').trim(),
    whatsapp: String(userObj.whatsapp || '').trim()
  };
  sessionStorage.setItem(CURRENT_USER_KEY, JSON.stringify(user));
  return user;
}

function findMemberForUser(members, user) {
  if (!Array.isArray(members) || !user) return null;
  const targetPhone = normalizePhone(user.whatsapp);
  return (
    members.find((m) => m.userId && m.userId === user.id) ||
    (targetPhone ? members.find((m) => normalizePhone(m.whatsapp) === targetPhone) : null) ||
    null
  );
}

function getInviteUrl(joinCode) {
  try {
    const url = new URL(window.location.href);
    url.search = '';
    url.searchParams.set('join', joinCode);
    return url.toString();
  } catch (_) {
    return `?join=${joinCode}`;
  }
}

function showAuthScreen(tab = 'login') {
  document.getElementById('appShell')?.classList.add('hidden');
  document.getElementById('groupGateScreen')?.classList.add('hidden');
  document.getElementById('authScreen')?.classList.remove('hidden');
  setAuthTab(tab);
}

function setAuthTab(tab) {
  const loginForm = document.getElementById('authLoginForm');
  const regForm = document.getElementById('authRegisterForm');
  const heading = document.getElementById('authHeading');
  const subheading = document.getElementById('authSubheading');

  document.querySelectorAll('[data-auth-tab]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.authTab === tab);
  });

  if (tab === 'register') {
    loginForm?.classList.add('hidden');
    regForm?.classList.remove('hidden');
    if (heading) heading.textContent = 'Daftar Akun Baru';
    if (subheading) subheading.textContent = 'Lengkapi username, password, nama, dan nomor WhatsApp.';
  } else {
    loginForm?.classList.remove('hidden');
    regForm?.classList.add('hidden');
    if (heading) heading.textContent = 'Masuk ke Akun';
    if (subheading) subheading.textContent = 'Masuk cukup menggunakan username dan password.';
  }
}

function showGroupGateScreen(mode = null, allowCancel = false) {
  const user = getCurrentUser();
  document.getElementById('appShell')?.classList.add('hidden');
  document.getElementById('authScreen')?.classList.add('hidden');
  document.getElementById('groupGateScreen')?.classList.remove('hidden');

  const nameEl = document.getElementById('gateUserName');
  if (nameEl) nameEl.textContent = user?.name || 'Rekan';

  const cancelBtn = document.getElementById('gateCancelBtn');
  if (cancelBtn) {
    cancelBtn.classList.toggle('hidden', !allowCancel || !state);
  }

  const deadlineInput = document.getElementById('gateProjectDeadlineInput');
  if (deadlineInput && !deadlineInput.value) {
    deadlineInput.value = toDatetimeLocalValue(Date.now() + 7 * 24 * 60 * 60 * 1000);
  }

  const urlParams = new URLSearchParams(window.location.search);
  const joinFromUrl = urlParams.get('join');
  const joinInput = document.getElementById('gateJoinCodeInput');
  if (joinFromUrl && joinInput) {
    joinInput.value = joinFromUrl.trim().toUpperCase();
  }

  setGateMode(mode || (joinFromUrl ? 'join' : 'create'));
}

function setGateMode(mode) {
  const joinForm = document.getElementById('gateJoinForm');
  const createForm = document.getElementById('gateCreateForm');

  document.querySelectorAll('[data-gate-mode]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.gateMode === mode);
  });

  if (mode === 'create') {
    joinForm?.classList.add('hidden');
    createForm?.classList.remove('hidden');
  } else {
    joinForm?.classList.remove('hidden');
    createForm?.classList.add('hidden');
  }
}

function hideAllAuthScreens() {
  document.getElementById('authScreen')?.classList.add('hidden');
  document.getElementById('groupGateScreen')?.classList.add('hidden');
  document.getElementById('appShell')?.classList.remove('hidden');
}

function getSharedPayload(sourceState) {
  return {
    project: sourceState.project,
    members: sourceState.members,
    tasks: sourceState.tasks,
    round: sourceState.round,
    turnOrder: sourceState.turnOrder,
    pickedInRound: sourceState.pickedInRound
  };
}

function applySharedPayload(shared) {
  if (!shared || !shared.project || !Array.isArray(shared.members) || !Array.isArray(shared.tasks)) return false;
  const currentActiveId = getDeviceActiveUserId(shared);
  state = {
    project: shared.project,
    members: shared.members,
    tasks: shared.tasks,
    round: shared.round || 1,
    turnOrder: Array.isArray(shared.turnOrder) ? shared.turnOrder : [],
    pickedInRound: Array.isArray(shared.pickedInRound) ? shared.pickedInRound : [],
    activeUserId: currentActiveId
  };
  return true;
}

function getDeviceActiveUserId(targetState = state) {
  const saved = sessionStorage.getItem(DEVICE_USER_KEY);
  if (saved && targetState?.members?.some((m) => m.id === saved)) {
    return saved;
  }
  return targetState?.activeUserId || targetState?.project?.leaderId || targetState?.members?.[0]?.id || 'm1';
}

function setDeviceActiveUser(memberId) {
  state.activeUserId = memberId;
  sessionStorage.setItem(DEVICE_USER_KEY, memberId);
}

function toIsoOrNull(ts) {
  if (!ts) return null;
  const d = new Date(ts);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function toMsOrNull(iso) {
  if (!iso) return null;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? null : ms;
}

function mapDbToState(projectRow, memberRows, taskRows) {
  const members = (memberRows || []).map((m) => ({
    id: m.id,
    userId: m.user_id || null,
    name: m.name,
    whatsapp: m.whatsapp || ''
  }));

  const tasks = (taskRows || []).map((t) => ({
    id: t.id,
    title: t.title,
    weight: Number(t.weight) || 5,
    deadline: toMsOrNull(t.deadline) ?? Date.now(),
    roundAssigned: t.round_assigned ?? null,
    assigneeId: t.assignee_id ?? null,
    status: t.status || 'belum',
    proofLink: t.proof_link || '',
    submittedAt: toMsOrNull(t.submitted_at),
    checkerId: t.checker_id ?? null,
    checkerAssignedAt: toMsOrNull(t.checker_assigned_at),
    approvedBy: t.approved_by ?? null,
    approvedAt: toMsOrNull(t.approved_at),
    revisionCount: Number(t.revision_count) || 0,
    revisionNote: t.revision_note || '',
    helpRequested: Boolean(t.help_requested),
    helpNote: t.help_note || '',
    helpCandidateId: t.help_candidate_id ?? null,
    helperId: t.helper_id ?? null,
    helperConfirmed: Boolean(t.helper_confirmed),
    lastNudgeDate: t.last_nudge_date ?? null
  }));

  return {
    project: {
      name: projectRow.name,
      deadline: toMsOrNull(projectRow.deadline) ?? Date.now(),
      leaderId: projectRow.leader_id,
      joinCode: projectRow.join_code || ''
    },
    members,
    tasks,
    round: Number(projectRow.round) || 1,
    turnOrder: Array.isArray(projectRow.turn_order) ? projectRow.turn_order : [],
    pickedInRound: Array.isArray(projectRow.picked_in_round) ? projectRow.picked_in_round : [],
    activeUserId: getDeviceActiveUserId({ members, project: { leaderId: projectRow.leader_id } })
  };
}

function getInitialProjectId() {
  try {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get('project');
    if (fromUrl && fromUrl.trim()) return fromUrl.trim();
  } catch (_) {}
  const fromSession = sessionStorage.getItem(ACTIVE_PROJECT_KEY);
  if (fromSession && fromSession.trim()) return fromSession.trim();
  return DEFAULT_PROJECT_ID;
}

function setActiveProjectId(projectId) {
  activeProjectId = projectId || DEFAULT_PROJECT_ID;
  sessionStorage.setItem(ACTIVE_PROJECT_KEY, activeProjectId);
  try {
    const url = new URL(window.location.href);
    url.searchParams.set('project', activeProjectId);
    window.history.replaceState({}, '', url.toString());
  } catch (_) {}
}

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function mapProjectToDb(shared, projectId = activeProjectId) {
  return {
    id: projectId,
    name: shared.project.name,
    deadline: toIsoOrNull(shared.project.deadline) || new Date().toISOString(),
    leader_id: shared.project.leaderId,
    join_code: shared.project.joinCode || generateJoinCode(),
    round: Number(shared.round) || 1,
    turn_order: Array.isArray(shared.turnOrder) ? shared.turnOrder : [],
    picked_in_round: Array.isArray(shared.pickedInRound) ? shared.pickedInRound : [],
    updated_at: new Date().toISOString()
  };
}

function mapMemberToDb(member, index, projectId = activeProjectId) {
  return {
    id: member.id,
    project_id: projectId,
    user_id: member.userId || null,
    name: member.name,
    whatsapp: member.whatsapp || '',
    sort_order: index
  };
}

function mapTaskToDb(task, index, projectId = activeProjectId) {
  return {
    id: task.id,
    project_id: projectId,
    title: task.title,
    weight: Number(task.weight) || 5,
    deadline: toIsoOrNull(task.deadline) || new Date().toISOString(),
    round_assigned: task.roundAssigned ?? null,
    assignee_id: task.assigneeId ?? null,
    status: task.status || 'belum',
    proof_link: task.proofLink || '',
    submitted_at: toIsoOrNull(task.submittedAt),
    checker_id: task.checkerId ?? null,
    checker_assigned_at: toIsoOrNull(task.checkerAssignedAt),
    approved_by: task.approvedBy ?? null,
    approved_at: toIsoOrNull(task.approvedAt),
    revision_count: Number(task.revisionCount) || 0,
    revision_note: task.revisionNote || '',
    help_requested: Boolean(task.helpRequested),
    help_note: task.helpNote || '',
    help_candidate_id: task.helpCandidateId ?? null,
    helper_id: task.helperId ?? null,
    helper_confirmed: Boolean(task.helperConfirmed),
    last_nudge_date: task.lastNudgeDate ?? null,
    sort_order: index,
    updated_at: new Date().toISOString()
  };
}

async function fetchProjectsDirectory() {
  const user = getCurrentUser();
  if (!supabaseClient || !user) return [];

  const { data: myMemRows, error: myMemErr } = await supabaseClient
    .from('members')
    .select('project_id, user_id, whatsapp');
  if (myMemErr) throw myMemErr;

  const userPhone = normalizePhone(user.whatsapp);
  const myProjectIds = Array.from(
    new Set(
      (myMemRows || [])
        .filter((m) => (m.user_id && m.user_id === user.id) || (userPhone && normalizePhone(m.whatsapp) === userPhone))
        .map((m) => m.project_id)
    )
  );

  if (myProjectIds.length === 0) return [];

  const [projRes, memRes, taskRes] = await Promise.all([
    supabaseClient.from('projects').select('*').in('id', myProjectIds).order('updated_at', { ascending: false }),
    supabaseClient.from('members').select('id, project_id').in('project_id', myProjectIds),
    supabaseClient.from('tasks').select('id, project_id, status').in('project_id', myProjectIds)
  ]);

  if (projRes.error) throw projRes.error;
  if (memRes.error) throw memRes.error;
  if (taskRes.error) throw taskRes.error;

  const memberCounts = {};
  (memRes.data || []).forEach((m) => {
    memberCounts[m.project_id] = (memberCounts[m.project_id] || 0) + 1;
  });

  const taskStats = {};
  (taskRes.data || []).forEach((t) => {
    if (!taskStats[t.project_id]) taskStats[t.project_id] = { total: 0, approved: 0 };
    taskStats[t.project_id].total += 1;
    if (t.status === 'disetujui') taskStats[t.project_id].approved += 1;
  });

  return (projRes.data || []).map((p) => {
    const ts = taskStats[p.id] || { total: 0, approved: 0 };
    return {
      id: p.id,
      name: p.name,
      deadline: toMsOrNull(p.deadline) ?? Date.now(),
      leaderId: p.leader_id,
      joinCode: p.join_code || '',
      round: Number(p.round) || 1,
      memberCount: memberCounts[p.id] || 0,
      taskCount: ts.total,
      approvedCount: ts.approved
    };
  });
}

async function fetchStateFromSupabase(projectId = activeProjectId) {
  if (!supabaseClient) return null;
  const [projRes, memRes, taskRes] = await Promise.all([
    supabaseClient.from('projects').select('*').eq('id', projectId).maybeSingle(),
    supabaseClient.from('members').select('*').eq('project_id', projectId).order('sort_order', { ascending: true }),
    supabaseClient.from('tasks').select('*').eq('project_id', projectId).order('sort_order', { ascending: true })
  ]);

  if (projRes.error) throw projRes.error;
  if (memRes.error) throw memRes.error;
  if (taskRes.error) throw taskRes.error;

  if (!projRes.data) return null;
  return mapDbToState(projRes.data, memRes.data, taskRes.data);
}

async function pushStateToSupabase(shared, projectId = activeProjectId) {
  if (!supabaseClient) return;
  syncState.saving = true;
  syncState.lastWriteAt = Date.now();
  updateSyncIndicator();

  try {
    const projectPayload = mapProjectToDb(shared, projectId);
    const { error: projErr } = await supabaseClient.from('projects').upsert(projectPayload, { onConflict: 'id' });
    if (projErr) throw projErr;

    const { data: existingMembers, error: exMemErr } = await supabaseClient
      .from('members')
      .select('id')
      .eq('project_id', projectId);
    if (exMemErr) throw exMemErr;

    const currentMemberIds = new Set(shared.members.map((m) => m.id));
    const removedMemberIds = (existingMembers || []).map((m) => m.id).filter((id) => !currentMemberIds.has(id));
    if (removedMemberIds.length > 0) {
      const { error: delMemErr } = await supabaseClient
        .from('members')
        .delete()
        .eq('project_id', projectId)
        .in('id', removedMemberIds);
      if (delMemErr) throw delMemErr;
    }

    if (shared.members.length > 0) {
      const memberRows = shared.members.map((m, idx) => mapMemberToDb(m, idx, projectId));
      const { error: memErr } = await supabaseClient.from('members').upsert(memberRows, { onConflict: 'id' });
      if (memErr) throw memErr;
    }

    const { data: existingTasks, error: exTaskErr } = await supabaseClient
      .from('tasks')
      .select('id')
      .eq('project_id', projectId);
    if (exTaskErr) throw exTaskErr;

    const currentTaskIds = new Set(shared.tasks.map((t) => t.id));
    const removedTaskIds = (existingTasks || []).map((t) => t.id).filter((id) => !currentTaskIds.has(id));
    if (removedTaskIds.length > 0) {
      const { error: delTaskErr } = await supabaseClient
        .from('tasks')
        .delete()
        .eq('project_id', projectId)
        .in('id', removedTaskIds);
      if (delTaskErr) throw delTaskErr;
    }

    if (shared.tasks.length > 0) {
      const taskRows = shared.tasks.map((t, idx) => mapTaskToDb(t, idx, projectId));
      const { error: taskErr } = await supabaseClient.from('tasks').upsert(taskRows, { onConflict: 'id' });
      if (taskErr) throw taskErr;
    }

    projectsList = await fetchProjectsDirectory();
    syncState.supabaseConnected = true;
    syncState.lastWriteAt = Date.now();
  } catch (err) {
    console.error('Gagal menyimpan ke Supabase:', err);
    showToast('Gagal menyinkronkan ke Supabase. Periksa koneksi internet.');
  } finally {
    syncState.saving = false;
    updateSyncIndicator();
  }
}

function enqueueSupabaseSync(shared, projectId = activeProjectId) {
  const snapshot = JSON.parse(JSON.stringify(shared));
  const targetProjectId = projectId;
  syncState.syncQueue = syncState.syncQueue.then(() => pushStateToSupabase(snapshot, targetProjectId));
  return syncState.syncQueue;
}

function saveState(broadcast = true) {
  if (!broadcast || !state) return;
  const shared = getSharedPayload(state);
  if (syncState.channel) {
    try {
      syncState.channel.postMessage({ type: 'state-update', projectId: activeProjectId, shared });
    } catch (_) {}
  }
  enqueueSupabaseSync(shared, activeProjectId);
}

async function loadStateFromSupabase() {
  uiState.loading = true;
  try {
    syncState.supabaseConnected = Boolean(supabaseClient);
    const user = getCurrentUser();
    if (!user) {
      state = null;
      projectsList = [];
      showAuthScreen('login');
      return;
    }

    await postAuthFlow();
  } catch (err) {
    console.error('Gagal memuat data dari Supabase:', err);
    state = null;
    syncState.supabaseConnected = false;
    showAuthScreen('login');
    showToast('Koneksi Supabase gagal. Periksa koneksi internet Anda.');
  } finally {
    uiState.loading = false;
  }
  updateSyncIndicator();
}

async function postAuthFlow() {
  const user = getCurrentUser();
  if (!user) {
    showAuthScreen('login');
    return;
  }

  const urlParams = new URLSearchParams(window.location.search);
  const joinParam = urlParams.get('join');
  if (joinParam && joinParam.trim()) {
    const joined = await joinGroupByCode(joinParam.trim());
    if (joined) return;
  }

  projectsList = await fetchProjectsDirectory();
  if (projectsList.length === 0) {
    state = null;
    showGroupGateScreen('create', false);
    return;
  }

  const requestedId = getInitialProjectId();
  const match = projectsList.find((p) => p.id === requestedId) || projectsList[0];
  const loaded = await fetchStateFromSupabase(match.id);
  if (!loaded) {
    state = null;
    showGroupGateScreen('join', false);
    return;
  }

  const existingMember = findMemberForUser(loaded.members, user);
  if (!existingMember) {
    state = null;
    showGroupGateScreen('join', false);
    return;
  }

  setActiveProjectId(match.id);
  state = loaded;
  setDeviceActiveUser(existingMember.id);
  hideAllAuthScreens();
  subscribeSupabaseRealtime(true);
  renderAll();
}

async function handleLoginSubmit(e) {
  e.preventDefault();
  if (!supabaseClient) {
    showToast('Koneksi Supabase belum siap.');
    return;
  }

  const username = (document.getElementById('loginUsernameInput')?.value || '').trim().toLowerCase();
  const password = document.getElementById('loginPasswordInput')?.value || '';
  if (!username || !password) {
    showToast('Username dan password wajib diisi.');
    return;
  }

  const btn = document.getElementById('authLoginBtn');
  if (btn) btn.disabled = true;

  try {
    const { data: userRow, error } = await supabaseClient
      .from('users')
      .select('*')
      .eq('username', username)
      .maybeSingle();

    if (error) throw error;
    if (!userRow) {
      showToast('Username tidak ditemukan. Silakan daftar terlebih dahulu.');
      return;
    }

    const pwHash = await hashPassword(password);
    if (pwHash !== userRow.password_hash) {
      showToast('Password salah.');
      return;
    }

    setCurrentUser(userRow);
    showToast(`Selamat datang, ${userRow.name}!`);
    await postAuthFlow();
  } catch (err) {
    console.error('Login gagal:', err);
    showToast('Gagal masuk. Periksa koneksi internet Anda.');
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function handleRegisterSubmit(e) {
  e.preventDefault();
  if (!supabaseClient) {
    showToast('Koneksi Supabase belum siap.');
    return;
  }

  const username = (document.getElementById('regUsernameInput')?.value || '').trim().toLowerCase();
  const password = document.getElementById('regPasswordInput')?.value || '';
  const name = (document.getElementById('regNameInput')?.value || '').trim();
  const whatsapp = (document.getElementById('regWaInput')?.value || '').trim();

  if (!/^[a-z0-9._-]{3,30}$/.test(username)) {
    showToast('Username minimal 3 karakter (huruf, angka, titik, atau garis bawah).');
    return;
  }
  if (password.length < 4) {
    showToast('Password minimal 4 karakter.');
    return;
  }
  if (!name || !whatsapp) {
    showToast('Nama lengkap dan nomor WhatsApp wajib diisi.');
    return;
  }

  const btn = document.getElementById('authRegisterBtn');
  if (btn) btn.disabled = true;

  try {
    const { data: existing, error: exErr } = await supabaseClient
      .from('users')
      .select('id')
      .eq('username', username)
      .maybeSingle();
    if (exErr) throw exErr;
    if (existing) {
      showToast('Username sudah dipakai. Silakan pilih username lain.');
      return;
    }

    const passwordHash = await hashPassword(password);
    const newUser = {
      id: uid('u'),
      username,
      password_hash: passwordHash,
      name,
      whatsapp
    };

    const { error: insErr } = await supabaseClient.from('users').insert(newUser);
    if (insErr) throw insErr;

    setCurrentUser({ id: newUser.id, username: newUser.username, name: newUser.name, whatsapp: newUser.whatsapp });
    showToast(`Akun @${username} berhasil dibuat!`);
    await postAuthFlow();
  } catch (err) {
    console.error('Register gagal:', err);
    showToast('Gagal mendaftar. Coba lagi.');
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function joinGroupByCode(rawCode) {
  const user = getCurrentUser();
  if (!supabaseClient || !user) return false;
  const code = String(rawCode || '').trim().toUpperCase();
  if (!code) {
    showToast('Masukkan kode undangan kelompok.');
    return false;
  }

  const { data: projRow, error: projErr } = await supabaseClient
    .from('projects')
    .select('id, name, join_code')
    .eq('join_code', code)
    .maybeSingle();

  if (projErr) throw projErr;
  if (!projRow) {
    showToast(`Kelompok dengan kode "${code}" tidak ditemukan.`);
    return false;
  }

  const loaded = await fetchStateFromSupabase(projRow.id);
  if (!loaded) {
    showToast('Gagal memuat data kelompok.');
    return false;
  }

  let member = findMemberForUser(loaded.members, user);
  if (!member) {
    const newMemberId = uid('m');
    member = { id: newMemberId, userId: user.id, name: user.name, whatsapp: user.whatsapp };
    loaded.members.push(member);
    if (!loaded.turnOrder.includes(newMemberId)) {
      loaded.turnOrder.push(newMemberId);
    }
    setActiveProjectId(projRow.id);
    state = loaded;
    setDeviceActiveUser(newMemberId);
    await enqueueSupabaseSync(getSharedPayload(state), projRow.id);
    showToast(`Berhasil bergabung ke kelompok "${state.project.name}".`);
  } else {
    member.userId = user.id;
    member.name = user.name;
    member.whatsapp = user.whatsapp;
    setActiveProjectId(projRow.id);
    state = loaded;
    setDeviceActiveUser(member.id);
    await enqueueSupabaseSync(getSharedPayload(state), projRow.id);
    showToast(`Masuk ke kelompok "${state.project.name}".`);
  }

  try {
    const cleanUrl = new URL(window.location.href);
    cleanUrl.searchParams.delete('join');
    cleanUrl.searchParams.set('project', projRow.id);
    window.history.replaceState({}, '', cleanUrl.toString());
  } catch (_) {}

  hideAllAuthScreens();
  subscribeSupabaseRealtime(true);
  renderAll();
  return true;
}

async function handleGateJoinSubmit(e) {
  e.preventDefault();
  const btn = document.getElementById('gateJoinBtn');
  if (btn) btn.disabled = true;
  try {
    const code = document.getElementById('gateJoinCodeInput')?.value || '';
    await joinGroupByCode(code);
  } catch (err) {
    console.error('Gagal gabung kelompok:', err);
    showToast('Gagal bergabung ke kelompok.');
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function handleGateCreateSubmit(e) {
  e.preventDefault();
  const user = getCurrentUser();
  if (!supabaseClient || !user) return;

  const projName = (document.getElementById('gateProjectNameInput')?.value || '').trim();
  const projDeadline = document.getElementById('gateProjectDeadlineInput')?.value;
  if (!projName || !projDeadline) {
    showToast('Nama kelompok/proyek dan deadline wajib diisi.');
    return;
  }

  const btn = document.getElementById('gateCreateBtn');
  if (btn) btn.disabled = true;
  try {
    const newProjectId = uid('proj');
    const leaderId = uid('m');
    const joinCode = generateJoinCode();

    const newState = {
      project: {
        name: projName,
        deadline: new Date(projDeadline).getTime(),
        leaderId,
        joinCode
      },
      members: [{ id: leaderId, userId: user.id, name: user.name, whatsapp: user.whatsapp }],
      tasks: [],
      round: 1,
      turnOrder: [leaderId],
      pickedInRound: [],
      activeUserId: leaderId
    };

    setActiveProjectId(newProjectId);
    state = newState;
    setDeviceActiveUser(leaderId);
    await enqueueSupabaseSync(getSharedPayload(state), newProjectId);
    hideAllAuthScreens();
    subscribeSupabaseRealtime(true);
    renderAll();
    showToast(`Kelompok "${projName}" dibuat! Kode undangan: ${joinCode}`);
  } catch (err) {
    console.error('Gagal membuat kelompok:', err);
    showToast('Gagal membuat kelompok baru.');
  } finally {
    if (btn) btn.disabled = false;
  }
}

function logoutUser() {
  sessionStorage.removeItem(CURRENT_USER_KEY);
  sessionStorage.removeItem(DEVICE_USER_KEY);
  sessionStorage.removeItem(ACTIVE_PROJECT_KEY);
  state = null;
  projectsList = [];
  closeModal('profileModal');
  showAuthScreen('login');
  showToast('Anda telah keluar.');
}

async function switchProject(projectId) {
  if (!projectId || projectId === activeProjectId) return;
  const user = getCurrentUser();
  if (!user) return;
  if (!projectsList.some((p) => p.id === projectId)) {
    showToast('Anda tidak terdaftar di proyek tersebut.');
    return;
  }

  try {
    const loaded = await fetchStateFromSupabase(projectId);
    if (!loaded) {
      showToast('Proyek tidak ditemukan di database.');
      return;
    }

    const member = findMemberForUser(loaded.members, user);
    if (!member) {
      showToast('Akses ditolak: Anda bukan anggota kelompok ini.');
      return;
    }

    setActiveProjectId(projectId);
    state = loaded;
    setDeviceActiveUser(member.id);
    uiState.editingMemberId = null;
    uiState.editingTaskId = null;
    subscribeSupabaseRealtime(true);
    renderAll();
    showToast(`Beralih ke proyek "${state.project.name}".`);
  } catch (err) {
    console.error('Gagal berpindah proyek:', err);
    showToast('Gagal memuat proyek dari Supabase.');
  }
}

function scheduleRealtimeRefresh() {
  if (syncState.saving || Date.now() - syncState.lastWriteAt < 800) return;
  if (syncState.refreshTimer) clearTimeout(syncState.refreshTimer);
  syncState.refreshTimer = setTimeout(async () => {
    try {
      const [dir, latest] = await Promise.all([
        fetchProjectsDirectory(),
        fetchStateFromSupabase(activeProjectId)
      ]);
      projectsList = dir;
      if (latest) {
        state = latest;
      }
      renderAll();
    } catch (_) {}
  }, 250);
}

function subscribeSupabaseRealtime(resubscribe = false) {
  if (!supabaseClient) return;
  if (syncState.realtimeChannel) {
    if (!resubscribe) return;
    supabaseClient.removeChannel(syncState.realtimeChannel);
    syncState.realtimeChannel = null;
    syncState.realtimeSubscribed = false;
  }
  syncState.realtimeChannel = supabaseClient
    .channel(`taskitaski-db-${activeProjectId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'projects' },
      scheduleRealtimeRefresh
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'members', filter: `project_id=eq.${activeProjectId}` },
      scheduleRealtimeRefresh
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'tasks', filter: `project_id=eq.${activeProjectId}` },
      scheduleRealtimeRefresh
    )
    .subscribe((status) => {
      syncState.realtimeSubscribed = status === 'SUBSCRIBED';
      updateSyncIndicator();
    });
}

async function initServerSync() {
  if (!window.location.protocol.startsWith('http')) {
    updateSyncIndicator();
    return;
  }
  try {
    const infoRes = await fetch('/api/info', { cache: 'no-store' });
    if (!infoRes.ok) throw new Error('no-server');
    const info = await infoRes.json();
    syncState.serverAvailable = true;
    syncState.serverUrl = info.primaryUrl || window.location.origin;
    syncState.lanUrls = Array.isArray(info.lanUrls) ? info.lanUrls : [];
  } catch (_) {
    syncState.serverAvailable = false;
  }
  updateSyncIndicator();
}

function updateSyncIndicator() {
  const pill = document.getElementById('syncIndicator');
  const label = document.getElementById('syncLabel');
  if (!pill || !label) return;
  if (syncState.saving) {
    pill.classList.add('live');
    label.textContent = 'Menyimpan...';
  } else if (syncState.supabaseConnected) {
    pill.classList.add('live');
    label.textContent = syncState.realtimeSubscribed ? 'Supabase Live' : 'Supabase';
  } else {
    pill.classList.remove('live');
    label.textContent = 'Offline';
  }
}

async function createNewProject() {
  const now = Date.now();
  const newProjectId = uid('proj');
  const user = getCurrentUser();
  const activeMember = getMemberById(state?.activeUserId);
  const leaderName = user?.name || activeMember?.name || 'Ketua';
  const leaderWa = user?.whatsapp || activeMember?.whatsapp || '';
  const leaderId = uid('m');
  const joinCode = generateJoinCode();

  const newState = {
    project: {
      name: `Proyek Baru ${projectsList.length + 1}`,
      deadline: now + 7 * 24 * 60 * 60 * 1000,
      leaderId,
      joinCode
    },
    members: [{ id: leaderId, userId: user?.id || null, name: leaderName, whatsapp: leaderWa }],
    tasks: [],
    round: 1,
    turnOrder: [leaderId],
    pickedInRound: [],
    activeUserId: leaderId
  };

  setActiveProjectId(newProjectId);
  state = newState;
  setDeviceActiveUser(leaderId);
  uiState.editingMemberId = null;
  uiState.editingTaskId = null;
  await enqueueSupabaseSync(getSharedPayload(state), newProjectId);
  subscribeSupabaseRealtime(true);
  renderAll();
  showToast(`Proyek baru dibuat! Kode undangan: ${joinCode}`);
}

async function deleteCurrentProject() {
  if (!supabaseClient || !state) return;
  const deletingId = activeProjectId;
  const deletingName = state.project.name;
  const { error } = await supabaseClient.from('projects').delete().eq('id', deletingId);
  if (error) {
    showToast('Gagal menghapus proyek dari Supabase.');
    return;
  }
  projectsList = await fetchProjectsDirectory();
  const nextProj = projectsList[0];
  if (nextProj) {
    await switchProject(nextProj.id);
    uiState.activeTab = 'beranda';
    renderAll();
  } else {
    state = null;
    uiState.activeTab = 'beranda';
    showGroupGateScreen('create', false);
  }
  showToast(`Proyek "${deletingName}" dihapus.`);
}

/* =========================================================
   4. PERHITUNGAN POIN, STATISTIK & GELAR TIM
   ========================================================= */

function getMemberById(id) {
  return state.members.find((m) => m.id === id) || null;
}

function isLeader(memberId) {
  return state.project.leaderId === memberId;
}

function areAllTasksApproved() {
  return state.tasks.length > 0 && state.tasks.every((t) => t.status === 'disetujui');
}

function calculateMemberStats() {
  const allApproved = areAllTasksApproved();
  const statsMap = {};

  state.members.forEach((m) => {
    statsMap[m.id] = {
      member: m,
      points: 0,
      taskPoints: 0,
      checkerPoints: 0,
      helperPoints: 0,
      leaderPoints: 0,
      approvedWeight: 0,
      completedCount: 0,
      onTimeCount: 0,
      revisionCount: 0,
      helpedCount: 0
    };
  });

  state.tasks.forEach((t) => {
    if (t.assigneeId && statsMap[t.assigneeId]) {
      statsMap[t.assigneeId].revisionCount += t.revisionCount || 0;
    }

    if (t.status !== 'disetujui') return;

    if (t.assigneeId && statsMap[t.assigneeId]) {
      const ownerStat = statsMap[t.assigneeId];
      const onTime = t.submittedAt && t.submittedAt <= t.deadline;
      const earned = onTime ? t.weight : Math.floor(t.weight / 2);

      ownerStat.taskPoints += earned;
      ownerStat.points += earned;
      ownerStat.approvedWeight += t.weight;
      ownerStat.completedCount += 1;
      if (onTime) ownerStat.onTimeCount += 1;
    }

    if (t.approvedBy && statsMap[t.approvedBy]) {
      statsMap[t.approvedBy].checkerPoints += 2;
      statsMap[t.approvedBy].points += 2;
    }

    if (t.helperConfirmed && t.helperId && statsMap[t.helperId]) {
      statsMap[t.helperId].helperPoints += 3;
      statsMap[t.helperId].points += 3;
      statsMap[t.helperId].helpedCount += 1;
    }
  });

  if (allApproved && statsMap[state.project.leaderId]) {
    statsMap[state.project.leaderId].leaderPoints += 5;
    statsMap[state.project.leaderId].points += 5;
  }

  return statsMap;
}

function getRankedMembers() {
  const statsMap = calculateMemberStats();
  return Object.values(statsMap).sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.onTimeCount !== a.onTimeCount) return b.onTimeCount - a.onTimeCount;
    return b.approvedWeight - a.approvedWeight;
  });
}

function computeTeamAwards() {
  const list = Object.values(calculateMemberStats());
  if (list.length === 0) return null;

  const maxOnTime = Math.max(...list.map((s) => s.onTimeCount));
  const gercepWinners =
    maxOnTime > 0
      ? list.filter((s) => s.onTimeCount === maxOnTime).map((s) => s.member.name)
      : ['Belum ada'];

  const activeFinishers = list.filter((s) => s.completedCount > 0);
  const telitiPool = activeFinishers.length > 0 ? activeFinishers : list;
  const minRev = Math.min(...telitiPool.map((s) => s.revisionCount));
  const telitiWinners = telitiPool
    .filter((s) => s.revisionCount === minRev)
    .map((s) => s.member.name);

  const maxHelp = Math.max(...list.map((s) => s.helpedCount));
  const penolongWinners =
    maxHelp > 0
      ? list.filter((s) => s.helpedCount === maxHelp).map((s) => s.member.name)
      : ['Belum ada'];

  return {
    gercep: { names: gercepWinners.join(', '), detail: `${maxOnTime}x tepat waktu` },
    teliti: { names: telitiWinners.join(', '), detail: `${minRev}x revisi` },
    penolong: { names: penolongWinners.join(', '), detail: `${maxHelp}x membantu` }
  };
}

/* =========================================================
   5. GILIRAN PILIH & PUTARAN (ROUND)
   ========================================================= */

function syncRoundState() {
  const memberIds = state.members.map((m) => m.id);

  state.turnOrder = (state.turnOrder || []).filter((id) => memberIds.includes(id));
  memberIds.forEach((id) => {
    if (!state.turnOrder.includes(id)) {
      state.turnOrder.push(id);
    }
  });
  state.pickedInRound = (state.pickedInRound || []).filter((id) => memberIds.includes(id));

  const hasUnassignedTasks = state.tasks.some((t) => !t.assigneeId);
  const assignedTasks = state.tasks.filter((t) => t.assigneeId !== null);
  const allAssignedApproved = assignedTasks.length > 0 && assignedTasks.every((t) => t.status === 'disetujui');
  const everyonePickedThisRound = state.turnOrder.every((id) => state.pickedInRound.includes(id));

  if (hasUnassignedTasks && everyonePickedThisRound && allAssignedApproved) {
    const statsMap = calculateMemberStats();
    const sortedNextOrder = [...state.members]
      .sort((a, b) => {
        const sa = statsMap[a.id];
        const sb = statsMap[b.id];
        if (sb.points !== sa.points) return sb.points - sa.points;
        if (sb.onTimeCount !== sa.onTimeCount) return sb.onTimeCount - sa.onTimeCount;
        return a.name.localeCompare(b.name);
      })
      .map((m) => m.id);

    state.round += 1;
    state.turnOrder = sortedNextOrder;
    state.pickedInRound = [];
    showToast(`Putaran ${state.round} resmi dibuka. Poin tertinggi memilih duluan.`);
  }
}

function getCurrentPickerId() {
  const hasUnassigned = state.tasks.some((t) => !t.assigneeId);
  if (!hasUnassigned) return null;
  return state.turnOrder.find((id) => !state.pickedInRound.includes(id)) || null;
}

function pickTask(taskId) {
  syncRoundState();
  const pickerId = getCurrentPickerId();
  if (!pickerId || pickerId !== state.activeUserId) {
    showToast('Belum giliranmu untuk memilih tugas.');
    return;
  }

  const task = state.tasks.find((t) => t.id === taskId);
  if (!task || task.assigneeId) {
    showToast('Tugas sudah diambil anggota lain.');
    return;
  }

  task.assigneeId = pickerId;
  task.roundAssigned = state.round;
  task.status = 'dikerjakan';
  state.pickedInRound.push(pickerId);

  syncRoundState();
  saveState(true);
  renderAll();
  showToast(`Berhasil memilih tugas "${task.title}".`);
}

/* =========================================================
   6. CEK SILANG & ROTASI OTOMATIS LEWAT 24 JAM
   ========================================================= */

function pickRandomChecker(task, excludeCurrentChecker = false) {
  const forbidden = new Set([task.assigneeId]);
  if (task.helperId) forbidden.add(task.helperId);
  if (task.helpCandidateId) forbidden.add(task.helpCandidateId);

  let candidates = state.members.filter((m) => !forbidden.has(m.id));
  if (excludeCurrentChecker && task.checkerId) {
    const otherCandidates = candidates.filter((m) => m.id !== task.checkerId);
    if (otherCandidates.length > 0) {
      candidates = otherCandidates;
    }
  }

  if (candidates.length === 0) {
    candidates = state.members.filter((m) => m.id !== task.assigneeId);
  }
  const chosen = candidates[Math.floor(Math.random() * candidates.length)];
  return chosen ? chosen.id : null;
}

function checkExpiredCheckers() {
  let changed = false;
  const now = Date.now();

  state.tasks.forEach((task) => {
    if (task.status === 'menunggu_cek' && task.checkerAssignedAt) {
      if (now - task.checkerAssignedAt >= CHECKER_TIMEOUT_MS) {
        const newCheckerId = pickRandomChecker(task, true);
        if (newCheckerId && newCheckerId !== task.checkerId) {
          task.checkerId = newCheckerId;
        }
        task.checkerAssignedAt = now;
        changed = true;
      }
    }
  });

  if (changed) {
    saveState(true);
  }
  return changed;
}

function submitProofLink(taskId, linkRaw) {
  const task = state.tasks.find((t) => t.id === taskId);
  if (!task || task.assigneeId !== state.activeUserId) return;

  const formatted = safeUrl(linkRaw);
  if (!formatted || formatted.length < 10) {
    showToast('Masukkan tautan bukti yang valid terlebih dahulu.');
    return;
  }

  task.proofLink = formatted;
  task.submittedAt = Date.now();
  task.status = 'menunggu_cek';
  task.checkerId = pickRandomChecker(task, false);
  task.checkerAssignedAt = Date.now();

  saveState(true);
  renderAll();
  const checker = getMemberById(task.checkerId);
  if (checker) {
    showToast(`Bukti dikirim. Pengecek acak: ${checker.name}.`);
  } else {
    showToast('Bukti dikirim. Menunggu anggota lain bergabung untuk cek silang.');
  }
}

function reviewTask(taskId, decision, note = '') {
  const task = state.tasks.find((t) => t.id === taskId);
  if (!task || task.status !== 'menunggu_cek') return;
  if (task.checkerId !== state.activeUserId) {
    showToast('Hanya pengecek terpilih yang dapat menilai tugas ini.');
    return;
  }

  if (decision === 'setujui') {
    task.status = 'disetujui';
    task.approvedBy = state.activeUserId;
    task.approvedAt = Date.now();
    task.revisionNote = '';

    syncRoundState();
    saveState(true);
    renderAll();

    if (areAllTasksApproved()) {
      showToast('Semua tugas selesai disetujui. Gelar akhir proyek kini tersedia di Dashboard.');
    } else {
      showToast(`Tugas "${task.title}" disetujui. Kamu mendapat +2 poin cek silang.`);
    }
  } else if (decision === 'revisi') {
    task.status = 'revisi';
    task.revisionCount = (task.revisionCount || 0) + 1;
    task.revisionNote = note.trim() || 'Mohon periksa kembali dan kirim ulang bukti.';
    task.checkerId = null;
    task.checkerAssignedAt = null;

    saveState(true);
    renderAll();
    showToast(`Tugas "${task.title}" dikembalikan untuk revisi.`);
  }
}

function simulateCheckerTimeout(taskId) {
  const task = state.tasks.find((t) => t.id === taskId);
  if (!task || task.status !== 'menunggu_cek') return;
  const oldChecker = getMemberById(task.checkerId);
  task.checkerAssignedAt = Date.now() - CHECKER_TIMEOUT_MS - 1000;
  checkExpiredCheckers();
  renderAll();
  const newChecker = getMemberById(task.checkerId);
  showToast(
    `Simulasi >24 jam: pengecek diganti dari ${oldChecker?.name || '-'} ke ${newChecker?.name || '-'}.`
  );
}

/* =========================================================
   7. BUTUH BANTUAN & KONFIRMASI PENOLONG
   ========================================================= */

function requestHelp(taskId, note) {
  const task = state.tasks.find((t) => t.id === taskId);
  if (!task || task.assigneeId !== state.activeUserId) return;
  if (!note.trim()) {
    showToast('Tuliskan kesulitan yang kamu hadapi terlebih dahulu.');
    return;
  }

  task.helpRequested = true;
  task.helpNote = note.trim();
  saveState(true);
  renderAll();
  showToast('Permintaan bantuan dikirim ke tim.');
}

function offerHelp(taskId) {
  const task = state.tasks.find((t) => t.id === taskId);
  if (!task || !task.helpRequested) return;
  if (task.assigneeId === state.activeUserId) {
    showToast('Kamu tidak bisa membantu tugas milikmu sendiri.');
    return;
  }
  if (task.checkerId === state.activeUserId) {
    showToast('Pengecek tugas tidak bisa merangkap sebagai penolong.');
    return;
  }

  task.helpCandidateId = state.activeUserId;
  saveState(true);
  renderAll();
  showToast('Tawaran bantuan dikirim. Menunggu konfirmasi pemilik tugas.');
}

function confirmHelper(taskId) {
  const task = state.tasks.find((t) => t.id === taskId);
  if (!task || task.assigneeId !== state.activeUserId || !task.helpCandidateId) return;

  task.helperId = task.helpCandidateId;
  task.helperCandidateId = null;
  task.helperConfirmed = true;
  task.helpRequested = false;

  if (task.checkerId === task.helperId) {
    task.checkerId = pickRandomChecker(task, true);
    task.checkerAssignedAt = Date.now();
  }

  saveState(true);
  renderAll();
  const helper = getMemberById(task.helperId);
  showToast(`${helper ? helper.name : 'Penolong'} dikonfirmasi (+3 poin saat disetujui).`);
}

/* =========================================================
   8. COLEK WHATSAPP + DIALOG MASKOT MENUNJUK
   ========================================================= */

function formatWaNumber(raw) {
  let cleaned = String(raw || '').replace(/[^\d]/g, '');
  if (cleaned.startsWith('0')) {
    cleaned = '62' + cleaned.slice(1);
  }
  return cleaned;
}

function buildColekMessage(memberName, taskTitle) {
  return `Halo ${memberName}, mau mengingatkan tugas ${taskTitle} ya. Semangat!`;
}

function openColekDialog(taskId) {
  const task = state.tasks.find((t) => t.id === taskId);
  if (!task || !task.assigneeId || task.status === 'disetujui') return;

  const today = getTodayDateKey();
  if (task.lastNudgeDate === today) {
    showToast('Tugas ini sudah dicolek hari ini (maksimal 1x sehari).');
    return;
  }

  const member = getMemberById(task.assigneeId);
  if (!member) return;

  uiState.colekTaskId = taskId;
  const phone = formatWaNumber(member.whatsapp);
  const message = buildColekMessage(member.name, task.title);

  const body = document.getElementById('colekModalBody');
  body.innerHTML = `
    <div class="colek-preview">
      <img src="mascot-pointing.svg" alt="Taski menunjuk" class="mascot-md" />
      <div>
        <div class="card-title">${escapeHtml(member.name)}</div>
        <div class="muted">WhatsApp: +${escapeHtml(phone)}</div>
      </div>
      <div class="colek-message-box">
        <div class="muted" style="font-size:0.74rem; font-weight:700; margin-bottom:4px;">Pesan yang akan dikirim:</div>
        <div>"${escapeHtml(message)}"</div>
      </div>
      <div class="btn-group" style="width:100%; justify-content:stretch;">
        <button type="button" class="btn btn-outline" style="flex:1;" data-close-modal="colekModal">Batal</button>
        <button type="button" id="confirmColekWaBtn" class="btn btn-dark" style="flex:1;">
          ${icon('external', 'icon-xs')}
          <span>Buka WhatsApp</span>
        </button>
      </div>
    </div>
  `;

  openModal('colekModal');

  body.querySelector('[data-close-modal="colekModal"]').addEventListener('click', () => {
    closeModal('colekModal');
  });

  document.getElementById('confirmColekWaBtn').addEventListener('click', () => {
    executeColek(taskId);
  });
}

function executeColek(taskId) {
  const task = state.tasks.find((t) => t.id === taskId);
  if (!task || !task.assigneeId || task.status === 'disetujui') return;

  const today = getTodayDateKey();
  if (task.lastNudgeDate === today) {
    closeModal('colekModal');
    showToast('Tugas ini sudah dicolek hari ini (maksimal 1x sehari).');
    return;
  }

  const member = getMemberById(task.assigneeId);
  if (!member) return;

  const phone = formatWaNumber(member.whatsapp);
  const message = buildColekMessage(member.name, task.title);
  const url = `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;

  task.lastNudgeDate = today;
  saveState(true);
  closeModal('colekModal');
  renderAll();
  window.open(url, '_blank', 'noopener,noreferrer');
  showToast(`Membuka WhatsApp untuk mengingatkan ${member.name}.`);
}

/* =========================================================
   9. AKSI KETUA (PROYEK, ANGGOTA, DAFTAR TUGAS)
   ========================================================= */

function shuffleTurnOrder() {
  if (state.round !== 1 || state.pickedInRound.length > 0) {
    showToast('Urutan hanya bisa diacak sebelum ada tugas yang diambil di Putaran 1.');
    return;
  }
  state.turnOrder = shuffleArray(state.members.map((m) => m.id));
  saveState(true);
  renderAll();
  showToast('Urutan giliran Putaran 1 berhasil diacak.');
}

function updateProject(name, deadlineStr, leaderId) {
  if (!name.trim() || !deadlineStr) {
    showToast('Nama proyek dan deadline wajib diisi.');
    return;
  }
  state.project.name = name.trim();
  state.project.deadline = new Date(deadlineStr).getTime();
  if (leaderId && state.members.some((m) => m.id === leaderId)) {
    state.project.leaderId = leaderId;
  }
  saveState(true);
  renderAll();
  showToast('Informasi proyek diperbarui.');
}

async function inviteMemberByUsername(rawUsername) {
  if (!supabaseClient || !state) return;
  const username = String(rawUsername || '').trim().toLowerCase().replace(/^@/, '');
  if (!username) {
    showToast('Masukkan username teman yang ingin diundang.');
    return;
  }
  const { data: userRow, error } = await supabaseClient
    .from('users')
    .select('id, username, name, whatsapp')
    .eq('username', username)
    .maybeSingle();

  if (error) {
    showToast('Gagal mencari username.');
    return;
  }
  if (!userRow) {
    showToast(`Username @${username} belum terdaftar.`);
    return;
  }
  if (findMemberForUser(state.members, userRow)) {
    showToast(`${userRow.name} (@${username}) sudah ada di kelompok ini.`);
    return;
  }

  const newId = uid('m');
  state.members.push({ id: newId, userId: userRow.id, name: userRow.name, whatsapp: userRow.whatsapp });
  if (!state.turnOrder.includes(newId)) {
    state.turnOrder.push(newId);
  }
  saveState(true);
  renderAll();
  showToast(`@${username} (${userRow.name}) berhasil ditambahkan ke kelompok.`);
}

function saveMemberForm(name, whatsapp) {
  const cleanName = name.trim();
  const cleanWa = whatsapp.trim();
  if (!cleanName || !cleanWa) {
    showToast('Nama dan nomor WhatsApp wajib diisi.');
    return;
  }

  if (uiState.editingMemberId) {
    const member = getMemberById(uiState.editingMemberId);
    if (member) {
      member.name = cleanName;
      member.whatsapp = cleanWa;
      showToast(`Data anggota "${cleanName}" diperbarui.`);
    }
    uiState.editingMemberId = null;
  } else {
    const newId = uid('m');
    state.members.push({ id: newId, name: cleanName, whatsapp: cleanWa });
    state.turnOrder.push(newId);
    showToast(`Anggota "${cleanName}" ditambahkan.`);
  }

  saveState(true);
  renderAll();
}

function deleteMember(memberId) {
  if (isLeader(memberId)) {
    showToast('Ketua kelompok tidak dapat dihapus.');
    return;
  }
  const hasTasks = state.tasks.some(
    (t) =>
      t.assigneeId === memberId ||
      t.approvedBy === memberId ||
      t.checkerId === memberId ||
      t.helperId === memberId ||
      t.helpCandidateId === memberId
  );
  if (hasTasks) {
    showToast('Anggota sudah terlibat pada tugas yang berjalan atau disetujui.');
    return;
  }

  state.members = state.members.filter((m) => m.id !== memberId);
  state.turnOrder = state.turnOrder.filter((id) => id !== memberId);
  state.pickedInRound = state.pickedInRound.filter((id) => id !== memberId);
  if (state.activeUserId === memberId) {
    setDeviceActiveUser(state.project.leaderId);
  }

  saveState(true);
  renderAll();
  showToast('Anggota dihapus.');
}

function saveTaskForm(title, weight, deadlineStr) {
  if (!title.trim() || !deadlineStr) {
    showToast('Nama tugas dan deadline wajib diisi.');
    return;
  }

  if (uiState.editingTaskId) {
    const existing = state.tasks.find((t) => t.id === uiState.editingTaskId);
    if (existing && !existing.assigneeId) {
      existing.title = title.trim();
      existing.weight = Number(weight);
      existing.deadline = new Date(deadlineStr).getTime();
      showToast(`Tugas "${existing.title}" diperbarui.`);
    }
    uiState.editingTaskId = null;
  } else {
    state.tasks.push({
      id: uid('t'),
      title: title.trim(),
      weight: Number(weight),
      deadline: new Date(deadlineStr).getTime(),
      roundAssigned: null,
      assigneeId: null,
      status: 'belum',
      proofLink: '',
      submittedAt: null,
      checkerId: null,
      checkerAssignedAt: null,
      approvedBy: null,
      approvedAt: null,
      revisionCount: 0,
      revisionNote: '',
      helpRequested: false,
      helpNote: '',
      helpCandidateId: null,
      helperId: null,
      helperConfirmed: false,
      lastNudgeDate: null
    });
    showToast(`Tugas "${title.trim()}" ditambahkan.`);
  }

  syncRoundState();
  saveState(true);
  renderAll();
}

function deleteTask(taskId) {
  const task = state.tasks.find((t) => t.id === taskId);
  if (!task) return;
  if (task.assigneeId) {
    showToast('Tugas yang sudah diambil tidak bisa dihapus.');
    return;
  }
  state.tasks = state.tasks.filter((t) => t.id !== taskId);
  syncRoundState();
  saveState(true);
  renderAll();
  showToast('Tugas dihapus.');
}

/* =========================================================
   10. SPLASH, ONBOARDING & MODAL KONTROL
   ========================================================= */

let splashTimer = null;

function startSplashAndOnboarding(force = false) {
  if (!force && sessionStorage.getItem(ONBOARD_KEY) === '1') {
    document.getElementById('splashScreen').classList.add('hidden');
    document.getElementById('onboardingScreen').classList.add('hidden');
    return;
  }

  const splash = document.getElementById('splashScreen');
  const onboarding = document.getElementById('onboardingScreen');
  onboarding.classList.add('hidden');
  splash.classList.remove('hidden');

  if (splashTimer) clearTimeout(splashTimer);
  splashTimer = setTimeout(() => {
    enterOnboarding();
  }, 1700);
}

function enterOnboarding() {
  if (splashTimer) {
    clearTimeout(splashTimer);
    splashTimer = null;
  }
  document.getElementById('splashScreen').classList.add('hidden');
  uiState.onboardingStep = 0;
  renderOnboardingSlide();
  document.getElementById('onboardingScreen').classList.remove('hidden');
}

function renderOnboardingSlide() {
  const step = uiState.onboardingStep;
  const slide = ONBOARDING_SLIDES[step] || ONBOARDING_SLIDES[0];

  document.getElementById('onboardingStepLabel').textContent = `${step + 1} dari ${ONBOARDING_SLIDES.length}`;
  document.getElementById('onboardingTitle').textContent = slide.title;
  document.getElementById('onboardingDesc').textContent = slide.desc;

  const dotsEl = document.getElementById('onboardingDots');
  dotsEl.innerHTML = ONBOARDING_SLIDES.map((_, idx) =>
    `<span class="onboarding-dot ${idx === step ? 'active' : ''}"></span>`
  ).join('');

  const nextBtn = document.getElementById('onboardingNextBtn');
  nextBtn.textContent = step === ONBOARDING_SLIDES.length - 1 ? 'Mulai Sekarang' : 'Lanjut';
}

function finishOnboarding() {
  sessionStorage.setItem(ONBOARD_KEY, '1');
  document.getElementById('splashScreen').classList.add('hidden');
  document.getElementById('onboardingScreen').classList.add('hidden');
}

function openModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.remove('hidden');
}

function closeModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.add('hidden');
}

function openProfileModal() {
  const body = document.getElementById('profileModalBody');
  const activeMember = getMemberById(state.activeUserId);
  const joinCode = state.project.joinCode || '-';
  const inviteUrl = state.project.joinCode ? getInviteUrl(state.project.joinCode) : '';

  const syncSectionHtml = syncState.supabaseConnected
    ? `
      <div class="notice-box highlight-turn">
        <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
          <strong>${icon('wifi', 'icon-xs')} Kode Undangan Kelompok</strong>
          <span class="chip chip-dark">${escapeHtml(joinCode)}</span>
        </div>
        <p class="muted" style="margin:6px 0 8px;">Bagikan kode atau tautan di bawah agar teman bisa login dan langsung bergabung ke kelompok ini:</p>
        ${
          inviteUrl
            ? `<div style="display:flex; align-items:center; justify-content:space-between; gap:8px; background:#fff; padding:8px 10px; border-radius:10px; border:1px solid var(--border-line);">
                <code style="font-size:0.78rem; word-break:break-all;">${escapeHtml(inviteUrl)}</code>
                <button type="button" class="btn btn-outline btn-sm" data-copy-url="${escapeHtml(inviteUrl)}">${icon('copy', 'icon-xs')} Salin</button>
              </div>`
            : ''
        }
      </div>
    `
    : `
      <div class="notice-box">
        <strong>Koneksi Supabase Terputus</strong>
        <p class="muted" style="margin:4px 0 0;">Periksa koneksi internet Anda lalu muat ulang halaman.</p>
      </div>
    `;

  body.innerHTML = `
    <div class="member-row">
      <div class="member-info">
        <span class="member-avatar">${escapeHtml(getInitials(activeMember?.name || 'U'))}</span>
        <div>
          <strong style="display:block; font-size:0.95rem;">${escapeHtml(activeMember?.name || '-')}</strong>
          <span class="muted" style="font-size:0.78rem;">${isLeader(activeMember?.id) ? 'Ketua Kelompok' : 'Anggota Kelompok'} · ${escapeHtml(activeMember?.whatsapp || '-')}</span>
        </div>
      </div>
      <span class="chip chip-blue">Aktif</span>
    </div>

    ${syncSectionHtml}

    <div class="btn-group" style="justify-content:space-between; padding-top:4px;">
      <button type="button" id="switchGroupAuthBtn" class="btn btn-outline btn-sm">${icon('users', 'icon-xs')} Gabung / Buat Kelompok</button>
      <div class="btn-group">
        <button type="button" id="replayIntroBtn" class="btn btn-outline btn-sm">Pengenalan</button>
        <button type="button" id="logoutBtn" class="btn btn-danger btn-sm">Keluar</button>
      </div>
    </div>
  `;

  openModal('profileModal');

  body.querySelectorAll('[data-copy-url]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const url = btn.dataset.copyUrl;
      try {
        await navigator.clipboard.writeText(url);
        showToast('Tautan undangan disalin ke clipboard.');
      } catch (_) {
        showToast(url);
      }
    });
  });

  document.getElementById('switchGroupAuthBtn').addEventListener('click', () => {
    closeModal('profileModal');
    showGroupGateScreen('join', true);
  });

  document.getElementById('replayIntroBtn').addEventListener('click', () => {
    closeModal('profileModal');
    startSplashAndOnboarding(true);
  });

  document.getElementById('logoutBtn').addEventListener('click', logoutUser);
}

/* =========================================================
   11. RENDER HEADER & NAVIGASI KAPSUL BAWAH
   ========================================================= */

function renderHeader() {
  const activeMember = getMemberById(state.activeUserId) || state.members[0];
  const approvedCount = state.tasks.filter((t) => t.status === 'disetujui').length;

  document.getElementById('headerProjectName').textContent = state.project.name || 'TaskiTaski';
  document.getElementById('headerRoundMeta').textContent = `Putaran ${state.round} · ${approvedCount}/${state.tasks.length} selesai`;
  document.getElementById('profileAvatar').textContent = getInitials(activeMember?.name || 'T');
  document.getElementById('profileName').textContent = activeMember?.name?.split(' ')[0] || 'Pengguna';
  document.getElementById('profileRole').textContent = isLeader(activeMember?.id) ? 'Ketua' : 'Anggota';
}

function renderBottomNav() {
  const nav = document.getElementById('bottomNav');
  const items = [
    { id: 'beranda', label: 'Beranda', iconName: 'home' },
    { id: 'tugas', label: 'Daftar Tugas', iconName: 'tasks' },
    { id: 'giliran', label: 'Giliran Pilih', iconName: 'turn' },
    { id: 'dashboard', label: 'Dashboard', iconName: 'dashboard' }
  ];

  const activeNavId = uiState.activeTab === 'buat-proyek' ? 'beranda' : uiState.activeTab;

  nav.innerHTML = `
    <div class="floating-nav">
      ${items
        .map(
          (item) => `
            <button type="button" class="nav-item ${activeNavId === item.id ? 'active' : ''}" data-nav-tab="${item.id}">
              ${icon(item.iconName, 'icon-sm')}
              <span>${item.label}</span>
            </button>
          `
        )
        .join('')}
    </div>
  `;

  nav.querySelectorAll('[data-nav-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      uiState.activeTab = btn.dataset.navTab;
      renderAll();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });
}

/* =========================================================
   12. HALAMAN-HALAMAN UTAMA (BERANDA, BUAT PROYEK, TUGAS, GILIRAN, DASHBOARD)
   ========================================================= */

function renderEmptyTasksState(showCta = true) {
  const leader = isLeader(state.activeUserId);
  return `
    <section class="card empty-state">
      <img src="mascot-standing.svg" alt="Taski berdiri menunggu tugas" class="mascot-md" />
      <h3>Belum ada tugas. Yuk mulai!</h3>
      <p>Tambahkan daftar tugas proyek agar anggota tim bisa mulai memilih giliran dan bekerja bersama.</p>
      ${
        showCta && leader
          ? `<button type="button" class="btn btn-dark" data-go-tab="buat-proyek">${icon('plus', 'icon-xs')} Tambah Tugas Sekarang</button>`
          : ''
      }
    </section>
  `;
}

function renderBeranda() {
  const activeMember = getMemberById(state.activeUserId);
  const leader = isLeader(state.activeUserId);
  const totalTasks = state.tasks.length;
  const approvedCount = state.tasks.filter((t) => t.status === 'disetujui').length;
  const progressPct = totalTasks > 0 ? Math.round((approvedCount / totalTasks) * 100) : 0;

  const statsMap = calculateMemberStats();
  const myStat = statsMap[state.activeUserId] || { points: 0, completedCount: 0 };
  const ranked = getRankedMembers();
  const myRank = ranked.findIndex((r) => r.member.id === state.activeUserId) + 1;

  const pickerId = getCurrentPickerId();
  const picker = getMemberById(pickerId);
  const tasksToCheckCount = state.tasks.filter(
    (t) => t.status === 'menunggu_cek' && t.checkerId === state.activeUserId
  ).length;

  return `
    <div class="page-hero">
      <div>
        <div class="greeting-eyebrow">${leader ? 'Beranda Ketua Kelompok' : 'Beranda Anggota'}</div>
        <h1 class="page-title">Halo, ${escapeHtml(activeMember?.name || 'Rekan')}</h1>
        <p class="page-subtitle">Pantau progres proyek, pembagian tugas, dan kontribusi tim dalam satu tempat.</p>
      </div>
      ${
        leader
          ? `<button type="button" class="btn btn-dark" data-go-tab="buat-proyek">
              ${icon('plus', 'icon-xs')}
              <span>Buat Proyek</span>
            </button>`
          : `<button type="button" class="btn btn-dark" data-go-tab="giliran">
              ${icon('turn', 'icon-xs')}
              <span>Buka Giliran Pilih</span>
            </button>`
      }
    </div>

    <!-- 3 Kartu Ringkasan: Proyek, Tugas Selesai, Poin -->
    <div class="grid-3">
      <section class="card summary-card">
        <div>
          <div class="summary-label">Proyek Aktif</div>
          <div class="summary-value" style="font-size:1.12rem;">${escapeHtml(state.project.name)}</div>
          <div class="summary-foot">Deadline: ${formatDateTime(state.project.deadline)}</div>
        </div>
        <div class="card-icon-box">${icon('folder', 'icon-md')}</div>
      </section>

      <section class="card summary-card">
        <div>
          <div class="summary-label">Tugas Selesai</div>
          <div class="summary-value">${approvedCount} / ${totalTasks}</div>
          <div class="summary-foot">Putaran ${state.round} berjalan</div>
        </div>
        ${renderPercentageRing(progressPct, 'sm')}
      </section>

      <section class="card summary-card">
        <div>
          <div class="summary-label">Poin Saya</div>
          <div class="summary-value">${myStat.points} Poin</div>
          <div class="summary-foot">Peringkat #${myRank > 0 ? myRank : '-'} dari ${state.members.length} anggota</div>
        </div>
        <div class="card-icon-box">${icon('award', 'icon-md')}</div>
      </section>
    </div>

    <!-- Kartu Proyek Penting (Aksen Biru) -->
    <section class="card card-accent">
      <div class="card-header" style="margin-bottom:10px;">
        <div>
          <div class="card-subtitle">Status Kolaborasi Tim · Kode: <strong>${escapeHtml(state.project.joinCode || '-')}</strong></div>
          <h2 class="card-title" style="font-size:1.16rem; margin-top:2px;">${escapeHtml(state.project.name)}</h2>
        </div>
        <span class="chip" style="background:rgba(255,255,255,0.18); color:#fff; border-color:rgba(255,255,255,0.28);">
          Putaran ${state.round}
        </span>
      </div>
      <p class="card-subtitle" style="margin:0 0 14px;">
        ${
          totalTasks === 0
            ? 'Belum ada tugas yang terdaftar di proyek ini.'
            : pickerId
              ? `Giliran memilih saat ini: ${escapeHtml(picker?.name || '-')}.`
              : 'Semua tugas sudah diambil. Fokus penyelesaian dan cek silang.'
        }
        ${tasksToCheckCount > 0 ? ` Ada ${tasksToCheckCount} tugas menunggu pengecekanmu.` : ''}
      </p>
      <div class="btn-group">
        <button type="button" class="btn btn-white btn-sm" data-go-tab="tugas">
          ${icon('tasks', 'icon-xs')}
          <span>Lihat Daftar Tugas</span>
        </button>
        ${
          leader
            ? `<button type="button" class="btn btn-sm" style="background:rgba(255,255,255,0.16); color:#fff; border-color:rgba(255,255,255,0.28);" data-go-tab="buat-proyek">
                ${icon('edit', 'icon-xs')}
                <span>Kelola Proyek &amp; Anggota</span>
              </button>`
            : ''
        }
      </div>
    </section>

    <!-- Daftar Proyek & Ringkasan Anggota -->
    <div class="grid-2">
      <section class="card">
        <div class="card-header">
          <div class="card-title-wrap">
            <div class="card-icon-box">${icon('folder', 'icon-sm')}</div>
            <div>
              <h2 class="card-title">Daftar Proyek (${projectsList.length || 1})</h2>
              <div class="card-subtitle">Klik proyek untuk berpindah ruang kerja tim</div>
            </div>
          </div>
          ${leader ? '<button type="button" class="btn btn-dark btn-sm" data-go-tab="buat-proyek">Kelola / Buat</button>' : ''}
        </div>
        <div class="stack-sm">
          ${(projectsList.length > 0
            ? projectsList
            : [{ id: activeProjectId, name: state.project.name, deadline: state.project.deadline, memberCount: state.members.length, taskCount: totalTasks, approvedCount }]
          )
            .map((p) => {
              const isCurrent = p.id === activeProjectId;
              const pct = p.taskCount > 0 ? Math.round((p.approvedCount / p.taskCount) * 100) : 0;
              return `
                <div class="task-card" style="${isCurrent ? 'border-color: var(--blue); background: var(--blue-soft);' : ''}">
                  <div class="task-card-top">
                    <div>
                      <h3 class="task-title">${escapeHtml(p.name)}</h3>
                      <div class="task-meta-row">
                        <span class="meta-item">${icon('clock', 'icon-xs')} ${formatDateTime(p.deadline)}</span>
                        <span class="meta-item">${icon('users', 'icon-xs')} ${p.memberCount} anggota</span>
                      </div>
                    </div>
                    ${
                      isCurrent
                        ? `<span class="chip chip-dark">Aktif · ${pct}%</span>`
                        : `<button type="button" class="btn btn-outline btn-sm" data-switch-project="${escapeHtml(p.id)}">Buka (${pct}%)</button>`
                    }
                  </div>
                  <div class="progress-track">
                    <div class="progress-fill" style="width:${pct}%;"></div>
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <div class="card-title-wrap">
            <div class="card-icon-box">${icon('users', 'icon-sm')}</div>
            <div>
              <h2 class="card-title">Anggota Kelompok</h2>
              <div class="card-subtitle">${state.members.length} anggota aktif</div>
            </div>
          </div>
        </div>
        <div class="stack-sm">
          ${state.members
            .map((m) => {
              const mStat = statsMap[m.id] || { points: 0 };
              return `
                <div class="member-row">
                  <div class="member-info">
                    <span class="member-avatar">${escapeHtml(getInitials(m.name))}</span>
                    <div>
                      <strong style="font-size:0.88rem;">${escapeHtml(m.name)}</strong>
                      <div class="muted" style="font-size:0.76rem;">${isLeader(m.id) ? 'Ketua Kelompok' : 'Anggota'}</div>
                    </div>
                  </div>
                  <span class="chip chip-blue">${mStat.points} Poin</span>
                </div>
              `;
            })
            .join('')}
        </div>
      </section>
    </div>
  `;
}

function renderBuatProyek() {
  if (!isLeader(state.activeUserId)) {
    return `
      <section class="card">
        <div class="card-header">
          <h2 class="card-title">Akses Khusus Ketua</h2>
        </div>
        <p class="muted">Hanya Ketua Kelompok yang dapat mengubah pengaturan proyek, anggota, dan daftar tugas. Gunakan menu Profil di kanan atas untuk berganti peran demo jika diperlukan.</p>
        <div>
          <button type="button" class="btn btn-dark btn-sm" data-go-tab="beranda">Kembali ke Beranda</button>
        </div>
      </section>
    `;
  }

  const editingMember = uiState.editingMemberId ? getMemberById(uiState.editingMemberId) : null;
  const editingTask = uiState.editingTaskId ? state.tasks.find((t) => t.id === uiState.editingTaskId && !t.assigneeId) : null;
  const defaultTaskDeadline = toDatetimeLocalValue(editingTask ? editingTask.deadline : Date.now() + 3 * 24 * 60 * 60 * 1000);
  const editWeight = editingTask ? editingTask.weight : 10;

  return `
    <div class="page-hero">
      <div>
        <button type="button" class="btn btn-outline btn-sm" data-go-tab="beranda" style="margin-bottom:10px;">
          ${icon('arrowLeft', 'icon-xs')}
          <span>Kembali ke Beranda</span>
        </button>
        <h1 class="page-title">Buat &amp; Kelola Proyek</h1>
        <p class="page-subtitle">Atur informasi proyek, ketua, anggota kelompok, dan daftar tugas berbobot.</p>
      </div>
      <div class="btn-group">
        <button type="button" id="startBlankProjectBtn" class="btn btn-dark btn-sm">
          ${icon('plus', 'icon-xs')}
          <span>Proyek Baru</span>
        </button>
        <button type="button" id="deleteProjectBtn" class="btn btn-danger btn-sm">${icon('trash', 'icon-xs')} Hapus Proyek</button>
      </div>
    </div>

    <div class="grid-2">
      <!-- Form Proyek -->
      <section class="card">
        <div class="card-header">
          <div class="card-title-wrap">
            <div class="card-icon-box">${icon('folder', 'icon-sm')}</div>
            <div>
              <h2 class="card-title">Detail Proyek</h2>
              <div class="card-subtitle">Nama proyek, ketua, dan batas waktu pengumpulan</div>
            </div>
          </div>
        </div>
        <form id="projectForm" class="form-grid">
          <div class="field">
            <label for="projectNameInput">Nama Proyek</label>
            <input id="projectNameInput" class="input" type="text" value="${escapeHtml(state.project.name)}" required />
          </div>
          <div class="form-row">
            <div class="field">
              <label for="projectDeadlineInput">Deadline Proyek</label>
              <input id="projectDeadlineInput" class="input" type="datetime-local" value="${toDatetimeLocalValue(state.project.deadline)}" required />
            </div>
            <div class="field">
              <label for="projectLeaderSelect">Ketua Kelompok</label>
              <select id="projectLeaderSelect" class="select">
                ${state.members
                  .map((m) => `<option value="${escapeHtml(m.id)}" ${m.id === state.project.leaderId ? 'selected' : ''}>${escapeHtml(m.name)}</option>`)
                  .join('')}
              </select>
            </div>
          </div>
          <div>
            <button type="submit" class="btn btn-dark">Simpan Proyek</button>
          </div>
        </form>
      </section>

      <!-- Kelola Anggota -->
      <section class="card">
        <div class="card-header">
          <div class="card-title-wrap">
            <div class="card-icon-box">${icon('users', 'icon-sm')}</div>
            <div>
              <h2 class="card-title">Anggota Kelompok (${state.members.length})</h2>
              <div class="card-subtitle">Undang via username atau bagikan kode: <strong>${escapeHtml(state.project.joinCode || '-')}</strong></div>
            </div>
          </div>
        </div>
        <form id="inviteUsernameForm" class="form-grid" style="margin-bottom: 12px;">
          <div class="field">
            <label for="inviteUsernameInput">Undang Teman via Username</label>
            <div class="btn-group">
              <input id="inviteUsernameInput" class="input" style="flex:1;" type="text" placeholder="Contoh: maya01" />
              <button type="submit" class="btn btn-blue btn-sm">${icon('plus', 'icon-xs')} Undang</button>
            </div>
          </div>
        </form>
        <form id="memberForm" class="form-grid" style="margin-bottom: 14px;">
          <div class="form-row">
            <div class="field">
              <label for="memberNameInput">${editingMember ? 'Ubah Nama Anggota' : 'Nama Anggota'}</label>
              <input id="memberNameInput" class="input" type="text" placeholder="Contoh: Nadia Kusuma" value="${escapeHtml(editingMember?.name || '')}" required />
            </div>
            <div class="field">
              <label for="memberWaInput">Nomor WhatsApp</label>
              <input id="memberWaInput" class="input" type="text" placeholder="Contoh: 08123456789" value="${escapeHtml(editingMember?.whatsapp || '')}" required />
            </div>
          </div>
          <div class="btn-group">
            <button type="submit" class="btn btn-dark btn-sm">
              ${icon('plus', 'icon-xs')}
              <span>${editingMember ? 'Simpan Perubahan' : 'Tambah Anggota'}</span>
            </button>
            ${editingMember ? '<button type="button" id="cancelEditMember" class="btn btn-outline btn-sm">Batal</button>' : ''}
          </div>
        </form>
        <div class="stack-sm">
          ${state.members
            .map((m) => {
              const leader = isLeader(m.id);
              return `
                <div class="member-row">
                  <div class="member-info">
                    <span class="member-avatar">${escapeHtml(getInitials(m.name))}</span>
                    <div>
                      <strong style="font-size:0.88rem;">${escapeHtml(m.name)}</strong>
                      ${leader ? '<span class="chip chip-blue" style="margin-left:6px;">Ketua</span>' : ''}
                      <div class="muted" style="font-size:0.76rem;">${escapeHtml(m.whatsapp)}</div>
                    </div>
                  </div>
                  <div class="btn-group">
                    <button type="button" class="btn btn-outline btn-sm" data-edit-member="${m.id}">${icon('edit', 'icon-xs')} Ubah</button>
                    <button type="button" class="btn btn-danger btn-sm" data-delete-member="${m.id}" ${leader ? 'disabled' : ''}>${icon('trash', 'icon-xs')} Hapus</button>
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
      </section>
    </div>

    <!-- Tambah / Edit Tugas -->
    <section class="card card-tint">
      <div class="card-header">
        <div class="card-title-wrap">
          <div class="card-icon-box">${icon('tasks', 'icon-sm')}</div>
          <div>
            <h2 class="card-title">${editingTask ? 'Ubah Tugas Kelompok' : 'Isi Tugas Kelompok'}</h2>
            <div class="card-subtitle">Pilih bobot Ringan (5), Sedang (10), atau Berat (20)</div>
          </div>
        </div>
      </div>
      <form id="taskForm" class="form-grid">
        <div class="form-row">
          <div class="field">
            <label for="taskTitleInput">Nama Tugas</label>
            <input id="taskTitleInput" class="input" type="text" placeholder="Contoh: Analisis Kompetitor" value="${escapeHtml(editingTask?.title || '')}" required />
          </div>
          <div class="field">
            <label for="taskDeadlineInput">Deadline Tugas</label>
            <input id="taskDeadlineInput" class="input" type="datetime-local" value="${defaultTaskDeadline}" required />
          </div>
        </div>
        <div class="field">
          <label>Bobot Tugas</label>
          <div class="weight-pills">
            <div class="weight-option">
              <input type="radio" name="taskWeightRadio" id="weight5" value="5" ${editWeight === 5 ? 'checked' : ''} />
              <label for="weight5"><strong>Ringan</strong><span>5 Poin</span></label>
            </div>
            <div class="weight-option">
              <input type="radio" name="taskWeightRadio" id="weight10" value="10" ${editWeight === 10 ? 'checked' : ''} />
              <label for="weight10"><strong>Sedang</strong><span>10 Poin</span></label>
            </div>
            <div class="weight-option">
              <input type="radio" name="taskWeightRadio" id="weight20" value="20" ${editWeight === 20 ? 'checked' : ''} />
              <label for="weight20"><strong>Berat</strong><span>20 Poin</span></label>
            </div>
          </div>
        </div>
        <div class="btn-group">
          <button type="submit" class="btn btn-dark">
            ${icon(editingTask ? 'check' : 'plus', 'icon-xs')}
            <span>${editingTask ? 'Simpan Perubahan Tugas' : 'Tambah Tugas'}</span>
          </button>
          ${editingTask ? '<button type="button" id="cancelEditTask" class="btn btn-outline">Batal</button>' : ''}
        </div>
      </form>
    </section>

    <!-- Daftar Tugas Terdaftar -->
    <section class="card">
      <div class="card-header">
        <h2 class="card-title">Tugas Terdaftar (${state.tasks.length})</h2>
        <span class="card-subtitle">Tugas yang belum diambil masih dapat diubah atau dihapus</span>
      </div>
      ${
        state.tasks.length === 0
          ? renderEmptyTasksState(false)
          : `<div class="stack-sm">
              ${state.tasks
                .map((t) => {
                  const w = WEIGHT_OPTIONS[t.weight] || WEIGHT_OPTIONS[10];
                  const st = STATUS_META[t.status] || STATUS_META.belum;
                  const owner = getMemberById(t.assigneeId);
                  return `
                    <div class="member-row">
                      <div>
                        <strong style="font-size:0.9rem;">${escapeHtml(t.title)}</strong>
                        <div class="task-meta-row">
                          <span class="chip ${w.badgeClass}">${w.label} (${t.weight})</span>
                          <span class="chip ${st.badgeClass}">${st.label}</span>
                          <span class="meta-item">${icon('user', 'icon-xs')} ${owner ? escapeHtml(owner.name) : 'Belum dipilih'}</span>
                          <span class="meta-item">${icon('clock', 'icon-xs')} ${formatDateTime(t.deadline)}</span>
                        </div>
                      </div>
                      <div class="btn-group">
                        ${
                          !t.assigneeId
                            ? `<button type="button" class="btn btn-outline btn-sm" data-edit-task="${t.id}">${icon('edit', 'icon-xs')} Ubah</button>
                               <button type="button" class="btn btn-danger btn-sm" data-delete-task="${t.id}">${icon('trash', 'icon-xs')} Hapus</button>`
                            : '<span class="muted">Sudah berjalan</span>'
                        }
                      </div>
                    </div>
                  `;
                })
                .join('')}
            </div>`
      }
    </section>
  `;
}

function renderColekButton(task) {
  if (!task.assigneeId || task.status === 'disetujui') return '';
  const alreadyNudged = task.lastNudgeDate === getTodayDateKey();
  return `
    <button type="button" class="btn btn-soft btn-sm" data-nudge-id="${task.id}" ${alreadyNudged ? 'disabled' : ''}>
      ${icon('bell', 'icon-xs')}
      <span>${alreadyNudged ? 'Sudah Dicolek' : 'Colek'}</span>
    </button>
  `;
}

function renderMyTaskCard(t) {
  const w = WEIGHT_OPTIONS[t.weight] || WEIGHT_OPTIONS[10];
  const st = STATUS_META[t.status] || STATUS_META.belum;
  const owner = getMemberById(t.assigneeId);
  const checker = getMemberById(t.checkerId);
  const candidate = getMemberById(t.helpCandidateId);
  const helper = getMemberById(t.helperId);

  let bodyHtml = '';

  if (t.status === 'dikerjakan' || t.status === 'revisi') {
    bodyHtml += `
      ${t.revisionNote ? `<div class="notice-box" style="border-color:#F7C7CF; background:#FFF6F7;"><strong>Catatan Revisi:</strong> ${escapeHtml(t.revisionNote)}</div>` : ''}
      <form class="form-grid" data-submit-proof-form="${t.id}">
        <div class="field">
          <label for="proof_${t.id}">Tautan Bukti Pengerjaan</label>
          <input id="proof_${t.id}" class="input" type="text" placeholder="https://docs.google.com/..." value="${escapeHtml(t.proofLink)}" required />
        </div>
        <div class="btn-group">
          <button type="submit" class="btn btn-dark btn-sm">
            ${icon('send', 'icon-xs')}
            <span>Kirim bukti</span>
          </button>
          ${renderColekButton(t)}
        </div>
      </form>
    `;

    if (t.helperConfirmed && helper) {
      bodyHtml += `<div class="notice-box">Dibantu oleh <strong>${escapeHtml(helper.name)}</strong> (+3 poin saat disetujui)</div>`;
    } else if (t.helpCandidateId && candidate) {
      bodyHtml += `
        <div class="notice-box highlight-turn">
          <strong>${escapeHtml(candidate.name)}</strong> menawarkan bantuan untuk tugas ini.
          <div style="margin-top:8px;">
            <button type="button" class="btn btn-blue btn-sm" data-confirm-helper="${t.id}">
              ${icon('check', 'icon-xs')}
              <span>Konfirmasi Penolong</span>
            </button>
          </div>
        </div>
      `;
    } else if (t.helpRequested) {
      bodyHtml += `<div class="notice-box">Permintaan bantuan aktif: "${escapeHtml(t.helpNote)}" — Menunggu rekan merespons.</div>`;
    } else {
      bodyHtml += `
        <form class="form-grid" data-help-form="${t.id}">
          <div class="field">
            <label for="help_${t.id}">Butuh Bantuan? Jelaskan kendalamu</label>
            <input id="help_${t.id}" class="input" type="text" placeholder="Contoh: Butuh bantuan cek rumus atau referensi..." />
          </div>
          <div>
            <button type="submit" class="btn btn-outline btn-sm">
              ${icon('help', 'icon-xs')}
              <span>Butuh Bantuan</span>
            </button>
          </div>
        </form>
      `;
    }
  } else if (t.status === 'menunggu_cek') {
    const elapsed = Date.now() - (t.checkerAssignedAt || Date.now());
    bodyHtml += `
      <div class="notice-box">
        <div>${checker ? `Sedang dicek oleh <strong>${escapeHtml(checker.name)}</strong> (${formatElapsed(elapsed)}).` : 'Menunggu anggota lain bergabung untuk cek silang.'}</div>
        <div class="muted" style="margin-top:4px;">
          Bukti: <a class="inline-link" href="${escapeHtml(t.proofLink)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t.proofLink)}</a>
        </div>
        <div class="btn-group" style="margin-top:10px;">
          <button type="button" class="btn btn-outline btn-sm" data-sim-timeout="${t.id}" title="Simulasi aturan rotasi pengecek lewat 24 jam">
            ${icon('clock', 'icon-xs')}
            <span>Simulasi Lewat 24 Jam</span>
          </button>
          ${renderColekButton(t)}
        </div>
      </div>
    `;
  } else if (t.status === 'disetujui') {
    const onTime = t.submittedAt && t.submittedAt <= t.deadline;
    const earned = onTime ? t.weight : Math.floor(t.weight / 2);
    bodyHtml += `
      <div class="notice-box highlight-turn">
        Selesai dan disetujui. Poin diperoleh: <strong>+${earned} poin</strong> (${onTime ? 'Tepat waktu' : 'Telat — setengah poin dibulatkan ke bawah'}).
      </div>
    `;
  }

  return `
    <article class="task-card">
      <div class="task-card-top">
        <div>
          <h3 class="task-title">${escapeHtml(t.title)}</h3>
          <div class="task-meta-row">
            <span class="meta-item">${icon('user', 'icon-xs')} ${escapeHtml(owner?.name || '-')}</span>
            <span class="meta-item">${icon('clock', 'icon-xs')} ${formatDateTime(t.deadline)}</span>
          </div>
        </div>
        <div class="btn-group">
          <span class="chip ${w.badgeClass}">${w.label} (${t.weight})</span>
          <span class="chip ${st.badgeClass}">${st.label}</span>
        </div>
      </div>
      ${bodyHtml}
    </article>
  `;
}

function renderCheckerCard(t) {
  const owner = getMemberById(t.assigneeId);
  const w = WEIGHT_OPTIONS[t.weight] || WEIGHT_OPTIONS[10];
  const elapsed = Date.now() - (t.checkerAssignedAt || Date.now());

  return `
    <article class="task-card">
      <div class="task-card-top">
        <div>
          <h3 class="task-title">${escapeHtml(t.title)}</h3>
          <div class="task-meta-row">
            <span class="meta-item">${icon('user', 'icon-xs')} ${escapeHtml(owner?.name || '-')}</span>
            <span class="meta-item">${icon('clock', 'icon-xs')} ${formatElapsed(elapsed)}</span>
          </div>
        </div>
        <div class="btn-group">
          <span class="chip ${w.badgeClass}">${w.label} (${t.weight})</span>
          <span class="chip badge-menunggu_cek">Menunggu cek</span>
        </div>
      </div>
      <div class="muted">
        Bukti kirim: <a class="inline-link" href="${escapeHtml(t.proofLink)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t.proofLink)}</a>
      </div>
      <div class="field">
        <label for="revNote_${t.id}">Catatan (opsional jika Revisi)</label>
        <input id="revNote_${t.id}" class="input" type="text" placeholder="Contoh: Lengkapi sumber referensi halaman 3" />
      </div>
      <div class="btn-group">
        <button type="button" class="btn btn-dark btn-sm" data-approve-task="${t.id}">
          ${icon('check', 'icon-xs')}
          <span>Setujui (+2 Poin)</span>
        </button>
        <button type="button" class="btn btn-outline btn-sm" data-revise-task="${t.id}">
          ${icon('refresh', 'icon-xs')}
          <span>Revisi</span>
        </button>
        <button type="button" class="btn btn-outline btn-sm" data-sim-timeout="${t.id}">
          ${icon('clock', 'icon-xs')}
          <span>Simulasi &gt;24 Jam</span>
        </button>
      </div>
    </article>
  `;
}

function renderHelpOfferCard(t) {
  const owner = getMemberById(t.assigneeId);
  const candidate = getMemberById(t.helpCandidateId);
  const isChecker = t.checkerId === state.activeUserId;

  return `
    <article class="task-card">
      <div class="task-card-top">
        <div>
          <h3 class="task-title">${escapeHtml(t.title)}</h3>
          <div class="task-meta-row">
            <span class="meta-item">${icon('user', 'icon-xs')} Pemilik: ${escapeHtml(owner?.name || '-')}</span>
          </div>
        </div>
        <span class="chip chip-blue">Butuh Bantuan</span>
      </div>
      <div class="notice-box">Kendala: "${escapeHtml(t.helpNote)}"</div>
      <div>
        ${
          t.helpCandidateId
            ? `<span class="muted">Tawaran bantuan dari <strong>${escapeHtml(candidate?.name || '-')}</strong> menunggu konfirmasi pemilik.</span>`
            : `<button type="button" class="btn btn-dark btn-sm" data-offer-help="${t.id}" ${isChecker ? 'disabled' : ''}>
                ${icon('help', 'icon-xs')}
                <span>${isChecker ? 'Sedang Menjadi Pengecek' : 'Saya Bisa Bantu'}</span>
              </button>`
        }
      </div>
    </article>
  `;
}

function renderAllTeamTaskCard(t) {
  const w = WEIGHT_OPTIONS[t.weight] || WEIGHT_OPTIONS[10];
  const st = STATUS_META[t.status] || STATUS_META.belum;
  const owner = getMemberById(t.assigneeId);
  const checker = getMemberById(t.checkerId);
  const helper = getMemberById(t.helperId);
  const isOwner = t.assigneeId === state.activeUserId;
  const leader = isLeader(state.activeUserId);

  let detailLine = '';
  if (t.proofLink) {
    detailLine += `<div class="muted">Bukti: <a class="inline-link" href="${escapeHtml(t.proofLink)}" target="_blank" rel="noopener noreferrer">Lihat Tautan</a></div>`;
  }
  if (t.status === 'menunggu_cek' && checker) {
    detailLine += `<div class="muted">Pengecek silang: <strong>${escapeHtml(checker.name)}</strong></div>`;
  } else if (t.status === 'disetujui' && t.approvedBy) {
    const approver = getMemberById(t.approvedBy);
    detailLine += `<div class="muted">Disetujui oleh ${escapeHtml(approver?.name || '-')}</div>`;
  }
  if (t.helperConfirmed && helper) {
    detailLine += `<div class="muted">Dibantu oleh ${escapeHtml(helper.name)}</div>`;
  }

  return `
    <article class="task-card">
      <div class="task-card-top">
        <div>
          <h3 class="task-title">${escapeHtml(t.title)}</h3>
          <div class="task-meta-row">
            <span class="meta-item">${icon('user', 'icon-xs')} ${owner ? escapeHtml(owner.name) : 'Belum diambil'}</span>
            <span class="meta-item">${icon('clock', 'icon-xs')} ${formatDateTime(t.deadline)}</span>
          </div>
        </div>
        <div class="btn-group">
          <span class="chip ${w.badgeClass}">${w.label} (${t.weight})</span>
          <span class="chip ${st.badgeClass}">${st.label}</span>
        </div>
      </div>
      ${detailLine ? `<div class="stack-sm">${detailLine}</div>` : ''}
      <div class="btn-group">
        ${isOwner && (t.status === 'dikerjakan' || t.status === 'revisi') ? `<button type="button" class="btn btn-dark btn-sm" data-focus-my-tasks="1">${icon('send', 'icon-xs')} Kirim bukti</button>` : ''}
        ${isOwner && (t.status === 'dikerjakan' || t.status === 'revisi') && !t.helpRequested && !t.helperConfirmed ? `<button type="button" class="btn btn-outline btn-sm" data-focus-my-tasks="1">${icon('help', 'icon-xs')} Butuh Bantuan</button>` : ''}
        ${renderColekButton(t)}
        ${leader && !t.assigneeId ? `<button type="button" class="btn btn-danger btn-sm" data-delete-task="${t.id}">${icon('trash', 'icon-xs')} Hapus</button>` : ''}
      </div>
    </article>
  `;
}

function renderDaftarTugas() {
  if (state.tasks.length === 0) {
    return `
      <div class="page-hero">
        <div>
          <h1 class="page-title">Daftar Tugas</h1>
          <p class="page-subtitle">Pantau pengerjaan, kirim bukti, cek silang, dan ingatkan rekan tim.</p>
        </div>
      </div>
      ${renderEmptyTasksState(true)}
    `;
  }

  const myTasks = state.tasks.filter((t) => t.assigneeId === state.activeUserId);
  const tasksToCheck = state.tasks.filter(
    (t) => t.status === 'menunggu_cek' && t.checkerId === state.activeUserId
  );
  const helpTasks = state.tasks.filter(
    (t) => t.helpRequested && t.status !== 'disetujui' && t.assigneeId !== state.activeUserId
  );

  const f = uiState.taskFilter;

  return `
    <div class="page-hero">
      <div>
        <h1 class="page-title">Daftar Tugas</h1>
        <p class="page-subtitle">Kelola tugas milikmu, cek silang pekerjaan teman, dan pantau seluruh tim.</p>
      </div>
      <div class="filter-pills" role="tablist">
        <button type="button" class="filter-pill ${f === 'semua' ? 'active' : ''}" data-task-filter="semua">Semua (${state.tasks.length})</button>
        <button type="button" class="filter-pill ${f === 'saya' ? 'active' : ''}" data-task-filter="saya">Tugas Saya (${myTasks.length})</button>
        <button type="button" class="filter-pill ${f === 'cek' ? 'active' : ''}" data-task-filter="cek">Cek Silang (${tasksToCheck.length})</button>
        <button type="button" class="filter-pill ${f === 'bantuan' ? 'active' : ''}" data-task-filter="bantuan">Bantuan (${helpTasks.length})</button>
      </div>
    </div>

    ${
      f === 'semua' || f === 'saya'
        ? `<section id="myTasksSection" class="card">
            <div class="card-header">
              <div class="card-title-wrap">
                <div class="card-icon-box">${icon('tasks', 'icon-sm')}</div>
                <div>
                  <h2 class="card-title">Tugas Saya (${myTasks.length})</h2>
                  <div class="card-subtitle">Kirim bukti tautan atau ajukan bantuan jika mengalami kendala</div>
                </div>
              </div>
            </div>
            <div class="stack">
              ${
                myTasks.length === 0
                  ? '<p class="muted">Kamu belum mengambil tugas pada putaran ini. Buka tab Giliran Pilih untuk mengambil tugas.</p>'
                  : myTasks.map((t) => renderMyTaskCard(t)).join('')
              }
            </div>
          </section>`
        : ''
    }

    ${
      f === 'semua' || f === 'cek'
        ? `<section class="card">
            <div class="card-header">
              <div class="card-title-wrap">
                <div class="card-icon-box">${icon('search', 'icon-sm')}</div>
                <div>
                  <h2 class="card-title">Cek Silang untuk Kamu (${tasksToCheck.length})</h2>
                  <div class="card-subtitle">+2 poin untuk setiap tugas yang disetujui</div>
                </div>
              </div>
            </div>
            <div class="stack">
              ${
                tasksToCheck.length === 0
                  ? '<p class="muted">Belum ada tugas yang ditugaskan kepadamu untuk dicek.</p>'
                  : tasksToCheck.map((t) => renderCheckerCard(t)).join('')
              }
            </div>
          </section>`
        : ''
    }

    ${
      f === 'semua' || f === 'bantuan'
        ? `<section class="card">
            <div class="card-header">
              <div class="card-title-wrap">
                <div class="card-icon-box">${icon('help', 'icon-sm')}</div>
                <div>
                  <h2 class="card-title">Butuh Bantuan Tim (${helpTasks.length})</h2>
                  <div class="card-subtitle">Penolong terkonfirmasi mendapat +3 poin saat tugas disetujui</div>
                </div>
              </div>
            </div>
            <div class="stack">
              ${
                helpTasks.length === 0
                  ? '<p class="muted">Tidak ada permintaan bantuan aktif saat ini.</p>'
                  : helpTasks.map((t) => renderHelpOfferCard(t)).join('')
              }
            </div>
          </section>`
        : ''
    }

    ${
      f === 'semua'
        ? `<section class="card">
            <div class="card-header">
              <div class="card-title-wrap">
                <div class="card-icon-box">${icon('users', 'icon-sm')}</div>
                <div>
                  <h2 class="card-title">Semua Tugas Kelompok (${state.tasks.length})</h2>
                  <div class="card-subtitle">Gunakan tombol Colek untuk mengingatkan rekan via WhatsApp</div>
                </div>
              </div>
            </div>
            <div class="grid-2">
              ${state.tasks.map((t) => renderAllTeamTaskCard(t)).join('')}
            </div>
          </section>`
        : ''
    }
  `;
}

function renderGiliranPilih() {
  if (state.tasks.length === 0) {
    return `
      <div class="page-hero">
        <div>
          <h1 class="page-title">Giliran Pilih</h1>
          <p class="page-subtitle">Sistem antrean adil 1 orang 1 tugas setiap putaran.</p>
        </div>
      </div>
      ${renderEmptyTasksState(true)}
    `;
  }

  const activeMember = getMemberById(state.activeUserId);
  const pickerId = getCurrentPickerId();
  const picker = getMemberById(pickerId);
  const unassignedTasks = state.tasks.filter((t) => !t.assigneeId);
  const isMyTurn = pickerId === state.activeUserId;
  const waitingRoundApproval =
    unassignedTasks.length > 0 && state.turnOrder.every((id) => state.pickedInRound.includes(id));

  const statsMap = calculateMemberStats();

  let turnBannerHtml = '';
  if (unassignedTasks.length === 0) {
    turnBannerHtml = `
      <div class="notice-box">
        Semua tugas dalam daftar telah dipilih. Fokuskan tim pada pengerjaan dan cek silang.
      </div>
    `;
  } else if (waitingRoundApproval) {
    turnBannerHtml = `
      <div class="notice-box">
        <strong>Putaran ${state.round} sudah selesai memilih.</strong> Putaran ${state.round + 1} otomatis dibuka setelah semua tugas yang sedang berjalan disetujui.
      </div>
    `;
  } else {
    turnBannerHtml = `
      <div class="notice-box ${isMyTurn ? 'highlight-turn' : ''}">
        <div>
          ${
            isMyTurn
              ? `<strong>Giliran kamu memilih, ${escapeHtml(activeMember?.name || '')}.</strong> Pilih 1 tugas yang tersedia di bawah.`
              : `Saat ini giliran <strong>${escapeHtml(picker?.name || '-')}</strong> memilih tugas di Putaran ${state.round}.`
          }
        </div>
        <div class="turn-queue">
          ${state.turnOrder
            .map((id, idx) => {
              const m = getMemberById(id);
              const picked = state.pickedInRound.includes(id);
              const current = id === pickerId;
              const cls = picked ? 'done' : current ? 'current' : '';
              const pts = statsMap[id]?.points ?? 0;
              return `
                <span class="turn-chip ${cls}">
                  <span>#${idx + 1} ${escapeHtml(m?.name || '-')}</span>
                  <span style="opacity:0.75;">(${pts}p)</span>
                </span>
              `;
            })
            .join('')}
        </div>
      </div>
    `;
  }

  return `
    <div class="page-hero">
      <div>
        <h1 class="page-title">Giliran Pilih — Putaran ${state.round}</h1>
        <p class="page-subtitle">${state.round === 1 ? 'Putaran 1 menggunakan urutan acak yang adil.' : 'Urutan berdasarkan poin tertinggi dan ketepatan waktu.'}</p>
      </div>
      <span class="chip chip-blue">1 orang 1 tugas per putaran</span>
    </div>

    <section class="card">
      <div class="card-header">
        <div class="card-title-wrap">
          <div class="card-icon-box">${icon('turn', 'icon-sm')}</div>
          <div>
            <h2 class="card-title">Urutan Giliran Anggota</h2>
            <div class="card-subtitle">Status pengambilan tugas pada Putaran ${state.round}</div>
          </div>
        </div>
        ${
          isLeader(state.activeUserId) && state.round === 1 && state.pickedInRound.length === 0
            ? `<button type="button" id="shuffleTurnBtn" class="btn btn-outline btn-sm">${icon('refresh', 'icon-xs')} Acak Urutan</button>`
            : ''
        }
      </div>
      ${turnBannerHtml}
    </section>

    <section class="card">
      <div class="card-header">
        <h2 class="card-title">Tugas Tersedia (${unassignedTasks.length})</h2>
        <span class="card-subtitle">${isMyTurn ? 'Klik Pilih Tugas untuk mengambil' : 'Menunggu giliran aktif'}</span>
      </div>
      ${
        unassignedTasks.length === 0
          ? '<p class="muted">Tidak ada tugas tersisa untuk dipilih.</p>'
          : `<div class="grid-2">
              ${unassignedTasks
                .map((t) => {
                  const w = WEIGHT_OPTIONS[t.weight] || WEIGHT_OPTIONS[10];
                  return `
                    <article class="task-card">
                      <div class="task-card-top">
                        <div>
                          <h3 class="task-title">${escapeHtml(t.title)}</h3>
                          <div class="task-meta-row">
                            <span class="meta-item">${icon('clock', 'icon-xs')} ${formatDateTime(t.deadline)}</span>
                          </div>
                        </div>
                        <span class="chip ${w.badgeClass}">${w.label} (${t.weight} poin)</span>
                      </div>
                      <div>
                        <button type="button" class="btn btn-dark btn-sm" data-pick-task="${t.id}" ${isMyTurn ? '' : 'disabled'}>
                          ${icon('check', 'icon-xs')}
                          <span>${isMyTurn ? 'Pilih Tugas Ini' : 'Menunggu Giliran'}</span>
                        </button>
                      </div>
                    </article>
                  `;
                })
                .join('')}
            </div>`
      }
    </section>
  `;
}

function renderAwardsTopSection() {
  if (!areAllTasksApproved()) return '';
  const awards = computeTeamAwards();
  const leader = getMemberById(state.project.leaderId);

  return `
    <section class="awards-banner" aria-live="polite">
      <div class="awards-hero">
        <img src="mascot-trophy.svg" alt="Taski mengangkat piala" class="mascot-md" />
        <div class="awards-hero-text">
          <span class="chip chip-honey">Gelar Akhir Proyek</span>
          <h2>Semua Tugas Selesai Disetujui</h2>
          <p class="muted" style="margin:0;">
            Ketua <strong>${escapeHtml(leader?.name || 'Ketua')}</strong> memperoleh bonus +5 poin koordinasi tim.
          </p>
        </div>
      </div>
      <div class="grid-3">
        <div class="award-card">
          <div class="award-card-top">
            <span class="award-icon-badge">${icon('zap', 'icon-sm')}</span>
            <span class="chip chip-honey">Paling Cepat</span>
          </div>
          <div class="award-title">Si Gercep</div>
          <div class="award-winner">${escapeHtml(awards.gercep.names)}</div>
          <div class="muted">${escapeHtml(awards.gercep.detail)}</div>
        </div>

        <div class="award-card">
          <div class="award-card-top">
            <span class="award-icon-badge">${icon('search', 'icon-sm')}</span>
            <span class="chip chip-honey">Minim Revisi</span>
          </div>
          <div class="award-title">Si Teliti</div>
          <div class="award-winner">${escapeHtml(awards.teliti.names)}</div>
          <div class="muted">${escapeHtml(awards.teliti.detail)}</div>
        </div>

        <div class="award-card">
          <div class="award-card-top">
            <span class="award-icon-badge">${icon('shield', 'icon-sm')}</span>
            <span class="chip chip-honey">Kolaboratif</span>
          </div>
          <div class="award-title">Si Penolong</div>
          <div class="award-winner">${escapeHtml(awards.penolong.names)}</div>
          <div class="muted">${escapeHtml(awards.penolong.detail)}</div>
        </div>
      </div>
    </section>
  `;
}

function renderDashboard() {
  const totalTasks = state.tasks.length;
  const approvedTasks = state.tasks.filter((t) => t.status === 'disetujui');
  const progressPct = totalTasks > 0 ? Math.round((approvedTasks.length / totalTasks) * 100) : 0;

  const totalWeight = state.tasks.reduce((sum, t) => sum + t.weight, 0);
  const totalApprovedWeight = approvedTasks.reduce((sum, t) => sum + t.weight, 0);
  const ranked = getRankedMembers();

  return `
    ${renderAwardsTopSection()}

    <div class="page-hero">
      <div>
        <h1 class="page-title">Dashboard Progres &amp; Kontribusi</h1>
        <p class="page-subtitle">Ringkasan penyelesaian tugas, bobot kontribusi, poin, dan peringkat anggota tim.</p>
      </div>
    </div>

    <section class="card">
      <div class="card-header">
        <div class="card-title-wrap">
          <div class="card-icon-box">${icon('dashboard', 'icon-sm')}</div>
          <div>
            <h2 class="card-title">Progres Tim — ${escapeHtml(state.project.name)}</h2>
            <div class="card-subtitle">Deadline proyek: ${formatDateTime(state.project.deadline)}</div>
          </div>
        </div>
        ${renderPercentageRing(progressPct, 'lg')}
      </div>
      <div class="progress-track" role="progressbar" aria-valuenow="${progressPct}" aria-valuemin="0" aria-valuemax="100">
        <div class="progress-fill" style="width:${progressPct}%;"></div>
      </div>
      <div class="grid-3" style="margin-top:16px;">
        <div class="member-row" style="flex-direction:column; align-items:flex-start; gap:4px;">
          <div class="summary-label">Tugas Disetujui</div>
          <div class="summary-value">${approvedTasks.length} / ${totalTasks}</div>
        </div>
        <div class="member-row" style="flex-direction:column; align-items:flex-start; gap:4px;">
          <div class="summary-label">Bobot Disetujui</div>
          <div class="summary-value">${totalApprovedWeight} / ${totalWeight}</div>
        </div>
        <div class="member-row" style="flex-direction:column; align-items:flex-start; gap:4px;">
          <div class="summary-label">Putaran Aktif</div>
          <div class="summary-value">Putaran ${state.round}</div>
        </div>
      </div>
    </section>

    <section class="card">
      <div class="card-header">
        <div class="card-title-wrap">
          <div class="card-icon-box">${icon('award', 'icon-sm')}</div>
          <div>
            <h2 class="card-title">Peringkat, Poin &amp; Kontribusi</h2>
            <div class="card-subtitle">Dihitung dari bobot tugas disetujui, cek silang, bantuan, dan koordinasi</div>
          </div>
        </div>
      </div>
      <div class="stack-sm">
        ${ranked
          .map((item, idx) => {
            const rank = idx + 1;
            const contribPct =
              totalApprovedWeight > 0
                ? Math.round((item.approvedWeight / totalApprovedWeight) * 1000) / 10
                : 0;
            const topCls = rank <= 3 ? `top-${rank}` : '';

            return `
              <div class="rank-row ${topCls}">
                <div class="rank-num">#${rank}</div>
                <div>
                  <strong style="font-size:0.94rem;">${escapeHtml(item.member.name)}</strong>
                  ${isLeader(item.member.id) ? '<span class="chip chip-blue" style="margin-left:6px;">Ketua</span>' : ''}
                  <div class="muted" style="font-size:0.78rem; margin-top:2px;">
                    Tugas: ${item.taskPoints} · Cek Silang: ${item.checkerPoints} · Bantu: ${item.helperPoints}${item.leaderPoints ? ` · Ketua: ${item.leaderPoints}` : ''}
                  </div>
                </div>
                <div>
                  <div class="muted" style="font-size:0.78rem; margin-bottom:4px;">
                    Kontribusi: <strong>${contribPct}%</strong> (${item.approvedWeight} bobot)
                  </div>
                  <div class="progress-track">
                    <div class="progress-fill" style="width:${contribPct}%;"></div>
                  </div>
                </div>
                <div class="points-pill">${item.points} Poin</div>
              </div>
            `;
          })
          .join('')}
      </div>
    </section>
  `;
}

/* =========================================================
   13. RENDER UTAMA & EVENT LISTENERS
   ========================================================= */

function renderMainContent() {
  const main = document.getElementById('mainContent');
  if (uiState.loading || !state) {
    main.innerHTML = `
      <section class="card empty-state">
        <img src="mascot-standing.svg" alt="Memuat TaskiTaski" class="mascot-md" />
        <h3>Menghubungkan ke Supabase...</h3>
        <p>Mengambil data proyek, anggota, dan tugas terbaru dari database.</p>
      </section>
    `;
    return;
  }
  if (uiState.activeTab === 'buat-proyek') {
    main.innerHTML = renderBuatProyek();
  } else if (uiState.activeTab === 'tugas') {
    main.innerHTML = renderDaftarTugas();
  } else if (uiState.activeTab === 'giliran') {
    main.innerHTML = renderGiliranPilih();
  } else if (uiState.activeTab === 'dashboard') {
    main.innerHTML = renderDashboard();
  } else {
    main.innerHTML = renderBeranda();
  }

  attachDynamicEventListeners();
}

function attachDynamicEventListeners() {
  document.querySelectorAll('[data-go-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      uiState.activeTab = btn.dataset.goTab;
      renderAll();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  document.querySelectorAll('[data-task-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      uiState.taskFilter = btn.dataset.taskFilter;
      renderMainContent();
    });
  });

  document.querySelectorAll('[data-focus-my-tasks]').forEach((btn) => {
    btn.addEventListener('click', () => {
      uiState.taskFilter = 'saya';
      renderMainContent();
      const target = document.getElementById('myTasksSection');
      if (target) target.scrollIntoView({ behavior: 'smooth' });
    });
  });

  const blankBtn = document.getElementById('startBlankProjectBtn');
  if (blankBtn) {
    blankBtn.addEventListener('click', createNewProject);
  }

  const deleteProjBtn = document.getElementById('deleteProjectBtn');
  if (deleteProjBtn) {
    deleteProjBtn.addEventListener('click', deleteCurrentProject);
  }

  document.querySelectorAll('[data-switch-project]').forEach((btn) => {
    btn.addEventListener('click', () => switchProject(btn.dataset.switchProject));
  });

  const shuffleBtn = document.getElementById('shuffleTurnBtn');
  if (shuffleBtn) {
    shuffleBtn.addEventListener('click', shuffleTurnOrder);
  }

  const projectForm = document.getElementById('projectForm');
  if (projectForm) {
    projectForm.addEventListener('submit', (e) => {
      e.preventDefault();
      updateProject(
        document.getElementById('projectNameInput').value,
        document.getElementById('projectDeadlineInput').value,
        document.getElementById('projectLeaderSelect')?.value
      );
    });
  }

  const inviteForm = document.getElementById('inviteUsernameForm');
  if (inviteForm) {
    inviteForm.addEventListener('submit', (e) => {
      e.preventDefault();
      inviteMemberByUsername(document.getElementById('inviteUsernameInput').value);
    });
  }

  const memberForm = document.getElementById('memberForm');
  if (memberForm) {
    memberForm.addEventListener('submit', (e) => {
      e.preventDefault();
      saveMemberForm(
        document.getElementById('memberNameInput').value,
        document.getElementById('memberWaInput').value
      );
    });
  }

  const cancelEditBtn = document.getElementById('cancelEditMember');
  if (cancelEditBtn) {
    cancelEditBtn.addEventListener('click', () => {
      uiState.editingMemberId = null;
      renderMainContent();
    });
  }

  document.querySelectorAll('[data-edit-member]').forEach((btn) => {
    btn.addEventListener('click', () => {
      uiState.editingMemberId = btn.dataset.editMember;
      renderMainContent();
    });
  });

  document.querySelectorAll('[data-delete-member]').forEach((btn) => {
    btn.addEventListener('click', () => deleteMember(btn.dataset.deleteMember));
  });

  const taskForm = document.getElementById('taskForm');
  if (taskForm) {
    taskForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const selectedWeight = document.querySelector('input[name="taskWeightRadio"]:checked')?.value || '10';
      saveTaskForm(
        document.getElementById('taskTitleInput').value,
        selectedWeight,
        document.getElementById('taskDeadlineInput').value
      );
    });
  }

  const cancelEditTaskBtn = document.getElementById('cancelEditTask');
  if (cancelEditTaskBtn) {
    cancelEditTaskBtn.addEventListener('click', () => {
      uiState.editingTaskId = null;
      renderMainContent();
    });
  }

  document.querySelectorAll('[data-edit-task]').forEach((btn) => {
    btn.addEventListener('click', () => {
      uiState.editingTaskId = btn.dataset.editTask;
      renderMainContent();
      document.getElementById('taskTitleInput')?.focus();
    });
  });

  document.querySelectorAll('[data-delete-task]').forEach((btn) => {
    btn.addEventListener('click', () => deleteTask(btn.dataset.deleteTask));
  });

  document.querySelectorAll('[data-pick-task]').forEach((btn) => {
    btn.addEventListener('click', () => pickTask(btn.dataset.pickTask));
  });

  document.querySelectorAll('[data-submit-proof-form]').forEach((form) => {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const id = form.dataset.submitProofForm;
      const input = document.getElementById(`proof_${id}`);
      submitProofLink(id, input.value);
    });
  });

  document.querySelectorAll('[data-approve-task]').forEach((btn) => {
    btn.addEventListener('click', () => reviewTask(btn.dataset.approveTask, 'setujui'));
  });

  document.querySelectorAll('[data-revise-task]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.reviseTask;
      const noteEl = document.getElementById(`revNote_${id}`);
      reviewTask(id, 'revisi', noteEl ? noteEl.value : '');
    });
  });

  document.querySelectorAll('[data-sim-timeout]').forEach((btn) => {
    btn.addEventListener('click', () => simulateCheckerTimeout(btn.dataset.simTimeout));
  });

  document.querySelectorAll('[data-help-form]').forEach((form) => {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const id = form.dataset.helpForm;
      const input = document.getElementById(`help_${id}`);
      requestHelp(id, input.value);
    });
  });

  document.querySelectorAll('[data-offer-help]').forEach((btn) => {
    btn.addEventListener('click', () => offerHelp(btn.dataset.offerHelp));
  });

  document.querySelectorAll('[data-confirm-helper]').forEach((btn) => {
    btn.addEventListener('click', () => confirmHelper(btn.dataset.confirmHelper));
  });

  document.querySelectorAll('[data-nudge-id]').forEach((btn) => {
    btn.addEventListener('click', () => openColekDialog(btn.dataset.nudgeId));
  });
}

function renderAll() {
  if (!state) {
    renderBottomNav();
    renderMainContent();
    return;
  }
  checkExpiredCheckers();
  syncRoundState();
  renderHeader();
  renderBottomNav();
  renderMainContent();
}

/* =========================================================
   14. INISIALISASI APLIKASI
   ========================================================= */

document.addEventListener('DOMContentLoaded', async () => {
  renderMainContent();
  startSplashAndOnboarding(false);

  document.getElementById('authLoginForm')?.addEventListener('submit', handleLoginSubmit);
  document.getElementById('authRegisterForm')?.addEventListener('submit', handleRegisterSubmit);

  document.querySelectorAll('[data-auth-tab]').forEach((btn) => {
    btn.addEventListener('click', () => setAuthTab(btn.dataset.authTab));
  });

  document.getElementById('gateJoinForm')?.addEventListener('submit', handleGateJoinSubmit);
  document.getElementById('gateCreateForm')?.addEventListener('submit', handleGateCreateSubmit);

  document.querySelectorAll('[data-gate-mode]').forEach((btn) => {
    btn.addEventListener('click', () => setGateMode(btn.dataset.gateMode));
  });

  document.getElementById('gateLogoutBtn')?.addEventListener('click', logoutUser);
  document.getElementById('gateCancelBtn')?.addEventListener('click', () => {
    if (state) {
      hideAllAuthScreens();
    }
  });

  await loadStateFromSupabase();
  initServerSync();

  document.getElementById('splashContinueBtn').addEventListener('click', enterOnboarding);
  document.getElementById('onboardingSkipBtn').addEventListener('click', finishOnboarding);
  document.getElementById('onboardingNextBtn').addEventListener('click', () => {
    if (uiState.onboardingStep < ONBOARDING_SLIDES.length - 1) {
      uiState.onboardingStep += 1;
      renderOnboardingSlide();
    } else {
      finishOnboarding();
    }
  });

  document.getElementById('headerBrandBtn').addEventListener('click', () => {
    uiState.activeTab = 'beranda';
    renderAll();
  });

  document.getElementById('profileTriggerBtn').addEventListener('click', openProfileModal);

  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
  });

  document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) {
        backdrop.classList.add('hidden');
      }
    });
  });

  if (syncState.channel) {
    syncState.channel.onmessage = (event) => {
      if (event.data?.type === 'state-update' && event.data.shared) {
        applySharedPayload(event.data.shared);
        renderAll();
      }
    };
  }

  setInterval(() => {
    if (checkExpiredCheckers()) {
      renderAll();
      showToast('Pengecek tugas yang melewati 24 jam telah diganti otomatis.');
    }
  }, 60000);
});
