const User = require('../models/user.js');

module.exports = async (req, res) => {
    if (!req.session.user) return res.redirect('/login');

    if (req.method == 'POST') {
        if (!req.file) {
            return res.redirect('/?error=No+file+uploaded');
        }

        const user = await User.find(req.session.user.id);
        
        const avatarPath = '/avatars/' + req.file.filename;
        
        user.avatar = avatarPath;
        await user.save();
        
        req.session.user.avatar = avatarPath;
        
        return res.redirect('/main');
    }
};