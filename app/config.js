// Which data the app uses.
//   'mock' = built-in sample data (works anywhere, changes nothing real)
//   'live' = real SmartLink calls through the server in /server
// When the app is run from /server, the server sends its own version of this
// file, set from its environment, so you normally never edit this by hand.
window.APP_CONFIG = { dataSource: 'mock', apiBase: '/api' };
