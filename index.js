const express = require('express');
const path = require('path');
const session = require('express-session');
const fs = require('fs');
const config = require('./config.json');
const http = require('http');
const { Server } = require('socket.io');
const multer = require('multer');
const pool = require('./db.js').promise();
const GameManager = require('./client/js/gameManager.js'); 

const parseGameConfig = require('./client/js/configParser.js');
const allGameModes = parseGameConfig(); 
const gameConfig = allGameModes['defaultGameMode'];
let waitingQueue = []; 
const activeMatches = {}; 
const activeUserSockets = {};
const privateLobbies = {};
let matchCounter = 1;
let turnTimer = null;

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const sessionMiddleware = session({ 
    secret: config.secret, 
    resave: false, 
    saveUninitialized: false 
});


const reconnectTimers = {}; 

app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.static(path.join(__dirname, 'client')));
app.use(sessionMiddleware); 

io.use((socket, next) => { sessionMiddleware(socket.request, socket.request.res || {}, next); });

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, 'public/avatars');
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, 'avatar-' + uniqueSuffix + path.extname(file.originalname));
    }
});

const upload = multer({ storage: storage })

const changeAvatarController = require('./auth/controllers/change_avatar.js');

app.post('/change_avatar', upload.single('avatar_file'), (req, res) => {
    changeAvatarController(req, res);
});

app.get('/user', async (req, res) => {
    if (!req.session.user) return res.json(null);
    try {
        const [users] = await pool.query('SELECT id, nickname, avatar, wins, battles, created_at FROM users WHERE id = ?', [req.session.user.id]);
        if (users.length > 0) {
            req.session.user = users[0];
            res.json(users[0]);
        } 
        else { res.json(null); }
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Internal Server Error" });
    }
});



app.get('/', (req, res) => {
    if (req.session && req.session.user) { return res.redirect('/main'); }
    res.sendFile(path.join(__dirname, 'auth', 'views', 'login.html'));
});

app.get('/match-history', async (req, res) => {
    if (!req.session.user || !req.session.user.id) {
        return res.status(401).json({ error: "Unauthorized" });
    }
    
    try {
        const [rows] = await pool.query(
            `SELECT * FROM match_history WHERE user_id = ? ORDER BY played_at DESC LIMIT 20`,
            [req.session.user.id] 
        );
        res.json(rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Database error" });
    }
});

app.use((req, res) => {
  const parts = req.path.split('/').filter(Boolean);
  const controllerName = parts[0] || 'login'; 
  const controllerPath = path.join(__dirname, 'auth', 'controllers', `${controllerName}.js`);
  if (!fs.existsSync(controllerPath)) { 
      return res.redirect('/'); 
  }
  const controller = require(controllerPath);
  controller(req, res);
});

io.on('connection', (socket) => {
  const session = socket.request.session;
  if (session && session.user) {
        socket.userId = session.user.id;
        socket.emit('available_game_modes', allGameModes);
        if (activeUserSockets[socket.userId]) {
            const oldSocket = io.sockets.sockets.get(activeUserSockets[socket.userId]);
            if (oldSocket) {
                oldSocket.emit('kicked_out');
                oldSocket.disconnect(true);
            }
        }
        activeUserSockets[socket.userId] = socket.id;
        if (reconnectTimers[socket.userId]) {
            clearTimeout(reconnectTimers[socket.userId]);
            delete reconnectTimers[socket.userId];            
            const matchId = Object.keys(activeMatches).find(id => activeMatches[id].players[socket.userId]);
            if (matchId) {
                const match = activeMatches[matchId];
                const playerIds = Object.keys(match.players);
                const otherPlayerId = playerIds.find(id => String(id) !== String(socket.userId));
                if (activeUserSockets[otherPlayerId]) {
                    if (match.disconnectStartTime) {
                        const pausedTime = Date.now() - match.disconnectStartTime;
                        if (match.gameStartTime) match.gameStartTime += pausedTime;
                        if (match.remainingStartupTime) {
                            match.remainingStartupTime = Math.max(3000, match.remainingStartupTime - pausedTime);
                        }
                        if (match.remainingTurnChangeDelay) {
                            match.remainingTurnChangeDelay = Math.max(3000, match.remainingTurnChangeDelay - pausedTime);
                        }
                        if (match.remainingRoundStartDelay) {
                            match.remainingRoundStartDelay = Math.max(3000, match.remainingRoundStartDelay - pausedTime);
                        }
                    }
                    match.disconnectStartTime = null;
                    const elapsedMatchMs = match.gameStartTime ? Date.now() - match.gameStartTime : 0;
                    if (match.remainingStartupTime) {
                        match.startupTimer = setTimeout(() => {
                            if (activeMatches[matchId]) {
                                activeMatches[matchId].startupTimer = null;
                                activeMatches[matchId].remainingStartupTime = null;
                                io.to(matchId).emit('round_start', { round: 1 }); 
                                io.to(matchId).emit('turn_changed', { turnUserId: activeMatches[matchId].turn, playersStats: activeMatches[matchId].players });
                                startTurnTimer(matchId);
                            }
                        }, match.remainingStartupTime);
                        io.to(matchId).emit('match_resumed', { remainingTime: match.settings.turnLimitSec, elapsedMatchMs: 0 });
                    } else if (match.remainingTurnChangeDelay) {
                        if (match.remainingRoundStartDelay) {
                            match.roundStartTimer = setTimeout(() => {
                                match.roundStartTimer = null;
                                match.remainingRoundStartDelay = null;
                                if (activeMatches[matchId]) io.to(matchId).emit('round_start', { round: match.round });
                            }, match.remainingRoundStartDelay);
                        }
                        match.turnChangeTimer = setTimeout(() => {
                            match.turnChangeTimer = null;
                            match.remainingTurnChangeDelay = null;
                            if (!activeMatches[matchId]) return;
                            io.to(matchId).emit('turn_changed', { turnUserId: match.turn, playersStats: match.players, isAnimating: false });
                            startTurnTimer(matchId);
                        }, match.remainingTurnChangeDelay);
                        io.to(matchId).emit('match_resumed', {
                            remainingTime: match.settings.turnLimitSec,
                            elapsedMatchMs: elapsedMatchMs,
                            isAnimating: true 
                        });
                    } else {
                        setTimeout(() => { if (activeMatches[matchId]) { startTurnTimer(matchId, match.remainingTurnTime); } }, 3000);
                        io.to(matchId).emit('match_resumed', { 
                            remainingTime: match.remainingTurnTime || match.settings.turnLimitSec, 
                            elapsedMatchMs: elapsedMatchMs,
                            isAnimating: false
                        });
                    }
                }
            }
        }
        socket.nickname = session.user.nickname;
        socket.avatar = session.user.avatar;
        socket.playerMatchesStats = {wins: session.user.wins, totalBattles: session.user.battles};
        socket.createdAt = session.user.created_at;
        console.log(`[Socket] Player ${socket.nickname} connected! Socket ID: ${socket.id}`);
        const matchId = Object.keys(activeMatches).find(id => 
            activeMatches[id].players[socket.userId]
        );
        if (matchId) {
            socket.join(matchId); 
            const match = activeMatches[matchId];
            const playerIds = Object.keys(match.players);
            const otherPlayerId = playerIds.find(id => String(id) !== String(socket.userId));
            const isMatchCurrentlyPaused = !activeUserSockets[otherPlayerId];
            let remainingDisconnectTime = 15;
            if (isMatchCurrentlyPaused && match.disconnectStartTime) {
                const elapsedSeconds = (Date.now() - match.disconnectStartTime) / 1000;
                remainingDisconnectTime = Math.max(15 - elapsedSeconds, 1);
            }
            const oppPlayer = Object.values(match.players).find(p => p.nickname !== socket.nickname);
            const opponentStats = { ...oppPlayer };
            if (!match.settings.showEnemyCards) { delete opponentStats.hand; }
            const elapsedMatchMs = match.gameStartTime
                ? Date.now() - match.gameStartTime
                : 0;
            socket.emit('match_found', {
                matchId: matchId,
                myUserId: socket.userId,
                turnUserId: match.turn,
                settings: match.settings,
                myStats: match.players[socket.userId],
                myHand: match.players[socket.userId].hand,
                opponentStats: opponentStats,
                remainingTurnTime: match.remainingTurnTime,
                elapsedMatchMs: elapsedMatchMs,
                isReconnect: true,
                isMatchPaused: isMatchCurrentlyPaused,
                remainingDisconnectTime: remainingDisconnectTime,
                isAnimating: !!(match.turnChangeTimer || match.remainingTurnChangeDelay || match.startupTimer || match.remainingStartupTime)
            });
        }
        
        socket.on('send_emoji', (emojiType) => {
        if (typeof emojiType !== 'string' || emojiType.length > 20) return;
        const matchId = Object.keys(activeMatches).find(id => activeMatches[id].players[socket.userId]);
        if (matchId) {
        
            io.to(matchId).emit('receive_emoji', {
                playerId: socket.userId,
                type: emojiType
            });
        }
    });
        
        socket.on('search_game', () => {
            if (waitingQueue.find(s => s.userId === socket.userId)) return;
            const alreadyInMatch = Object.keys(activeMatches).find(id => activeMatches[id].players[socket.userId]);
            if (alreadyInMatch) {
                return socket.emit('error_message', 'You are already in a match!');
            }
            console.log(`[Queue] Player ${socket.nickname} started searching for game.`);
            waitingQueue.push(socket);
            if (waitingQueue.length >= 2) {
                const player1 = waitingQueue.shift();
                const player2 = waitingQueue.shift();
                const matchId = `match_${matchCounter++}`;
                const p1Hand = GameManager.drawHandByDistribution(gameConfig.cardsTypeDistrib, gameConfig.cardsChanceDistrib);
                const p2Hand = GameManager.drawHandByDistribution(gameConfig.cardsTypeDistrib, gameConfig.cardsChanceDistrib);
                const firstTurnUserId = Math.random() < 0.5 ? player1.userId : player2.userId;
                player1.join(matchId);
                player2.join(matchId);
                activeMatches[matchId] = {
                    id: matchId,
                    animationLockUntil: Date.now() + 19000,
                    turn: firstTurnUserId, 
                    roundStarter: firstTurnUserId,
                    turnsTaken: 0,
                    cardsPlayedThisTurn: 0,
                    round: 1,
                    settings: gameConfig, 
                    players: {
                        [player1.userId]: { nickname: player1.nickname, avatar: player1.avatar, hp: gameConfig.startingHP, gold: gameConfig.startingGold, hand: p1Hand , playedCards: [],
        stats: { atk: 0, def: 0, heal: 0 }},
                        [player2.userId]: { nickname: player2.nickname, avatar: player2.avatar, hp: gameConfig.startingHP, gold: gameConfig.startingGold, hand: p2Hand , playedCards: [],
        stats: { atk: 0, def: 0, heal: 0 }}
                    },
                    cardsPlayedInRound: {
                        [player1.userId]: [],
                        [player2.userId]: []
                    }
                };
                console.log(`[Match] Started! ${player1.nickname} VS ${player2.nickname}. First turn: ${firstTurnUserId}`);
                player1.emit('match_found', {
                    matchId: matchId,
                    myUserId: player1.userId,
                    turnUserId: firstTurnUserId,
                    settings: gameConfig, 
                    myStats: { hp: gameConfig.startingHP, gold: gameConfig.startingGold },
                    myHand: p1Hand,
                    opponentStats: { nickname: player2.nickname, hp: gameConfig.startingHP, gold: gameConfig.startingGold, avatar: player2.avatar, hand: gameConfig.showEnemyCards ? p2Hand : undefined}
                });     
                player2.emit('match_found', {
                    matchId: matchId,
                    myUserId: player2.userId,
                    turnUserId: firstTurnUserId,
                    settings: gameConfig, 
                    myStats: { hp: gameConfig.startingHP, gold: gameConfig.startingGold },
                    myHand: p2Hand,
                    opponentStats: { nickname: player1.nickname, hp: gameConfig.startingHP, gold: gameConfig.startingGold, avatar: player1.avatar, hand: gameConfig.showEnemyCards ? p2Hand : undefined}
                });
               activeMatches[matchId].startupTimer = setTimeout(() => {
                    if (activeMatches[matchId]) {
                        activeMatches[matchId].startupTimer = null;
                        io.to(matchId).emit('round_start', { round: 1 }); 
                        io.to(matchId).emit('turn_changed', { turnUserId: activeMatches[matchId].turn, playersStats: activeMatches[matchId].players });
                        startTurnTimer(matchId);
                    }
                }, 19000);
            }
        });

        socket.on('create_private_lobby', (customSettings) => {
            if (waitingQueue.find(s => s.userId === socket.userId)) return;
            if (customSettings !== undefined && (typeof customSettings !== 'object' || Array.isArray(customSettings))) {
                return socket.emit('error_message', 'Invalid settings format.');
            }
            const existingCode = Object.keys(privateLobbies).find(k => privateLobbies[k].host.id === socket.id);
            if (existingCode) {
                delete privateLobbies[existingCode];
            }
            const alreadyInMatch = Object.keys(activeMatches).find(id => activeMatches[id].players[socket.userId]);
            if (alreadyInMatch) {
                return socket.emit('error_message', 'You are already in a match!');
            }
            const lobbyCode = Math.random().toString(36).substring(2, 7).toUpperCase();
            const finalSettings = { ...gameConfig, ...(customSettings || {}) };
            if (finalSettings.cardsTypeDistrib) {
                if (finalSettings.cardsTypeDistrib.random !== undefined) {
                    finalSettings.cardsTypeDistrib.random = Math.min(Math.max(Number(finalSettings.cardsTypeDistrib.random) || 1, 1), 100);
                    finalSettings.cardsGivenPerRound = finalSettings.cardsTypeDistrib.random;
                } 
                else {
                    finalSettings.cardsTypeDistrib.atk = Math.min(Math.max(Number(finalSettings.cardsTypeDistrib.atk) || 0, 0), 100);
                    finalSettings.cardsTypeDistrib.heal = Math.min(Math.max(Number(finalSettings.cardsTypeDistrib.heal) || 0, 0), 100);
                    finalSettings.cardsTypeDistrib.def = Math.min(Math.max(Number(finalSettings.cardsTypeDistrib.def) || 0, 0), 100);
                    finalSettings.cardsGivenPerRound = finalSettings.cardsTypeDistrib.atk + finalSettings.cardsTypeDistrib.heal + finalSettings.cardsTypeDistrib.def;
                }
            }   
            privateLobbies[lobbyCode] = {
                host: socket,
                settings: finalSettings
            };
            console.log(`[Lobby] Player ${socket.nickname} created private lobby: ${lobbyCode}`);
            socket.emit('lobby_created', { code: lobbyCode });
        });

        socket.on('join_private_lobby', (data) => {
            if (!data || typeof data !== 'object' || Array.isArray(data)) return;
            if (typeof data.code !== 'string' || data.code.length > 10) {
                return socket.emit('error_message', 'Invalid code format.');
            }
            const code = data.code.toUpperCase();
            const lobby = privateLobbies[code];
            if (!lobby) { return socket.emit('error_message', 'Lobby not found. Check the code and try again.'); }
            const hostSocket = lobby.host;
            if (hostSocket.userId === socket.userId) { return socket.emit('error_message', 'You cannot join your own lobby!'); }
            const alreadyInMatch = Object.keys(activeMatches).find(id => activeMatches[id].players[socket.userId]);
            if (alreadyInMatch) {
                return socket.emit('error_message', 'You are already in a match!');
            }
            if (!activeUserSockets[hostSocket.userId]) {
                delete privateLobbies[code];
                return socket.emit('error_message', 'The host has disconnected.');
            }
            console.log(`[Lobby] Player ${socket.nickname} joined lobby ${code} hosted by ${hostSocket.nickname}`);
            const player1 = hostSocket;
            const player2 = socket;
            const matchId = `private_${matchCounter++}`;
            const settings = lobby.settings; 
            player1.join(matchId);
            player2.join(matchId);
            const p1Hand = GameManager.drawHandByDistribution(settings.cardsTypeDistrib, settings.cardsChanceDistrib);
            const p2Hand = GameManager.drawHandByDistribution(settings.cardsTypeDistrib, settings.cardsChanceDistrib);
            const firstTurnUserId = Math.random() < 0.5 ? player1.userId : player2.userId;
            activeMatches[matchId] = {
                id: matchId,
                animationLockUntil: Date.now() + 19000,
                turn: firstTurnUserId, 
                roundStarter: firstTurnUserId,
                isLobby: true,
                turnsTaken: 0,
                cardsPlayedThisTurn: 0,
                round: 1,
                settings: settings, 
                players: {
                    [player1.userId]: { nickname: player1.nickname, avatar: player1.avatar, hp: settings.startingHP, gold: settings.startingGold, hand: p1Hand , playedCards: [],
        stats: { atk: 0, def: 0, heal: 0 }},
                    [player2.userId]: { nickname: player2.nickname, avatar: player2.avatar, hp: settings.startingHP, gold: settings.startingGold, hand: p2Hand , playedCards: [],
        stats: { atk: 0, def: 0, heal: 0 }}
                },
                cardsPlayedInRound: {
                    [player1.userId]: [],
                    [player2.userId]: []
                }
            };
            delete privateLobbies[code];
            console.log(`[Match] Private Match Started! ${player1.nickname} VS ${player2.nickname}`);
            player1.emit('match_found', {
                matchId: matchId,
                myUserId: player1.userId,
                turnUserId: firstTurnUserId,
                settings: settings, 
                myStats: { hp: settings.startingHP, gold: settings.startingGold },
                myHand: p1Hand,
                opponentStats: { nickname: player2.nickname, hp: settings.startingHP, gold: settings.startingGold, avatar: player2.avatar }
            });     
            player2.emit('match_found', {
                matchId: matchId,
                myUserId: player2.userId,
                turnUserId: firstTurnUserId,
                settings: settings, 
                myStats: { hp: settings.startingHP, gold: settings.startingGold },
                myHand: p2Hand,
                opponentStats: { nickname: player1.nickname, hp: settings.startingHP, gold: settings.startingGold, avatar: player1.avatar }
            });
            activeMatches[matchId].startupTimer = setTimeout(() => {
                if (activeMatches[matchId]) {
                    activeMatches[matchId].startupTimer = null;
                    io.to(matchId).emit('round_start', { round: 1 }); 
                    io.to(matchId).emit('turn_changed', { turnUserId: activeMatches[matchId].turn, playersStats: activeMatches[matchId].players });
                    startTurnTimer(matchId);
                }
            }, 19000);
        });
        
        socket.on('cancel_private_lobby', () => {
            const code = Object.keys(privateLobbies).find(k => privateLobbies[k].host.id === socket.id);
            if (code) {
                delete privateLobbies[code];
            }
        });

        socket.on('play_card', (data) => {
            if (!data || typeof data !== 'object' || Array.isArray(data)) return;
            if (data.cardId === undefined || data.cardId === null) return;
            const safeCardId = String(data.cardId);
            const matchId = Object.keys(activeMatches).find(id => activeMatches[id].players[socket.userId]);
            if (!matchId) return;
            const match = activeMatches[matchId];
            if (String(match.turn) !== String(socket.userId)) { return socket.emit('error_message', 'Now its not your turn!'); }
            if (match.cardsPlayedThisTurn >= match.settings.maxCardsPlayedPerRound) { return socket.emit('error_message', `Limit reached! You can only play ${match.settings.maxCardsPlayedPerRound} cards per turn.`); }
            const player = match.players[socket.userId];
            const cardIndex = player.hand.findIndex(c => String(c.id) === safeCardId);
            if (cardIndex !== -1) {
                const cardToPlay = player.hand[cardIndex]; 
                if (player.gold >= cardToPlay.cost) {
                    if (!player.stats) player.stats = { atk: 0, def: 0, heal: 0 };
                    player.stats[cardToPlay.type]++;
                    player.gold -= cardToPlay.cost;
                    const playedCard = player.hand.splice(cardIndex, 1)[0]; 
                    match.cardsPlayedThisTurn++;
                    match.cardsPlayedInRound[socket.userId].push(playedCard);
                    socket.emit('update_hand', player.hand);
                    if (match.cardsPlayedThisTurn >= match.settings.maxCardsPlayedPerRound) {
                        switchTurn(matchId);
                    }
                } else {
                    socket.emit('error_message', 'Not enough gold to use this card!');
                }
            }
        });

        socket.on('end_turn', () => {
            const matchId = Object.keys(activeMatches).find(id => activeMatches[id].players[socket.userId]);
            if (!matchId) return;
            if (matchId && String(activeMatches[matchId].turn) === String(socket.userId)) { switchTurn(matchId); } 
            else { console.log(`[Debug] Player ${socket.nickname} tried to end opponents turn.`); }
        });

        socket.on('cancel_search', () => {
            waitingQueue = waitingQueue.filter(s => s.id !== socket.id);
        });
        socket.on('disconnect', () => {
            if (activeUserSockets[socket.userId] === socket.id) { 
                delete activeUserSockets[socket.userId]; 
                waitingQueue = waitingQueue.filter(s => s.id !== socket.id);
                const lobbyCode = Object.keys(privateLobbies).find(k => privateLobbies[k].host.id === socket.id);
                if (lobbyCode) {
                    delete privateLobbies[lobbyCode];
                }
                console.log(`[Socket] Player ${socket.nickname} disconnected.`);
                const matchId = Object.keys(activeMatches).find(id => activeMatches[id].players[socket.userId]);
                if (matchId) {
                    console.log(`[Game] Player ${socket.nickname} disconnected. Pausing game and waiting 15s for reconnect...`);
                    const match = activeMatches[matchId];
                    if (match.startupTimer) {
                        clearTimeout(match.startupTimer);
                        match.startupTimer = null;
                        match.remainingStartupTime = match.animationLockUntil - Date.now();
                    } else {
                        if (match.roundStartTimer) {
                            clearTimeout(match.roundStartTimer);
                            match.roundStartTimer = null;
                            match.remainingRoundStartDelay = match.roundStartLockUntil - Date.now();
                        }
                        if (match.turnChangeTimer) {
                            clearTimeout(match.turnChangeTimer);
                            match.turnChangeTimer = null;
                            match.remainingTurnChangeDelay = match.animationLockUntil - Date.now();
                        }
                        pauseTurnTimer(matchId); 
                    }
                    match.disconnectStartTime = Date.now();
                    const pausedMatch = activeMatches[matchId];
                    const elapsedMatchMs = pausedMatch && pausedMatch.gameStartTime
                        ? Date.now() - pausedMatch.gameStartTime
                        : 0;
                    io.to(matchId).emit('match_paused', { elapsedMatchMs });
                    let extraTime = 0;
                    if (activeMatches[matchId] && activeMatches[matchId].animationLockUntil && activeMatches[matchId].animationLockUntil > Date.now()) {
                        extraTime = activeMatches[matchId].animationLockUntil - Date.now();
                    }

                    reconnectTimers[socket.userId] = setTimeout(() => {
                        if (activeMatches[matchId]) {
                            const match = activeMatches[matchId];
                            match.players[socket.userId].hp = 0;
                            const playerIds = Object.keys(match.players);
                            gameOver(match, playerIds[0], playerIds[1], match.players[playerIds[0]], match.players[playerIds[1]]);
                        }
                        delete reconnectTimers[socket.userId];
                    }, 15000 + extraTime)
                }
            }
        });

    } 
    else {
        console.log(`[Socket] Anonymous connection denied.`);
        socket.disconnect(true);
    }
});

function startTurnTimer(matchId, specificDuration) {
    const match = activeMatches[matchId];
    if (!match) return;
    if (match.turnTimer) { clearTimeout(match.turnTimer); }
    const durationSec = specificDuration !== undefined ? specificDuration : match.settings.turnLimitSec;
    match.turnStartTime = Date.now();
    if (!match.gameStartTime) match.gameStartTime = Date.now() - 1000;
    match.currentTurnDuration = durationSec;
    match.turnTimer = setTimeout(() => {
        switchTurn(matchId);
    }, durationSec * 1000);
}

function pauseTurnTimer(matchId) {
    const match = activeMatches[matchId];
    if (!match) return;
    if (match.turnTimer) {
        clearTimeout(match.turnTimer);
        match.turnTimer = null;
        const elapsedSeconds = (Date.now() - match.turnStartTime) / 1000;
        match.remainingTurnTime = Math.max(match.currentTurnDuration - elapsedSeconds, 1);
    }
}

function stopTurnTimer(matchId) {
    const match = activeMatches[matchId];
    if (match && match.turnTimer) {
        clearTimeout(match.turnTimer);
        match.turnTimer = null; 
    }
}


function switchTurn(matchId) {
    const match = activeMatches[matchId];
    if (!match) 
        return;
    stopTurnTimer(matchId);
    const playerIds = Object.keys(match.players); 
    const currentPlayerId = String(match.turn);   
    const nextPlayerId = playerIds.find(id => id !== currentPlayerId);
    const currentPlayer = match.players[currentPlayerId];
    if (currentPlayer.gold < match.settings.maxGold) {
      if(currentPlayer.gold + match.settings.goldPerTurn > match.settings.maxGold) { currentPlayer.gold = match.settings.maxGold; }
      else{ currentPlayer.gold += match.settings.goldPerTurn; }
    }
    if (nextPlayerId) {
        match.turnsTaken += 1;
        match.cardsPlayedThisTurn = 0;
        let isClash = false;
        let clashCardsCount = 1;
        if (match.turnsTaken >= match.settings.maxTurnsPerRound * 2) { 
            clashCardsCount = endRound(match, playerIds) || 1; 
            match.turnsTaken = 0;
            isClash = true;
        }
        if (!activeMatches[matchId]) return;
        let delay = 0;
        if (nextPlayerId === String(match.roundStarter)) { 
            match.round++;
            if (isClash) {
                const clashDurationMs = clashCardsCount * 4000;
                match.roundStartLockUntil = Date.now() + clashDurationMs;
                match.roundStartTimer = setTimeout(() => {
                    match.roundStartTimer = null;
                    if (activeMatches[matchId]) io.to(matchId).emit('round_start', { round: match.round });
                }, clashDurationMs);
                delay = clashDurationMs + 3000; 
            } else {
                io.to(matchId).emit('round_start', { round: match.round });
                delay = 3000; 
            }
        }
        match.animationLockUntil = Date.now() + delay;
        const isEndOfRoundApproaching = (match.turnsTaken >= match.settings.maxTurnsPerRound * 2 - 1);
        if (!isEndOfRoundApproaching && !isClash) {
            currentPlayer.hand = GameManager.drawHandByDistribution(match.settings.cardsTypeDistrib, match.settings.cardsChanceDistrib);
            const currentSocket = Array.from(io.sockets.sockets.values()).find(s => String(s.userId) === currentPlayerId);
            if (currentSocket) { currentSocket.emit('update_hand', currentPlayer.hand); }
        }
        match.turn = nextPlayerId; 
        Object.keys(match.players).forEach(pid => {
            const playerSocketId = activeUserSockets[pid];
            if (playerSocketId) {
                io.to(playerSocketId).emit('turn_changed', { 
                    turnUserId: match.turn,
                    playersStats: getSanitizedPlayersStats(match, pid), 
                    isAnimating: delay > 0 
                });
            }
        });
        if (delay > 0) {
            match.turnChangeTimer = setTimeout(() => {   
                match.turnChangeTimer = null;
                if (!activeMatches[matchId]) return;
                
                Object.keys(match.players).forEach(pid => {
                    const playerSocketId = activeUserSockets[pid];
                    if (playerSocketId) {
                        io.to(playerSocketId).emit('turn_changed', { 
                            turnUserId: match.turn,
                            playersStats: getSanitizedPlayersStats(match, pid), 
                            isAnimating: false
                        });
                    }
                });
                startTurnTimer(matchId); 
            }, delay);
        } else {
            startTurnTimer(matchId);
        }
    }
}

function endRound(match, playerIds){
    const player1Id = playerIds[0];
    const player2Id = playerIds[1];
    const p1Cards = match.cardsPlayedInRound[player1Id] || [];
    const p2Cards = match.cardsPlayedInRound[player2Id] || [];
    io.to(match.id).emit('cards_clash', {
        cards: {
            [player1Id]: p1Cards,
            [player2Id]: p2Cards
        },
        starter: match.roundStarter 
    });
    const p1 = match.players[player1Id];
    const p2 = match.players[player2Id];
    const totalCardEffect = {
        [player1Id]: {damage: 0, heal: 0, defense: 0},
        [player2Id]: {damage: 0, heal: 0, defense: 0}
    };
    p1Cards.forEach(card => { totalCardEffect[player1Id].damage += card.attack; totalCardEffect[player1Id].heal += card.heal; totalCardEffect[player1Id].defense += card.defense; });
    p2Cards.forEach(card => { totalCardEffect[player2Id].damage += card.attack; totalCardEffect[player2Id].heal += card.heal; totalCardEffect[player2Id].defense += card.defense; });
    processRoundCardEffects(match, playerIds, totalCardEffect);
    let maxLen = Math.max(p1Cards.length, p2Cards.length);
    if (maxLen === 0) maxLen = 1; 
    if (p1.hp <= 0 || p2.hp <= 0) { gameOver(match, player1Id, player2Id, p1, p2); return maxLen; }
    processRoundGold(match, playerIds);
    Object.keys(match.players).forEach(pid => {
        const playerSocketId = activeUserSockets[pid];
        if (playerSocketId) {
            io.to(playerSocketId).emit('state_updated', {  
                playersStats: getSanitizedPlayersStats(match, pid) 
            });
        }
    });
    match.cardsPlayedInRound[player1Id] = [];
    match.cardsPlayedInRound[player2Id] = [];
    for (const pid of playerIds) {
        match.players[pid].hand = GameManager.drawHandByDistribution(match.settings.cardsTypeDistrib, match.settings.cardsChanceDistrib);
        const playerSocket = Array.from(io.sockets.sockets.values()).find(s => String(s.userId) === String(pid));
        if (playerSocket) { 
            playerSocket.emit('update_hand', match.players[pid].hand); 
        }
    }
    
    return maxLen;
}

function processRoundCardEffects(match, playerIds, totalCardEffect){
    const player1Id = playerIds[0];
    const player2Id = playerIds[1];
    const player1 = match.players[player1Id];
    const player2 = match.players[player2Id];

    let damageToPlayer1 = totalCardEffect[player2Id].damage - totalCardEffect[player1Id].defense;
    let damageToPlayer2 = totalCardEffect[player1Id].damage - totalCardEffect[player2Id].defense;

    let healToPlayer1 = totalCardEffect[player1Id].heal;
    let healToPlayer2 = totalCardEffect[player2Id].heal;
    if(damageToPlayer1 > 0) { player1.hp -= damageToPlayer1; }
    if(damageToPlayer2 > 0) { player2.hp -= damageToPlayer2; }
    if(healToPlayer1 > 0) { 
        if(player1.hp <= 0 && match.settings.reviveByHeal) {
            if(player1.hp + healToPlayer1 > match.settings.maxHP) { player1.hp = match.settings.maxHP; }
            else{ player1.hp += healToPlayer1; } 
        }
        else if(player1.hp > 0) { 
            if(player1.hp + healToPlayer1 > match.settings.maxHP) { player1.hp = match.settings.maxHP; } 
            else{ player1.hp += healToPlayer1; } 
        }
    }
    if(healToPlayer2 > 0) { 
        if(player2.hp <= 0 && match.settings.reviveByHeal) {
            if(player2.hp + healToPlayer2 > match.settings.maxHP) { player2.hp = match.settings.maxHP; }
            else{ player2.hp += healToPlayer2; }
        }
        else if(player2.hp > 0) { 
            if(player2.hp + healToPlayer2 > match.settings.maxHP) { player2.hp = match.settings.maxHP; }
            else{ player2.hp += healToPlayer2; }
        }
    }
}

function processRoundGold(match, playerIds){
    const player1Id = playerIds[0];
    const player2Id = playerIds[1];
    const player1 = match.players[player1Id];
    const player2 = match.players[player2Id];
    if(player1.gold + match.settings.goldPerRound < match.settings.maxGold){ player1.gold += match.settings.goldPerRound; }
    else { player1.gold = match.settings.maxGold; }
    if(player2.gold + match.settings.goldPerRound < match.settings.maxGold){ player2.gold += match.settings.goldPerRound; }
    else { player2.gold = match.settings.maxGold; }
}

async function gameOver(match, player1Id, player2Id, p1, p2) {
    const gameMode = match.isLobby ? 'lobby' : 'normal'; 

    let winnerId = null;
    if (match.settings.canBeDraw) {
        if (p1.hp <= 0 && p2.hp > 0) winnerId = player2Id;
        else if (p2.hp <= 0 && p1.hp > 0) winnerId = player1Id;
    } else {
        if (p1.hp <= 0 && p2.hp > 0) winnerId = player2Id;
        else if (p2.hp <= 0 && p1.hp > 0) winnerId = player1Id;
        else winnerId = match.roundStarter;
    }

    try {
        if (winnerId !== null) {
            const loserId = (winnerId == player1Id) ? player2Id : player1Id;
            const winner = match.players[winnerId];
            const loser = match.players[loserId];
            
            await saveMatchToHistory(winnerId, loser.nickname || "Opponent", match.round, winner.stats, 'win', gameMode);
            await saveMatchToHistory(loserId, winner.nickname || "Opponent", match.round, loser.stats, 'loss', gameMode);
        } else {
            await saveMatchToHistory(player1Id, p2.nickname || "Opponent", match.round, p1.stats, 'draw', gameMode);
            await saveMatchToHistory(player2Id, p1.nickname || "Opponent", match.round, p2.stats, 'draw', gameMode);
        }
    } catch (err) {
        console.error('[History] Error saving:', err);
    }

    io.to(match.id).emit('game_over', { winner: winnerId });
    stopTurnTimer(match.id);
    delete activeMatches[match.id];

    try {
        await pool.query(`UPDATE users SET battles = battles + 1 WHERE id IN (?, ?)`, [player1Id, player2Id]);
        if (winnerId !== null) {
            await pool.query(`UPDATE users SET wins = wins + 1 WHERE id = ?`, [winnerId]);
        }
    } catch (err) {
        console.error('[DB] Error updating users stats:', err);
    }
}


GameManager.init(gameConfig).then(() => {
    server.listen(3000, () => {
        console.log('[Server] Running on http://localhost:3000');
    });
}).catch(err => {
    console.error('[Server] Fatal error during startup:', err);
});

async function checkGameOver(matchId) {
    const match = activeMatches[matchId];
    if (!match) return;

    const gameMode = match.isLobby ? 'lobby' : 'normal';

    const pIds = Object.keys(match.players);
    let winnerId = null;
    let loserId = null;

    if (match.players[pIds[0]].hp <= 0) {
        winnerId = pIds[1];
        loserId = pIds[0];
    } else if (match.players[pIds[1]].hp <= 0) {
        winnerId = pIds[0];
        loserId = pIds[1];
    }

    if (winnerId) {
        const winner = match.players[winnerId];
        const loser = match.players[loserId];

        try {
            await saveMatchToHistory(winnerId, loser.nickname || "Opponent", match.round, winner.stats, 'win', gameMode);
            await saveMatchToHistory(loserId, winner.nickname || "Opponent", match.round, loser.stats, 'loss', gameMode);
        } catch (err) {
            console.error("History saving error:", err);
        }

        io.to(matchId).emit('game_over', { winnerId });
        delete activeMatches[matchId];
    }
}

async function handleDisconnect(socket) {
    const matchId = Object.keys(activeMatches).find(id => activeMatches[id].players[socket.userId]);
    const gameMode = match.isLobby ? 'lobby' : 'normal';
    if (matchId) {
        const match = activeMatches[matchId];
        const loserId = socket.userId;
        const winnerId = Object.keys(match.players).find(id => id != loserId);

        if (winnerId) {
            const winner = match.players[winnerId];
            const loser = match.players[loserId];

            try {
                await saveMatchToHistory(winnerId, loser.nickname || "Opponent", match.round, winner.stats, 'win', gameMode);
                await saveMatchToHistory(loserId, winner.nickname || "Opponent", match.round, loser.stats, 'loss', gameMode);
            } catch (err) {
                console.error("Disconnect history saving error:", err);
            }

            io.to(matchId).emit('opponent_disconnected');
        }
        delete activeMatches[matchId];
    }
}

async function saveMatchToHistory(userId, opponentNick, rounds, stats, result, mode = 'normal') {
    const s = stats || { atk: 0, def: 0, heal: 0 };
    try {
        await pool.query(
            `INSERT INTO match_history (user_id, opponent_nickname, rounds, cards_atk, cards_def, cards_heal, result, mode) 
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [userId, opponentNick, rounds, s.atk, s.def, s.heal, result, mode]
        );
    } catch (err) {
        console.error("Error saving match history:", err);
    }
}


function getSanitizedPlayersStats(match, targetUserId) {
    const sanitized = {};
    const showEnemyCards = match.settings && match.settings.showEnemyCards;
    
    Object.keys(match.players).forEach(pid => {
        const player = match.players[pid];
        if (String(pid) === String(targetUserId) || showEnemyCards) { sanitized[pid] = player; } 
        else {
            const { hand, ...publicData } = player;
            sanitized[pid] = {
                ...publicData,
                cardCount: hand ? hand.length : 0
            };
        }
    });
    return sanitized;
}