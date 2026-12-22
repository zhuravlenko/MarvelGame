const fs = require('fs');
const path = require('path');

function parseGameConfig() {
    const rawData = fs.readFileSync(`./client/gameConfig.json`, 'utf-8');
    const config = JSON.parse(rawData);
    const parsedModes = {};
    for (const [modeName, modeData] of Object.entries(config)) {
        let cardsPerRound = 0;
        if (modeData.cardsTypeDistrib) {
            cardsPerRound = Object.values(modeData.cardsTypeDistrib).reduce((sum, val) => sum + val, 0);
        }
        parsedModes[modeName] = {
            ...modeData,
            cardsGivenPerRound: cardsPerRound 
        };
    }
    return parsedModes;
}

module.exports = parseGameConfig;