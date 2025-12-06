// API Base URL
const API_BASE = window.location.origin;

// State
let domains = [];
let eventSource = null;

// DOM Elements
const domainTableBody = document.getElementById('domain-table-body');
const emptyState = document.getElementById('empty-state');
const domainTable = document.getElementById('domain-table');
const addDomainSection = document.getElementById('add-domain-section');
const addDomainForm = document.getElementById('add-domain-form');
const domainInput = document.getElementById('domain-input');
const bulkImportModal = document.getElementById('bulk-import-modal');
const bulkDomainsInput = document.getElementById('bulk-domains-input');
const notificationToast = document.getElementById('notification-toast');
const notificationTitle = document.getElementById('notification-title');
const notificationBody = document.getElementById('notification-body');

// Stats elements
const statTotal = document.getElementById('stat-total');
const statAvailable = document.getElementById('stat-available');
const statRegistered = document.getElementById('stat-registered');
const statChecking = document.getElementById('stat-checking');
const statApiCalls = document.getElementById('stat-api-calls');
const lastUpdated = document.getElementById('last-updated');

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    setupEventListeners();
    loadDomains();
    connectNotifications();
    loadApiStats();
    requestNotificationPermission();
});

// Setup Event Listeners
function setupEventListeners() {
    // Add domain button
    document.getElementById('btn-add-domain').addEventListener('click', () => {
        addDomainSection.style.display = addDomainSection.style.display === 'none' ? 'block' : 'none';
    });

    // Add domain form
    addDomainForm.addEventListener('submit', handleAddDomain);

    // Bulk import
    document.getElementById('btn-bulk-import').addEventListener('click', () => {
        bulkImportModal.classList.add('active');
    });

    document.getElementById('close-bulk-modal').addEventListener('click', () => {
        bulkImportModal.classList.remove('active');
    });

    document.getElementById('btn-cancel-import').addEventListener('click', () => {
        bulkImportModal.classList.remove('active');
    });

    document.getElementById('btn-import-domains').addEventListener('click', handleBulkImport);

    // Check now
    document.getElementById('btn-check-now').addEventListener('click', handleCheckNow);

    // Refresh
    document.getElementById('btn-refresh').addEventListener('click', loadDomains);

    // Close notification
    document.getElementById('close-notification').addEventListener('click', () => {
        notificationToast.classList.remove('show');
    });

    // Close modal on outside click
    bulkImportModal.addEventListener('click', (e) => {
        if (e.target === bulkImportModal) {
            bulkImportModal.classList.remove('active');
        }
    });
}

// Load domains from API
async function loadDomains() {
    try {
        const response = await fetch(`${API_BASE}/api/domains`);
        const data = await response.json();

        if (data.success) {
            domains = data.domains;
            renderDomains();
            updateStats();
            lastUpdated.textContent = `Last updated: ${new Date().toLocaleTimeString()}`;
        }
    } catch (error) {
        console.error('Error loading domains:', error);
        showNotification('Error', 'Failed to load domains', 'error');
    }
}

// Render domains table
function renderDomains() {
    if (domains.length === 0) {
        domainTable.style.display = 'none';
        emptyState.style.display = 'block';
        return;
    }

    domainTable.style.display = 'table';
    emptyState.style.display = 'none';

    domainTableBody.innerHTML = domains.map(domain => `
    <tr>
      <td>
        <strong>${escapeHtml(domain.domain_name)}</strong>
      </td>
      <td>
        <span class="status-badge ${domain.status}">
          ${domain.status}
        </span>
      </td>
      <td class="text-muted text-small">
        ${domain.last_checked ? formatDate(domain.last_checked) : 'Never'}
      </td>
      <td class="text-muted text-small">
        ${formatDate(domain.date_added)}
      </td>
      <td>
        <div class="action-buttons">
          <button 
            class="btn-icon" 
            onclick="checkSingleDomain(${domain.id})"
            title="Check now"
          >
            🔍
          </button>
          <button 
            class="btn-icon danger" 
            onclick="deleteDomain(${domain.id}, '${escapeHtml(domain.domain_name)}')"
            title="Delete"
          >
            🗑️
          </button>
        </div>
      </td>
    </tr>
  `).join('');
}

// Update statistics
function updateStats() {
    const total = domains.length;
    const available = domains.filter(d => d.status === 'available').length;
    const registered = domains.filter(d => d.status === 'registered').length;
    const checking = domains.filter(d => d.status === 'checking').length;

    statTotal.textContent = total;
    statAvailable.textContent = available;
    statRegistered.textContent = registered;
    statChecking.textContent = checking;
}

// Load API stats
async function loadApiStats() {
    try {
        const response = await fetch(`${API_BASE}/api/stats`);
        const data = await response.json();

        if (data.success) {
            statApiCalls.textContent = data.stats.apiCallsToday;
        }
    } catch (error) {
        console.error('Error loading API stats:', error);
    }
}

// Handle add domain
async function handleAddDomain(e) {
    e.preventDefault();

    const domain = domainInput.value.trim();
    if (!domain) return;

    const submitBtn = e.target.querySelector('button[type="submit"]');
    const originalText = submitBtn.innerHTML;
    submitBtn.innerHTML = '<span class="spinner"></span> Adding...';
    submitBtn.disabled = true;

    try {
        const response = await fetch(`${API_BASE}/api/domains`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ domain })
        });

        const data = await response.json();

        if (data.success) {
            showNotification('Success', `Domain ${domain} added successfully!`, 'success');
            domainInput.value = '';
            addDomainSection.style.display = 'none';
            loadDomains();
        } else {
            showNotification('Error', data.error || 'Failed to add domain', 'error');
        }
    } catch (error) {
        console.error('Error adding domain:', error);
        showNotification('Error', 'Failed to add domain', 'error');
    } finally {
        submitBtn.innerHTML = originalText;
        submitBtn.disabled = false;
    }
}

// Handle bulk import
async function handleBulkImport() {
    const text = bulkDomainsInput.value.trim();
    if (!text) {
        showNotification('Error', 'Please enter at least one domain', 'error');
        return;
    }

    const domainList = text.split('\n')
        .map(line => line.trim())
        .filter(line => line && !line.startsWith('#'));

    if (domainList.length === 0) {
        showNotification('Error', 'No valid domains found', 'error');
        return;
    }

    const btn = document.getElementById('btn-import-domains');
    const originalText = btn.innerHTML;
    btn.innerHTML = '<span class="spinner"></span> Importing...';
    btn.disabled = true;

    try {
        const response = await fetch(`${API_BASE}/api/domains/bulk`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ domains: domainList })
        });

        const data = await response.json();

        if (data.success) {
            const { summary } = data;
            showNotification(
                'Import Complete',
                `Added: ${summary.added}, Skipped: ${summary.skipped}, Errors: ${summary.errors}`,
                'success'
            );
            bulkDomainsInput.value = '';
            bulkImportModal.classList.remove('active');
            loadDomains();
        } else {
            showNotification('Error', data.error || 'Failed to import domains', 'error');
        }
    } catch (error) {
        console.error('Error importing domains:', error);
        showNotification('Error', 'Failed to import domains', 'error');
    } finally {
        btn.innerHTML = originalText;
        btn.disabled = false;
    }
}

// Check single domain
async function checkSingleDomain(id) {
    try {
        const response = await fetch(`${API_BASE}/api/domains/${id}/check`, {
            method: 'POST'
        });

        const data = await response.json();

        if (data.success) {
            showNotification('Check Complete', `Domain status: ${data.domain.status}`, 'success');
            loadDomains();
            loadApiStats();
        } else {
            showNotification('Error', data.error || 'Failed to check domain', 'error');
        }
    } catch (error) {
        console.error('Error checking domain:', error);
        showNotification('Error', 'Failed to check domain', 'error');
    }
}

// Delete domain
async function deleteDomain(id, domainName) {
    if (!confirm(`Are you sure you want to delete ${domainName}?`)) {
        return;
    }

    try {
        const response = await fetch(`${API_BASE}/api/domains/${id}`, {
            method: 'DELETE'
        });

        const data = await response.json();

        if (data.success) {
            showNotification('Success', `Domain ${domainName} deleted`, 'success');
            loadDomains();
        } else {
            showNotification('Error', data.error || 'Failed to delete domain', 'error');
        }
    } catch (error) {
        console.error('Error deleting domain:', error);
        showNotification('Error', 'Failed to delete domain', 'error');
    }
}

// Handle check now
async function handleCheckNow() {
    const btn = document.getElementById('btn-check-now');
    const originalText = btn.innerHTML;
    btn.innerHTML = '<span class="spinner"></span> Checking...';
    btn.disabled = true;

    try {
        const response = await fetch(`${API_BASE}/api/check-now`, {
            method: 'POST'
        });

        const data = await response.json();

        if (data.success) {
            showNotification('Check Started', data.note || 'Domain check is running in the background', 'success');
        } else {
            showNotification('Error', data.error || 'Failed to start check', 'error');
        }
    } catch (error) {
        console.error('Error triggering check:', error);
        showNotification('Error', 'Failed to start check', 'error');
    } finally {
        setTimeout(() => {
            btn.innerHTML = originalText;
            btn.disabled = false;
        }, 2000);
    }
}

// Connect to notification stream
function connectNotifications() {
    if (eventSource) {
        eventSource.close();
    }

    eventSource = new EventSource(`${API_BASE}/api/notifications/stream`);

    eventSource.onmessage = (event) => {
        try {
            const notification = JSON.parse(event.data);
            handleNotification(notification);
        } catch (error) {
            console.error('Error parsing notification:', error);
        }
    };

    eventSource.onerror = (error) => {
        console.error('Notification stream error:', error);
        // Reconnect after 5 seconds
        setTimeout(connectNotifications, 5000);
    };

    console.log('✓ Connected to notification stream');
}

// Handle incoming notifications
function handleNotification(notification) {
    console.log('Notification received:', notification);

    if (notification.type === 'domain_available') {
        showNotification(
            notification.title,
            notification.body,
            'success'
        );

        // Show browser notification
        showBrowserNotification(notification.title, notification.body);

        // Reload domains to update UI
        loadDomains();
        loadApiStats();
    } else if (notification.type === 'check_complete') {
        loadDomains();
        loadApiStats();
    }
}

// Show notification toast
function showNotification(title, message, type = 'info') {
    notificationTitle.textContent = title;
    notificationBody.textContent = message;
    notificationToast.classList.add('show');

    // Auto-hide after 5 seconds
    setTimeout(() => {
        notificationToast.classList.remove('show');
    }, 5000);
}

// Request browser notification permission
function requestNotificationPermission() {
    if ('Notification' in window && Notification.permission === 'default') {
        Notification.requestPermission().then(permission => {
            if (permission === 'granted') {
                console.log('✓ Browser notifications enabled');
            }
        });
    }
}

// Show browser notification
function showBrowserNotification(title, body) {
    if ('Notification' in window && Notification.permission === 'granted') {
        new Notification(title, {
            body,
            icon: '/favicon.ico',
            badge: '/favicon.ico',
            tag: 'domain-monitor',
            requireInteraction: true
        });
    }
}

// Utility: Format date
function formatDate(dateString) {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;

    return date.toLocaleDateString();
}

// Utility: Escape HTML
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// Auto-refresh every 30 seconds
setInterval(() => {
    loadDomains();
    loadApiStats();
}, 30000);
