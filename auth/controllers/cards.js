const pool = require('../../db.js').promise();

module.exports = async (req, res) => {
    try {
        const [rows] = await pool.query('SELECT * FROM cards');
        res.json(rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};