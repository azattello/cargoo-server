/*
Seed script for development/testing.
Creates default admin user, a default filial and default settings if they don't exist.
Usage: node scripts/seed.js
*/

const mongoose = require('mongoose');
const config = require('config');
const bcrypt = require('bcryptjs');

const User = require('../models/User');
const Filial = require('../models/Filial');
const Settings = require('../models/Settings');
const Contacts = require('../models/Contacts');

async function run() {
  try {
    const dbUrl = config.get('dbUrl');
    console.log('Connecting to DB:', dbUrl);
    await mongoose.connect(dbUrl);

    // Default admin
    const adminPhone = 777000000;
    let admin = await User.findOne({ phone: adminPhone });
    if (!admin) {
      const hashed = bcrypt.hashSync('admin1234', 8);
      admin = new User({
        phone: adminPhone,
        password: hashed,
        name: 'Admin',
        surname: 'User',
        role: 'admin',
        createdAt: new Date(),
        personalId: 1
      });
      await admin.save();
      console.log('Created admin user:', adminPhone);
    } else {
      console.log('Admin user already exists:', adminPhone);
    }

    // Default filial
    const filialId = 'main';
    let filial = await Filial.findOne({ filialId });
    if (!filial) {
      filial = new Filial({
        filialText: 'Main',
        userPhone: adminPhone,
        filialId,
        filialAddress: 'Main address',
        userId: admin._id,
        createdAt: new Date()
      });
      await filial.save();
      console.log('Created default filial:', filialId);
    } else {
      console.log('Filial already exists:', filialId);
    }

    // Settings
    let settings = await Settings.findOne();
    if (!settings) {
      settings = new Settings({
        videoLink: '',
        chinaAddress: '',
        whatsappNumber: '',
        aboutUsText: '',
        prohibitedItemsText: '',
        contractFilePath: '',
        deliveryTime: '',
        cargoResponsibility: '',
        price: 0,
        currency: 'KZT',
        globalReferralBonusPercentage: 5
      });
      await settings.save();
      console.log('Created default settings');
    } else {
      console.log('Settings already exist');
    }

    // Contacts
    let contacts = await Contacts.findOne();
    if (!contacts) {
      contacts = new Contacts({ phone: 770000000, whatsappPhone: 770000000, whatsappLink: '', instagram: '', telegramId: '', telegramLink: '' });
      await contacts.save();
      console.log('Created default contacts');
    } else {
      console.log('Contacts already exist');
    }

    console.log('\nSeed completed.');
    process.exit(0);
  } catch (err) {
    console.error('Seed error:', err);
    process.exit(1);
  }
}

run();
