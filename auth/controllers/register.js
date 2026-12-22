const path = require('path');
const bcrypt = require('bcryptjs');
const User = require('../models/user.js');

module.exports = async (req, res) => {
    if (req.session.user)
        return res.redirect('/main');

    if (req.method == 'POST') {
        const { login, nickname, password, confirm, email } = req.body;

        if (password != confirm) {
            return res.redirect('/register?error=Passwords+do+not+match');
        }

        try {
            const hash = await bcrypt.hash(password, 10);
            const user = new User({ login, nickname, password: hash, email });
            await user.save();
            return res.redirect('/login');
        } catch (err) {
            if (err.code == 'ER_DUP_ENTRY') {
                return res.redirect('/register?error=Login+or+email+already+exists');
            }
            return res.redirect(`/register?error=${encodeURIComponent(err.message)}`);
        }
    }

    res.sendFile(path.join(__dirname, '../views/register.html'));
}