function spawnFloatText(text, type, targetElementId) {
    const target = document.getElementById(targetElementId);
    if (!target) 
        return;

    const rect = target.getBoundingClientRect();
    const el = document.createElement('div');

    el.className = `damage-float ${type}`;
    el.textContent = text;
    el.style.left = (rect.left + rect.width / 2 - 20 + (Math.random() * 30 - 15)) + 'px';
    el.style.top = (rect.top - 8) + 'px';
    document.body.appendChild(el);
    el.addEventListener('animationend', () => el.remove());
}

function flashStat(spanId) {
    const el = document.getElementById(spanId);
    if (!el) return;
    el.classList.remove('stat-flash');
    void el.offsetWidth;
    el.classList.add('stat-flash');
    el.addEventListener('animationend', () => el.classList.remove('stat-flash'), { once: true });
}

window.renderMyHand = function(hand) {
    const container = document.getElementById('my-hand');
    container.innerHTML = '';
 
    hand.forEach(card => {
        const cardEl = document.createElement('div');
        cardEl.className = 'flip-card';
        cardEl.dataset.cost = card.cost;
        cardEl.dataset.cardId = card.id;
 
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
 
        cardEl.addEventListener('click', () => {
            document.querySelectorAll('#my-hand .flip-card').forEach(c => {
                c.classList.remove('selected');
                c.style.transform = '';
            });
            cardEl.classList.add('selected');
            cardId = card.id;
            if (typeof audioManager != 'undefined') 
                audioManager.playSFX('cardFlip');
        });
 
        container.appendChild(cardEl);
    });
};

setTimeout(() => {
    window.handlePlayCard = function() {
        if (!cardId) 
            return alert("Pick a card before making a move!");

        const selectedCard = document.querySelector('#my-hand .flip-card.selected');
        if (selectedCard) {
            const myGold = parseInt(document.getElementById('my-gold').textContent) || 0;
            const cardCost = parseInt(selectedCard.dataset.cost) || 0;

            if (cardCost > myGold) {
                selectedCard.classList.remove('insufficient-gold');
                void selectedCard.offsetWidth;
                selectedCard.classList.add('insufficient-gold');
                setTimeout(() => selectedCard.classList.remove('insufficient-gold'), 500);

                const goldStat = document.getElementById('my-gold')?.closest('.stat.gold');
                if (goldStat) {
                    goldStat.classList.remove('gold-insufficient-flash');
                    void goldStat.offsetWidth;
                    goldStat.classList.add('gold-insufficient-flash');
                    setTimeout(() => goldStat.classList.remove('gold-insufficient-flash'), 600);
                }

                if (typeof audioManager !== 'undefined') audioManager.playSFX('error');
                return;
            }
        }

        if (selectedCard) {
            selectedCard.style.transition = 'all 0.3s cubic-bezier(0.55, 0, 1, 0.45)';
            selectedCard.style.transform = 'translateY(-110px) scale(0.5) rotate(8deg)';
            selectedCard.style.opacity = '0';
        }

        socket.emit('play_card', { cardId: cardId });
        cardId = null;
        if (typeof audioManager != 'undefined')
            audioManager.playSFX('cardPlay');
    };
}, 0);

window.startClientTimer = function(seconds) {
    if (timerInterval) 
        clearInterval(timerInterval);

    let timeLeft = seconds;
    const timerEl = document.getElementById('turn-timer');

    timerEl.textContent = timeLeft;
    timerEl.classList.remove('danger');
 
    timerInterval = setInterval(() => {
        timeLeft--;
        timerEl.textContent = timeLeft;
        
        if (timeLeft <= 5) 
            timerEl.classList.add('danger');
        if (timeLeft <= 0) 
            clearInterval(timerInterval);
    }, 1000);
};

function watchStatElement(spanId) {
    const el = document.getElementById(spanId);
    if (!el) 
        return;
    
    const observer = new MutationObserver(() => flashStat(spanId));
    observer.observe(el, { childList: true, characterData: true, subtree: true });
}
 
window.runClashAnimation = function(myCard, oppCard, starterId) {
    window.isAnimating = true;
    let overlay = document.getElementById('clash-overlay');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'clash-overlay';
        overlay.className = 'clash-overlay';
        document.body.appendChild(overlay);
    }

    const sounds = { atk: 'attack', def: 'defense', heal: 'heal', gold: 'gold' };
    
    const renderStats = (c) => {
        if (c.type === 'gold') return `💰 +15`;
        return `
            ${c.attack > 0 ? `<span>⚔️ ${c.attack}</span>` : ''}
            ${c.defense > 0 ? `<span>🛡️ ${c.defense}</span>` : ''}
            ${c.heal > 0 ? `<span>❤️ ${c.heal}</span>` : ''}
        `;
    };

    const isMeStarter = (String(starterId) === String(myCurrentUserId));
    const firstCard = isMeStarter ? myCard : oppCard;
    const secondCard = isMeStarter ? oppCard : myCard;
    const firstLabel = isMeStarter ? "YOU" : "ENEMY";
    const secondLabel = isMeStarter ? "ENEMY" : "YOU";

    const dmgTo = (self, opp) => Math.max(0, (opp.attack || 0) - (self.defense || 0));
    const firstDmg = firstCard.type === 'gold' ? 0 : dmgTo(firstCard, secondCard);
    const secondDmg = secondCard.type === 'gold' ? 0 : dmgTo(secondCard, firstCard);
    const firstHeal = firstCard.type === 'gold' ? 0 : (firstCard.heal || 0);
    const secondHeal = secondCard.type === 'gold' ? 0 : (secondCard.heal || 0);

    const fxLayer = (dmg, heal) => `
        <div class="clash-fx">
            ${dmg > 0 ? `<div class="fx-num dmg">-${dmg}</div>` : ''}
            ${heal > 0 ? `<div class="fx-num heal">+${heal}</div>` : ''}
        </div>
    `;

    overlay.innerHTML = `
        <div class="clash-stage">
            <div class="clash-side left" id="clash-first">
                <div class="clash-label">${firstLabel}</div>
                <div class="clash-card-wrap ${firstCard.type === 'gold' ? 'gold-card-visual' : ''}">
                    ${firstCard.type === 'gold' ? '<div class="gold-icon-large">💰</div>' : `<div class="flip-card-front" style="background-image:url('${firstCard.image_path}')"></div>`}
                </div>
                <div class="clash-stat-bubble stats-all">${renderStats(firstCard)}</div>
                ${fxLayer(firstDmg, firstHeal)}
            </div>

            <div class="clash-vs" id="clash-vs-text" style="opacity: 0; transition: opacity 0.5s;">VS</div>

            <div class="clash-side right" id="clash-second">
                <div class="clash-label">${secondLabel}</div>
                <div class="clash-card-wrap ${secondCard.type === 'gold' ? 'gold-card-visual' : ''}">
                    ${secondCard.type === 'gold' ? '<div class="gold-icon-large">💰</div>' : `<div class="flip-card-front" style="background-image:url('${secondCard.image_path}')"></div>`}
                </div>
                <div class="clash-stat-bubble stats-all" style="border-color: #3498db;">${renderStats(secondCard)}</div>
                ${fxLayer(secondDmg, secondHeal)}
            </div>
        </div>
    `;

    overlay.style.display = 'flex';

    setTimeout(() => {
        const el = document.getElementById('clash-first');
        if (el) el.classList.add('visible');
        if (typeof audioManager !== 'undefined') audioManager.playSFX(sounds[firstCard.type]);
    }, 100);

    setTimeout(() => {
        const vs = document.getElementById('clash-vs-text');
        const sc = document.getElementById('clash-second');
        if (vs) vs.style.opacity = '1';
        if (sc) sc.classList.add('visible');
        if (typeof audioManager !== 'undefined') audioManager.playSFX(sounds[secondCard.type]);
    }, 1500);

    setTimeout(() => {
        overlay.querySelectorAll('.clash-fx').forEach(fx => fx.classList.add('reveal'));
        const anyDmg = firstDmg > 0 || secondDmg > 0;
        const anyHeal = firstHeal > 0 || secondHeal > 0;
        if (anyDmg && typeof audioManager !== 'undefined') audioManager.playSFX('attack');
        if (anyHeal) setTimeout(() => {
            if (typeof audioManager !== 'undefined') audioManager.playSFX('heal');
        }, 450);
    }, 2500);

    setTimeout(() => {
        overlay.style.display = 'none';
        overlay.innerHTML = '';
        window.isAnimating = false;
        if(typeof window.checkPendingEvents === 'function') window.checkPendingEvents();
    }, 5500);
};

window.runClashSequence = async function(myCards, oppCards, starterId) {
    window.isAnimating = true;
    const maxLength = Math.max(myCards.length, oppCards.length);
    const dummyCard = { type: 'empty', name: 'No Card Played', attack: 0, defense: 0, heal: 0 };

    let mySeq = [...myCards];
    let oppSeq = [...oppCards];
    while (mySeq.length < maxLength) mySeq.push(dummyCard);
    while (oppSeq.length < maxLength) oppSeq.push(dummyCard);
    if (maxLength === 0) {
        mySeq.push(dummyCard);
        oppSeq.push(dummyCard);
    }
    for (let i = 0; i < mySeq.length; i++) {
        await new Promise(resolve => {
            const myCard = mySeq[i];
            const oppCard = oppSeq[i];
            
            let overlay = document.getElementById('clash-overlay');
            if (!overlay) {
                overlay = document.createElement('div');
                overlay.id = 'clash-overlay';
                overlay.className = 'clash-overlay';
                document.body.appendChild(overlay);
            }

            const sounds = { atk: 'attack', def: 'defense', heal: 'heal', gold: 'gold' }; 
            
            const renderStats = (c) => {
                if (c.type === 'gold') return `💰 +15`;
                if (c.type === 'empty') return `<span>⚔️ 0</span> <span>🛡️ 0</span> <span>❤️ 0</span>`;
                return `
                    ${c.attack > 0 ? `<span>⚔️ ${c.attack}</span>` : ''}
                    ${c.defense > 0 ? `<span>🛡️ ${c.defense}</span>` : ''}
                    ${c.heal > 0 ? `<span>❤️ ${c.heal}</span>` : ''}
                `;
            };

            const isMeStarter = (String(starterId) === String(myCurrentUserId));
            const firstCard = isMeStarter ? myCard : oppCard;
            const secondCard = isMeStarter ? oppCard : myCard;
            const firstLabel = isMeStarter ? "YOU" : "ENEMY";
            const secondLabel = isMeStarter ? "ENEMY" : "YOU";
            const getAtk = (c) => (c && c.type !== 'gold' && c.type !== 'empty') ? (Number(c.attack) || 0) : 0;
            const getDef = (c) => (c && c.type !== 'gold' && c.type !== 'empty') ? (Number(c.defense) || 0) : 0;
            const getHeal = (c) => (c && c.type !== 'gold' && c.type !== 'empty') ? (Number(c.heal) || 0) : 0;
            const firstDmg = Math.max(0, getAtk(secondCard) - getDef(firstCard));
            const secondDmg = Math.max(0, getAtk(firstCard) - getDef(secondCard));

            const firstHeal = getHeal(firstCard);
            const secondHeal = getHeal(secondCard);
            const fxLayer = (dmg, heal) => `
                <div class="clash-fx">
                    ${dmg > 0 ? `<div class="fx-num dmg">-${dmg}</div>` : ''}
                    ${heal > 0 ? `<div class="fx-num heal">+${heal}</div>` : ''}
                </div>
            `;
            const getVisual = (c) => {
                if (c.type === 'gold') return '<div class="gold-icon-large">💰</div>';
                if (c.type === 'empty') return `<div style="display:flex; flex-direction:column; justify-content:center; align-items:center; height:100%; width:100%; background:rgba(20,20,20,0.8); border-radius:15px; border:2px dashed #555; color:#777; font-family:'Orbitron', sans-serif; font-size:1.1rem; text-align:center; padding:10px;">NO CARD<br>PLAYED</div>`;
                return `<div class="flip-card-front" style="background-image:url('${c.image_path}')"></div>`;
            };

            overlay.innerHTML = `
                <div class="clash-stage">
                    <div class="clash-side left" id="clash-first">
                        <div class="clash-label">${firstLabel}</div>
                        <div class="clash-card-wrap ${firstCard.type === 'gold' ? 'gold-card-visual' : ''}" style="${firstCard.type === 'empty' ? 'box-shadow:none;' : ''}">
                            ${getVisual(firstCard)}
                        </div>
                        <div class="clash-stat-bubble stats-all" style="${firstCard.type === 'empty' ? 'border-color:#555;' : ''}">${renderStats(firstCard)}</div>
                        ${fxLayer(firstDmg, firstHeal)}
                    </div>

                    <div class="clash-vs" id="clash-vs-text" style="opacity: 0; transition: opacity 0.5s;">VS</div>

                    <div class="clash-side right" id="clash-second">
                        <div class="clash-label">${secondLabel}</div>
                        <div class="clash-card-wrap ${secondCard.type === 'gold' ? 'gold-card-visual' : ''}" style="${secondCard.type === 'empty' ? 'box-shadow:none;' : ''}">
                            ${getVisual(secondCard)}
                        </div>
                        <div class="clash-stat-bubble stats-all" style="border-color: ${secondCard.type === 'empty' ? '#555' : '#3498db'};">${renderStats(secondCard)}</div>
                        ${fxLayer(secondDmg, secondHeal)}
                    </div>
                </div>
            `;

            overlay.style.display = 'flex';
            setTimeout(() => {
                const el = document.getElementById('clash-first');
                if (el) el.classList.add('visible');
                if (typeof audioManager !== 'undefined' && sounds[firstCard.type]) audioManager.playSFX(sounds[firstCard.type]);
            }, 100);

            setTimeout(() => {
                const vs = document.getElementById('clash-vs-text');
                const sc = document.getElementById('clash-second');
                if (vs) vs.style.opacity = '1';
                if (sc) sc.classList.add('visible');
                if (typeof audioManager !== 'undefined' && sounds[secondCard.type]) audioManager.playSFX(sounds[secondCard.type]);
            }, 1200);

            setTimeout(() => {
                overlay.querySelectorAll('.clash-fx').forEach(fx => fx.classList.add('reveal'));
                const anyDmg = firstDmg > 0 || secondDmg > 0;
                const anyHeal = firstHeal > 0 || secondHeal > 0;
                if (anyDmg && typeof audioManager !== 'undefined') audioManager.playSFX('attack');
                if (anyHeal) setTimeout(() => {
                    if (typeof audioManager !== 'undefined') audioManager.playSFX('heal');
                }, 400);
            }, 2200);
            setTimeout(() => {
                overlay.innerHTML = ''; 
                resolve(); 
            }, 4000);
        });
    }
    const finalOverlay = document.getElementById('clash-overlay');
    if (finalOverlay) finalOverlay.style.display = 'none';

    window.isAnimating = false;
    if(typeof window.checkPendingEvents === 'function') window.checkPendingEvents();
};



window.runCoinTossAnimation = function(starterId, myData, oppData, callback) {
    const overlay = document.getElementById('coin-toss-overlay');
    const coin = document.getElementById('coin');
    const coinFront = document.getElementById('coin-front');
    const coinBack = document.getElementById('coin-back');
    const resultText = document.getElementById('toss-result');
    const isMeFirst = (String(starterId) === String(myCurrentUserId));
    if (myData.url) {
        coinFront.style.backgroundImage = `url("${myData.url}")`;
        coinFront.textContent = '';
        coinFront.style.backgroundColor = 'transparent';
    } else {
        coinFront.style.backgroundImage = 'none';
        coinFront.textContent = myData.nick[0].toUpperCase();
        coinFront.style.backgroundColor = window.getColorForName(myData.nick);
    }
    if (oppData.url) {
        coinBack.style.backgroundImage = `url("${oppData.url}")`;
        coinBack.textContent = '';
        coinBack.style.backgroundColor = 'transparent';
    } else {
        coinBack.style.backgroundImage = 'none';
        coinBack.textContent = oppData.nick[0].toUpperCase();
        coinBack.style.backgroundColor = window.getColorForName(oppData.nick);
    }

    overlay.style.display = 'flex';
    coin.style.animation = isMeFirst ? 'spin-to-front 3s forwards' : 'spin-to-back 3s forwards';
    
    if (typeof audioManager !== 'undefined') audioManager.playSFX('gold'); 

    setTimeout(() => {
        resultText.textContent = isMeFirst ? "YOU GO FIRST!" : "ENEMY GOES FIRST!";
        resultText.classList.add('visible');
    }, 3000);

    setTimeout(() => {
        overlay.style.display = 'none';
        resultText.classList.remove('visible');
        coin.style.animation = '';
        if (callback) callback();
    }, 5000);
};

document.addEventListener('DOMContentLoaded', () => {
    watchStatElement('my-hp');
    watchStatElement('my-gold');
    watchStatElement('opp-hp');
    watchStatElement('opp-gold');
});