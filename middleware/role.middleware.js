// Middleware для проверки ролей
module.exports = function requireRole(allowedRoles = []) {
    return (req, res, next) => {
        try {
            if (!req.user || !req.user.id) {
                return res.status(401).json({ message: 'Unauthorized' });
            }

            // req.user приходит из auth.middleware
            const userRole = req.user.role;

            // Если роль не передана в токене, откроем пользователя и получим роль из БД
            if (!userRole) {
                // При необходимости можно загрузить пользователя из БД здесь
                return res.status(403).json({ message: 'Role not provided' });
            }

            if (allowedRoles.length === 0 || allowedRoles.includes(userRole)) {
                return next();
            }

            return res.status(403).json({ message: 'Access denied' });
        } catch (err) {
            console.error('Role check error', err);
            return res.status(500).json({ message: 'Server error' });
        }
    }
    };
