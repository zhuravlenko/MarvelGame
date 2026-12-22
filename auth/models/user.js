const Model = require('../../model.js');
const pool = require('../../db.js').promise();

class User extends Model {
    static async findUser(login) {
        const [rows] = await pool.query(`SELECT * FROM ${this.tableName} WHERE login = ?`, [login]);
        if (rows.length > 0) {
            return new this(rows[0]);
        } else {
            return null;
        }
    }

    static async findUserEmail(email) {
        const [rows] = await pool.query(`SELECT * FROM ${this.tableName} WHERE email = ?`, [email]);
        if (rows.length > 0) {
            return new this(rows[0]);
        } else {
            return null;
        }
    }
}

User.tableName = 'users';

module.exports = User;