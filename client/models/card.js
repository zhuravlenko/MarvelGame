const Model = require('../../model.js');
const pool = require('../../db.js').promise();

class Card extends Model {
    static async getAllCards() {
        const [rows] = await pool.query(`SELECT * FROM ${this.tableName}`);
        return rows;
    }
}

Card.tableName = 'cards';
module.exports = Card;