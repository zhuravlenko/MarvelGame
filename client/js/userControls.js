const bgmSlider = document.getElementById('bgm-volume');
const sfxSlider = document.getElementById('sfx-volume');
let isClosingModals = false;
let isGlobalMuted = localStorage.getItem('marvel_muted') === '1'; // єдине оголошення

document.addEventListener('click', (e) => {
    if (e.target.closest('button') || e.target.classList.contains('btn-info-nav')) {
        audioManager.playSFX('click');
    }
});

if (bgmSlider) {
    const savedBGM = localStorage.getItem('marvel_bgm_vol') || 30;
    bgmSlider.value = savedBGM;
    if (!isGlobalMuted) 
        audioManager.setBGMVolume(savedBGM);

    const bgmValueEl = document.getElementById('bgm-value');
    if (bgmValueEl) 
        bgmValueEl.textContent = savedBGM + '%';

    bgmSlider.addEventListener('input', (e) => {
        const bgmValueEl = document.getElementById('bgm-value');
        if (bgmValueEl) 
            bgmValueEl.textContent = e.target.value + '%';
        if (!isGlobalMuted) 
            audioManager.setBGMVolume(e.target.value);
        localStorage.setItem('marvel_bgm_vol', e.target.value);
    });
}

if (sfxSlider) {
    const savedSFX = localStorage.getItem('marvel_sfx_vol') || 50;
    sfxSlider.value = savedSFX;
    if (!isGlobalMuted) 
        audioManager.setSFXVolume(savedSFX);

    const sfxValueEl = document.getElementById('sfx-value');
    if (sfxValueEl) 
        sfxValueEl.textContent = savedSFX + '%';

    sfxSlider.addEventListener('input', (e) => {
        const sfxValueEl = document.getElementById('sfx-value');

        if (sfxValueEl) 
            sfxValueEl.textContent = e.target.value + '%';
        if (!isGlobalMuted) 
            audioManager.setSFXVolume(e.target.value);

        localStorage.setItem('marvel_sfx_vol', e.target.value);
    });

    sfxSlider.addEventListener('change', () => {
        audioManager.playSFX('click');
    });
}

function openModal(id) {
    closeAllModals();
    resetModalInputs(id);
    document.getElementById(id).style.display = 'block';
    document.getElementById('modal-backdrop').style.display = 'block';
}

function openSubModal(id) {
    document.getElementById('settings-modal').style.display = 'none';
    document.getElementById(id).style.display = 'block';
    resetModalInputs(id);
}

function resetModalInputs(id) {
    if (id === 'join-lobby-modal') {
        const codeInput = document.getElementById('join-code-input');
        if (codeInput) codeInput.value = '';
    }
    if (id === 'create-lobby-modal') {
        const presetSelect = document.getElementById('lobby-preset');
        if (presetSelect && presetSelect.options.length > 0) { presetSelect.selectedIndex = 0; }
        const randomCheckbox = document.getElementById('c-allRandom');
        if (randomCheckbox) {
            randomCheckbox.checked = false;
            document.getElementById('standard-distrib').style.display = 'grid';
            document.getElementById('random-distrib').style.display = 'none';
        }
        if (typeof applyLobbyPreset === 'function') { applyLobbyPreset(); }
    }
    if (id === 'nickname-modal' || id === 'password-modal') {
        const inputs = document.querySelectorAll(`#${id} input`);
        inputs.forEach(input => input.value = '');
    }
}

function closeAllModals() {
    if (isClosingModals) 
        return;

    isClosingModals = true;
    const hostModal = document.getElementById('host-waiting-modal');
    if (hostModal && hostModal.style.display === 'block' && typeof cancelCustomLobby === 'function') {
        cancelCustomLobby(true);
    }
    document.querySelectorAll('.modal').forEach(m => m.style.display = 'none');
    document.getElementById('modal-backdrop').style.display = 'none';
    isClosingModals = false;
}

function toggleTheme() {
    document.body.classList.toggle('dark-theme');
    const isDark = document.body.classList.contains('dark-theme');
    localStorage.setItem('theme', isDark ? 'dark' : 'light');
    updateThemeBtn();
}

function updateThemeBtn() {
    const isDark = document.body.classList.contains('dark-theme');
    const btn = document.getElementById('theme-toggle-btn');
    if (btn) {
        btn.textContent = isDark ? "Light Mode" : "Dark Mode";
    }
}

function fetchUserData() {
    fetch('/user').then(res => res.json()).then(user => {
        if (!user) 
            return window.location = '/login';

        const loginEl = document.getElementById('login');
        if (loginEl) 
            loginEl.textContent = user.nickname;

        const profileNickEl = document.getElementById('profile-nick');
        if (profileNickEl) 
            profileNickEl.textContent = user.nickname;

        const avatarIds = ['user-avatar-preview', 'settings-avatar-preview', 'header-avatar'];
        avatarIds.forEach(id => {
            const el = document.getElementById(id);
            if (!el) 
                return;

            if (!user.avatar || user.avatar === 'default') {
                el.textContent = user.nickname[0].toUpperCase();
                el.style.backgroundImage = 'none';
            } else {
                el.textContent = '';
                el.style.backgroundImage = `url('${user.avatar}')`;
                el.style.backgroundSize = 'cover';
            }
        });

        const winsEl = document.getElementById('wins-count');
        if (winsEl) 
            winsEl.textContent = user.wins || 0;

        const battlesEl = document.getElementById('total-battles');
        if (battlesEl) 
            battlesEl.textContent = user.battles || 0;

        const dateEl = document.getElementById('created-at');
        if (dateEl) {
            if (user.created_at) {
                const date = new Date(user.created_at);
                dateEl.textContent = date.toLocaleDateString('uk-UA');
            } else {
                dateEl.textContent = "Nothing? Interesting...";
            }
        }
    }).catch(err => console.log("Fetch error or missing elements:", err));
}

fetchUserData();

if (localStorage.getItem('theme') === 'dark') {
    document.body.classList.add('dark-theme');
    updateThemeBtn();
}

function toggleGlobalMute() {
    isGlobalMuted = !isGlobalMuted;
    localStorage.setItem('marvel_muted', isGlobalMuted ? '1' : '0');
    const btn = document.getElementById('mute-btn');

    if (isGlobalMuted) {
        btn.textContent = '🔇';
        audioManager.setBGMVolume(0);
        audioManager.setSFXVolume(0);
    } else {
        btn.textContent = '🔊';
        const bgmEl = document.getElementById('bgm-volume');
        const sfxEl = document.getElementById('sfx-volume');

        if (bgmEl) 
            audioManager.setBGMVolume(bgmEl.value);
        if (sfxEl) 
            audioManager.setSFXVolume(sfxEl.value);
    }
}

function showScreen(screenId) {
    document.querySelectorAll('.app-screen').forEach(s => s.style.display = 'none');
    const target = document.getElementById(screenId);
    if (target) {
        target.style.display = 'flex';
        sessionStorage.setItem('current_view', screenId);
    }
}

let isExiting = false;

function initMusicSystem() {
    const savedVol = localStorage.getItem('marvel_bgm_vol') || 30;

    const muteBtn = document.getElementById('mute-btn');
    if (muteBtn) muteBtn.textContent = isGlobalMuted ? '🔇' : '🔊';

    if (window.audioManager) {
        audioManager.setBGMVolume(isGlobalMuted ? 0 : savedVol);
        if (isGlobalMuted) audioManager.setSFXVolume(0);
    }

    const bgmSlider = document.getElementById('bgm-volume');
    if (bgmSlider) {
        bgmSlider.value = savedVol;
        bgmSlider.oninput = (e) => {
            if (!isGlobalMuted) audioManager.setBGMVolume(e.target.value);
            localStorage.setItem('marvel_bgm_vol', e.target.value);
        };
    }

    const musicMarker = localStorage.getItem('bgm_marker');
    const battleFlag = sessionStorage.getItem('battle_started');

    if (battleFlag === 'true') {
        audioManager.playBGM('lobby');
        sessionStorage.removeItem('battle_started');
        localStorage.removeItem('bgm_marker');
    } else if (musicMarker && parseFloat(musicMarker) > 0.5) {
        audioManager.resumeBGM('lobby', musicMarker);
    } else {
        audioManager.playBGM('lobby');
    }

    const logoutForm = document.getElementById('logout-form');
    if (logoutForm) {
        logoutForm.addEventListener('submit', () => {
            isExiting = true;
            localStorage.removeItem('bgm_marker');
        });
    }
}

setInterval(() => {
    if (window.audioManager && audioManager.currentBGM && !audioManager.currentBGM.paused) {
        localStorage.setItem('bgm_marker', audioManager.currentBGM.currentTime);
    }
}, 500);

window.addEventListener('beforeunload', () => {
    if (!isExiting && window.audioManager && audioManager.currentBGM) {
        localStorage.setItem('bgm_marker', audioManager.currentBGM.currentTime);
    }
});

document.addEventListener('DOMContentLoaded', initMusicSystem);