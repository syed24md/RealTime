const base = 'http://localhost:4000';
(async ()=>{
  try {
    const email = `user${Date.now()}@example.com`;
    const password = 'Password1';
    console.log('Signing up', email);
    let r = await fetch(base + '/auth/signup', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({email,password}) });
    console.log('signup status', r.status);
    const signup = await r.json();
    console.log('signup response', signup);
    const { accessToken, refreshToken } = signup;
    if(!accessToken) throw new Error('No access token from signup');

    console.log('Creating a todo with access token');
    r = await fetch(base + '/todos', { method: 'POST', headers: {'Content-Type':'application/json','Authorization':`Bearer ${accessToken}`}, body: JSON.stringify({ title: 'E2E todo' }) });
    console.log('create todo status', r.status);
    const todo = await r.json();
    console.log('created todo', todo);

    console.log('Listing todos');
    r = await fetch(base + '/todos', { headers: {'Authorization':`Bearer ${accessToken}`} });
    console.log('list status', r.status);
    const todos = await r.json();
    console.log('todos', todos);

    console.log('Refreshing access token using refreshToken');
    r = await fetch(base + '/auth/refresh', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({ refreshToken }) });
    console.log('refresh status', r.status);
    const refreshed = await r.json();
    console.log('refresh response', refreshed);

    console.log('E2E OK');
  } catch (err) {
    console.error('E2E error', err);
  }
})();
