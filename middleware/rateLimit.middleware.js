const rateLimit = require('express-rate-limit');

const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 10, // limit each IP to 10 requests per windowMs
    message: 'Слишком много попыток входа. Пожалуйста, повторите позже.'
});

const addTrackLimiter = rateLimit({
    windowMs: 60 * 1000, // 1 minute
    max: 300, // reasonable throttle for bulk updates
    message: 'Слишком много запросов для добавления треков, попробуйте позже.'
});

module.exports = { loginLimiter, addTrackLimiter };
