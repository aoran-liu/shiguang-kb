// ===== State =====
let state = {
  items: [],
  filter: 'all', // 'all' | 'starred' | 'review' | tag string
  search: '',
  darkMode: false,
};

// ===== Storage =====
const STORAGE_KEY = 'shiguang_kb_v1';

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      state.items = JSON.parse(raw);
    } else {
      state.items = SAMPLE_DATA.map(d => ({ ...d }));
      save();
    }
  } catch (e) {
    state.items = SAMPLE_DATA.map(d => ({ ...d }));
  }
  const theme = localStorage.getItem('shiguang_theme');
  if (theme === 'dark') {
    state.darkMode = true;
    document.documentElement.setAttribute('data-theme', 'dark');
  }
}

function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.items));
}

// ===== Helpers =====
function genId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

function relativeTime(ts) {
  const diff = Date.now() - ts;
  const m = Math.floor(diff / 60000);
  if (m < 1) return '刚刚';
  if (m < 60) return `${m}分钟前`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}小时前`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d}天前`;
  return new Date(ts).toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' });
}

function parseTags(str) {
  return str.split(/[,，\s]+/).map(t => t.trim()).filter(Boolean);
}

// Basic markdown: **bold**, *italic*, `code`, ```block```, links
function renderMarkdown(text) {
  if (!text) return '';
  let escaped = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  // Code blocks
  escaped = escaped.replace(/```([\s\S]*?)```/g, (_, code) =>
    `<pre><code>${code.trim()}</code></pre>`);

  // Inline code
  escaped = escaped.replace(/`([^`]+)`/g, '<code>$1</code>');

  // Bold
  escaped = escaped.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');

  // Italic
  escaped = escaped.replace(/\*([^*]+)\*/g, '<em>$1</em>');

  // Links
  escaped = escaped.replace(/(https?:\/\/[^\s<]+)/g,
    '<a href="$1" target="_blank" rel="noopener" style="color:var(--accent);text-decoration:underline;word-break:break-all;">$1</a>');

  // Line breaks
  escaped = escaped.replace(/\n/g, '<br>');

  return escaped;
}

// ===== Filtered Items =====
function getFiltered() {
  let items = [...state.items];

  // Filter by category
  if (state.filter === 'starred') {
    items = items.filter(i => i.starred);
  } else if (state.filter === 'review') {
    items = items.filter(i => i.review);
  } else if (state.filter !== 'all') {
    items = items.filter(i => i.tags.includes(state.filter));
  }

  // Search
  if (state.search.trim()) {
    const q = state.search.toLowerCase();
    items = items.filter(i =>
      i.content.toLowerCase().includes(q) ||
      i.tags.some(t => t.toLowerCase().includes(q))
    );
  }

  // Sort: newest first
  return items.sort((a, b) => b.createdAt - a.createdAt);
}

// ===== All Tags =====
function getAllTags() {
  const map = {};
  state.items.forEach(item => {
    item.tags.forEach(t => {
      map[t] = (map[t] || 0) + 1;
    });
  });
  return Object.entries(map).sort((a, b) => b[1] - a[1]);
}

// ===== Stats =====
function getStats() {
  const total = state.items.length;
  const weekAgo = Date.now() - 7 * 86400000;
  const thisWeek = state.items.filter(i => i.createdAt > weekAgo).length;
  const tagCount = new Set(state.items.flatMap(i => i.tags)).size;
  return { total, thisWeek, tagCount };
}

// ===== Render Sidebar =====
function renderSidebar() {
  const tags = getAllTags();
  const starredCount = state.items.filter(i => i.starred).length;
  const reviewCount = state.items.filter(i => i.review).length;

  const nav = document.getElementById('sidebar-nav');
  nav.innerHTML = `
    <div class="nav-item ${state.filter === 'all' ? 'active' : ''}" data-filter="all">
      <span class="icon">📚</span> 全部
      <span class="count">${state.items.length}</span>
    </div>
    <div class="nav-item ${state.filter === 'starred' ? 'active' : ''}" data-filter="starred">
      <span class="icon">⭐</span> 收藏夹
      <span class="count">${starredCount}</span>
    </div>
    <div class="nav-item ${state.filter === 'review' ? 'active' : ''}" data-filter="review">
      <span class="icon">🔄</span> 待复习
      <span class="count">${reviewCount}</span>
    </div>
    ${tags.length > 0 ? `
      <div class="nav-section-title">标签</div>
      ${tags.map(([tag, count]) => `
        <div class="nav-item ${state.filter === tag ? 'active' : ''}" data-filter="${escHtml(tag)}">
          <span class="icon">🏷️</span> ${escHtml(tag)}
          <span class="count">${count}</span>
        </div>
      `).join('')}
    ` : ''}
  `;

  nav.querySelectorAll('.nav-item').forEach(el => {
    el.addEventListener('click', () => {
      state.filter = el.dataset.filter;
      renderSidebar();
      renderCards();
      updateSectionTitle();
    });
  });
}

function escHtml(str) {
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// ===== Render Cards =====
function renderCards() {
  const items = getFiltered();
  const grid = document.getElementById('cards-grid');

  if (items.length === 0) {
    grid.innerHTML = `
      <div class="empty" style="column-span: all;">
        <div class="empty-icon">${state.search ? '🔍' : '📭'}</div>
        <div class="empty-text">${state.search ? '没有找到相关内容' : '这里还没有内容'}</div>
        <div class="empty-sub">${state.search ? '换个关键词试试' : '在上方输入框添加你的第一条知识吧'}</div>
      </div>`;
    return;
  }

  grid.innerHTML = items.map(item => renderCard(item)).join('');

  // Bind events
  grid.querySelectorAll('.card').forEach(el => {
    el.addEventListener('click', (e) => {
      if (e.target.closest('.btn-action') || e.target.closest('.tag')) return;
      openModal(el.dataset.id);
    });
  });

  grid.querySelectorAll('.btn-action[data-action="star"]').forEach(el => {
    el.addEventListener('click', (e) => { e.stopPropagation(); toggleStar(el.dataset.id); });
  });

  grid.querySelectorAll('.btn-action[data-action="review"]').forEach(el => {
    el.addEventListener('click', (e) => { e.stopPropagation(); toggleReview(el.dataset.id); });
  });

  grid.querySelectorAll('.tag').forEach(el => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      state.filter = el.dataset.tag;
      renderSidebar();
      renderCards();
      updateSectionTitle();
    });
  });
}

const TYPE_LABELS = { note: '📝 笔记', link: '🔗 链接', idea: '💡 想法' };

function renderCard(item) {
  return `
    <div class="card" data-id="${item.id}">
      <div class="card-type ${item.type}">${TYPE_LABELS[item.type] || item.type}</div>
      <div class="card-content">${renderMarkdown(item.content)}</div>
      <div class="card-footer">
        ${item.tags.map(t => `<span class="tag" data-tag="${escHtml(t)}">${escHtml(t)}</span>`).join('')}
        <span class="card-meta">${relativeTime(item.createdAt)}</span>
      </div>
      <div class="card-actions">
        <button class="btn-action ${item.starred ? 'active-star' : ''}" data-action="star" data-id="${item.id}">
          ${item.starred ? '⭐' : '☆'} 收藏
        </button>
        <button class="btn-action ${item.review ? 'active-review' : ''}" data-action="review" data-id="${item.id}">
          ${item.review ? '🔄' : '○'} 复习
        </button>
      </div>
    </div>`;
}

// ===== Actions =====
function toggleStar(id) {
  const item = state.items.find(i => i.id === id);
  if (item) { item.starred = !item.starred; save(); renderCards(); renderSidebar(); }
}

function toggleReview(id) {
  const item = state.items.find(i => i.id === id);
  if (item) { item.review = !item.review; save(); renderCards(); renderSidebar(); }
}

function addItem(content, type, tags) {
  const item = {
    id: genId(),
    type,
    content: content.trim(),
    tags: parseTags(tags),
    starred: false,
    review: false,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  state.items.unshift(item);
  save();
  renderSidebar();
  renderCards();
  renderStats();
  updateSectionTitle();
}

function deleteItem(id) {
  state.items = state.items.filter(i => i.id !== id);
  save();
  closeModal();
  renderSidebar();
  renderCards();
  renderStats();
}

function updateItem(id, content, tags) {
  const item = state.items.find(i => i.id === id);
  if (item) {
    item.content = content.trim();
    item.tags = parseTags(tags);
    item.updatedAt = Date.now();
    save();
    renderSidebar();
    renderCards();
  }
}

// ===== Section Title =====
function updateSectionTitle() {
  const titleEl = document.getElementById('section-title');
  const countEl = document.getElementById('section-count');
  const filtered = getFiltered();
  const labels = { all: '全部知识', starred: '⭐ 收藏夹', review: '🔄 待复习' };
  titleEl.textContent = labels[state.filter] || `🏷️ ${state.filter}`;
  countEl.textContent = `${filtered.length} 条`;
}

// ===== Stats =====
function renderStats() {
  const { total, thisWeek, tagCount } = getStats();
  document.getElementById('stat-total').textContent = total;
  document.getElementById('stat-week').textContent = `+${thisWeek}`;
  document.getElementById('stat-tags').textContent = tagCount;
}

// ===== Modal =====
let currentModalId = null;
let editMode = false;

function openModal(id) {
  const item = state.items.find(i => i.id === id);
  if (!item) return;
  currentModalId = id;
  editMode = false;

  const related = state.items.filter(i =>
    i.id !== id && i.tags.some(t => item.tags.includes(t))
  ).slice(0, 4);

  document.getElementById('modal-overlay').innerHTML = `
    <div class="modal" id="modal-box">
      <div class="modal-header">
        <span class="card-type ${item.type}" style="margin:0">${TYPE_LABELS[item.type]}</span>
        <span class="modal-title"></span>
        <button class="btn-icon" id="modal-close" title="关闭">✕</button>
      </div>
      <div class="modal-body">
        <div class="md-content" id="modal-content">${renderMarkdown(item.content)}</div>
        ${related.length > 0 ? `
          <div class="related-section">
            <div class="related-title">🔗 相关内容（共同标签）</div>
            <div class="related-list">
              ${related.map(r => `
                <div class="related-item" data-id="${r.id}">
                  ${TYPE_LABELS[r.type]} ${escHtml(r.content.slice(0, 60))}${r.content.length > 60 ? '…' : ''}
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}
      </div>
      <div class="modal-footer">
        <span style="font-size:12px;color:var(--text-muted);display:flex;align-items:center;gap:6px;">
          ${item.tags.map(t => `<span class="tag" style="cursor:default">${escHtml(t)}</span>`).join('')}
        </span>
        <span style="font-size:11px;color:var(--text-muted);margin-left:auto;align-self:center;">
          ${relativeTime(item.createdAt)}
        </span>
        <button class="btn-secondary" id="modal-edit">✏️ 编辑</button>
        <button class="btn-danger" id="modal-delete">删除</button>
      </div>
    </div>`;

  document.getElementById('modal-overlay').style.display = 'flex';

  document.getElementById('modal-close').addEventListener('click', closeModal);
  document.getElementById('modal-overlay').addEventListener('click', (e) => {
    if (e.target === document.getElementById('modal-overlay')) closeModal();
  });
  document.getElementById('modal-delete').addEventListener('click', () => {
    if (confirm('确认删除这条知识？')) deleteItem(id);
  });
  document.getElementById('modal-edit').addEventListener('click', () => enterEditMode(item));
  document.querySelectorAll('.related-item').forEach(el => {
    el.addEventListener('click', () => openModal(el.dataset.id));
  });
}

function enterEditMode(item) {
  document.getElementById('modal-content').innerHTML = `
    <textarea class="edit-textarea" id="edit-content">${escHtml(item.content)}</textarea>
    <input class="edit-tags-input" id="edit-tags" value="${escHtml(item.tags.join(', '))}" placeholder="标签（用逗号分隔）">
  `;
  document.getElementById('modal-edit').textContent = '💾 保存';
  document.getElementById('modal-edit').onclick = () => {
    const newContent = document.getElementById('edit-content').value;
    const newTags = document.getElementById('edit-tags').value;
    if (!newContent.trim()) { alert('内容不能为空'); return; }
    updateItem(item.id, newContent, newTags);
    closeModal();
    // re-open with fresh data
    setTimeout(() => openModal(item.id), 50);
  };
}

function closeModal() {
  document.getElementById('modal-overlay').style.display = 'none';
  document.getElementById('modal-overlay').innerHTML = '';
  currentModalId = null;
}

// ===== Dark Mode =====
function toggleDarkMode() {
  state.darkMode = !state.darkMode;
  document.documentElement.setAttribute('data-theme', state.darkMode ? 'dark' : '');
  localStorage.setItem('shiguang_theme', state.darkMode ? 'dark' : 'light');
  document.getElementById('btn-theme').textContent = state.darkMode ? '☀️' : '🌙';
}

// ===== Add Form =====
function initAddForm() {
  const textarea = document.getElementById('add-content');
  const tagsInput = document.getElementById('add-tags');
  const typeSelect = document.getElementById('add-type');
  const btnAdd = document.getElementById('btn-add-submit');

  // Auto-resize textarea
  textarea.addEventListener('input', () => {
    textarea.style.height = 'auto';
    textarea.style.height = Math.min(textarea.scrollHeight, 200) + 'px';
  });

  // Submit on Ctrl/Cmd + Enter
  textarea.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') submit();
  });

  btnAdd.addEventListener('click', submit);

  function submit() {
    const content = textarea.value.trim();
    if (!content) { textarea.focus(); return; }
    addItem(content, typeSelect.value, tagsInput.value);
    textarea.value = '';
    tagsInput.value = '';
    textarea.style.height = 'auto';
  }
}

// ===== Search =====
function initSearch() {
  const input = document.getElementById('search-input');
  let timer;
  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      state.search = input.value;
      renderCards();
      updateSectionTitle();
    }, 200);
  });
}

// ===== Init =====
function init() {
  load();
  renderSidebar();
  renderCards();
  renderStats();
  updateSectionTitle();
  initAddForm();
  initSearch();

  document.getElementById('btn-theme').addEventListener('click', toggleDarkMode);
  document.getElementById('btn-theme').textContent = state.darkMode ? '☀️' : '🌙';

  // Keyboard: Escape closes modal
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeModal();
  });
}

document.addEventListener('DOMContentLoaded', init);
