const path   = require('path');
const bcrypt = require('bcryptjs');
const User   = require('../models/user.js');

module.exports = async (req, res) => {
    if (!req.session.user)
        return res.redirect('/login');

    if (req.method == 'POST') {
        const { current, password, confirm } = req.body;

        if (password != confirm)
            return res.redirect('/pass_change?error=Passwords+do+not+match');

        const user = await User.find(req.session.user.id);
        const valid = await bcrypt.compare(current, user.password);

        if (!valid)
            return res.redirect('/pass_change?error=Wrong+current+password');

        user.password = await bcrypt.hash(password, 10);
        await user.save();

        return res.redirect('/main');
    }
};