class AudioManager {
    constructor() {
        this.sfxVolume = 1;
        this.bgmVolume = 0.3;
        this.currentBGM = null;

        this.sounds = {
            click: new Audio('/audio/ui_click.mp3'),
            error: new Audio('/audio/ui_error.mp3'),
            matchFound: new Audio('/audio/match_found.mp3'),
            cardFlip: new Audio('/audio/card_flip.mp3'),
            cardPlay: new Audio('/audio/card_play.mp3'),
            attackPhysical: new Audio('/audio/attack_physical.mp3'),
            attackEnergy: new Audio('/audio/attack_energy.mp3'),
            healDefend: new Audio('/audio/heal_defend.mp3'),
            attack: new Audio('/audio/attack.mp3'),
            defense: new Audio('/audio/defense.mp3'),
            heal: new Audio('/audio/heal.mp3'),
            gold: new Audio('/audio/gold.mp3'),
            versus: new Audio('/audio/versus.mp3'),
            victory: new Audio('/audio/victory.mp3'),
            defeat: new Audio('/audio/defeat.mp3'),
            emoji_like: new Audio('/audio/emoj_like.mp3'),
            emoji_laugh: new Audio('/audio/emoj_laugh.mp3'),
            emoji_applause: new Audio('/audio/emoj_applause.mp3'),
            emoji_cry: new Audio('/audio/emoj_cry.mp3'),
            emoji_kiss: new Audio('/audio/emoj_kiss.mp3'),
            emoji_clown: new Audio('/audio/emoj_clown.mp3'),
            emoji_angry: new Audio('/audio/emoj_angry.mp3')
        };

        this.music = {
            lobby: new Audio('/audio/bgm_lobby.mp3'),
            battle: new Audio('/audio/bgm_battle.mp3')
        };

        for (let key in this.music) {
            this.music[key].loop = true;
        }
    }

    playSFX(name) {
        if(this.sounds[name]){
            let soundClone = this.sounds[name].cloneNode();
            soundClone.volume = this.sfxVolume;
            soundClone.play().catch(err => console.warn("[Audio play error]", err));
        }
    }

  playBGM(name) {
    const track = this.music[name];
    if (!track) return;

    if (this.currentBGM && this.currentBGM !== track) {
        this.currentBGM.pause();
    }

    this.currentBGM = track;
    track.volume = this.bgmVolume;
    track.loop = true;

    const promise = track.play();

    if (promise !== undefined) {
        promise.then(() => {
            console.log("Autoplay success: " + name);
        }).catch(error => {
            const playOnNextClick = () => {
                track.play();
                document.removeEventListener('click', playOnNextClick);
            };
            document.addEventListener('click', playOnNextClick, { once: true });
        });
    }
}

    stopBGM() {
        if (this.currentBGM) {
            this.currentBGM.pause();
        }
    }

  
   resumeBGM(name, time) {
    const track = this.music[name];
    if (!track) return;

    this.currentBGM = track;
    track.volume = this.bgmVolume;
    track.loop = true;

    const targetTime = parseFloat(time) || 0;
    
    track.currentTime = targetTime;

    track.play().catch(() => {
        const autoPlayOnInteraction = () => {
            track.play();
            document.removeEventListener('click', autoPlayOnInteraction);
        };
        document.addEventListener('click', autoPlayOnInteraction, { once: true });
    });
}
    setBGMVolume(val) {
        this.bgmVolume = val / 100;
        if (this.currentBGM) 
            this.currentBGM.volume = this.bgmVolume;
        if (this.currentBGM)
            this.currentBGM.volume = this.bgmVolume;
    }

    setSFXVolume(val) {
        this.sfxVolume = val / 100;
    }
}
window.audioManager = new AudioManager();
const audioManager = new AudioManager();