import { Hono } from 'hono';
import { serve } from '@hono/node-server';

const app = new Hono();

const PORT = process.env.PORT || 3002;
const PUSHOVER_USER = process.env.PUSHOVER_USER;
const PUSHOVER_TOKEN = process.env.PUSHOVER_TOKEN;

const log = (level, message, data = {}) =>
  console.log(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      level,
      message,
      ...data,
    }),
  );

const sendPushover = async ({ title, message, url, urlTitle }) => {
  if (!PUSHOVER_USER || !PUSHOVER_TOKEN) {
    throw new Error('Missing PUSHOVER_USER or PUSHOVER_TOKEN');
  }

  const res = await fetch('https://api.pushover.net/1/messages.json', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      token: PUSHOVER_TOKEN,
      user: PUSHOVER_USER,
      title,
      message,
      url,
      url_title: urlTitle,
    }),
  });

  if (!res.ok) {
    throw new Error(`Pushover: ${res.status} - ${await res.text()}`);
  }
  return res.json();
};

app.get('/health', (c) =>
  c.json({ status: 'ok', configured: !!(PUSHOVER_USER && PUSHOVER_TOKEN) }),
);

app.post('/webhook', async (c) => {
  const event = await c.req.json();

  log('info', 'Webhook received', {
    msg_id: event.msg_id,
    title: event.title,
    notification_name: event.payload?.notification_name,
    user: event.payload?.user_username,
  });

  try {
    const action = event.payload?.actions?.[0];
    const result = await sendPushover({
      title: event.title || 'Coder Notification',
      message: event.body || 'No message body',
      url: action?.url,
      urlTitle: action?.label,
    });

    log('info', 'Pushover sent', { msg_id: event.msg_id, response: result });
    return c.json({ success: true, msg_id: event.msg_id });
  } catch (error) {
    log('error', 'Pushover failed', {
      msg_id: event.msg_id,
      error: error.message,
    });
    return c.json({ success: false, error: error.message }, 500);
  }
});

serve({ fetch: app.fetch, port: PORT }, () =>
  log('info', `Listening on port ${PORT}`, {
    pushover_configured: !!(PUSHOVER_USER && PUSHOVER_TOKEN),
  }),
);
