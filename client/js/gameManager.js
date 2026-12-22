const Card = require('../models/card.js');
let globalCardsCache = [];
let totalCardsWeight = 0;
let currentConfig = null;

const GameManager = {
    async init(configData) {
        currentConfig = configData;
        try {
            const rawCards = await Card.getAllCards();
            const rarityCounts = rawCards.reduce((acc, card) => {
                acc[card.rarity] = (acc[card.rarity] || 0) + 1;
                return acc;
            }, {});
            globalCardsCache = rawCards.map(card => {
                const chancePool = currentConfig.cardsChanceDistrib[card.rarity] || 0;
                const countInPool = rarityCounts[card.rarity] || 1;
                return {
                    ...card,
                    drop_weight: (chancePool / countInPool) * 100 
                };
            });
            totalCardsWeight = globalCardsCache.reduce((sum, card) => sum + card.drop_weight, 0);
            console.log(`[GameManager] Loaded ${globalCardsCache.length} cards.`);
        } catch (err) {
            console.error(`[GameManager] Init failed:`, err);
        }
    },
    drawRandomCards(amount = 5) {
        const drawnCards = [];
        for (let i = 0; i < amount; i++) {
            let randomNum = Math.floor(Math.random() * totalCardsWeight);
            for (const card of globalCardsCache) {
                randomNum -= card.drop_weight;
                if (randomNum < 0) {
                    drawnCards.push({ ...card });
                    break;
                }
            }
        }
        return drawnCards;
    },
    drawCardsWithDistrib(type, amount, chanceDistrib) {
        const filteredCards = globalCardsCache.filter(card => card.type === type);
        if (filteredCards.length === 0) {
            console.warn(`[GameManager] No cards found for type: ${type}`);
            return [];
        }
        const distribToUse = chanceDistrib || currentConfig.cardsChanceDistrib;
        const rarityCounts = filteredCards.reduce((acc, card) => {
            acc[card.rarity] = (acc[card.rarity] || 0) + 1;
            return acc;
        }, {});
        const cardsWithDynamicWeights = filteredCards.map(card => {
            const chancePool = distribToUse[card.rarity] || 0;
            const countInPool = rarityCounts[card.rarity] || 1;
            return {
                ...card,
                dynamic_weight: (chancePool / countInPool) * 100
            };
        });
        const typeTotalWeight = cardsWithDynamicWeights.reduce((sum, card) => sum + card.dynamic_weight, 0);
        const drawnCards = [];
        for (let i = 0; i < amount; i++) {
            let randomNum = Math.floor(Math.random() * typeTotalWeight);
            for (const card of cardsWithDynamicWeights) {
                randomNum -= card.dynamic_weight;
                if (randomNum < 0) { 
                    const { dynamic_weight, ...cleanCard } = card;
                    drawnCards.push(cleanCard); 
                    break; 
                }
            }
        }
        return drawnCards;
    },
    drawAnyCardsWithDistrib(amount, chanceDistrib) {
        if (globalCardsCache.length === 0) return [];
        const distribToUse = chanceDistrib || currentConfig.cardsChanceDistrib;
        const rarityCounts = globalCardsCache.reduce((acc, card) => {
            acc[card.rarity] = (acc[card.rarity] || 0) + 1;
            return acc;
        }, {});
        const cardsWithDynamicWeights = globalCardsCache.map(card => {
            const chancePool = distribToUse[card.rarity] || 0;
            const countInPool = rarityCounts[card.rarity] || 1;
            return {
                ...card,
                dynamic_weight: (chancePool / countInPool) * 100
            };
        });
        const typeTotalWeight = cardsWithDynamicWeights.reduce((sum, card) => sum + card.dynamic_weight, 0);
        const drawnCards = [];
        for (let i = 0; i < amount; i++) {
            let randomNum = Math.floor(Math.random() * typeTotalWeight);
            for (const card of cardsWithDynamicWeights) {
                randomNum -= card.dynamic_weight;
                if (randomNum < 0) { 
                    const { dynamic_weight, drop_weight, ...cleanCard } = card; 
                    drawnCards.push(cleanCard); 
                    break; 
                }
            }
        }
        return drawnCards;
    },
    drawHandByDistribution(distribution, chanceDistrib) {
        let hand = [];
        
        if (distribution.random !== undefined) {
            hand = this.drawAnyCardsWithDistrib(distribution.random, chanceDistrib);
        } else {
            for (const [type, amount] of Object.entries(distribution)) {
                const drawn = this.drawCardsWithDistrib(type, amount, chanceDistrib);
                hand = hand.concat(drawn);
            }
        }
        return hand.sort(() => Math.random() - 0.5); 
    }
};

module.exports = GameManager;