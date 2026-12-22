const pool = require('./db.js').promise();

class Model {
  constructor(attributes = {}) {
    Object.assign(this, attributes);
  }
  
  static async find(id) {
    const [rows] = await pool.query(`SELECT * FROM ${this.tableName} WHERE id = ?`, [id]);
    return rows.length ? new this(rows[0]) : null;
  }

  async delete() {
    const [result] = await pool.query(`DELETE FROM ${this.constructor.tableName} WHERE id = ?`, [this.id]);
    return result.affectedRows > 0;
  }

  async save() {
    const { id, ...data } = this;
    if (this.id) {
      await pool.query(`UPDATE ${this.constructor.tableName} SET ? WHERE id = ?`, [data, this.id]);
    } else {
      const [result] = await pool.query(`INSERT INTO ${this.constructor.tableName} SET ?`, [data]);
      this.id = result.insertId;
    }
  }
}

module.exports = Model;