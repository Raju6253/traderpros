// ============================================================
//  TradePro Elite — Main Application Script
// ============================================================

// --- SESSION (soft — no hard redirect on load) ---
let session = JSON.parse(localStorage.getItem('currentUser')) || null;

// --- STATE ---
let allCoins = [];
let myFavorites = ['bitcoin', 'ethereum', 'solana', 'binancecoin'];
let userBalance = session ? parseFloat(session.balance || 0) : 0;
let activeTrades = JSON.parse(localStorage.getItem('activeTrades') || '[]');
let tradeHistory = JSON.parse(localStorage.getItem('tradeHistory') || '[]');
let currentTradeType = 'buy';
let selectedTime = 1;
let selectedCoinId = 'bitcoin';
let activeTradeIdInPopup = null;
let notifications = JSON.parse(localStorage.getItem('userNotifications') || '[]');

// --- INIT ---
document.addEventListener('DOMContentLoaded', () => {
    renderSidebar();
    updateSidebarMeta();
    getMarket();
    setInterval(getMarket, 30000);
    // Sync Binance prices for chart accuracy every 5 seconds
    syncBinancePrices();
    setInterval(syncBinancePrices, 5000);
    renderNotifBadge();
});

// --- SIDEBAR RENDER ---
function renderSidebar() {
    const avatar = document.getElementById('home-avatar');
    const sideAvatar = document.getElementById('side-avatar');
    const sideUser = document.getElementById('side-username');
    const sideUid = document.getElementById('side-uid');
    const menuEl = document.getElementById('sidebar-menu-items');

    if (session) {
        const initials = session.username.substring(0, 2).toUpperCase();
        if (avatar) avatar.innerText = initials;
        if (sideAvatar) sideAvatar.innerText = initials;
        if (sideUser) sideUser.innerText = session.username;
        if (sideUid) sideUid.innerHTML = `<span id="side-uid-text">${session.uid}</span> <i class="ph ph-copy" onclick="copyUID()" style="cursor:pointer;color:var(--subtext);font-size:15px"></i>`;
        if (menuEl) menuEl.innerHTML = `
            <li onclick="toggleSidebar()"><i class="ph ph-house"></i> Home</li>
            <li onclick="openIdentityVerification()"><i class="ph ph-shield-check"></i> Identity Verification <span id="kyc-status-tag" style="margin-left:auto"></span></li>
            <li onclick="openDeposit(); toggleSidebar()"><i class="ph ph-arrow-circle-down"></i> Deposit</li>
            <li onclick="openWithdrawal(); toggleSidebar()"><i class="ph ph-arrow-circle-up"></i> Withdraw</li>
            <li onclick="openSettings(); toggleSidebar()"><i class="ph ph-gear"></i> Settings</li>
            <li class="logout" onclick="handleLogout()"><i class="ph ph-sign-out"></i> Logout</li>`;
        updateSidebarMeta();
    } else {
        if (avatar) avatar.innerText = '?';
        if (sideAvatar) sideAvatar.innerText = '?';
        if (sideUser) sideUser.innerText = 'Guest';
        if (sideUid) sideUid.innerHTML = 'Not signed in';
        if (menuEl) menuEl.innerHTML = `
            <li onclick="goToAuth('login')"><i class="ph ph-sign-in"></i> Sign In</li>
            <li onclick="goToAuth('register')"><i class="ph ph-user-plus"></i> Create Account</li>
            <li style="margin-top:8px;pointer-events:none;opacity:0.3"><i class="ph ph-arrow-circle-down"></i> Deposit</li>
            <li style="pointer-events:none;opacity:0.3"><i class="ph ph-arrow-circle-up"></i> Withdraw</li>`;
    }
}

function goToAuth(mode) {
    localStorage.setItem('authMode', mode || 'login');
    window.location.href = 'auth.html';
}

// --- SIDEBAR ---
function toggleSidebar() {
    document.getElementById('sidebar').classList.toggle('open');
    document.getElementById('sidebar-overlay').classList.toggle('active');
}

function updateSidebarMeta() {
    if (!session) return;
    const users = JSON.parse(localStorage.getItem('registeredUsers') || '[]');
    const user = users.find(u => u.uid === session.uid);
    const verified = user ? user.isVerified : false;
    const pending = user ? user.verificationRequested : false;
    const tagEl = document.getElementById('kyc-status-tag');
    if (tagEl) {
        if (verified) tagEl.innerHTML = '<span style="font-size:10px;color:var(--up);font-weight:700">✓ Verified</span>';
        else if (pending) tagEl.innerHTML = '<span style="font-size:10px;color:var(--primary);font-weight:700">⏳ Pending</span>';
    }
    const kycSidebar = document.getElementById('kyc-status-sidebar');
    if (kycSidebar) {
        if (verified) kycSidebar.innerHTML = '<span class="v-badge verified"><i class="ph-fill ph-seal-check"></i> Verified Account</span>';
        else if (pending) kycSidebar.innerHTML = '<span class="v-badge pending"><i class="ph ph-clock"></i> Verification Pending</span>';
        else kycSidebar.innerHTML = '<span style="font-size:11px;color:var(--subtext)">Not Verified</span>';
    }
}

function copyUID() {
    if (!session) return;
    navigator.clipboard.writeText(session.uid || '').then(() => showToast('UID copied!', '✓'));
}

function handleLogout() {
    localStorage.removeItem('currentUser');
    session = null;
    userBalance = 0;
    renderSidebar();
    switchTab('home-page', document.querySelectorAll('.nav-item')[0]);
    updateBalanceUI();
    showToast('Signed out', '👋');
}

// --- AUTH GATE (soft) — only for protected actions ---
function requireAuth(action) {
    if (session) { action && action(); return true; }
    showAuthPrompt();
    return false;
}

function showAuthPrompt() {
    const overlay = document.getElementById('auth-prompt-overlay');
    if (overlay) overlay.classList.add('active');
}
function closeAuthPrompt() {
    const overlay = document.getElementById('auth-prompt-overlay');
    if (overlay) overlay.classList.remove('active');
}

// --- IDENTITY VERIFICATION ---
function openIdentityVerification() {
    if (!requireAuth()) return;
    const overlay = document.getElementById('id-modal-overlay');
    if (overlay) { overlay.classList.add('active'); renderIdModal(); }
    document.getElementById('sidebar').classList.remove('open');
    document.getElementById('sidebar-overlay').classList.remove('active');
}
function closeIdModal() {
    const overlay = document.getElementById('id-modal-overlay');
    if (overlay) overlay.classList.remove('active');
}

function renderIdModal() {
    const el = document.getElementById('id-modal-content');
    if (!el || !session) return;
    const users = JSON.parse(localStorage.getItem('registeredUsers') || '[]');
    const user = users.find(u => u.uid === session.uid) || session;

    if (user.isVerified) {
        el.innerHTML = `<div style="text-align:center;padding:20px 0;color:var(--up)">
            <i class="ph-fill ph-seal-check" style="font-size:54px;display:block;margin-bottom:10px"></i>
            <b style="font-size:16px">Identity Verified</b>
            <p style="font-size:12px;color:var(--subtext);margin-top:6px">Your account is fully verified</p>
        </div>`;
    } else if (user.verificationRequested) {
        el.innerHTML = `<div style="text-align:center;padding:20px 0;color:var(--primary)">
            <i class="ph ph-clock-counter-clockwise" style="font-size:54px;display:block;margin-bottom:10px"></i>
            <b style="font-size:16px">Under Review</b>
            <p style="font-size:12px;color:var(--subtext);margin-top:6px">Your documents are being reviewed. Usually 1–3 hours.</p>
        </div>`;
    } else {
        el.innerHTML = `
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:12px">
                <div><label style="font-size:11px;color:var(--subtext)">Country</label><input id="kyc-country" class="auth-input" placeholder="United States" style="margin-top:4px;margin-bottom:0;font-size:14px"></div>
                <div><label style="font-size:11px;color:var(--subtext)">ID Number</label><input id="kyc-number" class="auth-input" placeholder="AB123456" style="margin-top:4px;margin-bottom:0;font-size:14px"></div>
            </div>
            <div style="margin-bottom:12px"><label style="font-size:11px;color:var(--subtext)">Full Legal Name</label><input id="kyc-name" class="auth-input" placeholder="As on your ID document" style="margin-top:4px;margin-bottom:0;font-size:14px"></div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:16px">
                <div>
                    <label style="font-size:11px;color:var(--subtext);display:block;margin-bottom:6px">Front of ID</label>
                    <div class="upload-box" onclick="document.getElementById('kyc-front').click()">
                        <i class="ph ph-camera"></i>
                        <span id="front-name">Upload Photo</span>
                        <input type="file" id="kyc-front" hidden accept="image/*" onchange="handleFile(this,'front-name')">
                    </div>
                </div>
                <div>
                    <label style="font-size:11px;color:var(--subtext);display:block;margin-bottom:6px">Back of ID</label>
                    <div class="upload-box" onclick="document.getElementById('kyc-back').click()">
                        <i class="ph ph-camera"></i>
                        <span id="back-name">Upload Photo</span>
                        <input type="file" id="kyc-back" hidden accept="image/*" onchange="handleFile(this,'back-name')">
                    </div>
                </div>
            </div>
            <button class="auth-btn" onclick="submitKYC()" style="display:flex"><i class="ph ph-paper-plane-tilt"></i> Submit for Review</button>`;
    }
}

function handleFile(input, labelId) {
    const name = input.files[0]?.name || 'Upload Photo';
    const el = document.getElementById(labelId);
    if (el) { el.innerText = name; el.parentElement.style.borderColor = 'var(--primary)'; }
}

function submitKYC() {
    if (!session) return;
    const country = document.getElementById('kyc-country')?.value;
    const name = document.getElementById('kyc-name')?.value;
    const num = document.getElementById('kyc-number')?.value;
    const front = document.getElementById('kyc-front')?.files[0];
    const back = document.getElementById('kyc-back')?.files[0];
    if (!country || !name || !num) return showToast('Fill in all fields', '⚠️');
    if (!front || !back) return showToast('Upload both sides of ID', '⚠️');
    const r1 = new FileReader();
    r1.readAsDataURL(front);
    r1.onload = () => {
        const r2 = new FileReader();
        r2.readAsDataURL(back);
        r2.onload = () => {
            let users = JSON.parse(localStorage.getItem('registeredUsers') || '[]');
            const idx = users.findIndex(u => u.uid === session.uid);
            if (idx > -1) {
                users[idx].verificationRequested = true;
                users[idx].kycDate = new Date().toLocaleString();
                users[idx].kycData = { country, fullName: name, idNumber: num, frontImg: r1.result, backImg: r2.result };
                localStorage.setItem('registeredUsers', JSON.stringify(users));
                session.verificationRequested = true;
                localStorage.setItem('currentUser', JSON.stringify(session));
            }
            renderIdModal();
            updateSidebarMeta();
            showToast('Submitted for review', '✓');
        };
    };
}

// --- SETTINGS MODAL ---
function openSettings() {
    document.getElementById('settings-modal').classList.add('active');
    loadSettings();
}
function closeSettings() {
    document.getElementById('settings-modal').classList.remove('active');
}
function loadSettings() {
    const s = JSON.parse(localStorage.getItem('userSettings') || '{}');
    const el = id => document.getElementById(id);
    if (el('s-sound')) el('s-sound').checked = s.sound !== false;
    if (el('s-notif')) el('s-notif').checked = s.notifications !== false;
    if (el('s-autofav')) el('s-autofav').checked = s.autoFav !== false;
    if (el('s-pnl-mode')) el('s-pnl-mode').value = s.pnlMode || 'percent';
}
function saveSettings() {
    const el = id => document.getElementById(id);
    const s = {
        sound: el('s-sound')?.checked,
        notifications: el('s-notif')?.checked,
        autoFav: el('s-autofav')?.checked,
        pnlMode: el('s-pnl-mode')?.value || 'percent'
    };
    localStorage.setItem('userSettings', JSON.stringify(s));
    closeSettings();
    showToast('Settings saved', '✓');
}

// --- NOTIFICATIONS PANEL ---
function toggleNotif() {
    const panel = document.getElementById('notif-panel');
    if (!panel) return;
    const isOpen = panel.classList.contains('open');
    panel.classList.toggle('open', !isOpen);
    if (!isOpen) {
        renderNotifPanel();
        // Mark all as read
        notifications.forEach(n => n.read = true);
        localStorage.setItem('userNotifications', JSON.stringify(notifications));
        renderNotifBadge();
    }
}
function closeNotifPanel() {
    const panel = document.getElementById('notif-panel');
    if (panel) panel.classList.remove('open');
}

document.addEventListener('click', function(event) {
    const panel = document.getElementById('notif-panel');
    
    // Check if the panel is currently open
    if (panel && panel.classList.contains('open')) {
        
        // 1. Was the click inside the panel?
        const isClickInside = panel.contains(event.target);
        
        // 2. Was the click on the toggle button? 
        // We check if the clicked element (or its parent) has the toggle function
        const isToggleClick = event.target.closest('[onclick*="toggleNotif"]');

        // If it's NOT the panel AND NOT the button, close it
        if (!isClickInside && !isToggleClick) {
            closeNotifPanel();
        }
    }
});
function renderNotifBadge() {
    const unread = notifications.filter(n => !n.read).length;
    const dot = document.getElementById('notif-dot');
    const badge = document.getElementById('notif-count');
    if (dot) dot.style.display = unread > 0 ? 'block' : 'none';
    if (badge) badge.innerText = unread > 0 ? unread : '';
}
function renderNotifPanel() {
    const list = document.getElementById('notif-list');
    if (!list) return;
    const myNotifs = session ? notifications.filter(n => n.uid === session.uid) : [];
    if (!myNotifs.length) {
        list.innerHTML = `<div style="text-align:center;padding:30px 20px;color:var(--subtext)"><i class="ph ph-bell-slash" style="font-size:36px;display:block;margin-bottom:8px;opacity:0.3"></i><p>No notifications yet</p></div>`;
        return;
    }
    list.innerHTML = myNotifs.slice(0, 20).reverse().map(n => `
        <div style="padding:14px 16px;border-bottom:1px solid var(--border);display:flex;align-items:flex-start;gap:12px">
            <div style="width:34px;height:34px;border-radius:10px;display:flex;align-items:center;justify-content:center;font-size:16px;flex-shrink:0;background:${n.type==='win'?'rgba(14,203,129,0.12)':n.type==='loss'?'rgba(246,70,93,0.12)':'rgba(240,185,11,0.12)'}">
                ${n.type==='win'?'✓':n.type==='loss'?'✗':'ℹ'}
            </div>
            <div style="flex:1">
                <div style="font-size:13px;font-weight:600">${n.title}</div>
                <div style="font-size:11px;color:var(--subtext);margin-top:3px">${n.message}</div>
                <div style="font-size:10px;color:#444;margin-top:4px">${n.time}</div>
            </div>
        </div>`).join('');
}
function addNotification(type, title, message) {
    if (!session) return;
    notifications.push({ uid: session.uid, type, title, message, time: new Date().toLocaleTimeString(), read: false });
    if (notifications.length > 50) notifications = notifications.slice(-50);
    localStorage.setItem('userNotifications', JSON.stringify(notifications));
    renderNotifBadge();
}

// --- MARKET ENGINE ---
async function getMarket() {
    try {
        const res = await fetch('https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=50&sparkline=false');
        if (!res.ok) throw new Error('API error');
        const data = await res.json();
        if (Array.isArray(data) && data.length) {
            allCoins = data;
            updateTicker();
            refreshUI();
            buildCoinSelector();
            if (!document.getElementById('trade-terminal-render')?.innerHTML.trim()) openTrade(selectedCoinId);
        }
    } catch(e) {
        console.warn('Market sync in progress...');
        if (!allCoins.length) seedFallbackCoins();
    }
}

function seedFallbackCoins() {
    // Provide static fallback so UI renders even without API
    const seed = [
        { id:'bitcoin', symbol:'btc', name:'Bitcoin', current_price:67843, price_change_percentage_24h:2.34, image:'https://assets.coingecko.com/coins/images/1/small/bitcoin.png' },
        { id:'ethereum', symbol:'eth', name:'Ethereum', current_price:3521, price_change_percentage_24h:-0.87, image:'https://assets.coingecko.com/coins/images/279/small/ethereum.png' },
        { id:'solana', symbol:'sol', name:'Solana', current_price:172, price_change_percentage_24h:5.12, image:'https://assets.coingecko.com/coins/images/4128/small/solana.png' },
        { id:'binancecoin', symbol:'bnb', name:'BNB', current_price:598, price_change_percentage_24h:1.05, image:'https://assets.coingecko.com/coins/images/825/small/bnb-icon2_2x.png' },
        { id:'ripple', symbol:'xrp', name:'XRP', current_price:0.54, price_change_percentage_24h:-1.22, image:'https://assets.coingecko.com/coins/images/44/small/xrp-symbol-white-128.png' },
        { id:'cardano', symbol:'ada', name:'Cardano', current_price:0.46, price_change_percentage_24h:3.78, image:'https://assets.coingecko.com/coins/images/975/small/cardano.png' },
        { id:'avalanche-2', symbol:'avax', name:'Avalanche', current_price:36.8, price_change_percentage_24h:4.21, image:'https://assets.coingecko.com/coins/images/12559/small/coin-round-red.png' },
        { id:'dogecoin', symbol:'doge', name:'Dogecoin', current_price:0.148, price_change_percentage_24h:8.9, image:'https://assets.coingecko.com/coins/images/5/small/dogecoin.png' },
    ];
    allCoins = seed;
    updateTicker(); refreshUI(); buildCoinSelector();
    if (!document.getElementById('trade-terminal-render')?.innerHTML.trim()) openTrade(selectedCoinId);
}

function updateTicker() {
    const inner = document.getElementById('ticker-inner');
    if (!inner) return;
    const display = allCoins.slice(0, 14);
    const html = display.map(c => {
        const chg = c.price_change_percentage_24h || 0;
        return `<span class="ticker-item">
            <span class="ticker-sym">${c.symbol.toUpperCase()}/USDT</span>
            <span class="ticker-price" style="color:${chg >= 0 ? 'var(--up)' : 'var(--down)'}">${chg >= 0 ? '▲' : '▼'} $${c.current_price.toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:4})}</span>
        </span>`;
    }).join('');
    inner.innerHTML = html + html;
}

// --- LIVE PRICE ENGINE ---
setInterval(() => {
    if (!allCoins.length) return;
    const now = Date.now();

    allCoins.forEach(c => {
        const v = c.current_price * 0.0002;
        c.current_price = Math.max(0.000001, c.current_price + (Math.random() - 0.499) * v);
    });

    for (let i = activeTrades.length - 1; i >= 0; i--) {
        const tr = activeTrades[i];
        if (now < tr.expiry) continue;

        const coin = allCoins.find(x => x.id === tr.coinId);
        const realExit = coin ? coin.current_price : tr.entryPrice;
        const overrides = JSON.parse(localStorage.getItem('tradeOverrides') || '{}');
        const decision = overrides[tr.id];

        let exitPrice, won;
        if (decision === 'win') {
            exitPrice = tr.type === 'buy' ? tr.entryPrice * 1.002 : tr.entryPrice * 0.998;
            won = true;
        } else if (decision === 'loss') {
            exitPrice = tr.type === 'buy' ? tr.entryPrice * 0.998 : tr.entryPrice * 1.002;
            won = false;
        } else {
            exitPrice = realExit;
            won = (tr.type === 'buy' && exitPrice > tr.entryPrice) || (tr.type === 'sell' && exitPrice < tr.entryPrice);
        }

        const pnl = won ? parseFloat((tr.amount * 1.0).toFixed(2)) : parseFloat((-tr.amount).toFixed(2));

        let users = JSON.parse(localStorage.getItem('registeredUsers') || '[]');
        const uIdx = users.findIndex(u => u.uid === tr.uid);
        if (uIdx > -1) {
            if (won) users[uIdx].balance = (parseFloat(users[uIdx].balance) + tr.amount + (tr.amount * 1.0)).toFixed(2);
            localStorage.setItem('registeredUsers', JSON.stringify(users));
            if (session && session.uid === tr.uid) {
                session.balance = users[uIdx].balance;
                userBalance = parseFloat(users[uIdx].balance);
                localStorage.setItem('currentUser', JSON.stringify(session));
            }
        }

        tradeHistory.unshift({ ...tr, exitPrice, pnl, result: won ? 'WIN' : 'LOSS', date: new Date().toLocaleTimeString() });
        localStorage.setItem('tradeHistory', JSON.stringify(tradeHistory));

        const newOverrides = JSON.parse(localStorage.getItem('tradeOverrides') || '{}');
        delete newOverrides[tr.id];
        localStorage.setItem('tradeOverrides', JSON.stringify(newOverrides));

        if (activeTradeIdInPopup === tr.id) closeTradePopup();
        activeTrades.splice(i, 1);
        localStorage.setItem('activeTrades', JSON.stringify(activeTrades));

        const msg = won ? `+$${tr.amount.toFixed(2)} profit` : `-$${tr.amount.toFixed(2)} loss`;
        addNotification(won ? 'win' : 'loss', `${tr.coin} Trade ${won ? 'WON' : 'LOST'}`, `${tr.pair} ${tr.type === 'buy' ? 'UP' : 'DOWN'} — ${msg}`);
        showToast(`${tr.coin}: ${won ? '✓ WIN' : '✗ LOSS'} ${msg}`, won ? '💚' : '❤️');
        refreshUI();
    }

    // Sync balance from admin changes
    if (session) {
        const stored = JSON.parse(localStorage.getItem('registeredUsers') || '[]');
        const me = stored.find(u => u.uid === session.uid);
        if (me && Math.abs(parseFloat(me.balance) - userBalance) > 0.01) {
            userBalance = parseFloat(me.balance);
            session.balance = userBalance;
            localStorage.setItem('currentUser', JSON.stringify(session));
            updateBalanceUI();
        }
    }

    // Update live popup
    if (activeTradeIdInPopup) {
        const t = activeTrades.find(x => x.id === activeTradeIdInPopup);
        if (t) {
            const c = allCoins.find(x => x.id === t.coinId);
            const livePrice = c ? c.current_price : t.entryPrice;
            const timeLeft = Math.max(0, Math.ceil((t.expiry - now) / 1000));
            const winning = (t.type === 'buy' && livePrice > t.entryPrice) || (t.type === 'sell' && livePrice < t.entryPrice);
            const pnlNow = winning ? t.amount * 1.0 : -t.amount;

            setEl('pop-timer', Math.floor(timeLeft/60) + ':' + (timeLeft%60).toString().padStart(2,'0'));
            const curEl = document.getElementById('pop-current');
            if (curEl) { curEl.innerText = '$' + livePrice.toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:4}); curEl.className = winning ? 'up' : 'down'; }
            const pnlEl = document.getElementById('pop-pnl');
            if (pnlEl) { pnlEl.innerText = (winning ? '+' : '') + pnlNow.toFixed(2); pnlEl.style.color = winning ? 'var(--up)' : 'var(--down)'; }
            const sec = document.getElementById('pop-pnl-section');
            if (sec) sec.style.background = winning ? 'rgba(14,203,129,0.08)' : 'rgba(246,70,93,0.08)';
            setEl('pop-pnl-label', winning ? '📈 Currently WINNING' : '📉 Currently LOSING');
        }
    }

    updateTicker();
}, 1000);

function setEl(id, val) { const el = document.getElementById(id); if (el) el.innerText = val; }

// --- UI REFRESH ---
function refreshUI() {
    updateBalanceUI();
    renderFavorites();
    renderTopMovers();
    renderMarket(allCoins);
    renderActivePredictions();
    renderTradeHistoryLists();
    updatePortfolioAnalytics();
}

function updateBalanceUI() {
    const b = session ? '$' + userBalance.toLocaleString(undefined,{minimumFractionDigits:2}) : '$0.00';
    setEl('home-balance', b);
    setEl('total-portfolio-value', b);

    if (session) {
        const userH = tradeHistory.filter(h => h.uid === session.uid);
        const totalPnl = userH.reduce((sum, h) => sum + h.pnl, 0);
        const pnlEl = document.getElementById('home-pnl');
        if (pnlEl) {
            pnlEl.innerText = 'All-time P&L: ' + (totalPnl >= 0 ? '+' : '') + '$' + Math.abs(totalPnl).toFixed(2);
            pnlEl.style.color = totalPnl >= 0 ? 'var(--up)' : 'var(--down)';
        }
    }
}

function switchTab(id, el) {
    // Assets page requires auth
    if (id === 'assets-page' && !session) {
        showAuthPrompt();
        return;
    }
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    document.getElementById(id).classList.add('active');
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
    if (el) el.classList.add('active');
    if (id === 'trade-page') openTrade(selectedCoinId);
    closeNotifPanel();
}

function switchAssetSubTab(tabId, el) {
    document.querySelectorAll('.asset-sub-view').forEach(v => v.style.display = 'none');
    document.getElementById(tabId).style.display = 'block';
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    if (el) el.classList.add('active');
}

function searchCoins() {
    const q = (document.getElementById('mSearch')?.value || '').toLowerCase();
    const filtered = allCoins.filter(c => c.name.toLowerCase().includes(q) || c.symbol.toLowerCase().includes(q));
    renderMarket(filtered);
}

// --- COIN SELECTOR ---
function buildCoinSelector() {
    const el = document.getElementById('coin-selector');
    if (!el || el.innerHTML) return;
    const featured = allCoins.slice(0, 10);
    el.innerHTML = featured.map(c =>
        `<div class="coin-pill ${c.id === selectedCoinId ? 'active' : ''}" onclick="selectCoin('${c.id}', this)">${c.symbol.toUpperCase()}</div>`
    ).join('');
}

function selectCoin(coinId, el) {
    selectedCoinId = coinId;
    document.querySelectorAll('.coin-pill').forEach(p => p.classList.remove('active'));
    if (el) el.classList.add('active');
    document.getElementById('trade-terminal-render').innerHTML = '';
    openTrade(coinId);
}

// --- RENDER ---
function renderMarket(coins) {
    const list = document.getElementById('market-list');
    if (!list) return;
    if (!coins.length) { list.innerHTML = '<div class="empty">No results found</div>'; return; }
    list.innerHTML = coins.map(coin => {
        const chg = (coin.price_change_percentage_24h || 0);
        return `<div class="coin-row" onclick="openTrade('${coin.id}'); switchTab('trade-page', document.querySelectorAll('.nav-item')[2])">
            <div class="coin-left">
                <img src="${coin.image}" class="coin-icon" loading="lazy" onerror="this.style.opacity=0">
                <div><div class="coin-name">${coin.symbol.toUpperCase()}/USDT</div><div class="coin-fullname">${coin.name}</div></div>
            </div>
            <div class="coin-right">
                <div class="coin-price">$${coin.current_price.toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:4})}</div>
                <div class="${chg >= 0 ? 'up' : 'down'}" style="font-size:12px;font-weight:600;margin-top:2px">${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%</div>
            </div>
        </div>`;
    }).join('');
}

function renderTopMovers() {
    const el = document.getElementById('top-movers-list');
    if (!el) return;
    const sorted = [...allCoins].sort((a,b) => Math.abs(b.price_change_percentage_24h||0) - Math.abs(a.price_change_percentage_24h||0)).slice(0, 6);
    el.innerHTML = sorted.map(coin => {
        const chg = coin.price_change_percentage_24h || 0;
        return `<div class="coin-row" onclick="openTrade('${coin.id}'); switchTab('trade-page', document.querySelectorAll('.nav-item')[2])">
            <div class="coin-left">
                <img src="${coin.image}" class="coin-icon" loading="lazy" onerror="this.style.opacity=0">
                <div><div class="coin-name">${coin.symbol.toUpperCase()}</div><div class="coin-fullname">${coin.name}</div></div>
            </div>
            <div class="coin-right">
                <div class="${chg >= 0 ? 'up' : 'down'}" style="font-size:15px;font-weight:700">${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%</div>
            </div>
        </div>`;
    }).join('');
}

function renderFavorites() {
    const grid = document.getElementById('fav-grid');
    if (!grid) return;
    const favCoins = allCoins.filter(c => myFavorites.includes(c.id)).slice(0, 4);
    if (!favCoins.length) return;
    grid.innerHTML = favCoins.map(coin => {
        const chg = coin.price_change_percentage_24h || 0;
        return `<div class="fav-card" onclick="openTrade('${coin.id}'); switchTab('trade-page', document.querySelectorAll('.nav-item')[2])">
            <div class="fav-card-top">
                <span class="fav-card-symbol">${coin.symbol.toUpperCase()}</span>
                <img src="${coin.image}" style="width:22px;height:22px;border-radius:50%" onerror="this.style.opacity=0">
            </div>
            <div class="fav-card-price">$${coin.current_price.toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:4})}</div>
            <div class="fav-card-change ${chg >= 0 ? 'up' : 'down'}">${chg >= 0 ? '▲' : '▼'} ${Math.abs(chg).toFixed(2)}%</div>
        </div>`;
    }).join('');
}

// --- TRADE TERMINAL ---
function openTrade(coinId) {
    selectedCoinId = coinId;
    const coin = allCoins.find(c => c.id === coinId) || allCoins[0];
    if (!coin) return;
    const render = document.getElementById('trade-terminal-render');
    if (!render) return;

    const chg = coin.price_change_percentage_24h || 0;
    render.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px">
            <div>
                <div style="font-size:18px;font-weight:800">${coin.name} <span style="color:var(--subtext);font-size:14px;font-weight:400">${coin.symbol.toUpperCase()}/USDT</span></div>
                <div style="font-size:22px;font-weight:700;color:${chg>=0?'var(--up)':'var(--down)'};margin-top:2px">$${coin.current_price.toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:4})}</div>
            </div>
            <div style="text-align:right">
                <div style="font-size:11px;color:var(--subtext)">24h Change</div>
                <div style="font-size:15px;font-weight:700;color:${chg>=0?'var(--up)':'var(--down)'}">${chg>=0?'+':''}${chg.toFixed(2)}%</div>
            </div>
        </div>
        <div class="tv-box">
            <iframe src="https://s.tradingview.com/widgetembed/?symbol=BINANCE:${coin.symbol.toUpperCase()}USDT&theme=dark&hide_top_toolbar=1&hide_legend=1&save_image=0&hide_side_toolbar=1&allow_symbol_change=0" width="100%" height="100%" frameborder="0" loading="lazy"></iframe>
        </div>
        <div class="trade-card">
            <div class="time-row">
                ${[1,3,5].map(t=>`<button class="t-btn ${selectedTime===t?'active':''}" onclick="selectedTime=${t};document.querySelectorAll('.t-btn').forEach(b=>b.classList.remove('active'));this.classList.add('active');updateTradeInfo(${coin.current_price})">${t}M</button>`).join('')}
            </div>
            <div class="trade-type-toggle">
                <button class="type-btn buy ${currentTradeType==='buy'?'active':''}" onclick="setTradeType('buy')">
                    <i class="ph ph-trend-up" style="font-size:16px"></i> UP / CALL
                </button>
                <button class="type-btn sell ${currentTradeType==='sell'?'active':''}" onclick="setTradeType('sell')">
                    <i class="ph ph-trend-down" style="font-size:16px"></i> DOWN / PUT
                </button>
            </div>
            <div class="amount-section">
                <div class="amount-label">
                    <span>Investment</span>
                    <span id="bal-inline">${session ? 'Bal: $'+userBalance.toLocaleString(undefined,{minimumFractionDigits:2}) : '<span style="color:var(--primary);cursor:pointer" onclick="showAuthPrompt()">Sign in to trade</span>'}</span>
                </div>
                <div class="trade-input-wrapper">
                    <input type="number" id="trade-amount" value="100" min="1" placeholder="0.00" oninput="updateProfit()">
                    <span class="amount-currency">USDT</span>
                </div>
                <div class="amount-presets">
                    ${[50,100,250,500].map(v=>`<button class="preset-btn" onclick="document.getElementById('trade-amount').value=${v};updateProfit()">$${v}</button>`).join('')}
                </div>
            </div>
            <div style="background:#0d1017;border:1px solid var(--border);border-radius:12px;padding:14px;margin-bottom:14px">
                <div class="trade-info-row" style="margin-bottom:8px"><span>Profit on WIN <span style="font-size:10px;color:var(--up);font-weight:700">+100%</span></span><span id="profit-display" style="color:var(--up)">+$100.00</span></div>
                <div class="trade-info-row" style="margin-bottom:8px"><span>Loss on LOSS <span style="font-size:10px;color:var(--down);font-weight:700">-100%</span></span><span id="loss-display" style="color:var(--down)">-$100.00</span></div>
                <div class="trade-info-row" style="margin-bottom:8px"><span>Expires in</span><span id="expire-label">${selectedTime} minute${selectedTime>1?'s':''}</span></div>
                <div class="trade-info-row"><span>Entry Price <span style="font-size:10px;color:var(--subtext)">(Binance live)</span></span><span id="live-entry-price">$${coin.current_price.toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:4})}</span></div>
            </div>
            <button class="confirm-btn" id="confirm-btn"
                style="background:${currentTradeType==='buy'?'linear-gradient(135deg,#0ecb81,#056b44)':'linear-gradient(135deg,#f6465d,#7c1424)'}"
                onclick="${session ? `confirmTrade('${coin.id}')` : 'showAuthPrompt()'}">
                <i class="ph ph-paper-plane-tilt"></i>
                ${session ? `Place ${currentTradeType==='buy'?'UP':'DOWN'} Trade` : 'Sign In to Trade'}
            </button>
        </div>`;
}

function setTradeType(type) {
    currentTradeType = type;
    openTrade(selectedCoinId);
}

function updateProfit() {
    const amt = parseFloat(document.getElementById('trade-amount')?.value || 0);
    const win = document.getElementById('profit-display');
    const loss = document.getElementById('loss-display');
    if (win) win.innerText = '+$' + amt.toFixed(2);
    if (loss) loss.innerText = '-$' + amt.toFixed(2);
    const balEl = document.getElementById('bal-inline');
    if (balEl && session) balEl.innerText = 'Bal: $' + userBalance.toLocaleString(undefined,{minimumFractionDigits:2});
}

// Fetch Binance live price (same source as TradingView chart)
const binanceSymbolMap = {
    bitcoin:'BTCUSDT', ethereum:'ETHUSDT', solana:'SOLUSDT', binancecoin:'BNBUSDT',
    ripple:'XRPUSDT', cardano:'ADAUSDT', 'avalanche-2':'AVAXUSDT', dogecoin:'DOGEUSDT',
    polkadot:'DOTUSDT', chainlink:'LINKUSDT', litecoin:'LTCUSDT', stellar:'XLMUSDT',
    uniswap:'UNIUSDT', 'shiba-inu':'SHIBUSDT', 'matic-network':'MATICUSDT',
    'crypto-com-chain':'CROUSDT', vechain:'VETUSDT', filecoin:'FILUSDT',
    tron:'TRXUSDT', monero:'XMRUSDT', cosmos:'ATOMUSDT', algorand:'ALGOUSDT'
};

async function fetchBinancePrice(coinId) {
    const symbol = binanceSymbolMap[coinId];
    if (!symbol) return null;
    try {
        const res = await fetch(`https://api.binance.com/api/v3/ticker/price?symbol=${symbol}`);
        if (!res.ok) return null;
        const data = await res.json();
        return parseFloat(data.price);
    } catch (e) { return null; }
}

// Keep Binance prices updated in allCoins
async function syncBinancePrices() {
    const symbols = Object.values(binanceSymbolMap);
    try {
        const res = await fetch(`https://api.binance.com/api/v3/ticker/price?symbols=${JSON.stringify(symbols)}`);
        if (!res.ok) return;
        const data = await res.json();
        data.forEach(item => {
            const coinId = Object.keys(binanceSymbolMap).find(k => binanceSymbolMap[k] === item.symbol);
            if (!coinId) return;
            const coin = allCoins.find(c => c.id === coinId);
            if (coin) coin.current_price = parseFloat(item.price);
        });
    } catch (e) { /* silent */ }
}

async function confirmTrade(coinId) {
    if (!requireAuth()) return;
    const coin = allCoins.find(c => c.id === coinId);
    if (!coin) return;
    const amount = parseFloat(document.getElementById('trade-amount')?.value);
    if (!amount || amount < 1) return showToast('Enter a valid amount', '⚠️');
    if (amount > userBalance) return showToast('Insufficient balance', '❌');

    // Fetch Binance live price for accuracy (matches chart)
    const binancePrice = await fetchBinancePrice(coinId);
    const entryPrice = binancePrice || coin.current_price;
    // Sync our state price too so UI stays consistent
    if (binancePrice) coin.current_price = binancePrice;

    userBalance = parseFloat((userBalance - amount).toFixed(2));
    session.balance = userBalance;
    localStorage.setItem('currentUser', JSON.stringify(session));

    let users = JSON.parse(localStorage.getItem('registeredUsers') || '[]');
    const uIdx = users.findIndex(u => u.uid === session.uid);
    if (uIdx > -1) { users[uIdx].balance = userBalance; localStorage.setItem('registeredUsers', JSON.stringify(users)); }

    const trade = {
        id: Date.now(),
        uid: session.uid, username: session.username,
        coin: coin.symbol.toUpperCase(), coinId: coin.id,
        pair: coin.symbol.toUpperCase() + '/USDT', name: coin.name,
        entryPrice, amount, type: currentTradeType,
        expiry: Date.now() + (selectedTime * 60000),
        minutes: selectedTime
    };

    activeTrades.push(trade);
    localStorage.setItem('activeTrades', JSON.stringify(activeTrades));
    addNotification('info', 'Trade Placed', `${coin.symbol.toUpperCase()} ${currentTradeType === 'buy' ? 'UP' : 'DOWN'} — $${amount.toFixed(2)}`);
    openLivePopup(trade.id);
    refreshUI();
    showToast(`${coin.symbol.toUpperCase()} ${currentTradeType.toUpperCase()} $${amount} placed`, '🚀');
}

function renderActivePredictions() {
    const el = document.getElementById('predictions-list');
    const countEl = document.getElementById('active-count');
    if (!el) return;
    const userTrades = session ? activeTrades.filter(t => t.uid === session.uid) : [];
    if (countEl) countEl.innerText = userTrades.length ? `${userTrades.length} open` : '';
    const dot = document.getElementById('notif-dot');
    if (dot) dot.style.display = (notifications.filter(n => !n.read).length > 0 || userTrades.length > 0) ? 'block' : 'none';

    el.innerHTML = userTrades.map(t => {
        const tl = Math.max(0, Math.ceil((t.expiry - Date.now()) / 1000));
        return `<div class="active-item" onclick="openLivePopup(${t.id})">
            <div class="active-item-left">
                <div class="pair">${t.pair} <span style="color:${t.type==='buy'?'var(--up)':'var(--down)'}"> ${t.type==='buy'?'▲ UP':'▼ DOWN'}</span></div>
                <div class="meta">$${t.amount.toFixed(2)} · ${t.minutes}min · Entry $${t.entryPrice.toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:4})}</div>
            </div>
            <div style="text-align:right">
                <div class="live-badge"><span class="live-dot"></span> LIVE</div>
                <div style="font-size:12px;color:var(--subtext);font-family:monospace;margin-top:4px">${Math.floor(tl/60)}:${(tl%60).toString().padStart(2,'0')}</div>
            </div>
        </div>`;
    }).join('') || '<div class="empty"><i class="ph ph-arrows-left-right" style="font-size:28px;display:block;margin-bottom:8px;opacity:0.2"></i>No active positions</div>';
}

function renderTradeHistoryLists() {
    const userH = session ? tradeHistory.filter(h => h.uid === session.uid) : [];
    const html = userH.slice(0, 30).map(h => `
        <div class="coin-row" onclick="showHistoryResult(${h.id})" style="cursor:pointer">
            <div class="coin-left">
                <div style="width:34px;height:34px;border-radius:10px;display:flex;align-items:center;justify-content:center;font-size:16px;font-weight:700;background:${h.result==='WIN'?'rgba(14,203,129,0.12)':'rgba(246,70,93,0.12)'}">
                    ${h.result==='WIN'?'✓':'✗'}
                </div>
                <div><div class="coin-name">${h.pair||h.coin+'/USDT'} <span style="color:${h.type==='buy'?'var(--up)':'var(--down)'}">·${h.type==='buy'?'UP':'DN'}</span></div><div class="coin-fullname">${h.date}</div></div>
            </div>
            <div class="coin-right">
                <div class="coin-price ${h.result==='WIN'?'up':'down'}">${h.result==='WIN'?'+':'-'}$${Math.abs(h.pnl).toFixed(2)}</div>
                <div style="font-size:11px;color:var(--subtext)">${h.result}</div>
            </div>
        </div>`).join('') || '<div class="empty">No trades yet. Place your first trade!</div>';
    const hTrade = document.getElementById('history-list-trade');
    const hAssets = document.getElementById('history-list-assets');
    if (hTrade) hTrade.innerHTML = html;
    if (hAssets) hAssets.innerHTML = html;
}

function updatePortfolioAnalytics() {
    const userH = session ? tradeHistory.filter(h => h.uid === session.uid) : [];
    const wins = userH.filter(h => h.result === 'WIN');
    const totalPnl = userH.reduce((s,h) => s + h.pnl, 0);
    const locked = session ? activeTrades.filter(t => t.uid === session.uid).reduce((s,t) => s + t.amount, 0) : 0;

    const badgeEl = document.getElementById('total-pnl-badge');
    if (badgeEl) {
        badgeEl.innerHTML = `<i class="ph-fill ph-trend-${totalPnl>=0?'up':'down'}"></i> ${totalPnl>=0?'+':''}$${Math.abs(totalPnl).toFixed(2)} All-time`;
        badgeEl.className = 'pnl-badge ' + (totalPnl >= 0 ? 'up-bg' : 'down-bg');
    }
    setEl('cash-balance', '$' + userBalance.toLocaleString(undefined,{minimumFractionDigits:2}));
    setEl('locked-balance', '$' + locked.toLocaleString(undefined,{minimumFractionDigits:2}));
    setEl('total-wins', wins.length);
    setEl('win-rate', userH.length ? ((wins.length/userH.length)*100).toFixed(0)+'%' : '—');

    renderHoldings(userH);
}

function renderHoldings(history) {
    const list = document.getElementById('holdings-list');
    if (!list) return;
    const byCoin = {};
    history.forEach(h => { if (!byCoin[h.coin]) byCoin[h.coin] = { trades: 0, pnl: 0, coinId: h.coinId }; byCoin[h.coin].trades++; byCoin[h.coin].pnl += h.pnl; });
    const coins = Object.keys(byCoin);
    if (!coins.length) { list.innerHTML = '<div class="empty-state"><i class="ph ph-coins"></i><p>No trades yet</p></div>'; return; }
    list.innerHTML = coins.map(sym => {
        const d = byCoin[sym];
        const coinData = allCoins.find(c => c.id === d.coinId);
        return `<div class="asset-card">
            <div class="asset-info">
                ${coinData ? `<img src="${coinData.image}" class="coin-icon-small" onerror="this.style.opacity=0">` : ''}
                <div><div class="asset-name">${sym}/USDT</div><div class="asset-sub">${d.trades} trade${d.trades>1?'s':''}</div></div>
            </div>
            <div class="asset-value">
                <b class="${d.pnl>=0?'up':'down'}">${d.pnl>=0?'+':''}$${d.pnl.toFixed(2)}</b>
                <small>${d.pnl>=0?'Profit':'Loss'}</small>
            </div>
        </div>`;
    }).join('');
}

// --- POPUPS ---
function openLivePopup(id) {
    activeTradeIdInPopup = id;
    const t = activeTrades.find(x => x.id === id);
    if (!t) return;
    setEl('pop-coin-name', t.pair);
    setEl('pop-entry', '$' + t.entryPrice.toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:4}));
    setEl('pop-amount-sub', `Amount: $${t.amount.toFixed(2)} · Profit: +$${t.amount.toFixed(2)} (100%)`);
    const dir = document.getElementById('pop-direction-badge');
    if (dir) { dir.innerText = t.type==='buy'?'▲ UP':'▼ DOWN'; dir.className = 'pop-direction ' + (t.type==='buy'?'up':'down'); }
    document.getElementById('trade-popup-overlay').classList.add('active');
}
function closeTradePopup() {
    activeTradeIdInPopup = null;
    document.getElementById('trade-popup-overlay').classList.remove('active');
}
function showHistoryResult(id) {
    const h = tradeHistory.find(x => x.id === id);
    if (!h) return;
    const won = h.result === 'WIN';
    const pnlAmt = Math.abs(h.pnl).toFixed(2);
    const pnlPct = won ? '+100%' : '-100%';
    const coinData = allCoins.find(c => c.id === h.coinId);

    document.getElementById('history-card-content').innerHTML = `
        <div style="width:90%;max-width:360px;position:relative">
            <!-- The card itself (capturable) -->
            <div id="trade-result-card" style="
                background:linear-gradient(145deg,#111519,#0d1017);
                border:1px solid ${won?'rgba(14,203,129,0.3)':'rgba(246,70,93,0.3)'};
                border-radius:24px;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,0.6)">

                <!-- Header glow -->
                <div style="height:4px;background:linear-gradient(90deg,${won?'#0ecb81,#07a267':'#f6465d,#c02040'})"></div>

                <div style="padding:24px">
                    <!-- Brand row -->
                    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:20px">
                        <div style="display:flex;align-items:center;gap:8px">
                            ${coinData ? `<img src="${coinData.image}" style="width:28px;height:28px;border-radius:50%" onerror="this.style.display='none'">` : ''}
                            <div>
                                <div style="font-size:14px;font-weight:800;letter-spacing:0.3px">${h.pair || (h.coin+'/USDT')}</div>
                                <div style="font-size:10px;color:var(--subtext);margin-top:1px">Binary Options</div>
                            </div>
                        </div>
                        <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px">
                            <span style="padding:4px 10px;border-radius:20px;font-size:11px;font-weight:800;background:${h.type==='buy'?'rgba(14,203,129,0.12)':'rgba(246,70,93,0.12)'};color:${h.type==='buy'?'var(--up)':'var(--down)'}">
                                ${h.type==='buy'?'▲ UP':'▼ DOWN'}
                            </span>
                            <span style="font-size:10px;color:var(--subtext)">${h.date}</span>
                        </div>
                    </div>

                    <!-- BIG RESULT -->
                    <div style="text-align:center;padding:20px 0;border-radius:16px;background:${won?'rgba(14,203,129,0.06)':'rgba(246,70,93,0.06)'};border:1px solid ${won?'rgba(14,203,129,0.12)':'rgba(246,70,93,0.12)'};margin-bottom:18px">
                        <div style="font-size:11px;text-transform:uppercase;letter-spacing:1px;color:var(--subtext);margin-bottom:6px">Trade Result</div>
                        <div style="font-size:52px;font-weight:900;color:${won?'var(--up)':'var(--down)'};line-height:1;margin-bottom:6px">
                            ${won?'WIN':'LOSS'}
                        </div>
                        <div style="font-size:26px;font-weight:800;color:${won?'var(--up)':'var(--down)'}">
                            ${won?'+':'-'}$${pnlAmt}
                        </div>
                        <div style="font-size:13px;color:var(--subtext);margin-top:4px">${pnlPct} Return</div>
                    </div>

                    <!-- DETAIL GRID -->
                    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:18px">
                        <div style="background:#0b0e11;border:1px solid var(--border);border-radius:12px;padding:12px">
                            <div style="font-size:10px;color:var(--subtext);margin-bottom:4px;text-transform:uppercase;letter-spacing:0.5px">Entry Price</div>
                            <div style="font-size:13px;font-weight:700;font-family:monospace">$${parseFloat(h.entryPrice||0).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:4})}</div>
                        </div>
                        <div style="background:#0b0e11;border:1px solid var(--border);border-radius:12px;padding:12px">
                            <div style="font-size:10px;color:var(--subtext);margin-bottom:4px;text-transform:uppercase;letter-spacing:0.5px">Exit Price</div>
                            <div style="font-size:13px;font-weight:700;font-family:monospace">$${parseFloat(h.exitPrice||0).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:4})}</div>
                        </div>
                        <div style="background:#0b0e11;border:1px solid var(--border);border-radius:12px;padding:12px">
                            <div style="font-size:10px;color:var(--subtext);margin-bottom:4px;text-transform:uppercase;letter-spacing:0.5px">Invested</div>
                            <div style="font-size:13px;font-weight:700">$${parseFloat(h.amount||0).toFixed(2)}</div>
                        </div>
                        <div style="background:#0b0e11;border:1px solid var(--border);border-radius:12px;padding:12px">
                            <div style="font-size:10px;color:var(--subtext);margin-bottom:4px;text-transform:uppercase;letter-spacing:0.5px">Duration</div>
                            <div style="font-size:13px;font-weight:700">${h.minutes||1} Minute${h.minutes>1?'s':''}</div>
                        </div>
                    </div>

                    <!-- Brand footer on card -->
                    <div style="display:flex;align-items:center;justify-content:space-between;padding-top:14px;border-top:1px solid var(--border)">
                        <div style="font-size:11px;font-weight:800;color:var(--primary)">TradePro<span style="color:var(--subtext);font-weight:400"> Elite</span></div>
                        <div style="font-size:10px;color:var(--subtext)">tradepro.app</div>
                    </div>
                </div>
            </div>

            <!-- ACTION BUTTONS -->
            <div style="display:flex;gap:10px;margin-top:14px">
                <button onclick="saveTradeImage()" style="flex:1;padding:13px;background:var(--primary);color:#000;border:none;border-radius:12px;font-size:14px;font-weight:700;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px">
                    <i class="ph ph-download-simple"></i> Save Image
                </button>
                <button onclick="closeHistory()" style="flex:1;padding:13px;background:transparent;border:1px solid var(--border);color:var(--subtext);border-radius:12px;font-size:14px;cursor:pointer">
                    Close
                </button>
            </div>
        </div>`;
    document.getElementById('history-popup-overlay').classList.add('active');
}

function saveTradeImage() {
    const card = document.getElementById('trade-result-card');
    if (!card) return;
    // Use html2canvas if available
    if (typeof html2canvas !== 'undefined') {
        html2canvas(card, { backgroundColor:'#111519', scale:2 }).then(canvas => {
            const link = document.createElement('a');
            link.download = 'tradepro-result.png';
            link.href = canvas.toDataURL('image/png');
            link.click();
        });
    } else {
        showToast('Preparing image...', '📸');
        // Fallback: print the card
        const win = window.open('','_blank');
        win.document.write(`<html><head><style>body{background:#111519;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;font-family:sans-serif;color:white}</style></head><body>${card.outerHTML}<script>window.onload=()=>{window.print();window.close()}<\/script></body></html>`);
        win.document.close();
    }
}

function closeHistory() { document.getElementById('history-popup-overlay').classList.remove('active'); }

// --- DEPOSIT ---
function openDeposit() {
    if (!requireAuth()) return;
    const m = document.getElementById('deposit-modal');
    if (m) m.style.display = 'flex';
}
function closeDeposit() { const m = document.getElementById('deposit-modal'); if (m) m.style.display = 'none'; }
function showAddress(network) {
    // Always reads fresh from localStorage so admin changes are immediately visible
    const wallets = JSON.parse(localStorage.getItem('systemWallets') || '{}');
    const address = wallets[network] || '';
    const labels = { TRC20:'USDT (TRC20)', ERC20:'USDT (ERC20)', BEP20:'USDT (BEP20)', BTC:'Bitcoin (BTC)' };
    const badge = document.getElementById('selected-network-badge');
    const name = document.getElementById('selected-network-name');
    const addrEl = document.getElementById('master-address');
    const qr = document.getElementById('qr-code');
    if (badge) badge.innerText = labels[network] || network;
    if (name) name.innerText = labels[network] || network;
    if (addrEl) addrEl.innerText = address || '⚠ Address not configured. Please contact support.';
    if (qr) qr.src = address ? `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(address)}` : '';
    closeDeposit();
    const disp = document.getElementById('address-display');
    if (disp) disp.style.display = 'flex';
}
function closeAddress() { const d = document.getElementById('address-display'); if (d) d.style.display = 'none'; }
function copyAddress() {
    const addr = document.getElementById('master-address')?.innerText;
    const btn = document.getElementById('copy-addr-btn');
    if (!addr || addr.includes('not configured') || !btn) return showToast('No address to copy', '⚠️');
    navigator.clipboard.writeText(addr).then(() => {
        btn.innerHTML = '<i class="ph-fill ph-check-circle"></i> Copied!';
        btn.style.background = 'linear-gradient(135deg,#0ecb81,#056b44)';
        showToast('Address copied!', '✓');
        setTimeout(() => { btn.innerHTML = '<i class="ph ph-copy"></i> Copy Address'; btn.style.background = ''; }, 2500);
    });
}

// --- WITHDRAW ---
function openWithdrawal() {
    if (!requireAuth()) return;
    const balDisp = document.getElementById('draw-balance-display');
    if (balDisp) balDisp.innerText = 'Max: $' + userBalance.toLocaleString(undefined,{minimumFractionDigits:2});
    const m = document.getElementById('withdraw-modal');
    if (m) m.style.display = 'flex';
    renderUserWithdrawHistory();
}
function closeWithdraw() { const m = document.getElementById('withdraw-modal'); if (m) m.style.display = 'none'; }
function setMaxWithdraw() {
    const el = document.getElementById('withdraw-amount');
    if (el) el.value = userBalance.toFixed(2);
}
function processWithdrawal() {
    if (!session) return;
    const btn = document.getElementById('withdraw-submit-btn');
    const amt = parseFloat(document.getElementById('withdraw-amount')?.value);
    const addr = document.getElementById('withdraw-address')?.value.trim();
    const net = document.getElementById('withdraw-network')?.value;
    if (!addr) return showToast('Enter destination address', '⚠️');
    if (!amt || amt < 10) return showToast('Minimum withdrawal is $10', '⚠️');
    if (amt > userBalance) return showToast('Insufficient balance', '❌');
    btn.disabled = true;
    btn.innerHTML = '<i class="ph ph-circle-notch"></i> Processing...';

    userBalance = parseFloat((userBalance - amt).toFixed(2));
    session.balance = userBalance;
    localStorage.setItem('currentUser', JSON.stringify(session));

    let users = JSON.parse(localStorage.getItem('registeredUsers') || '[]');
    const uIdx = users.findIndex(u => u.uid === session.uid);
    if (uIdx > -1) { users[uIdx].balance = userBalance; localStorage.setItem('registeredUsers', JSON.stringify(users)); }

    const req = { id:'WTR-'+Math.floor(1000+Math.random()*9000), uid:session.uid, username:session.username, amount:amt, address:addr, network:net, status:'Pending', date:new Date().toLocaleString() };
    const all = JSON.parse(localStorage.getItem('withdrawalRequests') || '[]');
    all.push(req);
    localStorage.setItem('withdrawalRequests', JSON.stringify(all));
    addNotification('info', 'Withdrawal Submitted', `$${amt.toFixed(2)} via ${net} — pending approval`);

    setTimeout(() => {
        btn.innerHTML = '<i class="ph-fill ph-check-circle"></i> Submitted!';
        btn.style.background = 'linear-gradient(135deg,#0ecb81,#056b44)';
        refreshUI();
        renderUserWithdrawHistory();
        setTimeout(() => {
            btn.disabled = false; btn.innerHTML = '<i class="ph ph-paper-plane-tilt"></i> Confirm Withdrawal'; btn.style.background = '';
            closeWithdraw();
        }, 2000);
    }, 1200);
}

function renderUserWithdrawHistory() {
    if (!session) return;
    const all = JSON.parse(localStorage.getItem('withdrawalRequests') || '[]');
    const mine = all.filter(r => r.uid === session.uid).reverse();
    const el = document.getElementById('user-history-list');
    if (!el) return;
    el.innerHTML = mine.map(r => `
        <div style="background:#0d1017;border:1px solid var(--border);padding:10px 14px;border-radius:8px;display:flex;justify-content:space-between;align-items:center">
            <div><b style="font-size:13px">$${parseFloat(r.amount).toFixed(2)}</b><span style="font-size:11px;color:var(--primary);margin-left:6px">${r.network}</span></div>
            <span style="font-size:11px;font-weight:700;color:${r.status==='Pending'?'var(--primary)':r.status==='Approved'?'var(--up)':'var(--down)'}">${r.status}</span>
        </div>`).join('') || '<p style="font-size:12px;color:var(--subtext);text-align:center">No history yet</p>';
}
setInterval(renderUserWithdrawHistory, 4000);

// --- TOAST ---
let toastTimer;
function showToast(msg, icon) {
    const t = document.getElementById('toast');
    if (!t) return;
    t.innerHTML = `<span>${icon || '●'}</span> ${msg}`;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 3200);
}
