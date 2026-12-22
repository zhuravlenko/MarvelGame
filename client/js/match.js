let gameSettings = {};
let loadedGameModes = {};
let timerInterval = null;
let myCurrentUserId = null;
let cardId = null
let isMatchFound = false;
let reconnectInterval = null;
let isAnimating = false;
let pendingPauseData = null;
let pendingGameOver = null;
const socket = io();
const tabChannel = new BroadcastChannel('marvel_game_tabs');

let totalMatchSeconds = 0;
let totalMatchInterval = null;
let lastEmojiTime = 0;
const EMOJI_COOLDOWN = 30000;

window.checkPendingEvents = function() {
    if (window.isAnimating) return;
    if (window.pendingPauseData) {
        showReconnectOverlay(window.pendingPauseData);
        window.pendingPauseData = null;
    }
    if (pendingGameOver) {
        handleGameOver(pendingGameOver);
        pendingGameOver = null;
    }
};

window.getColorForName = function (name) {
    return '#000';
};

socket.on('connect', () => { console.log('Successfull connection to server!'); });
socket.on('disconnect', () => {
    console.log('Connection to server lost.');
    if (sessionStorage.getItem('in_battle') === 'true') {
        const overlay = document.getElementById('reconnect-overlay');
        if (overlay) {
            const titleEl = overlay.querySelector('h1');
            const textEl = overlay.querySelector('p');
            const loader = overlay.querySelector('.loader');
            const timerDisplay = document.getElementById('reconnect-timer-display');
            if (titleEl) {
                titleEl.textContent = 'Connection lost';
                titleEl.style.color = '#e74c3c';
            }
            if (textEl) {
                textEl.innerHTML = 'Waiting for reconnect...';
            }
            if (timerDisplay) {
                timerDisplay.textContent = '';
            }
            if (loader) {
                loader.style.display = 'block';
            }
            if (reconnectInterval) {
                clearInterval(reconnectInterval);
                reconnectInterval = null;
            }
            overlay.style.display = 'flex';
        }
    }
});

function handlePlayCard() {
    if (!cardId)
        return alert("Pick a card before making a move!");
    socket.emit('play_card', { cardId: cardId });
    cardId = null;
    audioManager.playSFX('cardPlay');
}

function handleEndTurn() { socket.emit('end_turn'); }

function startSearch() {
    isMatchFound = false;
    document.getElementById('search-overlay').style.display = 'flex';
    socket.emit('search_game');
}

function stopSearch() {
    if (isMatchFound) return;
    document.getElementById('search-overlay').style.display = 'none';
    socket.emit('cancel_search');
}

socket.on('match_found', (data) => {
    if (typeof closeAllModals === 'function') closeAllModals();
    const isRefresh = sessionStorage.getItem('in_battle') === 'true' || data.isReconnect;
    sessionStorage.setItem('in_battle', 'true');
    sessionStorage.setItem('battle_started', 'true');
    localStorage.removeItem('bgm_marker');
    if (audioManager) audioManager.stopBGM();
    isMatchFound = true;
    gameSettings = data.settings;
    myCurrentUserId = data.myUserId;
    if (isRefresh) {
        switchToBattleUI(data);
    }
    else { runVersusAnimation(data); }

    if (data.players) {
        Object.keys(data.players).forEach(pid => {
            const isMe = (pid == myCurrentUserId);
            const avatarId = isMe ? 'my-avatar-battle' : 'opp-avatar-battle';
            const el = document.getElementById(avatarId);
            if (el) {
                const player = data.players[pid];
                const avatarUrl = (player.avatar && player.avatar !== 'default') ? player.avatar : null;
                if (!avatarUrl) {
                    el.style.backgroundImage = 'none';
                    el.style.backgroundColor = '#000';
                    el.textContent = player.nickname[0].toUpperCase();
                } else {
                    el.style.backgroundImage = `url("${avatarUrl}")`;
                    el.textContent = '';
                }
            }
        });
    }

});

function runVersusAnimation(data) {
    window.isAnimating = true;
    const myNick = document.getElementById('login').textContent;
    const oppNick = data.opponentStats.nickname;
    const rawMyAvaEl = document.getElementById('header-avatar');
    let rawMyAva = rawMyAvaEl ? rawMyAvaEl.style.backgroundImage.slice(5, -2).replace(/"/g, "") : '';
    let rawOppAva = data.opponentStats.avatar;
    let myAvatarUrl = (!rawMyAva || rawMyAva.includes('default')) ? null : rawMyAva;
    let oppAvatarUrl = (!rawOppAva || rawOppAva === 'default' || rawOppAva.includes('default')) ? null : (rawOppAva.startsWith('/') ? rawOppAva : '/avatars/' + rawOppAva);
    const vsOverlay = document.getElementById('versus-overlay');
    const userAvaEl = document.getElementById('vs-user-avatar');
    const enemyAvaEl = document.getElementById('vs-enemy-avatar');
    document.getElementById('vs-user-name').textContent = myNick;
    document.getElementById('vs-enemy-name').textContent = oppNick;
    if (myAvatarUrl) {
        userAvaEl.style.backgroundImage = `url("${myAvatarUrl}")`;
        userAvaEl.textContent = '';
        userAvaEl.style.backgroundColor = 'transparent';
    } else {
        userAvaEl.style.backgroundImage = 'none';
        userAvaEl.textContent = myNick[0].toUpperCase();
        userAvaEl.style.backgroundColor = window.getColorForName(myNick);
    }
    if (oppAvatarUrl) {
        enemyAvaEl.style.backgroundImage = `url("${oppAvatarUrl}")`;
        enemyAvaEl.textContent = '';
        enemyAvaEl.style.backgroundColor = 'transparent';
    } else {
        enemyAvaEl.style.backgroundImage = 'none';
        enemyAvaEl.textContent = oppNick[0].toUpperCase();
        enemyAvaEl.style.backgroundColor = window.getColorForName(oppNick);
    }
    document.getElementById('search-overlay').style.display = 'none';
    vsOverlay.style.display = 'block';
    vsOverlay.classList.remove('active');
    if (typeof audioManager !== 'undefined') {
        audioManager.playSFX('matchFound');
        audioManager.playSFX('versus');
    }
    setTimeout(() => {
        const flash = document.querySelector('.vs-flash');
        if (flash) flash.style.animation = 'quickFlash 0.5s ease-out forwards';
    }, 3500);
    setTimeout(() => {
        vsOverlay.classList.add('active');
    }, 3500);
    setTimeout(() => {
        const myData = { nick: myNick, url: myAvatarUrl };
        const oppData = { nick: oppNick, url: oppAvatarUrl };
        runCoinTossAnimation(data.turnUserId, myData, oppData, () => {
            vsOverlay.style.display = 'none';
            switchToBattleUI(data);
            window.isAnimating = false;
            window.checkPendingEvents();
        });
    }, 13000);
}

let matchTimerStartTimestamp = 0;
let matchTimerTimeout = null;

function startTotalMatchTimer(initialMs = 0) {
    if (typeof initialMs !== 'number' || isNaN(initialMs)) initialMs = 0;
    if (totalMatchInterval) clearInterval(totalMatchInterval);
    if (matchTimerTimeout) clearTimeout(matchTimerTimeout);
    matchTimerStartTimestamp = Date.now() - initialMs;

    const render = () => {
        const elapsedMs = Date.now() - matchTimerStartTimestamp;
        totalMatchSeconds = Math.floor(elapsedMs / 1000);
        const mins = Math.floor(totalMatchSeconds / 60);
        const secs = totalMatchSeconds % 60;
        const display = document.getElementById('total-match-time');
        if (display) {
            display.textContent = `${mins}:${secs < 10 ? '0' : ''}${secs}`;
        }
    };
    render();
    const msToNextSec = 1000 - ((Date.now() - matchTimerStartTimestamp) % 1000);
    matchTimerTimeout = setTimeout(() => {
        render();
        totalMatchInterval = setInterval(render, 1000);
    }, msToNextSec);
}

function switchToBattleUI(data) {
    const myNick = document.getElementById('login').textContent;
    const oppNick = data.opponentStats.nickname;

    const myAv = document.getElementById('my-avatar-battle');
    const oppAv = document.getElementById('opp-avatar-battle');

    const headerAvatar = document.getElementById('header-avatar');
    const headerBg = headerAvatar && headerAvatar.style.backgroundImage;
    let myAvatarUrl = null;
    if (headerBg && headerBg !== 'none') {
        myAvatarUrl = headerBg.slice(5, -2).replace(/"/g, "");
    } else if (data.myStats && data.myStats.avatar && data.myStats.avatar !== 'default') {
        myAvatarUrl = data.myStats.avatar;
    }

    let oppAvatarUrl = (data.opponentStats && data.opponentStats.avatar && data.opponentStats.avatar !== 'default')
        ? (data.opponentStats.avatar.startsWith('/') ? data.opponentStats.avatar : '/avatars/' + data.opponentStats.avatar)
        : null;

    const setUIvatar = (el, url, nickname) => {
        if (!el) return;
        if (!url || url.includes('default')) {
            el.style.backgroundImage = 'none';
            el.style.backgroundColor = '#000';
            el.textContent = nickname ? nickname[0].toUpperCase() : '';
        } else {
            el.style.backgroundImage = `url("${url}")`;
            el.textContent = '';
            el.style.backgroundColor = 'transparent';
        }
    };

    setUIvatar(myAv, myAvatarUrl, myNick);
    setUIvatar(oppAv, oppAvatarUrl, oppNick);

    startTotalMatchTimer(data.elapsedMatchMs || 0);

    document.getElementById('search-overlay').style.display = 'none';
    document.getElementById('versus-overlay').style.display = 'none';

    const header = document.querySelector('.main-header');
    const infoBox = document.querySelector('.comics-info-box');
    if (header) header.style.display = 'none';
    if (infoBox) infoBox.style.display = 'none';

    const heroScreen = document.querySelector('.hero-screen');
    if (heroScreen) {
        heroScreen.style.backgroundImage = 'none';
        heroScreen.style.backgroundColor = '#0a0a0a';
        heroScreen.style.display = 'block';
    }

    const battleCont = document.querySelector('.battle-container');
    if (battleCont) battleCont.style.display = 'flex';

    document.getElementById('opp-nick').textContent = oppNick;
    document.getElementById('opp-gold').textContent = `${data.opponentStats.gold || 0}`;
    document.getElementById('my-nick').textContent = myNick;
    document.getElementById('my-gold').textContent = `${data.myStats.gold || 1}`;
    updateHealthBar(data.myStats.hp, true);
    updateHealthBar(data.opponentStats.hp, false);

    renderMyHand(data.myHand);
    renderOpponentHand(data.opponentStats?.hand || data.opponentStats?.cardCount || data.settings?.cardsGivenPerRound || 5);    
    updateTurnUI(data.turnUserId == myCurrentUserId);
    const timeToStart = data.remainingTurnTime !== undefined ? data.remainingTurnTime : gameSettings.turnLimitSec;
    if (data.isMatchPaused) {
        document.getElementById('reconnect-overlay').style.display = 'flex';
        let waitTime = Math.floor(data.remainingDisconnectTime);
        const timerDisplay = document.getElementById('reconnect-timer-display');
        timerDisplay.textContent = waitTime;
        if (reconnectInterval) clearInterval(reconnectInterval);
        reconnectInterval = setInterval(() => {
            waitTime--;
            timerDisplay.textContent = waitTime;
            if (waitTime <= 0) { clearInterval(reconnectInterval); }
        }, 1000);
    }
    else if (data.isReconnect) {
        startResumeCountdown(timeToStart, data.isAnimating);
        const timerEl = document.getElementById('turn-timer');
        if (data.isAnimating) {
            timerEl.textContent = "...";
            timerEl.style.color = '#f1c40f';
        } else {
            timerEl.textContent = Math.floor(timeToStart + 0.5);
        }
    }
    else {
        startClientTimer(Math.floor(timeToStart));
    }
    if (audioManager) audioManager.playBGM('battle');
}

function renderMyHand(hand) {
    const myHandContainer = document.getElementById('my-hand');
    myHandContainer.innerHTML = '';
    hand.forEach(card => {
        const cardEl = document.createElement('div');
        cardEl.className = 'flip-card';
        cardEl.innerHTML = `
            <div class="flip-card-inner">
                <div class="flip-card-front" style="background-image: url('${card.image_path}')">
                    <div class="card-overlay">
                        <h3>${card.name}</h3>
                        <div class="card-stats">
                            <span>⚔️ ${card.attack} 🛡️ ${card.defense} ❤️ ${card.heal}</span>
                        </div>
                        <div style="font-size: 0.8em; color: white;">Cost: 💰 ${card.cost} <br> ID: ${card.id}</div>
                    </div>
                </div>
            </div>
        `;
        cardEl.addEventListener('click', () => {
            cardId = card.id;
            document.querySelectorAll('#my-hand .flip-card').forEach(c => c.style.transform = 'translateY(0)');
            cardEl.style.transform = 'translateY(-20px)';
        });
        myHandContainer.appendChild(cardEl);
    });
}

window.renderOpponentHand = function(handData) {
    const oppHandContainer = document.getElementById('opp-hand');
    if (!oppHandContainer) return;
    if (gameSettings.showEnemyCards && Array.isArray(handData)) {
        const currentSignature = handData.map(c => c.id).join(',');
        if (oppHandContainer.dataset.signature === currentSignature) return;
        oppHandContainer.dataset.signature = currentSignature;
        oppHandContainer.innerHTML = '';
        handData.forEach(card => {
            const cardEl = document.createElement('div');
            cardEl.className = 'flip-card';
            cardEl.style.cursor = 'default'; 
            const costColor = card.cost >= 40 ? '#f39c12' : card.cost >= 20 ? '#3498db' : '#aaa';
            const typeIcon = card.type == 'atk' ? '⚔️' : card.type == 'def' ? '🛡️' : '❤️';
            cardEl.innerHTML = `
                <div class="flip-card-inner">
                    <div class="flip-card-front" style="background-image:url('${card.image_path}')">
                        <div class="card-overlay">
                            <h3>${card.name}</h3>
                            <div class="card-stats">
                                ${card.attack > 0 ? `<span>⚔️ ${card.attack}</span>`: ''}
                                ${card.defense > 0 ? `<span>🛡️ ${card.defense}</span>`: ''}
                                ${card.heal > 0 ? `<span>❤️ ${card.heal}</span>`: ''}
                            </div>
                            <div style="font-size:0.6em;color:${costColor};font-weight:700;letter-spacing:1px;margin-top:3px">
                                ${typeIcon} COST: ${card.cost}💰
                            </div>
                        </div>
                    </div>
                </div>`;
            oppHandContainer.appendChild(cardEl);
        });
    } 
    else {
        const count = Array.isArray(handData) ? handData.length : (typeof handData === 'number' ? handData : gameSettings.cardsGivenPerRound || 5);
        
        const currentSignature = `hidden-${count}`;
        if (oppHandContainer.dataset.signature === currentSignature) return;

        oppHandContainer.dataset.signature = currentSignature;
        oppHandContainer.innerHTML = '';

        for (let i = 0; i < count; i++) {
            const cardBack = document.createElement('div');
            cardBack.className = 'card-back';
            oppHandContainer.appendChild(cardBack);
        }
    }
};
socket.on('update_hand', (newHand) => {
    cardId = null;
    renderMyHand(newHand);
});

socket.on('state_updated', (data) => {
    const myStats = data.playersStats[myCurrentUserId];
    const oppStats = Object.values(data.playersStats).find(p => p.nickname !== document.getElementById('login').textContent);
    if (typeof renderOpponentHand === 'function') renderOpponentHand(oppStats.hand);
    document.getElementById('my-gold').textContent = myStats.gold;
    document.getElementById('opp-gold').textContent = oppStats.gold;
    updateHealthBar(myStats.hp, true);
    updateHealthBar(oppStats.hp, false);
});

socket.on('error_message', (msg) => { alert(msg); });

function updateTurnUI(isMyTurn) {
    const controls = document.querySelector('.battle-controls');
    const myNickEl = document.getElementById('my-nick');
    const oppNickEl = document.getElementById('opp-nick');
    const timerTT = document.getElementById('turn-timer-tooltip');

    if (isMyTurn) {
        controls.style.opacity = '1';
        controls.style.pointerEvents = 'auto';
        myNickEl.style.color = '#2ecc71';
        oppNickEl.style.color = 'white';
        timerTT.textContent = "Your time left:";
        timerTT.style.color = "#f1c40f";
        if (oppNickEl.textContent.includes('🔴')) {
            oppNickEl.textContent = oppNickEl.textContent.replace(' 🔴 (Making moves in silence...)', '');
            oppNickEl.textContent = oppNickEl.textContent.replace(' 🔴 (Making moves in silnce...)', '');
        }
    }
    else {
        controls.style.opacity = '0.4';
        controls.style.pointerEvents = 'none';
        myNickEl.style.color = 'white';
        oppNickEl.style.color = '#e74c3c';
        timerTT.textContent = "Opponent's time left:";
        timerTT.style.color = "white";
        if (!oppNickEl.textContent.includes('🔴')) {
            oppNickEl.textContent += " 🔴 (Making moves in silence...)";
        }
    }
}

socket.on('turn_changed', (data) => {
    const myStats = data.playersStats[myCurrentUserId];
    const oppStats = Object.values(data.playersStats).find(p => p.nickname !== document.getElementById('login').textContent);
    if (typeof renderOpponentHand === 'function') { renderOpponentHand(oppStats.hand || oppStats.cardCount); }
    document.getElementById('my-gold').textContent = `${myStats.gold}`;
    document.getElementById('opp-gold').textContent = `${oppStats.gold}`;
    updateHealthBar(myStats.hp, true);
    updateHealthBar(oppStats.hp, false);
    updateTurnUI(data.turnUserId == myCurrentUserId);
    if (data.isAnimating) {
        if (timerInterval) clearInterval(timerInterval);
        const timerEl = document.getElementById('turn-timer');
        if (timerEl) {
            timerEl.textContent = "...";
            timerEl.style.color = '#f1c40f';
        }
    } else {
        startClientTimer(gameSettings.turnLimitSec);
    }
});

socket.on('game_over', (data) => {
    if (window.isAnimating) {
        pendingGameOver = data;
    } else {
        handleGameOver(data);
    }
});

function handleGameOver(data) {
    clearInterval(totalMatchInterval);
    sessionStorage.removeItem('in_battle');
    const roundEl = document.getElementById('round-indicator');
    if (roundEl) roundEl.style.display = 'none';

    document.querySelector('.main-header').style.display = '';
    const heroScreen = document.querySelector('.hero-screen');
    heroScreen.style.backgroundImage = '';
    heroScreen.style.backgroundColor = '';
    heroScreen.style.display = '';
    document.querySelector('.comics-info-box').style.display = '';
    document.querySelector('.battle-container').style.display = 'none';
    document.getElementById('reconnect-overlay').style.display = 'none';
    renderMatchResult(data.winner);
    if (typeof fetchUserData == 'function')
        fetchUserData();
}

socket.on('match_paused', (data) => {
    if (window.isAnimating) { window.pendingPauseData = data; }
    else { showReconnectOverlay(data); }
});

socket.on('match_resumed', (data) => {
    window.pendingPauseData = null;
    if (window.isAnimating) return;
    if (reconnectInterval) clearInterval(reconnectInterval);
    const safeRemaining = (data && data.remainingTime !== undefined) ? data.remainingTime : gameSettings.turnLimitSec;
    startResumeCountdown(safeRemaining, data.isAnimating);
    if (data && typeof data.elapsedMatchMs === 'number') {
        startTotalMatchTimer(data.elapsedMatchMs);
    }
});

tabChannel.onmessage = (event) => {
    if (event.data === 'new_tab_opened') {
        console.log('[Security] Another tab took over. Disconnecting.');
        socket.disconnect();
        renderKickedOutScreen();
    }
};

tabChannel.postMessage('new_tab_opened');

socket.on('kicked_out', () => {
    alert('Someone logged in using this account on other tab or device. You are disconnected.');
    renderKickedOutScreen();
});

function renderKickedOutScreen() {
    document.body.innerHTML = `
        <div class="disconnect-screen">
            <h1>Connection lost 🔌</h1>
            <p>You opened the game in a different tab or device. This tab is now inactive.</p>
            <div class="btn-wrapper">
                <a href="/login" class="btn cancel-btn" style="display: block; text-decoration: none;">Back to login screen</a>
            </div>
        </div>
    `;
}

function renderMatchResult(winner) {
    const titleEl = document.getElementById('game-over-title');
    const textEl = document.getElementById('game-over-text');
    if (String(winner) === String(myCurrentUserId)) {
        audioManager.playSFX('victory');
        titleEl.textContent = "VICTORY🏆";
        titleEl.style.color = "#2ecc71";
        textEl.textContent = "You won!";
    }
    else if (winner === null) {
        titleEl.textContent = "DRAW 🤝";
        titleEl.style.color = "#f1c40f";
        textEl.textContent = "Both died, there are no winners.";
    }
    else {
        audioManager.playSFX('defeat');
        titleEl.textContent = "DEFEAT💀";
        titleEl.style.color = "#e74c3c";
        textEl.textContent = "You lost.";
    }
    audioManager.playBGM('lobby');
    document.getElementById('modal-backdrop').style.display = 'block';
    document.getElementById('game-over-modal').style.display = 'block';
}


function startClientTimer(seconds) {
    if (timerInterval) clearInterval(timerInterval);
    let timeLeft = seconds;
    const timerEl = document.getElementById('turn-timer');
    timerEl.textContent = timeLeft;
    timerEl.style.color = '#f1c40f';
    timerInterval = setInterval(() => {
        timeLeft--;
        timerEl.textContent = timeLeft;
        if (timeLeft <= 5) timerEl.style.color = '#e74c3c';
        if (timeLeft <= 0) {
            clearInterval(timerInterval);
        }
    }, 1000);
}

function startResumeCountdown(remainingTime, isAnimating = false) {
    if (window.readyInterval) clearInterval(window.readyInterval);
    const overlay = document.getElementById('reconnect-overlay');
    const titleEl = overlay.querySelector('h1');
    const textEl = overlay.querySelector('p');
    const loader = overlay.querySelector('.loader');
    overlay.style.display = 'flex';
    titleEl.textContent = "Get Ready!";
    titleEl.style.color = "#2ecc71";
    loader.style.display = 'none';
    let readyTime = 3;
    textEl.innerHTML = `Resuming in: <span id="ready-timer-display" style="color: #2ecc71; font-weight: bold; font-size: 2em;">${readyTime}</span>s`;
    const readyDisplay = document.getElementById('ready-timer-display');
    if (isAnimating) {
        const timerEl = document.getElementById('turn-timer');
        if (timerEl) {
            timerEl.textContent = "...";
            timerEl.style.color = '#f1c40f';
        }
    }
    window.readyInterval = setInterval(() => {
        readyTime--;
        if (readyDisplay) readyDisplay.textContent = readyTime;
        if (readyTime <= 0) {
            clearInterval(window.readyInterval);
            overlay.style.display = 'none';
            if (!isAnimating) {
                let safeTime = typeof remainingTime === 'number' && !isNaN(remainingTime) ? remainingTime : gameSettings.turnLimitSec;
                startClientTimer(Math.floor(safeTime));
            }

            titleEl.textContent = "Opponent disconnected";
            titleEl.style.color = "#e74c3c";
            loader.style.display = "block";
            textEl.innerHTML = `Waiting for reconnection: <span id="reconnect-timer-display" style="color: #f1c40f; font-weight: bold; font-size: 1.5em;">15</span>s`;
        }
    }, 1000);
}
socket.on('round_start', (data) => {
    if (sessionStorage.getItem('in_battle') != 'true')
        return;

    const roundEl = document.getElementById('round-indicator');
    roundEl.textContent = `ROUND ${data.round}`;
    roundEl.style.display = 'block';
    setTimeout(() => {
        roundEl.style.display = 'none';
    }, 3000);
});

socket.on('available_game_modes', (modes) => {
    loadedGameModes = modes;
    const select = document.getElementById('lobby-preset');
    if (select) {
        select.innerHTML = '';
        Object.keys(modes).forEach(modeName => {
            const option = document.createElement('option');
            option.value = modeName;
            option.textContent = modeName.replace(/([A-Z])/g, ' $1').trim().toUpperCase();
            select.appendChild(option);
        });
        applyLobbyPreset();
    }
});

function applyLobbyPreset() {
    const modeName = document.getElementById('lobby-preset').value;
    const mode = loadedGameModes[modeName];
    if (!mode) return;
    document.getElementById('c-startingHP').value = mode.startingHP;
    document.getElementById('c-maxHP').value = mode.maxHP;
    document.getElementById('c-startingGold').value = mode.startingGold;
    document.getElementById('c-maxGold').value = mode.maxGold;
    document.getElementById('c-goldPerTurn').value = mode.goldPerTurn;
    document.getElementById('c-goldPerRound').value = mode.goldPerRound;
    document.getElementById('c-maxCardsPlayedPerRound').value = mode.maxCardsPlayedPerRound;
    document.getElementById('c-maxTurnsPerRound').value = mode.maxTurnsPerRound;
    document.getElementById('c-turnLimitSec').value = mode.turnLimitSec;
    document.getElementById('c-type-atk').value = mode.cardsTypeDistrib.atk;
    document.getElementById('c-type-heal').value = mode.cardsTypeDistrib.heal;
    document.getElementById('c-type-def').value = mode.cardsTypeDistrib.def;
    document.getElementById('c-chance-common').value = mode.cardsChanceDistrib.common;
    document.getElementById('c-chance-rare').value = mode.cardsChanceDistrib.rare;
    document.getElementById('c-chance-epic').value = mode.cardsChanceDistrib.epic;
    document.getElementById('c-canBeDraw').checked = mode.canBeDraw;
    document.getElementById('c-reviveByHeal').checked = mode.reviveByHeal;
    document.getElementById('c-showEnemyCards').checked = mode.showEnemyCards;
}

function showReconnectOverlay(data) {
    if (timerInterval) clearInterval(timerInterval);
    if (totalMatchInterval) { clearInterval(totalMatchInterval); totalMatchInterval = null; }
    if (matchTimerTimeout) { clearTimeout(matchTimerTimeout); matchTimerTimeout = null; }
    if (data && typeof data.elapsedMatchMs === 'number') {
        const elapsed = Math.floor(data.elapsedMatchMs / 1000);
        totalMatchSeconds = elapsed;
        const display = document.getElementById('total-match-time');
        if (display) {
            const mins = Math.floor(elapsed / 60);
            const secs = elapsed % 60;
            display.textContent = `${mins}:${secs < 10 ? '0' : ''}${secs}`;
        }
    }
    const overlay = document.getElementById('reconnect-overlay');
    if (!overlay) return;
    overlay.style.display = 'flex';
    let waitTime = data && data.remainingDisconnectTime ? Math.floor(data.remainingDisconnectTime) : 15;
    const timerDisplay = document.getElementById('reconnect-timer-display');
    if (timerDisplay) timerDisplay.textContent = waitTime;
    if (reconnectInterval) clearInterval(reconnectInterval);
    reconnectInterval = setInterval(() => {
        waitTime--;
        if (timerDisplay) timerDisplay.textContent = waitTime;
        if (waitTime <= 0) { clearInterval(reconnectInterval); }
    }, 1000);
}

function toggleRandomMode() {
    const isRandom = document.getElementById('c-allRandom').checked;
    document.getElementById('standard-distrib').style.display = isRandom ? 'none' : 'grid';
    document.getElementById('random-distrib').style.display = isRandom ? 'block' : 'none';
}

function createCustomLobby() {
    let typeDistrib = {};
    const isRandom = document.getElementById('c-allRandom')?.checked;
    if (isRandom) {
        typeDistrib = { random: parseInt(document.getElementById('c-type-random').value) || 5 };
    } 
    else {
        typeDistrib = {
            atk: parseInt(document.getElementById('c-type-atk').value) || 0,
            heal: parseInt(document.getElementById('c-type-heal').value) || 0,
            def: parseInt(document.getElementById('c-type-def').value) || 0
        };
    }
    const settings = {
        startingHP: parseInt(document.getElementById('c-startingHP').value),
        maxHP: parseInt(document.getElementById('c-maxHP').value),
        startingGold: parseInt(document.getElementById('c-startingGold').value),
        maxGold: parseInt(document.getElementById('c-maxGold').value),
        goldPerTurn: parseInt(document.getElementById('c-goldPerTurn').value),
        goldPerRound: parseInt(document.getElementById('c-goldPerRound').value),
        maxCardsPlayedPerRound: parseInt(document.getElementById('c-maxCardsPlayedPerRound').value),
        maxTurnsPerRound: parseInt(document.getElementById('c-maxTurnsPerRound').value),
        turnLimitSec: parseInt(document.getElementById('c-turnLimitSec').value),
        cardsTypeDistrib: typeDistrib,
        cardsChanceDistrib: {
            common: parseInt(document.getElementById('c-chance-common').value),
            rare: parseInt(document.getElementById('c-chance-rare').value),
            epic: parseInt(document.getElementById('c-chance-epic').value)
        },
        canBeDraw: document.getElementById('c-canBeDraw').checked,
        reviveByHeal: document.getElementById('c-reviveByHeal').checked,
        showEnemyCards: document.getElementById('c-showEnemyCards').checked
    };

    socket.emit('create_private_lobby', settings);
}

socket.on('lobby_created', (data) => {
    document.getElementById('lobby-code-display').textContent = data.code;
    if (typeof closeAllModals === 'function') closeAllModals();
    document.getElementById('host-waiting-modal').style.display = 'block';
    document.getElementById('modal-backdrop').style.display = 'block';
});

socket.on('cards_clash', (clashData) => {
    const myId = myCurrentUserId;
    const cardsMap = clashData.cards;
    const oppId = Object.keys(cardsMap).find(id => id != myId);

    const myCards = cardsMap[myId] || [];
    const oppCards = cardsMap[oppId] || [];

    runClashSequence(myCards, oppCards, clashData.starter);
});

function joinCustomLobby() {
    const code = document.getElementById('join-code-input').value.trim();
    if (code.length !== 5) {
        return alert("Please enter a valid 5-character code.");
    }
    socket.emit('join_private_lobby', { code: code });
}

function cancelCustomLobby(fromBackdrop = false) {
    socket.emit('cancel_private_lobby');
    if (!fromBackdrop && typeof closeAllModals === 'function') {
        closeAllModals();
    }
}

socket.on('player_action_visual', (data) => {
    if (data.action === 'gold') {
        runGoldAnimation(data.playerId);
    }
});

function runGoldAnimation(pid) {
    const isMe = (pid == myCurrentUserId);
    const targetSide = isMe ? '.player-info.me' : '.player-info.opponent';
    const anchor = document.querySelector(targetSide);

    if (!anchor) return;

    const gold = document.createElement('div');
    gold.className = 'gold-react-emoji';
    gold.textContent = '💰';

    const rect = anchor.getBoundingClientRect();
    gold.style.left = (rect.left + rect.width / 2) + 'px';
    gold.style.top = (isMe ? rect.top - 60 : rect.bottom + 20) + 'px';

    document.body.appendChild(gold);

    if (typeof audioManager !== 'undefined') audioManager.playSFX('gold');
    setTimeout(() => gold.remove(), 1200);
}

function updateHealthBar(currentHp, isMe) {
    const hpSpan = document.getElementById(isMe ? 'my-hp' : 'opp-hp');
    const hpFill = document.getElementById(isMe ? 'my-hp-fill' : 'opp-hp-fill');
    const maxHpValue = gameSettings.maxHP || gameSettings.startingHP || 30;
    if (hpSpan) { hpSpan.textContent = `${currentHp} / ${maxHpValue}`;  }
    if (hpFill) {
        let percentage = (currentHp / maxHpValue) * 100;
        percentage = Math.min(Math.max(percentage, 0), 100);
        hpFill.style.width = percentage + '%';
        if (percentage <= 30) {
            hpFill.style.background = 'linear-gradient(90deg, #e74c3c, #8b0000)'; 
        } else {
            hpFill.style.background = 'linear-gradient(90deg, #2ecc71, #27ae60)'; 
        }
    }
}

window.sendEmoji = function (type) {
    const now = Date.now();
    if (now - lastEmojiTime < EMOJI_COOLDOWN) {
        const timeLeft = Math.ceil((EMOJI_COOLDOWN - (now - lastEmojiTime)) / 1000);
        console.warn(`Emoji on cooldown: ${timeLeft}s`);
        return;
    }

    lastEmojiTime = now;
    socket.emit('send_emoji', type);
    toggleEmojiMenu();
};

socket.on('receive_emoji', (data) => {
    const isMe = (String(data.playerId) === String(myCurrentUserId));
    showEmojiOnBattlefield(isMe, data.type);
});

window.showEmojiOnBattlefield = function (isMe, type) {
    const targetId = isMe ? 'my-avatar-battle' : 'opp-avatar-battle';
    const container = document.getElementById(targetId)?.parentElement;
    if (!container) return;

    const emojiMap = {
        like: '👍', laugh: '😂', applause: '👏',
        cry: '😭', kiss: '😘', clown: '🤡', angry: '😡'
    };

    const emojiEl = document.createElement('div');
    emojiEl.className = 'emoji-display';

    if (!isMe) {
        emojiEl.style.top = '120px';
    }

    emojiEl.textContent = emojiMap[type] || '❓';
    container.appendChild(emojiEl);

    if (typeof audioManager !== 'undefined') {
        audioManager.playSFX(`emoji_${type}`);
    }

    setTimeout(() => {
        emojiEl.style.opacity = '0';
        emojiEl.style.transition = 'opacity 0.5s';
        setTimeout(() => emojiEl.remove(), 500);
    }, 5000);
};

window.toggleEmojiMenu = function () {
    const menu = document.getElementById('emoji-menu');
    const isVisible = menu.style.display === 'flex';
    menu.style.display = isVisible ? 'none' : 'flex';

    if (!isVisible) {
        const now = Date.now();
        const options = menu.querySelectorAll('.emoji-option');
        const onCooldown = (now - lastEmojiTime < EMOJI_COOLDOWN);
        options.forEach(opt => opt.classList.toggle('disabled', onCooldown));
    }
};

const allRandomCheckbox = document.getElementById('c-allRandom');
if (allRandomCheckbox) {
    allRandomCheckbox.addEventListener('change', (e) => {
        const isRandom = e.target.checked;
        document.getElementById('standard-distrib').style.display = isRandom ? 'none' : 'grid';
        document.getElementById('random-distrib').style.display = isRandom ? 'block' : 'none';
    });
}
