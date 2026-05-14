// src/js/app.js
/**
 * Main application controller for Protocoller.
 * Manages views, execution logic, timer coordination, and UI updates.
 */
document.addEventListener('DOMContentLoaded', async () => {
  await db.open();
  registerServiceWorker();

  // DOM elements
  const mainContent = document.getElementById('mainContent');
  const headerTitle = document.getElementById('headerTitle');
  const globalTimer = document.getElementById('globalTimer');
  const tabProtocols = document.getElementById('tabProtocols');
  const tabHistory = document.getElementById('tabHistory');
  const photoInput = document.getElementById('photoInput');

  // State
  let currentView = 'protocols';
  let currentProtocolId = null; // For editing
  let executionState = null;    // Active execution session
  let timerInterval = null;
  let currentTimerActionId = null;
  let photoResolver = null;     // Resolve function for photo capture promise
  let currentPhotoActionId = null;

  // Initialize tabs
  tabProtocols.addEventListener('click', () => switchTab('protocols'));
  tabHistory.addEventListener('click', () => switchTab('history'));

  photoInput.addEventListener('change', async (e) => {
    if (e.target.files && e.target.files[0] && photoResolver) {
      const base64 = await readFileAsBase64(e.target.files[0]);
      photoResolver(base64);
      photoResolver = null;
      photoInput.value = '';
    }
  });

  async function switchTab(tab) {
    currentView = tab;
    tabProtocols.classList.toggle('active', tab === 'protocols');
    tabHistory.classList.toggle('active', tab === 'history');
    if (executionState) {
      stopTimer();
      executionState = null;
    }
    if (tab === 'protocols') {
      await renderProtocolsList();
    } else {
      await renderHistoryList();
    }
  }

  // Load HTML partials helper
  async function loadPartial(path) {
    const response = await fetch(path);
    return await response.text();
  }

  async function renderView(html) {
    mainContent.innerHTML = html;
  }

  // ---------- Protocols List ----------
  async function renderProtocolsList() {
    const html = await loadPartial('html/protocols-list.html');
    renderView(html);
    headerTitle.textContent = 'Protocoller';
    globalTimer.classList.add('hidden');
    
    const protocols = await db.getAll('protocols');
    const list = document.getElementById('protocolList');
    const emptyMsg = document.getElementById('emptyProtocols');
    list.innerHTML = '';
    if (protocols.length === 0) {
      emptyMsg.classList.remove('hidden');
    } else {
      emptyMsg.classList.add('hidden');
      protocols.sort((a, b) => a.order - b.order).forEach(p => {
        const li = document.createElement('li');
        li.className = 'list-item';
        li.innerHTML = `<div class="item-info"><div class="item-title">${escapeHtml(p.name)}</div><div class="item-meta">${p.actions.length} actions</div></div>`;
        li.addEventListener('click', () => selectProtocol(p.id));
        list.appendChild(li);
      });
    }

    document.getElementById('newProtocolBtn').addEventListener('click', () => createNewProtocol());
    document.getElementById('importProtocolsBtn').addEventListener('click', () => document.getElementById('importFileInput').click());
    document.getElementById('exportProtocolsBtn').addEventListener('click', exportAllProtocols);
    document.getElementById('importFileInput').addEventListener('change', importProtocols);
  }

  function createNewProtocol() {
    currentProtocolId = null;
    editProtocol({ id: generateId(), name: '', actions: [], comments: '', order: Date.now() });
  }

  function selectProtocol(id) {
    showExecutionMode(id);
  }

  // ---------- Edit Protocol ----------
  async function editProtocol(protocol) {
    currentProtocolId = protocol.id;
    const html = await loadPartial('html/protocol-edit.html');
    renderView(html);
    headerTitle.textContent = 'Edit Protocol';
    globalTimer.classList.add('hidden');

    document.getElementById('protocolNameInput').value = protocol.name || '';
    document.getElementById('protocolCommentsInput').value = protocol.comments || '';
    const editActionList = document.getElementById('editActionList');
    
    // Helper to escape HTML for checklist inputs
    function escapeHtml(str) {
      if (!str) return '';
      return str.replace(/[&<>]/g, function(m) {
        if (m === '&') return '&amp;';
        if (m === '<') return '&lt;';
        if (m === '>') return '&gt;';
        return m;
      });
    }

    function renderActions() {
      editActionList.innerHTML = '';
      protocol.actions.forEach((action, index) => {
        const div = document.createElement('div');
        div.className = 'action-edit-item';
        div.draggable = true;
        div.dataset.index = index;
        div.innerHTML = `
          <div class="action-edit-header">
            <span class="drag-handle">⠿</span>
            <input class="action-name-input" value="${escapeHtml(action.name || '')}" placeholder="Action name">
            <select class="photo-select">
              <option value="none" ${action.photoField === 'none' ? 'selected' : ''}>No Photo</option>
              <option value="optional" ${action.photoField === 'optional' ? 'selected' : ''}>Optional</option>
              <option value="required" ${action.photoField === 'required' ? 'selected' : ''}>Required</option>
            </select>
            <button class="action-delete-btn">🗑</button>
          </div>
          <div class="checklist-edit" data-action-index="${index}">
            <div class="checklist-items-container"></div>
            <button class="add-checklist-btn secondary-button">+ Checklist Item</button>
          </div>
        `;
        
        const nameInput = div.querySelector('.action-name-input');
        nameInput.addEventListener('input', (e) => action.name = e.target.value);
        
        const photoSelect = div.querySelector('.photo-select');
        photoSelect.addEventListener('change', (e) => action.photoField = e.target.value);
        
        const deleteBtn = div.querySelector('.action-delete-btn');
        deleteBtn.addEventListener('click', () => {
          protocol.actions.splice(index, 1);
          renderActions();
        });
        
        // Render checklist items
        const checklistContainer = div.querySelector('.checklist-items-container');
        function renderChecklist() {
          checklistContainer.innerHTML = '';
          (action.checklist || []).forEach((item, ci) => {
            const itemDiv = document.createElement('div');
            itemDiv.className = 'checklist-item';
            itemDiv.innerHTML = `
              <input value="${escapeHtml(item)}" placeholder="Checklist item" data-checklist-index="${ci}">
              <button class="checklist-delete-btn" data-checklist-index="${ci}">✕</button>
            `;
            const chkInput = itemDiv.querySelector('input');
            chkInput.addEventListener('input', (e) => {
              if (!action.checklist) action.checklist = [];
              action.checklist[ci] = e.target.value;
            });
            const chkDel = itemDiv.querySelector('.checklist-delete-btn');
            chkDel.addEventListener('click', () => {
              action.checklist.splice(ci, 1);
              renderChecklist();
            });
            checklistContainer.appendChild(itemDiv);
          });
        }
        renderChecklist();
        
        const addChkBtn = div.querySelector('.add-checklist-btn');
        addChkBtn.addEventListener('click', () => {
          if (!action.checklist) action.checklist = [];
          action.checklist.push('');
          renderChecklist();
        });
        
        // Drag & drop
        div.addEventListener('dragstart', handleDragStart);
        div.addEventListener('dragover', handleDragOver);
        div.addEventListener('drop', (e) => handleDrop(e, index));
        div.addEventListener('dragend', handleDragEnd);
        
        editActionList.appendChild(div);
      });
    }

    let dragSrcIndex = null;
    function handleDragStart(e) {
      dragSrcIndex = parseInt(e.target.closest('.action-edit-item').dataset.index);
      e.dataTransfer.effectAllowed = 'move';
    }
    function handleDragOver(e) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      e.target.closest('.action-edit-item')?.classList.add('drag-over');
    }
    function handleDrop(e, targetIndex) {
      e.preventDefault();
      document.querySelectorAll('.action-edit-item').forEach(el => el.classList.remove('drag-over'));
      if (dragSrcIndex !== null && dragSrcIndex !== targetIndex) {
        const moved = protocol.actions.splice(dragSrcIndex, 1)[0];
        protocol.actions.splice(targetIndex, 0, moved);
        renderActions();
      }
    }
    function handleDragEnd() {
      document.querySelectorAll('.action-edit-item').forEach(el => el.classList.remove('drag-over'));
      dragSrcIndex = null;
    }

    renderActions();

    document.getElementById('addActionBtn').addEventListener('click', () => {
      protocol.actions.push({ name: '', checklist: [], photoField: 'none' });
      renderActions();
    });

    document.getElementById('saveProtocolBtn').addEventListener('click', async () => {
      protocol.name = document.getElementById('protocolNameInput').value.trim() || 'Unnamed';
      protocol.comments = document.getElementById('protocolCommentsInput').value;
      await db.put('protocols', protocol);
      switchTab('protocols');
    });

    document.getElementById('deleteProtocolBtn').addEventListener('click', async () => {
      if (confirm('Delete this protocol?')) {
        await db.delete('protocols', protocol.id);
        switchTab('protocols');
      }
    });

    document.getElementById('backToProtocolsBtn').addEventListener('click', () => switchTab('protocols'));
  }

  // ---------- Execution Mode ----------
  async function showExecutionMode(protocolId) {
    const protocol = await db.get('protocols', protocolId);
    if (!protocol) return;
    
    executionState = {
      protocolId: protocol.id,
      protocolName: protocol.name,
      comments: protocol.comments || '',
      startTime: new Date().toISOString(),
      actions: protocol.actions.map(a => ({
        id: generateId(),
        name: a.name,
        checklist: [...(a.checklist || [])],
        photoField: a.photoField || 'none',
        status: 'pending',
        elapsed: 0,
        timerRunning: false,
        photo: null
      }))
    };

    const html = await loadPartial('html/execution.html');
    renderView(html);
    headerTitle.textContent = protocol.name;
    globalTimer.classList.add('hidden');
    document.getElementById('executionProtocolName').textContent = protocol.name;
    document.getElementById('executionCommentsText').textContent = executionState.comments || 'No comments.';

    renderExecutionActions();
    updateFinishButton();

    document.getElementById('exitExecutionBtn').addEventListener('click', () => {
      if (confirm('Exit without saving? All progress will be lost.')) {
        stopTimer();
        executionState = null;
        switchTab('protocols');
      }
    });

    document.getElementById('finishExecutionBtn').addEventListener('click', finishExecution);
  }

  // Helper to get display status text
  function getDisplayStatus(action) {
    if (action.status === 'pending' && action.timerRunning) {
      return 'in progress';
    }
    return action.status;
  }

  function renderExecutionActions() {
    const list = document.getElementById('actionExecutionList');
    list.innerHTML = '';
    executionState.actions.forEach((action, index) => {
      const div = document.createElement('div');
      div.className = `action-execution-item ${action.status}`;
      div.dataset.actionId = action.id;
      const displayStatus = getDisplayStatus(action);
      div.innerHTML = `
        <div class="action-execution-header">
          <span class="action-name">${escapeHtml(action.name)}</span>
          <span class="action-status-badge">${displayStatus}</span>
        </div>
        <div class="action-timer">${formatTime(action.elapsed)}</div>
        ${action.checklist.length ? `<ul class="checklist-execution">${action.checklist.map(i => `<li>${escapeHtml(i)}</li>`).join('')}</ul>` : ''}
        <div class="photo-attach-area">
          ${action.photo ? `<img src="${action.photo}" class="photo-thumb">` : ''}
          ${action.status === 'pending' && action.photoField !== 'none' ? '<button class="attach-photo-btn">📷 Attach Photo</button>' : ''}
        </div>
      `;

      // Tap to toggle timer (only if pending)
      div.addEventListener('click', (e) => {
        if (e.target.closest('.attach-photo-btn')) {
          capturePhoto(action.id);
          return;
        }
        if (action.status === 'pending') {
          toggleTimer(action.id);
        } else {
          // Undo status
          action.status = 'pending';
          action.timerRunning = false;
          stopTimer(); // ensure no orphan timer
          renderExecutionActions();
          updateFinishButton();
        }
      });

      // Swipe detection
      new SwipeHandler(div,
        () => swipeAction(action, 'failed'),
        () => swipeAction(action, 'done')
      );

      list.appendChild(div);
    });
    updateGlobalTimerDisplay();
  }

  function swipeAction(action, newStatus) {
    if (action.status !== 'pending') return;
    if (newStatus === 'done' && action.photoField === 'required' && !action.photo) {
      alert('Photo is required to mark this action as done.');
      return;
    }
    // Stop timer if running
    if (action.timerRunning) {
      stopTimer();
    }
    action.status = newStatus;
    action.timerRunning = false;
    renderExecutionActions();
    updateFinishButton();
  }

  function toggleTimer(actionId) {
    const action = executionState.actions.find(a => a.id === actionId);
    if (!action || action.status !== 'pending') return;

    if (action.timerRunning) {
      stopTimer();
    } else {
      startTimerForAction(actionId);
    }
    renderExecutionActions();
  }

  // --- FIXED TIMER FUNCTIONS ---
  function stopTimer() {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
    if (currentTimerActionId) {
      const action = executionState?.actions.find(a => a.id === currentTimerActionId);
      if (action) action.timerRunning = false;
      currentTimerActionId = null;
    }
    updateGlobalTimerDisplay();
  }

  function startTimerForAction(actionId) {
    // Stop any existing timer first
    stopTimer();

    const action = executionState?.actions.find(a => a.id === actionId);
    if (!action || action.status !== 'pending') return;

    action.timerRunning = true;
    currentTimerActionId = actionId;

    timerInterval = setInterval(() => {
      if (currentTimerActionId && executionState) {
        const act = executionState.actions.find(a => a.id === currentTimerActionId);
        if (act && act.timerRunning) {
          act.elapsed += 1;
          updateGlobalTimerDisplay();
          const el = document.querySelector(`[data-action-id="${act.id}"] .action-timer`);
          if (el) el.textContent = formatTime(act.elapsed);
          // Also update status badge in real time if needed (optional, re-render is heavy)
          const badge = document.querySelector(`[data-action-id="${act.id}"] .action-status-badge`);
          if (badge && badge.textContent !== 'in progress') {
            badge.textContent = 'in progress';
          }
        }
      }
    }, 1000);

    updateGlobalTimerDisplay();
  }

  function updateGlobalTimerDisplay() {
    if (currentTimerActionId && executionState) {
      const action = executionState.actions.find(a => a.id === currentTimerActionId);
      if (action && action.timerRunning) {
        globalTimer.textContent = formatTime(action.elapsed);
        globalTimer.classList.remove('hidden');
        headerTitle.textContent = action.name;
        return;
      }
    }
    globalTimer.classList.add('hidden');
    headerTitle.textContent = executionState ? executionState.protocolName : 'Protocoller';
  }

  function capturePhoto(actionId) {
    currentPhotoActionId = actionId;
    photoResolver = (base64) => {
      const action = executionState.actions.find(a => a.id === actionId);
      if (action) {
        action.photo = base64;
        renderExecutionActions();
      }
      currentPhotoActionId = null;
    };
    photoInput.click();
  }

  function updateFinishButton() {
    const btn = document.getElementById('finishExecutionBtn');
    if (!btn || !executionState) return;
    
    const total = executionState.actions.length;
    const done = executionState.actions.filter(a => a.status === 'done').length;
    const failed = executionState.actions.filter(a => a.status === 'failed').length;
    const remaining = total - done - failed;
    
    btn.classList.remove('all-done', 'has-failed');
    
    if (remaining === 0) {
      btn.disabled = false;
      if (failed > 0) {
        btn.textContent = 'Finish as failed';
        btn.classList.add('has-failed');
      } else {
        btn.textContent = 'Finish';
        btn.classList.add('all-done');
      }
    } else {
      btn.disabled = true;
      btn.textContent = `Finish (${done} done, ${remaining} remaining)`;
    }
  }

  async function finishExecution() {
    stopTimer();
    const total = executionState.actions.length;
    const done = executionState.actions.filter(a => a.status === 'done').length;
    const failed = executionState.actions.filter(a => a.status === 'failed').length;
    const remaining = total - done - failed;
    if (remaining > 0) {
      alert('All actions must be concluded before finishing.');
      return;
    }

    const result = {
      id: generateId(),
      protocolId: executionState.protocolId,
      protocolName: executionState.protocolName,
      date: new Date().toISOString(),
      overallStatus: failed > 0 ? 'Failed' : 'Done',
      comments: executionState.comments,
      actions: executionState.actions.map(a => ({
        name: a.name,
        checklist: [...a.checklist],
        status: a.status,
        elapsed: a.elapsed,
        photo: a.photo
      }))
    };

    await db.put('results', result);
    executionState = null;
    globalTimer.classList.add('hidden');
    headerTitle.textContent = 'Protocoller';
    await switchTab('history');
    await renderHistoryDetail(result.id);
  }

  // ---------- History List ----------
  async function renderHistoryList() {
    const html = await loadPartial('html/history-list.html');
    renderView(html);
    headerTitle.textContent = 'History';
    globalTimer.classList.add('hidden');
    
    const results = await db.getAll('results');
    results.sort((a, b) => new Date(b.date) - new Date(a.date));
    const list = document.getElementById('historyList');
    const emptyMsg = document.getElementById('emptyHistory');
    list.innerHTML = '';
    if (results.length === 0) {
      emptyMsg.classList.remove('hidden');
    } else {
      emptyMsg.classList.add('hidden');
      results.forEach(r => {
        const li = document.createElement('li');
        li.className = 'list-item';
        li.innerHTML = `<div class="item-info"><div class="item-title">${escapeHtml(r.protocolName)}</div><div class="item-meta">${new Date(r.date).toLocaleString()} - ${r.overallStatus}</div></div>`;
        li.addEventListener('click', () => renderHistoryDetail(r.id));
        list.appendChild(li);
      });
    }

    document.getElementById('purgeHistoryBtn').addEventListener('click', async () => {
      if (confirm('Delete all history?')) {
        await db.clear('results');
        await renderHistoryList();
      }
    });
  }

  // ---------- History Detail ----------
  async function renderHistoryDetail(resultId) {
    const result = await db.get('results', resultId);
    if (!result) return;
    
    const html = await loadPartial('html/history-detail.html');
    renderView(html);
    headerTitle.textContent = result.protocolName;
    globalTimer.classList.add('hidden');

    const content = document.getElementById('resultDetailContent');
    content.innerHTML = `
      <p><strong>Date:</strong> ${new Date(result.date).toLocaleString()}</p>
      <p><strong>Status:</strong> <span style="color:${result.overallStatus === 'Done' ? 'green' : 'red'}">${result.overallStatus}</span></p>
      <h3 style="margin-top:12px;">Actions</h3>
      ${result.actions.map((a, i) => `
        <div style="margin:12px 0; padding:12px; border-left:4px solid ${a.status === 'done' ? 'green' : a.status === 'failed' ? 'red' : 'gray'}; background:#f9f9f9; border-radius:8px;">
          <strong>${i+1}. ${escapeHtml(a.name)}</strong> - ${a.status} (${formatTime(a.elapsed)})
          ${a.checklist.length ? `<ul>${a.checklist.map(c => `<li>${escapeHtml(c)}</li>`).join('')}</ul>` : ''}
          ${a.photo ? `<img src="${a.photo}" style="max-width:100px; margin-top:8px;">` : ''}
        </div>
      `).join('')}
      <p><strong>Comments:</strong> ${escapeHtml(result.comments || 'None')}</p>
    `;

    document.getElementById('backToHistoryBtn').addEventListener('click', () => switchTab('history'));
    document.getElementById('deleteResultBtn').addEventListener('click', async () => {
      if (confirm('Delete this result?')) {
        await db.delete('results', result.id);
        switchTab('history');
      }
    });
    document.getElementById('exportPdfBtn').addEventListener('click', () => exportToPdf(result));
  }

  // ---------- Import/Export ----------
  async function exportAllProtocols() {
    const protocols = await db.getAll('protocols');
    const json = JSON.stringify(protocols, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'protocoller-protocols.json';
    a.click();
    URL.revokeObjectURL(url);
  }

  async function importProtocols(e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const protocols = JSON.parse(ev.target.result);
        for (const p of protocols) {
          await db.put('protocols', p);
        }
        await renderProtocolsList();
      } catch (err) {
        alert('Invalid JSON file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  // Service worker registration
  function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js')
        .then(() => console.log('SW registered'))
        .catch(err => console.error('SW registration failed', err));
    }
  }

  // Helper escapeHtml (also used inside edit view)
  function escapeHtml(str) {
    if (!str) return '';
    return str.replace(/[&<>]/g, function(m) {
      if (m === '&') return '&amp;';
      if (m === '<') return '&lt;';
      if (m === '>') return '&gt;';
      return m;
    });
  }

  // Start with protocols
  await switchTab('protocols');
});
