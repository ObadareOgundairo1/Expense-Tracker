(() => {
  'use strict';

  const CATEGORIES = ['Food', 'Rent', 'Transport', 'Utilities', 'Entertainment', 'Salary', 'Shopping', 'Health', 'Other'];
  const COLORS = ['#789e72', '#d5a763', '#7c9db0', '#c47b69', '#a78ab4', '#8aa593', '#d18e9d', '#8b9dbd', '#b4b9a3'];
  const ICONS = { Food: '◒', Rent: '⌂', Transport: '↗', Utilities: 'ϟ', Entertainment: '♫', Salary: '↙', Shopping: '◇', Health: '+', Other: '◉' };
  const $ = (selector) => document.querySelector(selector);
  const money = (amount, decimals = 2) => new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(amount);
  const els = {
    authScreen: $('#auth-screen'), appShell: $('#app-shell'), authForm: $('#auth-form'), authEmail: $('#auth-email'), authPassword: $('#auth-password'), authTitle: $('#auth-title'), authDescription: $('#auth-description'), authSubmit: $('#auth-submit'), authMessage: $('#auth-message'), authToggle: $('#auth-toggle'), authSwitchCopy: $('#auth-switch-copy'), accountEmail: $('#account-email'),
    rows: $('#transaction-rows'), empty: $('#empty-state'), emptyTitle: $('#empty-title'), emptyCopy: $('#empty-copy'), footer: $('#table-footer'), search: $('#search'), type: $('#type-filter'), categoryFilter: $('#category-filter'), start: $('#start-date'), end: $('#end-date'),
    balance: $('#total-balance'), income: $('#total-income'), expenses: $('#total-expenses'), donut: $('#category-donut'), donutTotal: $('#donut-total'), legend: $('#category-legend'), chart: $('#trend-chart'), budgetSpent: $('#budget-spent'), budgetLimit: $('#budget-limit'), budgetProgress: $('#budget-progress'), budgetPercent: $('#budget-percent'), budgetRemaining: $('#budget-remaining'), budgetMessage: $('#budget-message'),
    dialog: $('#transaction-dialog'), form: $('#transaction-form'), budgetDialog: $('#budget-dialog'), budgetForm: $('#budget-form'), toast: $('#toast')
  };

  const config = window.DAYBOOK_SUPABASE_CONFIG;
  const configured = Boolean(config?.url && config?.publishableKey && !config.url.includes('YOUR_PROJECT') && !config.publishableKey.includes('YOUR_SUPABASE'));
  const supabase = configured && window.supabase?.createClient ? window.supabase.createClient(config.url, config.publishableKey) : null;
  let user = null;
  let transactions = [];
  let budget = 2000;
  let showAll = $('#app-shell')?.dataset.page === 'transactions';
  let authMode = 'signin';
  let toastTimer;

  function dateString(date = new Date()) {
    const d = new Date(date);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  function dateLabel(value) { return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${value}T12:00:00`)); }
  function isThisMonth(value) { const d = new Date(`${value}T12:00:00`), now = new Date(); return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear(); }
  function escapeHtml(value) { return String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }
  function notify(message) { els.toast.textContent = message; els.toast.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => els.toast.classList.remove('show'), 2600); }
  function showAuthMessage(message, isError = false) { els.authMessage.textContent = message; els.authMessage.classList.toggle('error', isError); }
  function friendlyError(error) {
    const message = error?.message || 'Something went wrong. Please try again.';
    if (/Failed to fetch|NetworkError/i.test(message)) return 'Could not reach Supabase. Check the project URL and your internet connection.';
    if (/relation .* does not exist|schema cache/i.test(message)) return 'Database tables are missing. Run the SQL setup in supabase/schema.sql.';
    if (/row-level security|permission denied/i.test(message)) return 'The database denied this request. Check that the Supabase setup SQL ran successfully.';
    return message;
  }
  function setAuthMode(mode) {
    authMode = mode;
    const signup = mode === 'signup';
    els.authTitle.textContent = signup ? 'Make space for clarity.' : 'Welcome back.';
    els.authDescription.textContent = signup ? 'Create an account to keep your finances safely in sync.' : 'Sign in to securely access your personal finances.';
    els.authSubmit.textContent = signup ? 'Create account' : 'Sign in';
    els.authPassword.autocomplete = signup ? 'new-password' : 'current-password';
    els.authSwitchCopy.textContent = signup ? 'Already have an account?' : 'New to Daybook?';
    els.authToggle.textContent = signup ? 'Sign in' : 'Create an account';
    showAuthMessage('');
  }
  function setSignedOut(message = '') {
    user = null; transactions = []; budget = 2000;
    els.appShell.hidden = true; els.authScreen.hidden = false;
    if (message) showAuthMessage(message);
  }
  async function loadAccountData(account) {
    if (user?.id === account.id && !els.appShell.hidden) return;
    user = account;
    els.accountEmail.textContent = account.email || '';
    els.authScreen.hidden = true; els.appShell.hidden = false;
    try {
      const [txResult, budgetResult] = await Promise.all([
        supabase.from('transactions').select('id, amount, type, category, date, description, created_at').eq('user_id', account.id).order('date', { ascending: false }).order('created_at', { ascending: false }),
        supabase.from('budgets').select('monthly_limit').eq('user_id', account.id).maybeSingle()
      ]);
      if (txResult.error) throw txResult.error;
      if (budgetResult.error) throw budgetResult.error;
      transactions = (txResult.data || []).map(row => ({ id: row.id, amount: Number(row.amount), type: row.type, category: row.category, date: row.date, description: row.description || '', createdAt: new Date(row.created_at).getTime() || 0 }));
      budget = Number(budgetResult.data?.monthly_limit) || 2000;
      render();
    } catch (error) {
      notify(friendlyError(error));
    }
  }
  function filteredTransactions() {
    const query = els.search.value.trim().toLowerCase();
    return transactions.filter(t => (!query || (t.description || t.category).toLowerCase().includes(query)) && (els.type.value === 'all' || t.type === els.type.value) && (els.categoryFilter.value === 'all' || t.category === els.categoryFilter.value) && (!els.start.value || t.date >= els.start.value) && (!els.end.value || t.date <= els.end.value)).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  }
  function updateCategoryOptions() {
    const current = els.categoryFilter.value;
    els.categoryFilter.innerHTML = '<option value="all">All categories</option>' + CATEGORIES.map(c => `<option value="${c}">${c}</option>`).join('');
    if (CATEGORIES.includes(current)) els.categoryFilter.value = current;
  }
  function renderRows() {
    const rows = filteredTransactions();
    const visible = showAll ? rows : rows.slice(0, 5);
    els.rows.innerHTML = visible.map(t => `<tr><td><div class="transaction-name"><span class="transaction-icon ${t.type}">${ICONS[t.category] || '◉'}</span><span>${escapeHtml(t.description || t.category)}</span></div></td><td><span class="category-tag">${escapeHtml(t.category)}</span></td><td>${dateLabel(t.date)}</td><td class="${t.type === 'income' ? 'amount-income' : 'amount-expense'}">${t.type === 'income' ? '+' : '−'}${money(t.amount)}</td><td><div class="row-actions"><button class="icon-button" data-edit="${t.id}" aria-label="Edit ${escapeHtml(t.description || t.category)}">✎</button><button class="icon-button" data-delete="${t.id}" aria-label="Delete ${escapeHtml(t.description || t.category)}">×</button></div></td></tr>`).join('');
    const noMatches = transactions.length > 0 && rows.length === 0;
    els.empty.hidden = rows.length > 0;
    els.emptyTitle.textContent = noMatches ? 'No matching transactions' : 'No transactions yet';
    els.emptyCopy.textContent = noMatches ? 'Try changing your search or filters.' : 'Add your first transaction to see your finances take shape.';
    $('#empty-add').hidden = noMatches;
    els.footer.textContent = rows.length ? `Showing ${visible.length} of ${rows.length} transaction${rows.length === 1 ? '' : 's'}` : '';
    $('#view-all').textContent = showAll ? 'Show less ↑' : 'View all →';
  }
  function renderSummary() {
    const income = transactions.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    const expenses = transactions.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
    const monthIncome = transactions.filter(t => t.type === 'income' && isThisMonth(t.date)).reduce((s, t) => s + t.amount, 0);
    const monthExpenses = transactions.filter(t => t.type === 'expense' && isThisMonth(t.date)).reduce((s, t) => s + t.amount, 0);
    els.balance.textContent = money(income - expenses); els.income.textContent = money(monthIncome); els.expenses.textContent = money(monthExpenses);
    renderDonut(monthExpenses); renderTrend(); renderBudget(monthExpenses);
  }
  function renderDonut(total) {
    const sums = CATEGORIES.map((category, i) => ({ category, color: COLORS[i], value: transactions.filter(t => t.type === 'expense' && isThisMonth(t.date) && t.category === category).reduce((s, t) => s + t.amount, 0) })).filter(x => x.value > 0).sort((a, b) => b.value - a.value);
    let angle = 0; const parts = sums.map(x => { const start = angle; angle += x.value / (total || 1) * 360; return `${x.color} ${start}deg ${angle}deg`; });
    els.donut.style.background = parts.length ? `conic-gradient(${parts.join(',')})` : 'conic-gradient(#dbe6d2 0deg 360deg)';
    els.donutTotal.textContent = money(total, 0);
    els.legend.innerHTML = sums.slice(0, 4).map(x => `<div class="legend-row"><span class="legend-color" style="background:${x.color}"></span>${escapeHtml(x.category)}<span class="legend-amount">${money(x.value, 0)}</span><span class="legend-pct">${Math.round(x.value / (total || 1) * 100)}%</span></div>`).join('') || '<div class="legend-row" style="color:#a0a8a1">Your spending categories will appear here.</div>';
  }
  function renderTrend() {
    const now = new Date(); const months = [];
    for (let back = 5; back >= 0; back--) { const d = new Date(now.getFullYear(), now.getMonth() - back, 1); months.push({ date: d, label: new Intl.DateTimeFormat('en-GB', { month: 'short' }).format(d), value: transactions.filter(t => { const td = new Date(`${t.date}T12:00:00`); return t.type === 'expense' && td.getMonth() === d.getMonth() && td.getFullYear() === d.getFullYear(); }).reduce((s, t) => s + t.amount, 0) }); }
    const max = Math.max(...months.map(m => m.value), 100); const w = 520, h = 155, left = 33, right = 10, top = 10, bottom = 24; const usableH = h - top - bottom, usableW = w - left - right;
    const points = months.map((m, i) => ({ x: left + i * usableW / 5, y: top + usableH - (m.value / max) * usableH, ...m }));
    const line = points.map(p => `${p.x},${p.y}`).join(' '); const area = `${left},${top + usableH} ${line} ${left + usableW},${top + usableH}`;
    const grid = [0, .5, 1].map(f => { const y = top + usableH * f; return `<line class="chart-grid" x1="${left}" y1="${y}" x2="${w - right}" y2="${y}"/><text class="chart-label" x="0" y="${y + 3}">${f === 1 ? '£0' : f === .5 ? money(max / 2, 0) : money(max, 0)}</text>`; }).join('');
    const labels = points.map(p => `<text class="chart-label" text-anchor="middle" x="${p.x}" y="${h - 4}">${p.label}</text>`).join(''); const circles = points.map(p => `<circle class="chart-point" cx="${p.x}" cy="${p.y}" r="3.5"><title>${p.label}: ${money(p.value)}</title></circle>`).join('');
    els.chart.innerHTML = `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Expenses by month for the last six months">${grid}<polygon class="chart-area" points="${area}"/><polyline class="chart-line" points="${line}"/>${circles}${labels}</svg>`;
  }
  function renderBudget(spent) {
    const pct = budget > 0 ? spent / budget * 100 : 0; const remaining = budget - spent;
    els.budgetSpent.textContent = money(spent, 0); els.budgetLimit.textContent = money(budget, 0); els.budgetProgress.style.width = `${Math.min(pct, 100)}%`;
    els.budgetProgress.classList.toggle('warning', pct >= 75 && pct < 100); els.budgetProgress.classList.toggle('over', pct >= 100);
    els.budgetPercent.textContent = `${Math.round(pct)}% used`; els.budgetRemaining.textContent = remaining >= 0 ? `${money(remaining, 0)} left` : `${money(Math.abs(remaining), 0)} over`;
    const text = pct >= 100 ? 'You’ve reached your monthly budget.' : pct >= 75 ? 'You’re getting close to your monthly limit.' : 'You’re within your monthly budget.';
    els.budgetMessage.innerHTML = `<span class="sparkle">${pct >= 100 ? '!' : '✳'}</span><span>${text}</span>`;
  }
  function render() { updateCategoryOptions(); renderRows(); renderSummary(); }
  function openForm(transaction = null) {
    els.form.reset(); $('#transaction-id').value = transaction?.id || ''; $('#dialog-title').textContent = transaction ? 'Edit transaction' : 'Add a transaction'; $('#save-transaction').textContent = transaction ? 'Save changes' : 'Save transaction';
    $('#amount').value = transaction?.amount ?? ''; $('#type').value = transaction?.type || 'expense'; $('#category').value = transaction?.category || 'Food'; $('#date').value = transaction?.date || dateString(); $('#description').value = transaction?.description || ''; $('#amount-error').textContent = '';
    els.dialog.showModal(); setTimeout(() => $('#amount').focus(), 50);
  }
  function transactionPayload(tx) { return { user_id: user.id, amount: tx.amount, type: tx.type, category: tx.category, date: tx.date, description: tx.description }; }

  $('#category').innerHTML = CATEGORIES.map(c => `<option value="${c}">${c}</option>`).join('');
  $('#today-label').textContent = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date());
  $('#auth-toggle').addEventListener('click', () => setAuthMode(authMode === 'signin' ? 'signup' : 'signin'));
  els.authForm.addEventListener('submit', async event => {
    event.preventDefault(); showAuthMessage('');
    if (!supabase) { showAuthMessage('Add your Supabase URL and publishable key to supabase-config.js first.', true); return; }
    const email = els.authEmail.value.trim(); const password = els.authPassword.value;
    els.authSubmit.disabled = true; els.authSubmit.textContent = authMode === 'signup' ? 'Creating account…' : 'Signing in…';
    try {
      if (authMode === 'signup') {
        const { data, error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
        if (!data.session) showAuthMessage('Check your email for a confirmation link, then sign in here.');
        else { showAuthMessage('Account created. Signing you in…'); await loadAccountData(data.user); }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        await loadAccountData(data.user);
      }
    } catch (error) { showAuthMessage(friendlyError(error), true); }
    finally { els.authSubmit.disabled = false; els.authSubmit.textContent = authMode === 'signup' ? 'Create account' : 'Sign in'; }
  });
  if (!configured) showAuthMessage('Setup needed: add the Supabase project URL and publishable key to supabase-config.js.', true);
  else if (!window.supabase?.createClient) showAuthMessage('Supabase client could not load. Check your internet connection and reload.', true);
  else {
    supabase.auth.getSession().then(({ data, error }) => {
      if (error) { showAuthMessage(friendlyError(error), true); return; }
      if (data.session?.user) loadAccountData(data.session.user);
    }).catch(error => showAuthMessage(friendlyError(error), true));
    supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || !session?.user) setSignedOut();
      else if (event === 'SIGNED_IN' && session.user.id !== user?.id) setTimeout(() => loadAccountData(session.user), 0);
    });
  }

  $('#sign-out').addEventListener('click', async () => {
    const { error } = await supabase.auth.signOut();
    if (error) notify(friendlyError(error));
  });
  $('#add-transaction').addEventListener('click', () => openForm()); $('#empty-add').addEventListener('click', () => openForm());
  document.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () => els.dialog.close()));
  document.querySelectorAll('[data-budget-close]').forEach(button => button.addEventListener('click', () => els.budgetDialog.close()));
  els.form.addEventListener('submit', async event => {
    event.preventDefault(); const amount = Number($('#amount').value); const error = $('#amount-error');
    if (!Number.isFinite(amount) || amount <= 0) { error.textContent = 'Enter an amount greater than zero.'; $('#amount').focus(); return; }
    const id = $('#transaction-id').value; const tx = { amount: Math.round(amount * 100) / 100, type: $('#type').value, category: $('#category').value, date: $('#date').value, description: $('#description').value.trim() };
    if (!tx.date) { $('#date').focus(); return; }
    const saveButton = $('#save-transaction'); saveButton.disabled = true;
    try {
      if (id) {
        const { data, error: dbError } = await supabase.from('transactions').update(transactionPayload(tx)).eq('id', id).eq('user_id', user.id).select('id, created_at').single();
        if (dbError) throw dbError;
        transactions = transactions.map(row => row.id === id ? { ...row, ...tx, createdAt: new Date(data.created_at).getTime() || row.createdAt } : row);
      } else {
        const { data, error: dbError } = await supabase.from('transactions').insert(transactionPayload(tx)).select('id, created_at').single();
        if (dbError) throw dbError;
        transactions.push({ ...tx, id: data.id, createdAt: new Date(data.created_at).getTime() || Date.now() });
      }
      render(); els.dialog.close(); notify(id ? 'Transaction updated.' : 'Transaction added.');
    } catch (dbError) { notify(friendlyError(dbError)); }
    finally { saveButton.disabled = false; }
  });
  els.rows.addEventListener('click', async event => {
    const edit = event.target.closest('[data-edit]'); const del = event.target.closest('[data-delete]');
    if (edit) { const tx = transactions.find(t => t.id === edit.dataset.edit); if (tx) openForm(tx); }
    if (del) {
      const id = del.dataset.delete;
      try {
        const { error } = await supabase.from('transactions').delete().eq('id', id).eq('user_id', user.id);
        if (error) throw error;
        transactions = transactions.filter(t => t.id !== id); render(); notify('Transaction deleted.');
      } catch (dbError) { notify(friendlyError(dbError)); }
    }
  });
  [els.search, els.type, els.categoryFilter, els.start, els.end].forEach(el => el.addEventListener('input', () => { showAll = false; renderRows(); }));
  $('#view-all').addEventListener('click', () => { showAll = !showAll; renderRows(); });
  $('#export-csv').addEventListener('click', () => {
    const rows = filteredTransactions(); if (!rows.length) { notify('There are no transactions to export.'); return; }
    const quote = value => `"${String(value).replace(/"/g, '""')}"`; const csv = [['Date', 'Description', 'Type', 'Category', 'Amount (GBP)'], ...rows.map(t => [t.date, t.description || t.category, t.type, t.category, t.amount.toFixed(2)])].map(row => row.map(quote).join(',')).join('\r\n');
    const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' })); link.download = `daybook-transactions-${dateString()}.csv`; link.click(); URL.revokeObjectURL(link.href); notify('CSV exported.');
  });
  $('#edit-budget').addEventListener('click', () => { $('#budget-input').value = budget; els.budgetDialog.showModal(); });
  els.budgetForm.addEventListener('submit', async event => {
    event.preventDefault(); const next = Number($('#budget-input').value); if (!Number.isFinite(next) || next <= 0) return;
    const saveButton = els.budgetForm.querySelector('[type="submit"]'); saveButton.disabled = true;
    try {
      const { error } = await supabase.from('budgets').upsert({ user_id: user.id, monthly_limit: next }, { onConflict: 'user_id' });
      if (error) throw error;
      budget = next; renderSummary(); els.budgetDialog.close(); notify('Monthly budget updated.');
    } catch (dbError) { notify(friendlyError(dbError)); }
    finally { saveButton.disabled = false; }
  });
})();
