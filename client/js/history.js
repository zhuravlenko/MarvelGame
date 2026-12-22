function fetchMatchHistory() {
    const historyCont = document.getElementById('history-list');
    if (!historyCont) return;

    historyCont.innerHTML = '<p style="opacity: 0.5; padding: 10px;">Loading history...</p>';

    fetch('/match-history')
        .then(res => {
            if (!res.ok) throw new Error('Network error');
            return res.json();
        })
        .then(history => {
            if (!history || history.length === 0) {
                historyCont.innerHTML = '<p style="opacity: 0.5; padding: 20px;">No matches played yet.</p>';
                return;
            }

            historyCont.innerHTML = history.map(m => {
                const modeBadge = m.mode === 'lobby' 
                    ? '<span style="color:#f1c40f; font-weight:bold; font-size: 0.7rem; margin-right: 5px;">[LOBBY]</span>' 
                    : '<span style="color:#3498db; font-weight:bold; font-size: 0.7rem; margin-right: 5px;">[MATCH]</span>';

                const date = new Date(m.played_at).toLocaleString('en-US', {
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit'
                });

                const resultClass = m.result === 'draw' ? 'draw' : (m.result === 'win' ? 'win' : 'loss');
                const resultText  = m.result === 'draw' ? 'DRAW' : (m.result === 'win' ? 'VICTORY' : 'DEFEAT');

                return `
                    <div class="history-item ${resultClass}">
                        <div style="display:flex; justify-content:space-between; align-items:center;">
                            <span style="font-weight:bold; letter-spacing:0.5px; color: var(--text-main);">
                                ${modeBadge} vs ${m.opponent_nickname}
                            </span>
                            <span style="font-size: 0.75rem; font-weight:900; color: ${m.result === 'draw' ? "#f1c40f" : m.result === 'win' ? '#2ecc71' : '#e74c3c'}">
                                ${resultText}
                            </span>
                        </div>
                        <div class="history-grid">
                            <span>📊 Rounds: ${m.rounds}</span>
                            <span>🃏 ⚔️${m.cards_atk} 🛡️${m.cards_def} ❤️${m.cards_heal}</span>
                        </div>
                        <div class="history-date">📅 ${date}</div>
                    </div>
                `;
            }).join('');
        })
        .catch(err => {
            console.error("History fetch error:", err);
            historyCont.innerHTML = '<p style="color: var(--error); padding: 10px;">Failed to load history.</p>';
        });
}

document.addEventListener('DOMContentLoaded', () => {
    const userArea = document.querySelector('.user-area-minimal');
    if (userArea) {
        userArea.addEventListener('click', () => {
            fetchMatchHistory();
        });
    }
});