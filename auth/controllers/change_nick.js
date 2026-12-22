const path = require('path');
const User = require('../models/user.js');

module.exports = async (req, res) => {
    if (!req.session.user)
        return res.redirect('/login');

    if (req.method == 'POST') {
        const { nickname } = req.body;
        const user = await User.find(req.session.user.id);
        user.nickname = nickname;
        await user.save();
        req.session.user.nickname = nickname;
        return res.redirect('/main');
    }
};