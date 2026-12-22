const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const nodemailer = require('nodemailer');
const User = require('../models/user.js');
const config = require('../../config.json');

const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: config.mail.user,
        pass: config.mail.pass
    }
});

module.exports = async (req, res) => {
    const step = req.query.step || 'email';

    if (req.method == 'POST') {

        if (step == 'email') {
            const { login } = req.body;
            const user = await User.findUser(login);

            if (!user)
                return res.redirect('/reminder?step=email&error=Login+not+found');

            const code = crypto.randomInt(100000, 999999).toString();
            req.session.reset = {
                code,
                userId: user.id,
                expires: Date.now() + 15 * 60 * 1000
            };

            await transporter.sendMail({
                from: config.mail.user,
                to: user.email,
                subject: 'Password reset code',
                text: `Your reset code: ${code}\n\nValid for 15 minutes.`
            });

            return res.redirect('/reminder?step=verify');
        }

        if (step == 'verify') {
            const { code } = req.body;
            const reset = req.session.reset;

            if (!reset || Date.now() > reset.expires) {
                req.session.reset = null;
                return res.redirect('/reminder?step=email&error=Code+expired');
            }

            if (code != reset.code)
                return res.redirect('/reminder?step=verify&error=Wrong+code');

            return res.redirect('/reminder?step=reset');
        }

        if (step == 'reset') {
            const { password, confirm } = req.body;
            const reset = req.session.reset;

            if (!reset || Date.now() > reset.expires) {
                req.session.reset = null;
                return res.redirect('/reminder?step=email&error=Session+expired');
            }

            if (password != confirm)
                return res.redirect('/reminder?step=reset&error=Passwords+do+not+match');

            const user = await User.find(reset.userId);
            user.password = await bcrypt.hash(password, 10);
            await user.save();

            req.session.reset = null;
            return res.redirect('/login');
        }
    }

    res.sendFile(path.join(__dirname, '../views/reminder.html'));
};