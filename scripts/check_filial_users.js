const mongoose = require('mongoose');
const config = require('config');
const Filial = require('../models/Filial');
const User = require('../models/User');

async function main() {
  try {
    // Try to read config via "config" package; fallback to direct JSON require when running this script standalone
    let dbUrl;
    try {
      dbUrl = config.get('dbUrl');
    } catch (e) {
      // fallback
      const cfg = require('../config/default.json');
      dbUrl = cfg.dbUrl;
    }

    await mongoose.connect(dbUrl, { useNewUrlParser: true, useUnifiedTopology: true });
    console.log('Connected to DB');

    const testFilialPhone = process.argv[2] || '777000000';
    console.log('Looking up filial for phone:', testFilialPhone);
    const filial = await Filial.findOne({ userPhone: testFilialPhone }).lean();
    if (!filial) {
      console.log('No filial found for phone', testFilialPhone);
      process.exit(0);
    }
    console.log('Found filial:', filial.filialText);

    const users = await User.find({ selectedFilial: filial.filialText }).lean();
    console.log('Users count with selectedFilial', filial.filialText, ':', users.length);
    users.forEach(u => console.log(u.phone, u.name, u.selectedFilial));

    process.exit(0);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}

main();
