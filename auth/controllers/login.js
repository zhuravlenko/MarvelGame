const path = require('path');
const bcrypt = require('bcryptjs');
const User = require('../models/user.js');

module.exports = async (req, res) => {
    //if (req.session.user)
    //    return res.redirect('/');

    if (req.method == 'POST') {
        const { login, password } = req.body;
        const user = await User.findUser(login);

        const valid = user && await bcrypt.compare(password, user.password);
        if (!valid) {
            return res.redirect('/login?error=Invalid+login+or+password');
        }

        req.session.user = {
            id: user.id,
            login: user.login,
            nickname: user.nickname,
            status: user.status,
            wins: user.wins,
            battles: user.battles,
            created_at: user.created_at
        };
        return res.redirect('/main');
    }

    res.sendFile(path.join(__dirname, '../views/login.html'));
}