const Router = require("express");
const User = require("../models/User") 
const Filial = require('../models/Filial');
const bcrypt = require("bcryptjs")
const config = require("config")
const jwt = require("jsonwebtoken")
const {check, validationResult} = require("express-validator")
const authMiddleware = require('../middleware/auth.middleware')
const { loginLimiter } = require('../middleware/rateLimit.middleware');
const express = require('express');
const logger = require('../utils/logger');

const router = new Router()


// registration router
router.post('/registration', 
    [
        check('phone', 'Неверный номер телефона').not().isEmpty(),
        check('password', 'Неверный пароль').isLength({min: 4, max: 20}),
        check('name', 'Имя обязательно для заполнения').not().isEmpty(),
        check('surname', 'Фамилия обязательна для заполнения').not().isEmpty(),
        check('selectedFilial', 'Филиал обязателен для заполнения').not().isEmpty(),
        check('isChecked', 'Необходимо согласиться с условиями').equals('true') // Проверяем, что isChecked равен true
    ],
    async (req, res) => {
    try {
        logger.info('Registration payload: %o', req.body)

        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            // Получаем первое сообщение об ошибке
            const firstError = errors.array()[0].msg;
            return res.status(400).json({ message: firstError });
        }

        const { phone, password, name, surname, referrer, selectedFilial} = req.body;
        
        const candidate = await User.findOne({ phone });
        if (candidate) {
            return res.status(400).json({ message: 'Пользователь с таким номером телефона уже существует' });
        }

        // Получаем количество пользователей в коллекции User
        const userCount = await User.countDocuments();

        // Присваиваем новый личный идентификатор, равный количеству пользователей + 1
        const personalId = userCount + 1;

        // Хешируем пароль перед сохранением
        const hashedPassword = bcrypt.hashSync(password, 8);

        // Создание нового пользователя
        const user = new User({
            phone,
            password: hashedPassword,
            name,
            surname,
            createdAt: new Date(),
            referrer,
            selectedFilial,
            personalId // Добавляем персональный ID
        });

        await user.save();

        return res.json({ message: "Пользователь создан", personalId });

    } catch (error) {
        logger.error('Registration error: %o', error);
        res.status(500).send({ message: "Server error" });
    }
});



// login router
router.post('/login', loginLimiter, async (req, res) => {
    try {

        const {phone, password} = req.body
        const user = await User.findOne({phone})
        if (!user){
            return res.status(400).json({message: "Пользователь не найден"})
        }

        // Поддержка старых (plain) паролей: если пароль в БД не захеширован,
        // разрешаем вход и сразу перехешируем пароль для безопасности.
        let isPassValid = false;
        if (user.password && user.password.startsWith('$2')) {
            // Хешированный пароль
            isPassValid = bcrypt.compareSync(password, user.password);
        } else {
            // Легаси: сравнение plain
            isPassValid = password == user.password;
            if (isPassValid) {
                // Перехешируем пароль и сохраним
                user.password = bcrypt.hashSync(password, 8);
                await user.save();
            }
        }

        if(!isPassValid){
            return res.status(400).json({message: "Неверный пароль!"})
        }

        const token = jwt.sign({id: user.id, role: user.role}, config.get("secretKey"), {expiresIn: "30d"})
        return res.json({
            token,
            user: {
                id: user.id,
                phone: user.phone,
                name: user.name,
                surname: user.surname,
                email: user.email,
                role: user.role,
                createdAt: user.createdAt
            }
        })

    } catch (error) {
        logger.error('Login error: %o', error)
        res.send({message: "Server error"})
        
    }
})


// auth router
router.get('/auth', authMiddleware, 
    async (req, res) => {
        try {
            const user = await User.findOne({_id: req.user.id})
            const token = jwt.sign({id: user.id, role: user.role}, config.get("secretKey"), {expiresIn: "30d"})
            return res.json({
                token,
                user: {
                    id: user.id,
                    phone: user.phone,
                    name: user.name,
                    surname: user.surname,
                    email: user.email,
                    role: user.role,
                    createdAt: user.createdAt
                }
            })

        } catch (error) {
            logger.error('Auth refresh error: %o', error)
            res.send({message: "Server error"})
            
        }
})


router.post('/update-password', authMiddleware, 
    [
        check('currentPassword', 'Текущий пароль обязателен').not().isEmpty(),
        check('newPassword', 'Новый пароль должен быть длиной от 4 до 20 символов').isLength({ min: 4, max: 20 })
    ],
    async (req, res) => {
        try {
            const errors = validationResult(req);
            if (!errors.isEmpty()) {
                const firstError = errors.array()[0].msg;
                return res.status(400).json({ message: firstError });
            }

            const { currentPassword, newPassword } = req.body;
            const userId = req.user.id; // Теперь вы ожидаете, что id будет в req.user

            const user = await User.findById(userId);
            if (!user) {
                return res.status(404).json({ message: 'Пользователь не найден' });
            }

            // Проверяем текущий пароль (поддерживаем legacy/plain и хешированные пароли)
            let isCurrentValid = false;
            if (user.password && user.password.startsWith('$2')) {
                isCurrentValid = bcrypt.compareSync(currentPassword, user.password);
            } else {
                isCurrentValid = currentPassword === user.password;
            }

            if (!isCurrentValid) {
                return res.status(400).json({ message: 'Неверный текущий пароль' });
            }

            // Хешируем новый пароль и сохраняем
            user.password = bcrypt.hashSync(newPassword, 8);
            await user.save();

            return res.json({ message: 'Пароль успешно обновлен' });

        } catch (error) {
            console.error(error);
            res.status(500).send({ message: 'Ошибка сервера' });
        }
    }
);



router.get('/profile', async (req, res) => {
    try {
        // Получаем токен из заголовка запроса или из cookies, где он может быть хранится
        const token = req.headers.authorization.split(' ')[1] || req.cookies.token;

        // Если токен не найден, отправляем ошибку
        if (!token) {
            return res.status(401).json({ message: 'Unauthorized' });
        }

        // Расшифровываем токен, чтобы получить идентификатор пользователя
        const decodedToken = jwt.verify(token, config.get('secretKey'));

        // Ищем пользователя в базе данных по идентификатору из токена
        const user = await User.findOne({ _id: decodedToken.id });

        // Если пользователь не найден, отправляем ошибку
        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }

        // Возвращаем данные пользователя (без пароля)
        return res.json({
            user: {
                id: user.id,
                phone: user.phone,
                name: user.name,
                surname: user.surname,
                email: user.email,
                role: user.role,
                profilePhoto: user.profilePhoto,
                selectedFilial: user.selectedFilial,
                createdAt: user.createdAt,
                personalId: user.personalId,
                bonuses: user.bonuses,
            }
        });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ message: 'Server error' });
    }
});



// Роут для получения филиала пользователя
router.get('/user-filial/:userId', async (req, res) => {
    try {
        const { userId } = req.params;

        // Находим пользователя по ID
        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({ message: 'Пользователь не найден' });
        }

        // Проверяем, указал ли пользователь филиал
        if (!user.selectedFilial) {
            return res.status(404).json({ message: 'Филиал пользователя не выбран' });
        }

        // Находим филиал по тексту selectedFilial
        const filial = await Filial.findOne({ filialText: user.selectedFilial });
        if (!filial) {
            return res.status(404).json({ message: 'Филиал не найден' });
        }

        logger.debug('User filial: %o', filial)
        // Возвращаем данные филиала
        return res.status(200).json({ filial });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ message: 'Ошибка сервера' });
    }
});




module.exports = router
