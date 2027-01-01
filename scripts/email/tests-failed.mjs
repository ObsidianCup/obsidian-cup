// One email to our own Gmail when a test fails on main (.github/workflows/tests.yml).
import nodemailer from 'nodemailer';
import { ownAddress } from './own-address.mjs';
const { GMAIL_USER, GMAIL_APP_PASSWORD: pass, RUN_URL } = process.env, user = ownAddress(GMAIL_USER);
await nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user, pass } }).sendMail({
  from: { name: 'Obsidian Cup website', address: user }, to: { name: '', address: user },
  subject: 'A website test failed',
  text: `The website is still online, but one of its automatic tests failed twice, so something may not work as it should.\n\n`
    + `Send this email to Claude to get it fixed.\n\nDetails for Claude: ${RUN_URL}`,
  disableFileAccess: true, disableUrlAccess: true,
});
console.log('Email sent.');
