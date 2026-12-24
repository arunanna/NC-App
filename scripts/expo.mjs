import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const [environment, ...args] = process.argv.slice(2);
if (!['development', 'production'].includes(environment) || !args.length) throw new Error('Specify development or production and an Expo command.');
const root = fileURLToPath(new URL('..', import.meta.url));
const env = {...process.env, NC_MOBILE_ENV: environment, EXPO_PUBLIC_NC_MOBILE_ENV: environment, NC_MOBILE_PRODUCTION_BUILD: environment === 'production' ? '1' : '0', EXPO_NO_DOTENV: '1'};
if (environment === 'production') env.EXPO_PUBLIC_E2E = '0';
console.error(`NeuroClarity environment: ${environment}`);
const child = spawn(process.execPath, ['node_modules/expo/bin/cli', ...args], {cwd: root, env, stdio: 'inherit'});
child.on('error', error => {console.error(error.message); process.exitCode = 1;});
child.on('exit', (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  else process.exitCode = code ?? 1;
});
