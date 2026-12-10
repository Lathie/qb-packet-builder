/* Local account management. Run with: npm run users -- <command> ...
   Reads NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from .env.local. */
import { createClient } from '@supabase/supabase-js';
import { createUser, listUsers, removeUser, resetPassword, setAdmin } from '../src/lib/users/manage';

const USAGE = `Usage:
  npm run users -- add-user <username> "<Display Name>" [password]
  npm run users -- reset-password <username> [password]
  npm run users -- remove-user <username>
  npm run users -- list-users
  npm run users -- make-admin <username>`;

function credentials(username: string, password: string) {
  return `\n  username: ${username}\n  password: ${password}\n`;
}

async function main() {
  const [cmd, ...args] = process.argv.slice(2);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local');
  const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  switch (cmd) {
    case 'add-user': {
      const [username, displayName, password] = args;
      if (!username || !displayName) throw new Error(USAGE);
      const res = await createUser(admin, { username, displayName, password });
      console.log(`Created ${res.user.displayName}. Send them:${credentials(res.user.username, res.password)}`);
      break;
    }
    case 'reset-password': {
      const [username, password] = args;
      if (!username) throw new Error(USAGE);
      const pw = await resetPassword(admin, username, password);
      console.log(`New password for ${username}:${credentials(username.toLowerCase(), pw)}`);
      break;
    }
    case 'remove-user': {
      if (!args[0]) throw new Error(USAGE);
      await removeUser(admin, args[0]);
      console.log(`Removed ${args[0]}.`);
      break;
    }
    case 'list-users': {
      const users = await listUsers(admin);
      if (users.length === 0) console.log('No users yet.');
      for (const u of users) console.log(`${u.username.padEnd(20)} ${u.displayName.padEnd(28)} ${u.isAdmin ? 'admin' : ''}`);
      break;
    }
    case 'make-admin': {
      if (!args[0]) throw new Error(USAGE);
      await setAdmin(admin, args[0], true);
      console.log(`${args[0]} is now an admin.`);
      break;
    }
    default:
      console.log(USAGE);
      process.exitCode = cmd ? 1 : 0;
  }
}

main().catch((e: Error) => {
  console.error(e.message);
  process.exit(1);
});
