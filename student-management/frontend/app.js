// =====================================================
//  OAS — Online Admission System
//  Frontend: port 5500 (Live Server) | Backend: port 5000
// =====================================================
const API_URL = 'http://localhost:5000/api';

const getToken    = () => localStorage.getItem('token');
const setToken    = (t) => localStorage.setItem('token', t);
const removeToken = () => localStorage.removeItem('token');
const getRole     = () => localStorage.getItem('role');

// ── TOAST ────────────────────────────────────────
function toast(msg, isError = false) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = 'toast' + (isError ? ' error' : '') + ' show';
  setTimeout(() => { t.className = 'toast' + (isError ? ' error' : ''); }, 3200);
}

// ── PAGE VISIBILITY (Live Server compatible) ─────
function showPage(id) {
  ['authPage','adminPage','studentPage'].forEach(p => {
    const el = document.getElementById(p);
    if (el) el.style.display = 'none';
  });
  const target = document.getElementById(id);
  if (!target) return;
  // adminPage uses grid layout
  target.style.display = id === 'adminPage' ? 'grid' : 'flex';
}

// ── ROLE TAB on login page ───────────────────────
let currentRole = 'student';
function setRole(role, btn) {
  currentRole = role;
  document.getElementById('selectedRole').value = role;
  document.querySelectorAll('.role-tab').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');

  const isAdmin = role === 'admin';
  document.getElementById('loginTag').textContent    = isAdmin ? 'ADMIN LOGIN'     : 'STUDENT LOGIN';
  document.getElementById('loginSub').textContent    = isAdmin ? 'Manage all applications' : 'Apply and track your admission';
  document.getElementById('registerTag').textContent = isAdmin ? 'ADMIN REGISTER'  : 'STUDENT REGISTER';
  document.getElementById('registerSub').textContent = isAdmin ? 'Create admin account' : 'Create your student account';
}

function toggleAuth() {
  document.getElementById('loginForm').classList.toggle('hidden');
  document.getElementById('registerForm').classList.toggle('hidden');
}

// ── ON LOAD ──────────────────────────────────────
window.onload = () => {
  document.getElementById('authPage').style.display = 'flex';
  document.getElementById('adminPage').style.display = 'none';
  document.getElementById('studentPage').style.display = 'none';

  if (getToken()) {
    getRole() === 'admin' ? showAdminDashboard() : showStudentPortal();
  }
};

// ════════════════════════════════════════════════
//  AUTH
// ════════════════════════════════════════════════

async function register() {
  const username = document.getElementById('regUsername').value.trim();
  const email    = document.getElementById('regEmail').value.trim();
  const password = document.getElementById('regPassword').value;
  const role     = document.getElementById('selectedRole').value;

  if (!username || !email || !password) { toast('Please fill all fields', true); return; }

  try {
    const res  = await fetch(`${API_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, email, password, role })
    });
    const data = await res.json();
    if (res.ok) { toast('Account created! Please sign in.'); toggleAuth(); }
    else        { toast(data.message, true); }
  } catch { toast('Cannot reach server. Run: npm start', true); }
}

async function login() {
  const email    = document.getElementById('loginEmail').value.trim();
  const password = document.getElementById('loginPassword').value;

  if (!email || !password) { toast('Enter email and password', true); return; }

  try {
    const res  = await fetch(`${API_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const data = await res.json();

    if (res.ok) {
      setToken(data.token);
      localStorage.setItem('username', data.user.username);
      localStorage.setItem('role',     data.user.role);

      if (data.user.role === 'admin') {
        showAdminDashboard();
      } else {
        showStudentPortal();
      }
    } else {
      toast(data.message, true);
    }
  } catch { toast('Backend offline. Run: npm start', true); }
}

function logout() {
  removeToken();
  localStorage.removeItem('username');
  localStorage.removeItem('role');
  showPage('authPage');
  document.getElementById('authPage').style.display = 'flex';
}

// ════════════════════════════════════════════════
//  ADMIN DASHBOARD
// ════════════════════════════════════════════════

function showAdminDashboard() {
  showPage('adminPage');
  document.getElementById('adminPage').style.display = 'grid';
  const name = localStorage.getItem('username') || 'Admin';
  document.getElementById('adminName').textContent   = name;
  document.getElementById('adminAvatar').textContent = name[0].toUpperCase();
  adminTab('dashboard');
  loadStats();
}

function adminTab(tab) {
  document.querySelectorAll('#adminPage .tab-content').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('#adminPage .nav-item').forEach(n => n.classList.remove('active'));

  document.getElementById(`atab-${tab}`).classList.add('active');
  const idx = { dashboard:0, applications:1, pending:2 };
  document.querySelectorAll('#adminPage .nav-item')[idx[tab]]?.classList.add('active');

  const titles = { dashboard:'Dashboard', applications:'All Applications', pending:'Pending Review' };
  const subs   = { dashboard:'Overview',  applications:'All Records',      pending:'Awaiting Decision' };
  document.getElementById('adminPageTitle').textContent = titles[tab];
  document.getElementById('adminBreadSub').textContent  = subs[tab];

  if (tab === 'applications') loadApplications();
  if (tab === 'pending')      loadPending();
}

// ── Admin: load all applications ────────────────
async function loadApplications() {
  const tbody = document.getElementById('appsTable');
  tbody.innerHTML = `<tr><td colspan="8" class="table-empty">Loading...</td></tr>`;
  try {
    const res  = await fetch(`${API_URL}/applications`, { headers: { Authorization: `Bearer ${getToken()}` } });
    if (res.status === 401) { logout(); return; }
    renderApplications(await res.json());
  } catch {
    tbody.innerHTML = `<tr><td colspan="8" class="table-empty" style="color:var(--accent2)">Connection error.</td></tr>`;
  }
}

function renderApplications(apps) {
  const tbody = document.getElementById('appsTable');
  if (!apps?.length) {
    tbody.innerHTML = `<tr><td colspan="8" class="table-empty">No applications yet</td></tr>`;
    return;
  }
  tbody.innerHTML = apps.map(a => `
    <tr>
      <td><span style="font-family:var(--mono);font-size:11px;color:var(--muted)">${a.applicationNo}</span></td>
      <td style="font-weight:500">${a.fullName}</td>
      <td style="color:var(--muted);font-size:12px">${a.email}</td>
      <td><span class="badge">${a.appliedCourse}</span></td>
      <td style="font-family:var(--mono);font-size:12px">${a.percentage}%</td>
      <td style="font-family:var(--mono);font-size:11px;color:var(--muted)">${formatDate(a.createdAt)}</td>
      <td><span class="status-chip ${a.status.toLowerCase()}">${a.status.toUpperCase()}</span></td>
      <td>
        <button class="action-btn status-btn" onclick="openStatusModal('${a._id}','${a.fullName}','${a.applicationNo}','${a.status}')">STATUS</button>
        <button class="action-btn delete-btn" onclick="deleteApplication('${a._id}')">DEL</button>
      </td>
    </tr>`).join('');
}

// ── Admin: load pending only ─────────────────────
async function loadPending() {
  const tbody = document.getElementById('pendingTable');
  tbody.innerHTML = `<tr><td colspan="7" class="table-empty">Loading...</td></tr>`;
  try {
    const res  = await fetch(`${API_URL}/applications?status=Pending`, { headers: { Authorization: `Bearer ${getToken()}` } });
    renderPending(await res.json());
  } catch {
    tbody.innerHTML = `<tr><td colspan="7" class="table-empty" style="color:var(--accent2)">Error loading.</td></tr>`;
  }
}

function renderPending(apps) {
  const tbody = document.getElementById('pendingTable');
  if (!apps?.length) {
    tbody.innerHTML = `<tr><td colspan="7" class="table-empty">No pending applications — all caught up!</td></tr>`;
    return;
  }
  tbody.innerHTML = apps.map(a => `
    <tr>
      <td><span style="font-family:var(--mono);font-size:11px;color:var(--muted)">${a.applicationNo}</span></td>
      <td style="font-weight:500">${a.fullName}</td>
      <td><span class="badge">${a.appliedCourse}</span></td>
      <td><span style="font-family:var(--mono);font-size:13px;color:${scoreColor(a.percentage)}">${a.percentage}%</span></td>
      <td style="font-size:12px;color:var(--muted)">${a.previousSchool}</td>
      <td style="font-family:var(--mono);font-size:11px;color:var(--muted)">${formatDate(a.createdAt)}</td>
      <td>
        <button class="approve-btn" onclick="quickDecide('${a._id}','Approved')">✓ APPROVE</button>
        <button class="reject-btn"  onclick="quickDecide('${a._id}','Rejected')">✗ REJECT</button>
      </td>
    </tr>`).join('');
}

// ── Quick decision ────────────────────────────────
async function quickDecide(id, status) {
  if (!confirm(`${status === 'Approved' ? 'Approve' : 'Reject'} this application?`)) return;
  try {
    const res = await fetch(`${API_URL}/applications/${id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify({ status, remarks: `Quick ${status.toLowerCase()} by admin` })
    });
    const data = await res.json();
    if (res.ok) { toast(`Application ${status}`); loadPending(); loadStats(); }
    else        { toast(data.message, true); }
  } catch { toast('Action failed.', true); }
}

// ── Status modal ──────────────────────────────────
function openStatusModal(id, name, appNo, currentStatus) {
  document.getElementById('statusAppId').value          = id;
  document.getElementById('statusModalTitle').textContent = `Decide: ${appNo}`;
  document.getElementById('newStatus').value            = currentStatus;
  document.getElementById('statusRemarks').value        = '';
  document.getElementById('applicantPreview').innerHTML = `
    <div class="app-name">${name}</div>
    <div class="app-meta">${appNo} · Current: ${currentStatus}</div>`;
  document.getElementById('statusModal').classList.add('active');
}

function closeStatusModal() { document.getElementById('statusModal').classList.remove('active'); }

async function confirmStatusChange() {
  const id      = document.getElementById('statusAppId').value;
  const status  = document.getElementById('newStatus').value;
  const remarks = document.getElementById('statusRemarks').value.trim();
  try {
    const res  = await fetch(`${API_URL}/applications/${id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify({ status, remarks })
    });
    const data = await res.json();
    if (res.ok) { toast(`Status → ${status}`); closeStatusModal(); loadApplications(); loadStats(); }
    else        { toast(data.message, true); }
  } catch { toast('Update failed.', true); }
}

// ── Delete ────────────────────────────────────────
async function deleteApplication(id) {
  if (!confirm('Delete this application permanently?')) return;
  try {
    const res  = await fetch(`${API_URL}/applications/${id}`, {
      method: 'DELETE', headers: { Authorization: `Bearer ${getToken()}` }
    });
    const data = await res.json();
    if (res.ok) { toast('Application deleted'); loadApplications(); loadStats(); }
    else        { toast(data.message, true); }
  } catch { toast('Delete failed.', true); }
}

// ── Search / filter ───────────────────────────────
function searchApps()  { applyFilters(); }
function filterApps()  { applyFilters(); }

async function applyFilters() {
  const search = document.getElementById('searchInput').value.trim();
  const status = document.getElementById('statusFilter').value;
  const course = document.getElementById('courseFilter').value;
  let url = `${API_URL}/applications?`;
  if (search) url += `search=${encodeURIComponent(search)}&`;
  if (status) url += `status=${status}&`;
  if (course) url += `course=${course}&`;
  try {
    const res  = await fetch(url, { headers: { Authorization: `Bearer ${getToken()}` } });
    renderApplications(await res.json());
  } catch { /* silent */ }
}

async function searchPending() {
  const search = document.getElementById('pendingSearch').value.trim();
  const course = document.getElementById('pendingCourseFilter').value;
  let url = `${API_URL}/applications?status=Pending`;
  if (search) url += `&search=${encodeURIComponent(search)}`;
  if (course) url += `&course=${course}`;
  try {
    const res  = await fetch(url, { headers: { Authorization: `Bearer ${getToken()}` } });
    renderPending(await res.json());
  } catch { /* silent */ }
}

// ── Stats ─────────────────────────────────────────
async function loadStats() {
  try {
    const res   = await fetch(`${API_URL}/stats`, { headers: { Authorization: `Bearer ${getToken()}` } });
    const stats = await res.json();

    animateCount('statTotal',    stats.total);
    animateCount('statPending',  stats.pending);
    animateCount('statApproved', stats.approved);
    animateCount('statRejected', stats.rejected);

    document.getElementById('pendingBadge').textContent = stats.pending;

    const total = stats.total || 1;
    setTimeout(() => {
      document.getElementById('bar1').style.width = '80%';
      document.getElementById('bar2').style.width = (stats.pending  / total * 100) + '%';
      document.getElementById('bar3').style.width = (stats.approved / total * 100) + '%';
      document.getElementById('bar4').style.width = (stats.rejected / total * 100) + '%';
    }, 200);

    document.getElementById('courseBreakdown').innerHTML = stats.byCourse?.length
      ? stats.byCourse.sort((a,b) => b.count - a.count).map(c => `
          <div class="course-row">
            <span class="course-name">${c._id}</span>
            <div style="display:flex;align-items:center;gap:12px">
              <span style="font-family:var(--mono);font-size:11px;color:var(--success)">${c.approved} approved</span>
              <span class="course-count">${c.count}</span>
            </div>
          </div>`).join('')
      : '<div class="loading-row">No applications yet</div>';

    // Recent activity
    const recent = await (await fetch(`${API_URL}/applications`, { headers: { Authorization: `Bearer ${getToken()}` } })).json();
    document.getElementById('recentActivity').innerHTML = recent?.length
      ? recent.slice(0,6).map(a => `
          <div class="activity-item">
            <div class="activity-dot ${a.status.toLowerCase()}"></div>
            <div>
              <div class="activity-name">${a.fullName}</div>
              <div class="activity-meta">${a.applicationNo} · ${a.appliedCourse} · ${a.status}</div>
            </div>
          </div>`).join('')
      : '<div class="loading-row">No activity yet</div>';

  } catch { /* silent */ }
}

// ════════════════════════════════════════════════
//  STUDENT PORTAL
// ════════════════════════════════════════════════

let studentHasApp = false;

function showStudentPortal() {
  showPage('studentPage');
  document.getElementById('studentPage').style.display = 'flex';
  const name = localStorage.getItem('username') || 'Student';
  document.getElementById('studentName').textContent   = name;
  document.getElementById('studentAvatar').textContent = name[0].toUpperCase();
  loadMyApplication();
}

// ── Load student's own application ───────────────
async function loadMyApplication() {
  try {
    const res = await fetch(`${API_URL}/my-application`, {
      headers: { Authorization: `Bearer ${getToken()}` }
    });

    if (res.status === 404) {
      // No application yet — show empty state
      studentHasApp = false;
      document.getElementById('statusCard').classList.add('hidden');
      document.getElementById('studentFormCard').classList.add('hidden');
      document.getElementById('noAppCard').classList.remove('hidden');
      return;
    }

    if (res.status === 401) { logout(); return; }

    const app = await res.json();
    studentHasApp = true;
    renderStudentStatus(app);

  } catch { toast('Could not load your application.', true); }
}

// ── Render the status card ────────────────────────
function renderStudentStatus(app) {
  document.getElementById('noAppCard').classList.add('hidden');
  document.getElementById('studentFormCard').classList.add('hidden');
  document.getElementById('statusCard').classList.remove('hidden');

  document.getElementById('sAppNo').textContent = app.applicationNo;

  const hero  = document.querySelector('.s-status-hero');
  const badge = document.getElementById('sStatusBadge');
  const msg   = document.getElementById('sStatusMsg');
  const editBtn = document.getElementById('editAppBtn');

  const statusLower = app.status.toLowerCase();
  hero.className  = `s-status-hero ${statusLower}`;
  badge.className = `s-status-badge ${statusLower}`;
  badge.textContent = app.status.toUpperCase();

  const messages = {
    pending:  'Your application is under review. We will notify you once a decision is made.',
    approved: '🎉 Congratulations! Your admission has been approved.',
    rejected: 'We regret to inform you that your application was not successful this time.',
    waitlist: 'You are on the waitlist. We will reach out if a seat becomes available.'
  };
  msg.textContent = messages[statusLower] || '';

  // Show admin remarks if any
  const remarksBox  = document.getElementById('sRemarksBox');
  const remarksText = document.getElementById('sRemarksText');
  if (app.remarks) {
    remarksBox.classList.remove('hidden');
    remarksText.textContent = app.remarks;
  } else {
    remarksBox.classList.add('hidden');
  }

  // Hide edit button if already decided
  editBtn.style.display = app.status === 'Pending' ? 'flex' : 'none';

  // Details grid
  document.getElementById('sDetailsGrid').innerHTML = [
    { label:'FULL NAME',    value: app.fullName },
    { label:'EMAIL',        value: app.email },
    { label:'PHONE',        value: app.phone },
    { label:'COURSE',       value: app.appliedCourse },
    { label:'DEPARTMENT',   value: app.department },
    { label:'PERCENTAGE',   value: app.percentage + '%' },
    { label:'PASSING YEAR', value: app.passingYear },
    { label:'PREV SCHOOL',  value: app.previousSchool },
    { label:'APPLIED ON',   value: formatDate(app.createdAt) }
  ].map(d => `
    <div class="s-detail-item">
      <div class="s-detail-label">${d.label}</div>
      <div class="s-detail-value">${d.value}</div>
    </div>`).join('');
}

// ── Show the application form ─────────────────────
function showStudentForm(isEdit) {
  document.getElementById('statusCard').classList.add('hidden');
  document.getElementById('noAppCard').classList.add('hidden');
  document.getElementById('studentFormCard').classList.remove('hidden');

  const cancelBtn  = document.getElementById('cancelFormBtn');
  const cancelBtn2 = document.getElementById('formCancelBtn');
  const submitText = document.getElementById('sSubmitText');

  if (isEdit) {
    document.getElementById('studentFormTitle').textContent = 'Edit Application';
    submitText.textContent = 'UPDATE APPLICATION';
    cancelBtn.style.display  = 'flex';
    cancelBtn2.style.display = 'block';
    prefillStudentForm();
  } else {
    document.getElementById('studentFormTitle').textContent = 'New Application';
    submitText.textContent = 'SUBMIT APPLICATION';
    cancelBtn.style.display  = 'none';
    cancelBtn2.style.display = 'none';
  }
}

// ── Prefill form with existing data ──────────────
async function prefillStudentForm() {
  try {
    const res = await fetch(`${API_URL}/my-application`, { headers: { Authorization: `Bearer ${getToken()}` } });
    const a   = await res.json();

    document.getElementById('s_fullName').value       = a.fullName;
    document.getElementById('s_email').value          = a.email;
    document.getElementById('s_phone').value          = a.phone;
    document.getElementById('s_dateOfBirth').value    = a.dateOfBirth?.split('T')[0] || '';
    document.getElementById('s_gender').value         = a.gender;
    document.getElementById('s_address').value        = a.address;
    document.getElementById('s_appliedCourse').value  = a.appliedCourse;
    document.getElementById('s_department').value     = a.department;
    document.getElementById('s_previousSchool').value = a.previousSchool;
    document.getElementById('s_percentage').value     = a.percentage;
    document.getElementById('s_passingYear').value    = a.passingYear;
  } catch { /* silent */ }
}

// ── Cancel form ───────────────────────────────────
function cancelStudentForm() {
  document.getElementById('studentAppForm').reset();
  document.getElementById('studentFormCard').classList.add('hidden');
  if (studentHasApp) {
    document.getElementById('statusCard').classList.remove('hidden');
  } else {
    document.getElementById('noAppCard').classList.remove('hidden');
  }
}

// ── Submit / update student application ──────────
async function submitStudentApp(e) {
  e.preventDefault();

  const data = {
    fullName:       document.getElementById('s_fullName').value,
    email:          document.getElementById('s_email').value,
    phone:          document.getElementById('s_phone').value,
    dateOfBirth:    document.getElementById('s_dateOfBirth').value,
    gender:         document.getElementById('s_gender').value,
    address:        document.getElementById('s_address').value,
    appliedCourse:  document.getElementById('s_appliedCourse').value,
    department:     document.getElementById('s_department').value,
    previousSchool: document.getElementById('s_previousSchool').value,
    percentage:     parseFloat(document.getElementById('s_percentage').value),
    passingYear:    parseInt(document.getElementById('s_passingYear').value),
  };

  const isEdit  = studentHasApp;
  const url     = `${API_URL}/my-application`;
  const method  = isEdit ? 'PUT' : 'POST';

  try {
    const res  = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
      body: JSON.stringify(data)
    });
    const json = await res.json();

    if (res.ok) {
      toast(isEdit ? 'Application updated!' : `Submitted — ${json.applicant?.applicationNo}`);
      studentHasApp = true;
      document.getElementById('studentAppForm').reset();
      loadMyApplication(); // Reload status view
    } else {
      toast(json.message, true);
    }
  } catch { toast('Submit failed. Check connection.', true); }
}

// ════════════════════════════════════════════════
//  HELPERS
// ════════════════════════════════════════════════

function formatDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric' });
}

function scoreColor(pct) {
  if (pct >= 75) return 'var(--success)';
  if (pct >= 50) return 'var(--accent)';
  return 'var(--accent2)';
}

function animateCount(id, target) {
  const el = document.getElementById(id);
  if (!el || isNaN(target)) return;
  let cur = 0;
  const step = Math.max(1, Math.ceil(target / 30));
  const t = setInterval(() => {
    cur += step;
    if (cur >= target) { el.textContent = target; clearInterval(t); }
    else               { el.textContent = cur; }
  }, 30);
}

// Close modal on backdrop click
document.addEventListener('click', (e) => {
  if (e.target.id === 'statusModal') closeStatusModal();
});