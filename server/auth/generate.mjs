import { createVerifier, verifyPassword } from './verifier.mjs';

// Receive UTF-8 encoded as base64 through stdin, never as a command argument.
let input = '';
for await (const chunk of process.stdin) input += chunk;
const password = Buffer.from(input.trim(), 'base64').toString('utf8');
const verifier = await createVerifier(password);
if (!await verifyPassword(password, verifier)) throw new Error('Verifier self-check failed');
process.stdout.write(verifier);
