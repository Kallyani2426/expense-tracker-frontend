/* =============================================
   SmartSpend AI – app.js
   Frontend Logic & API Communication Layer
   ============================================= */

const API = "https://expense-tracker-backend-production-c3f1.up.railway.app";
let budgets = {};
let pieChart = null;
let barChart = null;
let rewardPoints = parseInt(localStorage.getItem("ss_points") || "0");
let streak = parseInt(localStorage.getItem("ss_streak") || "0");
let lastActive = localStorage.getItem("ss_last_active") || null;
let currentUser = localStorage.getItem("ss_user") || null;

// =============================================
// AUTHENTICATION
// =============================================
function toggleAuthForm(type) {
  document.querySelectorAll(".auth-form").forEach(f => f.classList.remove("active"));
  document.getElementById(`${type}-form`).classList.add("active");
}

async function handleLogin(e) {
  e.preventDefault();
  const username = document.getElementById("login-user").value;
  const password = document.getElementById("login-pass").value;

  try {
    const res = await fetch(`${API}/api/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password })
    });
    const data = await res.json();
    if (!res.ok) return showToast(`❌ ${data.detail || "Login failed"}`);

    // Auth succeeded!
    localStorage.setItem("ss_user", data.username);
    localStorage.setItem("ss_token", data.token);
    currentUser = data.username;

    enterApp();
    showToast(`👋 Welcome back, ${data.username}!`);
  } catch (e) {
    showToast("❌ Server unreachable. Try again.");
  }
}

async function handleRegister(e) {
  e.preventDefault();
  const username = document.getElementById("reg-user").value;
  const email = document.getElementById("reg-email").value;
  const password = document.getElementById("reg-pass").value;

  if (password.length < 6) return showToast("⚠️ Password too short!");

  try {
    const res = await fetch(`${API}/api/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, email, password })
    });
    const data = await res.json();
    if (!res.ok) return showToast(`❌ ${data.detail || "Registration failed"}`);

    showToast("✅ Registered Successfully!");

    // Auto-login
    localStorage.setItem("ss_user", data.username);
    currentUser = data.username;
    enterApp();
  } catch (e) {
    showToast("❌ Registration failed.");
  }
}

function logout() {
  localStorage.removeItem("ss_user");
  localStorage.removeItem("ss_token");
  location.reload();
}

function enterApp() {
  document.getElementById("auth-screen").classList.add("hidden");
  document.getElementById("app-screen").classList.remove("hidden");
  loadDashboard();
}

// =============================================
// PAGE NAVIGATION
// =============================================
function showPage(pageName) {
  document.querySelectorAll(".page").forEach(p => p.classList.remove("active"));
  document.querySelectorAll(".nav-item").forEach(n => n.classList.remove("active"));
  document.getElementById(`page-${pageName}`).classList.add("active");
  document.getElementById(`nav-${pageName}`).classList.add("active");
  document.getElementById("page-title").textContent = pageName.charAt(0).toUpperCase() + pageName.slice(1);

  if (pageName === "dashboard") loadDashboard();
  if (pageName === "transactions") loadTransactions();
  if (pageName === "recommendations") loadRecommendations();
  if (pageName === "budget") renderBudgets();

  // Close sidebar on mobile after navigation
  if (window.innerWidth <= 768) {
    document.getElementById("sidebar").classList.remove("open");
  }
}

function toggleSidebar() {
  document.getElementById("sidebar").classList.toggle("open");
}

// =============================================
// MODAL MANAGEMENT
// =============================================
function openModal(type = 'expense') {
  document.getElementById("modal-overlay").classList.add("active");
  document.getElementById("add-expense-modal").classList.add("active");
  document.getElementById("exp-type").value = type;

  // Popuplate categories from budgets
  populateCategoryDropdown();

  // Toggle visibility
  toggleCategoryInput(type);

  // Set default date to today
  const today = new Date().toISOString().split('T')[0];
  document.getElementById("exp-date").value = today;
}

function toggleCategoryInput(type) {
  const select = document.getElementById("exp-category");
  const input = document.getElementById("inc-source");
  const label = document.getElementById("category-label");

  if (type === "income") {
    select.style.display = "none";
    input.style.display = "block";
    label.textContent = "💵 Income Source";
  } else {
    select.style.display = "block";
    input.style.display = "none";
    label.textContent = "🏷️ Category / Description";
  }
}

function populateCategoryDropdown() {
  const select = document.getElementById("exp-category");
  if (!select) return;

  const cats = Object.keys(budgets);

  if (cats.length === 0) {
    select.innerHTML = `<option value="">⚠️ No Budgets Defined</option>`;
    return;
  }

  let html = `<option value="">Select Category</option>`;
  cats.forEach(c => {
    html += `<option value="${c}">${c}</option>`;
  });

  select.innerHTML = html;
}

function closeModal() {
  document.getElementById("modal-overlay").classList.remove("active");
  document.getElementById("add-expense-modal").classList.remove("active");
  document.getElementById("exp-category").value = "";
  document.getElementById("inc-source").value = "";
  document.getElementById("exp-amount").value = "";
  document.getElementById("exp-date").value = "";
  document.getElementById("exp-id").value = "";
  document.getElementById("modal-title").textContent = "Add New Transaction";
  document.getElementById("exp-submit-btn").textContent = "Add Transaction";
}

function openBudgetModal() {
  document.getElementById("budget-modal-overlay").classList.add("active");
  document.getElementById("add-budget-modal").classList.add("active");
  document.getElementById("budget-cat").focus();
}

function closeBudgetModal() {
  document.getElementById("budget-modal-overlay").classList.remove("active");
  document.getElementById("add-budget-modal").classList.remove("active");
  document.getElementById("budget-amount").value = "";
  document.getElementById("budget-cat").value = "";
}

async function submitBudget() {
  const finalCategory = document.getElementById("budget-cat").value.trim().replace(/^\w/, c => c.toUpperCase());
  const amount = parseFloat(document.getElementById("budget-amount").value);

  if (!finalCategory) return showToast("⚠️ Please enter a category name!");
  if (!amount || amount <= 0) return showToast("⚠️ Please enter a valid amount!");

  try {
    const res = await fetch(`${API}/api/budgets`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ category: finalCategory, amount })
    });
    if (!res.ok) throw new Error("Failed to save budget");

    // Refresh local copy
    await fetchBudgets();

    closeBudgetModal();
    renderBudgets();
    loadDashboard();
    showToast(`✅ Budget for ${finalCategory} set to ₹${amount}`);
  } catch (e) {
    showToast("❌ Failed to sync budget with backend.");
  }
}

async function fetchBudgets() {
  try {
    const currentMonth = new Date().toISOString().slice(0, 7); // YYYY-MM
    const res = await fetch(`${API}/api/budgets?month=${currentMonth}`);
    const data = await res.json();
    budgets = {};
    data.forEach(b => {
      budgets[b.category] = b.amount;
    });
  } catch (e) {
    console.error("Failed to fetch budgets:", e);
    // Fallback to localStorage if backend is down
    budgets = JSON.parse(localStorage.getItem("ss_budgets") || "{}");
  }
}

async function renderBudgets() {
  await fetchBudgets();
  const list = document.getElementById("budget-list");
  const categories = Object.keys(budgets);

  if (!categories.length) {
    list.innerHTML = `<div class="budget-placeholder">Manage your recurring budgets and monthly limits here. Define category limits to see your real-time spending progress.</div>`;
    return;
  }

  try {
    // Get live spending per category
    const currentMonth = new Date().toISOString().slice(0, 7);
    const res = await fetch(`${API}/api/insights?month=${currentMonth}`);
    const insights = await res.json();
    const spent = insights.categories || {};

    list.innerHTML = categories.map(cat => {
      const limitVal = budgets[cat];
      const spentVal = spent[cat] || 0;
      const overAmount = spentVal > limitVal ? (spentVal - limitVal) : 0;
      const remaining = Math.max(0, limitVal - spentVal);
      const pct = Math.min(100, (spentVal / limitVal) * 100).toFixed(1);
      const isOver = spentVal > limitVal;

      return `
        <div class="budget-card ${isOver ? 'overspent' : ''}">
          <div class="budget-header">
            <div class="budget-title">${cat}</div>
            <div class="budget-actions">
              <button class="budget-act-btn delete" onclick="deleteBudget('${cat}')">Delete</button>
            </div>
          </div>
          <div class="budget-stats">
            <div>Limit: <span class="stat-val">₹${limitVal.toFixed(2)}</span></div>
            <div>Spent: <span class="stat-val">₹${spentVal.toFixed(2)}</span></div>
            <div class="budget-pct">
              (${pct}% of budget) • 
              ${isOver ? `<span style="color:var(--accent-red); font-weight:700;">Overspent by ₹${overAmount.toFixed(2)}</span>` : `Remaining: ₹${remaining.toFixed(2)}`}
            </div>
          </div>
          <div class="budget-progress-container">
            <div class="budget-bar ${isOver ? 'urgent' : 'on-track'}" style="width: ${pct}%"></div>
          </div>
          <div class="budget-footer-row">
            <span class="budget-footer ${isOver ? 'status-overspent' : 'status-on-track'}">
              ${isOver ? '⚠ Overspent' : 'On track'}
            </span>
            ${isOver ? `<span class="overspent-msg">You are ₹${overAmount.toFixed(2)} over budget in this category.</span>` : ''}
          </div>
        </div>
      `;
    }).join("");
  } catch (e) {
    list.innerHTML = `<div class="alert-item danger">⚠️ Unable to sync with live transaction data. Check backend.</div>`;
  }
}

async function deleteBudget(cat) {
  if (confirm(`Delete budget for ${cat}?`)) {
    try {
      const res = await fetch(`${API}/api/budgets/${cat}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Delete failed");

      delete budgets[cat];
      renderBudgets();
      loadDashboard();
      showToast(`🗑️ Budget for ${cat} removed.`);
    } catch (e) {
      showToast("❌ Failed to delete budget from server.");
    }
  }
}



// =============================================
// TOAST NOTIFICATIONS
// =============================================
function showToast(msg) {
  const toast = document.getElementById("toast");
  toast.textContent = msg;
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 3000);
}

// =============================================
// ADD EXPENSE
// =============================================
async function submitExpense() {
  const type = document.getElementById("exp-type").value;
  const category = type === "income" ? document.getElementById("inc-source").value.trim() : document.getElementById("exp-category").value.trim();
  const amount = parseFloat(document.getElementById("exp-amount").value);
  const date = document.getElementById("exp-date").value;
  const expId = document.getElementById("exp-id").value;

  if (!category) return showToast(type === "income" ? "⚠️ Please enter an income source!" : "⚠️ Please enter a category!");
  if (!amount || amount <= 0) return showToast("⚠️ Please enter a valid amount!");
  if (!date) return showToast("⚠️ Please select a date!");

  const btn = document.getElementById("exp-submit-btn");
  btn.textContent = expId ? "Updating..." : "Adding...";
  btn.disabled = true;

  try {
    const url = expId ? `${API}/api/expenses/${expId}` : `${API}/api/expenses`;
    const method = expId ? "PUT" : "POST";

    const res = await fetch(url, {
      method: method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: category, amount, type, category, date })
    });

    if (!res.ok) throw new Error("Server error");
    const data = await res.json();

    closeModal();
    showToast(expId ? `✅ Updated "${data.category}"` : `✅ Logged ₹${amount} in "${data.category}"`);
    updateView();
    updateGamification();
  } catch (e) {
    showToast("❌ Failed to connect to backend. Is the server running?");
  } finally {
    btn.textContent = "Add Transaction";
    btn.disabled = false;
  }
}

// =============================================
// LOAD DASHBOARD
// =============================================
async function loadDashboard() {
  try {
    const currentMonth = new Date().toISOString().slice(0, 7);
    const [insRes, txnRes] = await Promise.all([
      fetch(`${API}/api/insights?month=${currentMonth}`),
      fetch(`${API}/api/expenses`)
    ]);
    const insights = await insRes.json();
    const expenses = await txnRes.json();

    // Update summary cards
    document.getElementById("total-income").textContent = `₹${insights.total_income.toFixed(2)}`;
    document.getElementById("total-expense").textContent = `₹${insights.total_expense.toFixed(2)}`;
    document.getElementById("total-remaining").textContent = `₹${insights.total_remaining.toFixed(2)}`;

    // Calculate Health Score (Budget-Aware)
    const budgetCategories = Object.keys(budgets);
    let overspendingPenalty = 0;

    budgetCategories.forEach(cat => {
      const spent = insights.categories[cat] || 0;
      const limit = budgets[cat];
      if (spent > limit) {
        overspendingPenalty += (spent - limit) / limit * 20; // Penalty based on % overspent
      }
    });

    const incomeScore = insights.total_income > 0 ?
      Math.max(0, Math.min(100, (insights.total_remaining / insights.total_income) * 100)) : 0;

    const finalScore = Math.max(0, Math.round(incomeScore - overspendingPenalty));
    document.getElementById("sidebar-score").textContent = finalScore;

    // Pie Chart
    renderPieChart(insights.categories);

    // Recent Transactions
    renderRecentTransactions(expenses.slice(0, 6));

    // Alerts
    renderAlerts(insights.insights, insights.total_expense);

    // Monthly Analysis
    renderMonthlyStats(insights.monthly_stats);
  } catch (e) {
    const alerts = document.getElementById("alerts-list");
    if (alerts) {
      alerts.innerHTML = `<div class="alert-item danger">⚠️ Cannot reach backend. Make sure the server is running.</div>`;
    }
    console.error("Dashboard load failed:", e);
  }
}

function renderMonthlyStats(stats) {
  const tbody = document.getElementById("monthly-stats-body");
  if (!stats || !stats.length) {
    tbody.innerHTML = `<tr><td colspan="4" class="txn-empty">No monthly data found.</td></tr>`;
    return;
  }

  tbody.innerHTML = stats.map(s => {
    // Format month name (e.g. 2026-03 to March 2026)
    const [year, month] = s.month.split("-");
    const monthName = new Date(year, month - 1).toLocaleString('default', { month: 'long' });
    const displayMonth = `${monthName} ${year}`;

    return `
      <tr>
        <td style="font-weight:600; color:var(--text-primary)">${displayMonth}</td>
        <td style="color:var(--accent-green); font-weight:500">+₹${s.income.toFixed(2)}</td>
        <td style="color:var(--accent-red); font-weight:500">-₹${s.expense.toFixed(2)}</td>
        <td style="color:var(--text-primary); font-weight:700">₹${s.remaining.toFixed(2)}</td>
      </tr>
    `;
  }).join("");
}



// =============================================
// CHARTS
// =============================================
const CHART_COLORS = ["#10e98c", "#3b82f6", "#8b5cf6", "#f59e0b", "#ef4444", "#ec4899", "#6b7280"];

function renderPieChart(categories) {
  const labels = Object.keys(categories);
  const data = Object.values(categories);

  if (pieChart) pieChart.destroy();
  const ctx = document.getElementById("pieChart").getContext("2d");
  pieChart = new Chart(ctx, {
    type: "doughnut",
    data: {
      labels,
      datasets: [{
        data,
        backgroundColor: CHART_COLORS.slice(0, labels.length),
        borderWidth: 2,
        borderColor: "#1a2235"
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: true,
      plugins: {
        legend: { position: "bottom", labels: { color: "#8b9cbd", font: { family: "Inter", size: 11 } } }
      },
      cutout: "65%"
    }
  });
}

function renderBarChart(categories) {
  if (barChart) barChart.destroy();
  const ctx = document.getElementById("barChart").getContext("2d");
  barChart = new Chart(ctx, {
    type: "bar",
    data: {
      labels: Object.keys(categories),
      datasets: [{
        label: "₹ Spent",
        data: Object.values(categories),
        backgroundColor: CHART_COLORS.slice(0, Object.keys(categories).length),
        borderRadius: 8, borderSkipped: false
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: true,
      scales: {
        x: { ticks: { color: "#8b9cbd" }, grid: { color: "rgba(255,255,255,0.05)" } },
        y: { ticks: { color: "#8b9cbd" }, grid: { color: "rgba(255,255,255,0.05)" } }
      },
      plugins: {
        legend: { display: false }
      }
    }
  });
}

// =============================================
// RECENT TRANSACTIONS
// =============================================
function renderRecentTransactions(expenses) {
  const list = document.getElementById("recent-txn-list");
  if (!expenses || !expenses.length) {
    list.innerHTML = `<li class="txn-empty">No transactions yet. Add one!</li>`;
    return;
  }
  list.innerHTML = expenses.map(exp => {
    const isInc = exp.type === "income";
    return `
      <li class="txn-item">
        <div style="display:flex; flex-direction:column; gap:2px;">
          <span style="font-size:0.82rem; font-weight:700; color:var(--text-primary)">${exp.category}</span>
        </div>
        <span class="txn-amount" style="color: ${isInc ? "#10e98c" : "#ef4444"}; font-weight:800; font-size: 1rem;">
          ${isInc ? "+" : "-"}₹${exp.amount.toFixed(0)}
        </span>
      </li>
    `;
  }).join("");
}

// =============================================
// ALERTS
// =============================================
function renderAlerts(insights, total) {
  const alertEl = document.getElementById("alerts-list");
  if (!alertEl) return;
  let html = insights.map(msg => {
    const type = msg.startsWith("✅") ? "success" : msg.startsWith("⚠️") ? "warning" : "info";
    return `<div class="alert-item ${type}">${msg}</div>`;
  }).join("");

  // Predictive alert
  const dailyRate = total / 27; // Simplified: assume 27 days in month
  const projectedMonthly = dailyRate * 30;
  if (projectedMonthly > 10000) {
    html += `<div class="alert-item danger">🔮 At current pace, you'll spend <strong>₹${projectedMonthly.toFixed(0)}</strong> this month. Consider cutting back!</div>`;
  }

  alertEl.innerHTML = html || `<div class="alert-item info">Add more transactions to unlock AI insights!</div>`;
}

// =============================================
// LOAD ALL TRANSACTIONS
// =============================================
async function loadTransactions() {
  try {
    const res = await fetch(`${API}/api/expenses`);
    const expenses = await res.json();
    const tbody = document.getElementById("exp-table-body");
    if (!expenses.length) {
      tbody.innerHTML = `<tr><td colspan="4" class="txn-empty">No transactions found. Try adding one!</td></tr>`;
      return;
    }
    tbody.innerHTML = expenses.map((exp, i) => {
      const date = new Date(exp.date).toLocaleDateString("en-IN");
      const isInc = exp.type === "income";

      return `
        <tr>
          <td>${i + 1}</td>
          <td>
            <span style="font-weight:700; color:var(--text-primary); font-size:0.95rem;">${exp.category}</span>
          </td>
          <td style="color:${isInc ? "var(--accent-green)" : "var(--accent-red)"};font-weight:800; font-size: 1.15rem;">${isInc ? "+" : "-"}₹${exp.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
          <td style="color:#8b9cbd;font-size:0.85rem">${date}</td>
          <td>
            <div style="display:flex; gap:8px;">
               <button class="action-btn edit" onclick="editExpense(${exp.id})">✏️ Edit</button>
               <button class="action-btn delete" onclick="deleteExpense(${exp.id})">🗑️ Delete</button>
            </div>
          </td>
        </tr>
      `;
    }).join("");
  } catch (e) {
    document.getElementById("exp-table-body").innerHTML =
      `<tr><td colspan="5" class="txn-empty" style="color:#ef4444">Backend connection failed.</td></tr>`;
  }
}

// =============================================
// LOAD RECOMMENDATIONS
// =============================================
async function loadRecommendations() {
  try {
    const currentMonth = new Date().toISOString().slice(0, 7);
    const res = await fetch(`${API}/api/insights?month=${currentMonth}`);
    const insights = await res.json();

    const remaining = insights.total_remaining || 0;
    const header = document.getElementById("recommendations-header");
    const list = document.getElementById("recommendations-list");

    if (remaining <= 0) {
      if (header) header.textContent = "You have no remaining balance currently.";
      if (list) list.innerHTML = `<li>Log more income or reduce expenses to get actionable insights!</li>`;
      return;
    }

    if (header) header.innerHTML = `You have <strong style="color:var(--accent-green)">₹${remaining.toLocaleString('en-IN', { minimumFractionDigits: 0 })}</strong> remaining.`;

    const save20 = remaining * 0.20;
    const invest30 = remaining * 0.30;
    const emergency10 = remaining * 0.10;

    if (list) {
      list.innerHTML = `
        <li>Save at least 20% (<span style="font-weight:700">₹${save20.toLocaleString('en-IN', { minimumFractionDigits: 0 })}</span>)</li>
        <li>Invest around 30% (<span style="font-weight:700">₹${invest30.toLocaleString('en-IN', { minimumFractionDigits: 0 })}</span>)</li>
        <li>Keep 10% for emergencies (<span style="font-weight:700">₹${emergency10.toLocaleString('en-IN', { minimumFractionDigits: 0 })}</span>)</li>
      `;
    }
  } catch (e) {
    const header = document.getElementById("recommendations-header");
    if (header) header.innerHTML = `<div class="alert-item danger">Backend connection failed.</div>`;
  }
}



// =============================================
// UTILS
// =============================================
function escHtml(str) {
  const d = document.createElement("div");
  d.textContent = str;
  return d.innerHTML;
}

// =============================================
// INIT
// =============================================
document.addEventListener("DOMContentLoaded", async () => {
  // Verfiy if already logged in with backend
  if (currentUser) {
    try {
      const res = await fetch(`${API}/api/verify?username=${currentUser}`);
      if (res.ok) {
        enterApp();
        await fetchBudgets();
        loadDashboard();
      } else {
        // Stale session, clear
        logout();
      }
    } catch (e) {
      console.error("Auth server down, fallback to app screen");
    }
  }

  // Add Auth Form Listeners
  const logForm = document.getElementById("login-form");
  const regForm = document.getElementById("register-form");
  if (logForm) logForm.addEventListener("submit", handleLogin);
  if (regForm) regForm.addEventListener("submit", handleRegister);

  const streakEl = document.getElementById("streak-count");
  const pointsEl = document.getElementById("reward-points");
  if (streakEl) streakEl.textContent = streak;
  if (pointsEl) pointsEl.textContent = rewardPoints;

  // Add Enter key support for modals
  document.getElementById("add-expense-modal").addEventListener("keypress", (e) => {
    if (e.key === "Enter") submitExpense();
  });
  document.getElementById("add-budget-modal").addEventListener("keypress", (e) => {
    if (e.key === "Enter") submitBudget();
  });

  // Add type change listener
  document.getElementById("exp-type").addEventListener("change", (e) => {
    toggleCategoryInput(e.target.value);
  });
});

async function deleteExpense(id) {
  if (!confirm("Are you sure you want to delete this transaction?")) return;

  try {
    const res = await fetch(`${API}/api/expenses/${id}`, { method: "DELETE" });
    if (!res.ok) throw new Error("Delete failed");
    showToast("🗑️ Transaction deleted.");
    updateView();
  } catch (e) {
    showToast("❌ Failed to delete.");
  }
}

async function editExpense(id) {
  try {
    const res = await fetch(`${API}/api/expenses`);
    const expenses = await res.json();
    const exp = expenses.find(e => e.id === id);
    if (!exp) return;

    openModal(exp.type);
    document.getElementById("modal-title").textContent = "Edit Transaction";
    document.getElementById("exp-submit-btn").textContent = "Update Transaction";

    document.getElementById("exp-id").value = exp.id;
    if (exp.type === "income") {
      document.getElementById("inc-source").value = exp.category;
    } else {
      document.getElementById("exp-category").value = exp.category;
    }
    document.getElementById("exp-amount").value = exp.amount;
    document.getElementById("exp-date").value = new Date(exp.date).toISOString().split('T')[0];
  } catch (e) {
    showToast("❌ Failed to load transaction for editing.");
  }
}

function updateView() {
  loadDashboard();
  if (document.getElementById("page-transactions").classList.contains("active")) {
    loadTransactions();
  }
  if (document.getElementById("page-budget").classList.contains("active")) {
    renderBudgets();
  }
  if (document.getElementById("page-recommendations").classList.contains("active")) {
    loadRecommendations();
  }
}
