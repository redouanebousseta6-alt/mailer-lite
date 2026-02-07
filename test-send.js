import { connect } from 'node:net';

const recipient = process.argv[2] || 'redoune@mail.example.com';
const subject = process.argv[3] || 'Test Email from MailerLite';

const client = connect(2525, 'localhost', () => {
  console.log('Connected to LMTP server');
});

const lines = [
  `LHLO test`,
  `MAIL FROM:<sender@example.org>`,
  `RCPT TO:<${recipient}>`,
  `DATA`,
  [
    `From: Test Sender <sender@example.org>`,
    `To: ${recipient}`,
    `Subject: ${subject}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <test-${Date.now()}@example.org>`,
    `MIME-Version: 1.0`,
    `Content-Type: text/plain; charset=utf-8`,
    ``,
    `Hello!`,
    ``,
    `This is a test email sent to verify your MailerLite setup.`,
    `Your private email service is working correctly.`,
    ``,
    `Timestamp: ${new Date().toISOString()}`,
    `.`,
  ].join('\r\n'),
  `QUIT`,
];

let lineIndex = 0;
let buffer = '';

client.on('data', (data) => {
  buffer += data.toString();
  const parts = buffer.split('\r\n');
  buffer = parts.pop() || '';

  for (const line of parts) {
    console.log(`S: ${line}`);
  }

  if (lineIndex < lines.length) {
    const cmd = lines[lineIndex++];
    if (cmd.includes('\r\n')) {
      // Multi-line DATA
      console.log(`C: [message body]`);
      client.write(cmd + '\r\n');
    } else {
      console.log(`C: ${cmd}`);
      client.write(cmd + '\r\n');
    }
  }
});

client.on('end', () => {
  console.log('\nDone! Check your inbox in the browser.');
});

client.on('error', (err) => {
  console.error('Error:', err.message);
  console.error('Make sure the LMTP server is running (Terminal 3)');
});
