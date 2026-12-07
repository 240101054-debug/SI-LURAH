const app = require('./app');
const config = require('./config/env');

app.listen(config.port, () => {
  console.log(`SIKELURAH berjalan di ${config.appUrl} (penyimpanan: ${config.dataStore})`);
});
