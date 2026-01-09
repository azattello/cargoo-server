const express = require('express');
const multer = require('multer');
const path = require('path');
const router = express.Router();
const User = require('../models/User');
const Settings = require('../models/Settings'); // Импортируйте модель Settings
const Banner = require("../models/Banner"); // Модель баннера
const Filial = require('../models/Filial');
const fs = require('fs');
const logger = require('../utils/logger');
const authMiddleware = require('../middleware/auth.middleware');
const requireRole = require('../middleware/role.middleware');


// Конфигурация multer для загрузки изображений профиля
const avatarStorage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, 'uploads/avatars/'); // Папка для сохранения изображений профиля
    },
    filename: function (req, file, cb) {
        cb(null, Date.now() + path.extname(file.originalname)); // Уникальное имя файла
    }
});
// Ограничения и фильтр для аватаров (только изображения, max 2MB)
const avatarFileFilter = (req, file, cb) => {
    if (file.mimetype && file.mimetype.startsWith('image/')) cb(null, true);
    else cb(new Error('Недопустимый тип файла для аватара'), false);
};
const uploadAvatar = multer({ storage: avatarStorage, limits: { fileSize: 2 * 1024 * 1024 }, fileFilter: avatarFileFilter });

// Маршрут для загрузки фото профиля
router.post('/profile-image', authMiddleware, uploadAvatar.single('profileImage'), async (req, res) => {
    try {
        const profileImage = req.file ? `/uploads/avatars/${req.file.filename}` : null;

        // Находим пользователя по id из токена и обновляем поле profilePhoto
        const user = await User.findByIdAndUpdate(req.user.id, { profilePhoto: profileImage }, { new: true });

        if (!user) {
            return res.status(404).json({ message: 'Пользователь не найден' });
        }

        res.status(200).json({ imageUrl: profileImage });
    } catch (error) {
        console.error('Error uploading profile image:', error.message);
        res.status(500).send('Ошибка сервера');
    }
});


// Конфигурация multer для загрузки договоров
const contractStorage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, 'uploads/contracts/'); // Папка для сохранения договоров
    },
    filename: function (req, file, cb) {
        cb(null, Date.now() + path.extname(file.originalname)); // Уникальное имя файла
    }
});
// Для договоров: разрешаем PDF, DOC, DOCX, max 10MB
const contractFileFilter = (req, file, cb) => {
    const allowed = ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
    if (allowed.includes(file.mimetype)) cb(null, true);
    else cb(new Error('Недопустимый тип файла для договора'), false);
};
const uploadContract = multer({ storage: contractStorage, limits: { fileSize: 10 * 1024 * 1024 }, fileFilter: contractFileFilter });

// Маршрут для загрузки договора
router.post('/uploadContract', authMiddleware, requireRole(['admin']), uploadContract.single('contract'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ message: 'Файл не загружен' });
        }

        // Формируем путь к файлу договора
        const contractPath = `/uploads/contracts/${req.file.filename}`;

        // Обновляем поле contractFilePath в Settings, но не сохраняем результат
        await Settings.findOneAndUpdate({}, { contractFilePath: contractPath }, { new: true });
        
        res.status(200).json({ message: 'Файл успешно загружен', filePath: contractPath });
    } catch (error) {
        console.error('Ошибка при загрузке договора:', error.message);
        res.status(500).send('Ошибка сервера');
    }
});

// баннер

// Настройка хранения загруженных файлов с помощью multer
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, 'uploads/banners'); // Путь для сохранения файлов
    },
    filename: function (req, file, cb) {
        cb(null, `${Date.now()}-${file.originalname}`);
    },
});

// Для баннеров: изображения, max 5MB
const bannerFileFilter = (req, file, cb) => {
    if (file.mimetype && file.mimetype.startsWith('image/')) cb(null, true);
    else cb(new Error('Недопустимый тип файла для баннера'), false);
};
const upload = multer({ storage, limits: { fileSize: 5 * 1024 * 1024 }, fileFilter: bannerFileFilter });

// Маршрут для получения всех баннеров
router.get('/getBanners', async (req, res) => {
    try {
        const banners = await Banner.find(); // Предполагается, что модели баннеров названа "Banner"
        const bannerPaths = banners.map(banner => banner.url); // Собираем пути к баннерам
        res.status(200).json({ banners: bannerPaths });
    } catch (error) {
        res.status(500).json({ message: "Ошибка при получении баннеров" });
    }
});


// Маршрут для загрузки баннера
router.post('/uploadBanner', authMiddleware, requireRole(['admin']), upload.single('banner'), async (req, res) => {
    try {
        logger.info('Upload banner file: %o', req.file); // Логируем информацию о файле
        if (!req.file) {
            return res.status(400).json({ message: 'Файл не загружен' });
        }

        // Создаем новый баннер
        const newBanner = new Banner({
            url: `/uploads/banners/${req.file.filename}`,
        });

        logger.info('New banner: %o', newBanner); // Логируем информацию перед сохранением

        // Сохраняем баннер в базу данных
        await newBanner.save();

        res.json(newBanner);
    } catch (error) {
        console.error('Ошибка при загрузке баннера:', error); // Логируем ошибку
        res.status(500).json({ message: 'Ошибка при загрузке баннера' });
    }
});

// Маршрут для удаления баннера
router.delete('/deleteBanner', authMiddleware, requireRole(['admin']), async (req, res) => {
    const { url } = req.body; // Получаем путь к файлу из тела запроса
    try {
        const banner = await Banner.findOneAndDelete({ url }); // Ищем и удаляем баннер по пути
        if (!banner) {
            return res.status(404).json({ message: 'Баннер не найден' });
        }

        // Удаляем файл с сервера
        const fs = require('fs');
        const path = require('path');
        const filePath = path.join(__dirname, '..', banner.url); // Убедитесь, что путь корректный

        if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
        } else {
            console.error('Файл не найден:', filePath);
        }

        res.json({ message: 'Баннер удалён' });
    } catch (error) {
        console.error('Ошибка при удалении баннера:', error);
        res.status(500).json({ message: 'Ошибка при удалении баннера', error: error.message });
    }
});



// Маршрут для получения логотипа
router.get('/getLogo', async (req, res) => {
    try {
      const { filialId } = req.query;
      if (!filialId) {
        return res.status(400).json({ message: 'filialId не передан' });
      }
  
      const filial = await Filial.findOne({ filialId });
      if (!filial || !filial.logoPath) {
        return res.status(404).json({ message: 'Логотип не найден' });
      }
  
      res.status(200).json({ logoPath: filial.logoPath });
    } catch (error) {
      console.error('Ошибка при получении логотипа:', error);
      res.status(500).json({ message: 'Ошибка сервера' });
    }
  });



// Настройки хранения файлов для логотипов
const logoStorage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, 'uploads/logos/');
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, `${uniqueSuffix}-${file.originalname}`);
    },
});

  
// Логотипы: изображения, max 2MB
const logoFileFilter = (req, file, cb) => {
    if (file.mimetype && file.mimetype.startsWith('image/')) cb(null, true);
    else cb(new Error('Недопустимый тип файла для логотипа'), false);
};
const uploadLogo = multer({ storage: logoStorage, limits: { fileSize: 2 * 1024 * 1024 }, fileFilter: logoFileFilter });
  
// Маршрут для загрузки логотипа — только для роли filial и только для своего филиала
    router.post('/uploadLogo', authMiddleware, requireRole(['filial']), uploadLogo.single('logo'), async (req, res) => {
    try {
      const { filialId } = req.body;
      if (!filialId) {
        return res.status(400).json({ message: 'filialId не передан' });
      }

      const filial = await Filial.findOne({ filialId });
      if (!filial) {
        return res.status(404).json({ message: 'Филиал не найден' });
      }

      // Проверяем право собственности: филиал должен принадлежать пользователю
      if (req.user.role === 'filial') {
        // Логируем для отладки
        logger.info('UploadLogo request by user %s (role=%s) for filialId=%s. filial.userId=%s, filial.userPhone=%s', req.user.id, req.user.role, filialId, filial.userId, filial.userPhone);

        // Если userId установлен в филиале, сравниваем по нему
        if (filial.userId && filial.userId.toString() === req.user.id) {
          // ok
        } else {
          // fallback: попробуем проверить по номеру телефона пользователя
          const user = await User.findById(req.user.id).lean();
          if (user && user.phone && Number(user.phone) === Number(filial.userPhone)) {
            logger.info('UploadLogo: ownership validated via phone match (user.phone=%s)', user.phone);
          } else {
            logger.warn('UploadLogo: ownership validation failed. user.id=%s, filial.userId=%s, user.phone=%s, filial.userPhone=%s', req.user.id, filial.userId, user?.phone, filial.userPhone);
            return res.status(403).json({ message: 'Доступ запрещён' });
          }
        }
      }
  
      // Обновляем путь к логотипу
      filial.logoPath = `/uploads/logos/${req.file.filename}`;
      await filial.save();
  
      res.status(200).json({ logoPath: filial.logoPath });
    } catch (error) {
      console.error('Ошибка при загрузке логотипа:', error);
      res.status(500).json({ message: 'Ошибка сервера' });
    }
  });

  
// Маршрут для удаления логотипа — только для роли filial и только для своего филиала
router.delete('/deleteLogo', authMiddleware, requireRole(['filial']), async (req, res) => {
  try {
    const { filialId } = req.body;
    if (!filialId) {
      return res.status(400).json({ message: 'filialId не передан' });
    }

    const filial = await Filial.findOne({ filialId });
    if (!filial || !filial.logoPath) {
      return res.status(404).json({ message: 'Логотип не найден' });
    }

    // Проверяем право собственности: филиал должен принадлежать пользователю
    if (req.user.role === 'filial') {
      // Логируем для отладки
      logger.info('DeleteLogo request by user %s (role=%s) for filialId=%s. filial.userId=%s, filial.userPhone=%s', req.user.id, req.user.role, filialId, filial.userId, filial.userPhone);

      // Если userId установлен в филиале, сравниваем по нему
      if (filial.userId && filial.userId.toString() === req.user.id) {
        // ok
      } else {
        // fallback: проверка по телефону
        const user = await User.findById(req.user.id).lean();
        if (user && user.phone && Number(user.phone) === Number(filial.userPhone)) {
          logger.info('DeleteLogo: ownership validated via phone match (user.phone=%s)', user.phone);
        } else {
          logger.warn('DeleteLogo: ownership validation failed. user.id=%s, filial.userId=%s, user.phone=%s, filial.userPhone=%s', req.user.id, filial.userId, user?.phone, filial.userPhone);
          return res.status(403).json({ message: 'Доступ запрещён' });
        }
      }
    }

    // Удаляем файл логотипа
    const filePath = path.join(__dirname, '..', filial.logoPath);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    // Обновляем запись в базе данных
    filial.logoPath = null;
    await filial.save();

    res.status(200).json({ message: 'Логотип удален' });
  } catch (error) {
    console.error('Ошибка при удалении логотипа:', error);
    res.status(500).json({ message: 'Ошибка сервера' });
  }
});





module.exports = router;
