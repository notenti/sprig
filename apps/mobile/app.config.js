// app.json, plus Firebase when it's set up: with google-services.json here, Android gets an FCM
// token for the partner pushes (apps/server/README.md). Without it the app builds the same and
// its widgets update when it syncs.
const fs = require('fs');
const path = require('path');

module.exports = ({ config }) => {
  if (fs.existsSync(path.join(__dirname, 'google-services.json'))) {
    config.android = { ...config.android, googleServicesFile: './google-services.json' };
  }
  return config;
};
