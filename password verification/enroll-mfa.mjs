import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { createEnrollment, verifyFactor } from './mfa.mjs';

if (!stdin.isTTY || !stdout.isTTY) throw new Error('Use a private interactive terminal.');
const terminal = createInterface({ input: stdin, output: stdout });
try {
  const { secret, codes, config } = createEnrollment();
  console.log('Add vishant.me manually in your authenticator (time-based, SHA1, 6 digits, 30 seconds).');
  console.log('Setup key:', secret);
  const code = await terminal.question('Enter the six-digit code to confirm setup: ');
  if (verifyFactor(code, config)?.kind !== 'totp') {
    console.error('Verification failed. Discard the new authenticator entry and retry.');
    process.exitCode = 1;
  } else {
    console.log('Store these single-use recovery codes securely away from your authenticator.');
    console.log(codes.join('\n'));
    await terminal.question('Press Enter after saving your codes to show the server secret. ');
    console.log('Use this entire JSON value for PROJECTS_ADMIN_MFA in your private server settings.');
    console.log(config);
    console.log('Clear terminal history and clipboard after transferring the secret.');
  }
} finally {
  terminal.close();
}
