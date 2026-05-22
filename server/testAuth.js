const http = require('http');
const data = JSON.stringify({ email: 'test@example.com', password: 'Password1' });
const options = {
  hostname: 'localhost',
  port: 4000,
  path: '/auth/signup',
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(data),
  },
};
const req = http.request(options, (res) => {
  console.log('signup', res.statusCode);
  res.setEncoding('utf8');
  res.on('data', (d) => console.log(d));
});
req.on('error', (e) => console.error(e));
req.write(data);
req.end();
