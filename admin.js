// Add a UID generator if you don't have one
const userUID = "ID-" + Math.floor(1000 + Math.random() * 9000);

// INSIDE THE confirmTrade FUNCTION:
// Ensure the trade object includes the UID
const trade = { 
    id: Date.now(), 
    uid: userUID, // Track the user
    coin: coin.symbol.toUpperCase(), 
    // ... rest of your existing trade object
};

// INSIDE THE 1-SECOND INTERVAL (Resolution Logic):
for (let i = activeTrades.length - 1; i >= 0; i--) {
    const tr = activeTrades[i];
    if (now >= tr.expiry) {
        const c = allCoins.find(x => x.id === tr.coinId);
        let exit = c ? c.current_price : tr.entryPrice;

        // --- ADMIN MANIPULATION ENGINE ---
        const overrides = JSON.parse(localStorage.getItem('tradeOverrides') || '{}');
        const mode = overrides[tr.id] || 'auto';

        if (mode === 'win') {
            // Force price to be 0.02% better than entry
            exit = tr.type === 'buy' ? tr.entryPrice * 1.0002 : tr.entryPrice * 0.9998;
        } else if (mode === 'loss') {
            // Force price to be 0.02% worse than entry
            exit = tr.type === 'buy' ? tr.entryPrice * 0.9998 : tr.entryPrice * 1.0002;
        }
        // ---------------------------------

        const won = (tr.type === 'buy' && exit > tr.entryPrice) || (tr.type === 'sell' && exit < tr.entryPrice);
        // ... rest of your existing win/loss logic (PnL calculation, balance update)
    }
}
// --- ADMIN: LOAD USERS FOR VERIFICATION ---
function loadVerificationList() {
    const listEl = document.getElementById('admin-verify-list');
    const users = JSON.parse(localStorage.getItem('registeredUsers') || '[]');
    
    listEl.innerHTML = users.map(u => `
        <div class="admin-user-card">
            <div class="u-info">
                <b>${u.username}</b>
                <small>UID: ${u.uid}</small>
            </div>
            <div class="u-actions">
                ${u.idProof ? `<button onclick="viewID('${u.uid}')" class="btn-view">View ID</button>` : '<em>No File</em>'}
                <button onclick="toggleVerify('${u.uid}')" class="${u.isVerified ? 'btn-unverify' : 'btn-verify'}">
                    ${u.isVerified ? 'Revoke' : 'Verify User'}
                </button>
            </div>
        </div>
    `).join('');
}

function toggleVerify(uid) {
    let users = JSON.parse(localStorage.getItem('registeredUsers') || '[]');
    const uIdx = users.findIndex(u => u.uid === uid);

    if (uIdx > -1) {
        users[uIdx].isVerified = !users[uIdx].isVerified;
        localStorage.setItem('registeredUsers', JSON.stringify(users));
        
        // If current session is the one being verified, update it too
        if (session && session.uid === uid) {
            session.isVerified = users[uIdx].isVerified;
            localStorage.setItem('currentUser', JSON.stringify(session));
        }
        
        loadVerificationList(); // Refresh admin list
        alert(`User ${uid} status updated.`);
    }
}

function viewID(uid) {
    const users = JSON.parse(localStorage.getItem('registeredUsers') || '[]');
    const user = users.find(u => u.uid === uid);
    if (user && user.idProof) {
        const win = window.open();
        win.document.write(`<img src="${user.idProof}" style="width:100%">`);
    }
}
// Synchronization: Keep LocalStorage updated for the Admin page
localStorage.setItem('activeTrades', JSON.stringify(activeTrades));