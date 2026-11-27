// Local SMTP server for testing form delivery end-to-end without a real inbox.
//   node scripts/smtp-sink.mjs   (listens on 127.0.0.1:2525, saves every message to ./outbox/)
import fs from 'node:fs';
import path from 'node:path';
import { SMTPServer } from 'smtp-server';

const dir = path.resolve('outbox');
fs.mkdirSync(dir, { recursive: true });
const server = new SMTPServer({
  authOptional: true, disabledCommands: ['STARTTLS'], size: 40 * 1024 * 1024,
  onData(stream, session, cb) {
    const chunks = [];
    stream.on('data', (c) => chunks.push(c));
    stream.on('end', () => {
      const raw = Buffer.concat(chunks);
      const subject = (raw.toString('utf8').match(/^Subject: (.*)$/m) || [])[1] || 'no-subject';
      const file = path.join(dir, `${Date.now()}-${session.envelope.rcptTo.map((r) => r.address).join(',')}.eml`);
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(file, raw);
      console.log(`[smtp-sink] ${session.envelope.rcptTo.map((r) => r.address).join(', ')} :: ${subject} (${raw.length} bytes)`);
      cb();
    });
  },
});
server.listen(Number(process.env.SINK_PORT || 2525), '127.0.0.1', () => console.log('[smtp-sink] listening on 127.0.0.1:2525'));
